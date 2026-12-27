/**
 * The save list (D-134): changes the baker made that the screen already shows, waiting to be sent to the shop script.
 * Kept on the device through `storage.ts`, so they survive closing the app. Sent one at a time, in order, by one tab.
 */
import { z } from 'zod';
import { ApiError, callShop, serverClockOffset, type ClientErrorCode } from '../../api/client';
import { readJson, readPhoto, readString, removeItem, removePhoto, subscribe, writeJson } from '../../storage';
import { clearSessionToken, readSessionToken } from '../auth/session';

const changeSchema = z.object({
  id: z.string(),
  action: z.string(),
  payload: z.unknown(),
  /** What the baker did, for the "didn't save" list, such as "Mark Ana's order paid". */
  label: z.string(),
  /** The items it changes, such as `orders:o12`, so the device's own earlier changes don't look like conflicts. */
  items: z.array(z.string()),
  seenAt: z.string().optional(),
  /** What the change emails the customer, such as "a receipt for order 2026-0008", for the email problem notice (D-188). */
  emailed: z.string().optional(),
});
export type QueuedChange = z.infer<typeof changeSchema>;

/** The shop saved the change, but its customer email didn't go out (D-188). */
export const EMAIL_PROBLEMS = ['noAddress', 'limit', 'failed'] as const;
export type EmailProblem = (typeof EMAIL_PROBLEMS)[number];

export interface EmailProblemNotice {
  shopId: string;
  /** What the email was, from the queued change. */
  emailed: string;
  problem: EmailProblem;
}

function emailProblemIn(data: unknown): EmailProblem | undefined {
  if (typeof data !== 'object' || data === null || !('email' in data)) return undefined;
  return EMAIL_PROBLEMS.find((problem) => problem === data.email);
}

const failedSchema = changeSchema.extend({ message: z.string(), canRetry: z.boolean() });
export type FailedChange = z.infer<typeof failedSchema>;

const savedSchema = z.object({
  pending: z.array(changeSchema),
  failed: z.array(failedSchema),
  /** Server time of this device's latest saved change to each item. */
  confirmed: z.record(z.string(), z.string()),
});
type Saved = z.infer<typeof savedSchema>;

/** `elsewhere`: another open tab is sending. `paused`: needs sign-in. */
export type QueuePhase = 'idle' | 'sending' | 'retrying' | 'offline' | 'paused' | 'elsewhere';

export interface QueueStatus {
  phase: QueuePhase;
  pending: readonly QueuedChange[];
  failed: readonly FailedChange[];
}

export interface NewChange {
  action: string;
  payload: unknown;
  label: string;
  items: string[];
  /** When this device read the item (`dataUpdatedAt`, device clock). */
  readAt?: number;
  /** Set when the change emails the customer: what the email is, such as "a receipt for order 2026-0008". */
  emailed?: string;
}

export interface QueueDeps {
  send: (
    shopId: string,
    action: string,
    options: { payload: unknown; token: string; seenAt?: string },
  ) => Promise<{ serverTime: string; data?: unknown }>;
  isOnline: () => boolean;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  randomId: () => string;
  /** Photos waiting on this device. A change whose payload has a `photoKey` sends the photo as `image` (D-215). */
  photos?: { read: (key: string) => Promise<string | null>; remove: (key: string) => Promise<void> };
}

/** The key of the photo a waiting change uploads, if it uploads one. */
export function photoKeyOf(payload: unknown): string | undefined {
  if (typeof payload !== 'object' || payload === null || !('photoKey' in payload)) return undefined;
  return typeof payload.photoKey === 'string' ? payload.photoKey : undefined;
}

/** Waits between tries when the shop can't be reached or has a passing problem. */
export const RETRY_DELAYS_MS = [2000, 5000, 15000] as const;
const RETRYABLE: ReadonlySet<ClientErrorCode> = new Set(['NETWORK', 'SERVER', 'BAD_RESPONSE', 'RATE_LIMITED']);
/** Another tab holds the sender role while its mark is newer than this. */
const LOCK_STALE_MS = 60_000;
const ELSEWHERE_CHECK_MS = 5000;
/** A screen never waits longer than this for the list before it reloads anyway. */
const MAX_READ_WAIT_MS = 60_000;
const DAY_MS = 86_400_000;

export const unsentKey = (shopId: string) => `unsent:${shopId}`;
const lockKey = (shopId: string) => `sendLock:${shopId}`;
const lockSchema = z.object({ tab: z.string(), at: z.number() });
const EMPTY: Saved = { pending: [], failed: [], confirmed: {} };

const later = (a: string | undefined, b: string | undefined) => {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(b) > Date.parse(a) ? b : a;
};

export function createSaveQueue(deps: QueueDeps) {
  const tab = deps.randomId();
  const phases = new Map<string, QueuePhase>();
  const running = new Set<string>();
  const statusCache = new Map<string, { raw: string | null; phase: QueuePhase; status: QueueStatus }>();
  const listeners = new Set<() => void>();
  const settledListeners = new Set<(shopId: string) => void>();
  const emailProblemListeners = new Set<(notice: EmailProblemNotice) => void>();
  const watched = new Set<string>();

  const load = (shopId: string): Saved => readJson(unsentKey(shopId), savedSchema) ?? EMPTY;
  const notify = () => [...listeners].forEach((listener) => listener());
  const settled = (shopId: string) => [...settledListeners].forEach((listener) => listener(shopId));
  const forgetPhoto = (payload: unknown) => {
    const key = photoKeyOf(payload);
    if (key && deps.photos) void deps.photos.remove(key);
  };

  /** The payload to send, with a waiting photo put in, or null when the photo is gone from the device. */
  async function sendable(payload: unknown): Promise<unknown> {
    const key = photoKeyOf(payload);
    if (!key || typeof payload !== 'object' || payload === null) return payload;
    const image = deps.photos ? await deps.photos.read(key) : null;
    if (image === null) return null;
    const rest: Record<string, unknown> = { ...payload };
    delete rest.photoKey;
    return { ...rest, image };
  }

  function watch(shopId: string) {
    if (watched.has(shopId)) return;
    watched.add(shopId);
    subscribe(unsentKey(shopId), notify);
  }

  function store(shopId: string, change: (saved: Saved) => Saved) {
    const next = change(load(shopId));
    // Only stamps from the last day can still matter.
    const dayAgo = deps.now() - DAY_MS;
    const confirmed = Object.fromEntries(Object.entries(next.confirmed).filter(([, at]) => Date.parse(at) > dayAgo));
    writeJson(unsentKey(shopId), { ...next, confirmed });
    notify();
  }

  function setPhase(shopId: string, phase: QueuePhase) {
    if (phases.get(shopId) === phase) return;
    phases.set(shopId, phase);
    notify();
  }

  function takeLock(shopId: string): boolean {
    const held = readJson(lockKey(shopId), lockSchema);
    if (held && held.tab !== tab && deps.now() - held.at < LOCK_STALE_MS) return false;
    writeJson(lockKey(shopId), { tab, at: deps.now() });
    return true;
  }

  function releaseLock(shopId: string) {
    if (readJson(lockKey(shopId), lockSchema)?.tab === tab) removeItem(lockKey(shopId));
  }

  function fail(shopId: string, change: QueuedChange, error: ApiError) {
    const retryable = RETRYABLE.has(error.code);
    // The script's own words explain business problems ("That date is full"); others get the friendly text.
    const message = retryable ? error.friendly : error.message;
    store(shopId, (saved) => ({
      ...saved,
      pending: saved.pending.filter((c) => c.id !== change.id),
      failed: [...saved.failed, { ...change, message, canRetry: retryable }],
    }));
    settled(shopId);
  }

  /** Some actions answer `{ saved: false, warnings }` instead of an error when the shop's rules say no. */
  function refusedWarnings(data: unknown): string | undefined {
    if (typeof data !== 'object' || data === null || !('saved' in data) || data.saved !== false) return undefined;
    const warnings = 'warnings' in data && Array.isArray(data.warnings) ? data.warnings.filter((w) => typeof w === 'string') : [];
    return warnings.length > 0 ? warnings.join(' ') : 'Your shop didn’t save this change.';
  }

  async function sendHead(shopId: string, change: QueuedChange, token: string): Promise<'next' | 'stop'> {
    const { confirmed } = load(shopId);
    const seenAt = change.items.reduce<string | undefined>((at, item) => later(at, confirmed[item]), change.seenAt);
    const payload = await sendable(change.payload);
    if (payload === null) {
      fail(shopId, change, new ApiError('BAD_REQUEST', 'This photo is no longer on this device. Add it again.'));
      return 'next';
    }
    for (let attempt = 0; ; attempt += 1) {
      try {
        const answer = await deps.send(shopId, change.action, { payload, token, seenAt });
        const refused = refusedWarnings(answer.data);
        if (refused) throw new ApiError('BAD_REQUEST', refused);
        store(shopId, (current) => ({
          ...current,
          pending: current.pending.filter((c) => c.id !== change.id),
          confirmed: { ...current.confirmed, ...Object.fromEntries(change.items.map((item) => [item, answer.serverTime])) },
        }));
        forgetPhoto(change.payload);
        const problem = change.emailed ? emailProblemIn(answer.data) : undefined;
        if (change.emailed && problem) {
          const notice = { shopId, emailed: change.emailed, problem };
          [...emailProblemListeners].forEach((listener) => listener(notice));
        }
        return 'next';
      } catch (thrown) {
        const error = thrown instanceof ApiError ? thrown : new ApiError('SERVER');
        if (error.code === 'UNAUTHORIZED') {
          clearSessionToken(shopId);
          setPhase(shopId, 'paused');
          return 'stop';
        }
        if (error.code === 'NETWORK' && !deps.isOnline()) {
          setPhase(shopId, 'offline');
          return 'stop';
        }
        const delay = RETRY_DELAYS_MS[attempt];
        if (!RETRYABLE.has(error.code) || delay === undefined) {
          fail(shopId, change, error);
          return 'next';
        }
        setPhase(shopId, 'retrying');
        await deps.sleep(delay);
        if (!load(shopId).pending.some((c) => c.id === change.id)) return 'next';
        setPhase(shopId, 'sending');
      }
    }
  }

  async function run(shopId: string): Promise<void> {
    if (running.has(shopId)) return;
    running.add(shopId);
    let sentAny = false;
    try {
      for (;;) {
        const head = load(shopId).pending[0];
        if (!head) {
          setPhase(shopId, 'idle');
          releaseLock(shopId);
          if (sentAny) settled(shopId);
          return;
        }
        if (!deps.isOnline()) return setPhase(shopId, 'offline');
        const token = readSessionToken(shopId);
        if (!token) return setPhase(shopId, 'paused');
        if (!takeLock(shopId)) {
          setPhase(shopId, 'elsewhere');
          void deps.sleep(ELSEWHERE_CHECK_MS).then(() => run(shopId));
          return;
        }
        setPhase(shopId, 'sending');
        sentAny = true;
        if ((await sendHead(shopId, head, token)) === 'stop') return;
      }
    } finally {
      running.delete(shopId);
    }
  }

  function status(shopId: string): QueueStatus {
    watch(shopId);
    const raw = readString(unsentKey(shopId));
    const phase = phases.get(shopId) ?? 'idle';
    const cached = statusCache.get(shopId);
    if (cached && cached.raw === raw && cached.phase === phase) return cached.status;
    const { pending, failed } = load(shopId);
    const next = { phase, pending, failed };
    statusCache.set(shopId, { raw, phase, status: next });
    return next;
  }

  return {
    /** Adds a change the screen already shows, and starts sending. */
    add(shopId: string, change: NewChange): void {
      const seenAt = change.readAt ? new Date(change.readAt + serverClockOffset()).toISOString() : undefined;
      const queued: QueuedChange = {
        id: deps.randomId(),
        action: change.action,
        payload: change.payload,
        label: change.label,
        items: change.items,
        ...(seenAt ? { seenAt } : {}),
        ...(change.emailed ? { emailed: change.emailed } : {}),
      };
      store(shopId, (saved) => ({ ...saved, pending: [...saved.pending, queued] }));
      void run(shopId);
    },
    /** Starts sending again, for example when the app opens, comes back online or the baker signs in. */
    resume(shopId: string): void {
      void run(shopId);
    },
    status,
    /** Sends a change that didn't save again, at the end of the list. */
    retry(shopId: string, id: string): void {
      store(shopId, (saved) => {
        const change = saved.failed.find((c) => c.id === id);
        if (!change) return saved;
        const again: QueuedChange = {
          id: change.id,
          action: change.action,
          payload: change.payload,
          label: change.label,
          items: change.items,
          ...(change.seenAt ? { seenAt: change.seenAt } : {}),
          ...(change.emailed ? { emailed: change.emailed } : {}),
        };
        return { ...saved, failed: saved.failed.filter((c) => c.id !== id), pending: [...saved.pending, again] };
      });
      void run(shopId);
    },
    discard(shopId: string, id: string): void {
      forgetPhoto(load(shopId).failed.find((c) => c.id === id)?.payload);
      store(shopId, (saved) => ({ ...saved, failed: saved.failed.filter((c) => c.id !== id) }));
    },
    /** Forgets every unsent change, for sign-out. */
    clear(shopId: string): void {
      const { pending, failed } = load(shopId);
      [...pending, ...failed].forEach((c) => forgetPhoto(c.payload));
      removeItem(unsentKey(shopId));
      releaseLock(shopId);
      notify();
    },
    /** Resolves once nothing is waiting to be sent, or sending can't happen now (offline or signed out). */
    waitUntilSent(shopId: string): Promise<void> {
      const done = () => {
        const phase = phases.get(shopId);
        return load(shopId).pending.length === 0 || phase === 'offline' || phase === 'paused' || !deps.isOnline();
      };
      if (done()) return Promise.resolve();
      void run(shopId);
      return new Promise((resolve) => {
        const finish = () => {
          listeners.delete(check);
          clearTimeout(timer);
          resolve();
        };
        const check = () => {
          if (done()) finish();
        };
        const timer = setTimeout(finish, MAX_READ_WAIT_MS);
        watch(shopId);
        listeners.add(check);
      });
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Hears when the list has sent everything it had, or a change didn't save, so screens can reload from the Sheet. */
    onSettled(listener: (shopId: string) => void): () => void {
      settledListeners.add(listener);
      return () => void settledListeners.delete(listener);
    },
    /** Hears when a change saved but its customer email didn't go out (D-188). */
    onEmailProblem(listener: (notice: EmailProblemNotice) => void): () => void {
      emailProblemListeners.add(listener);
      return () => void emailProblemListeners.delete(listener);
    },
  };
}

export type SaveQueue = ReturnType<typeof createSaveQueue>;

function randomId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export const saveQueue = createSaveQueue({
  send: (shopId, action, { payload, token, seenAt }) =>
    callShop(shopId, action, { schema: z.unknown(), payload, token, seenAt, background: true }),
  isOnline: () => typeof navigator === 'undefined' || navigator.onLine !== false,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  randomId,
  photos: { read: readPhoto, remove: removePhoto },
});
