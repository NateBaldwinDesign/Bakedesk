import { afterEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';
import { z } from 'zod';
import { listenToPublishedMenu } from './publishedMenuLive';

type Snapshot = { metadata: { fromCache: boolean }; data: () => unknown };

const firebase = vi.hoisted(() => ({
  apps: [] as { name: string }[],
  started: 0,
  stopped: 0,
  next: (() => undefined) as (snapshot: Snapshot) => void,
  error: () => undefined as void,
}));
vi.mock('firebase/app', () => ({
  getApps: () => firebase.apps,
  initializeApp: (_options: unknown, name: string) => {
    const app = { name };
    firebase.apps.push(app);
    return app;
  },
}));
vi.mock('firebase/firestore', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  onSnapshot: (_ref: string, next: (snapshot: Snapshot) => void, error: () => void) => {
    firebase.started += 1;
    firebase.next = next;
    firebase.error = error;
    return () => (firebase.stopped += 1);
  },
}));

const schema = z.object({ name: z.string() });
const snapshot = (data: unknown, fromCache = false): Snapshot => ({ metadata: { fromCache }, data: () => data });
const at = '2026-12-04T17:00:00Z';

describe('listenToPublishedMenu (FB-00b)', () => {
  afterEach(() => {
    firebase.apps = [];
    firebase.started = 0;
    firebase.stopped = 0;
  });

  it('passes on each checked copy from the server, skipping cached and broken ones', async () => {
    const onMenu = vi.fn();
    listenToPublishedMenu('bakedesk-374e2', schema, onMenu, vi.fn());
    await waitFor(() => expect(firebase.started).toBe(1));

    firebase.next(snapshot({ data: '{"name":"Cached"}', publishedAt: at }, true));
    firebase.next(snapshot({ data: '{"name":', publishedAt: at }));
    firebase.next(snapshot({ data: '{"wrong":1}', publishedAt: at }));
    firebase.next(snapshot(undefined));
    expect(onMenu).not.toHaveBeenCalled();

    firebase.next(snapshot({ data: '{"name":"Crumb"}', publishedAt: at }));
    expect(onMenu).toHaveBeenCalledWith({ publishedAt: Date.parse(at), data: { name: 'Crumb' } });
  });

  it('reports a failure so the page falls back to checking', async () => {
    const onFail = vi.fn();
    listenToPublishedMenu('bakedesk-374e2', schema, vi.fn(), onFail);
    await waitFor(() => expect(firebase.started).toBe(1));
    firebase.error();
    expect(onFail).toHaveBeenCalled();

    const badProject = vi.fn();
    listenToPublishedMenu('evil.example/x', schema, vi.fn(), badProject);
    expect(badProject).toHaveBeenCalled();
  });

  it('stops listening, and never starts if stopped before Firebase loads', async () => {
    listenToPublishedMenu('bakedesk-374e2', schema, vi.fn(), vi.fn())();
    const stop = listenToPublishedMenu('bakedesk-374e2', schema, vi.fn(), vi.fn());
    await waitFor(() => expect(firebase.started).toBe(1));
    expect(firebase.apps).toHaveLength(1);
    stop();
    expect(firebase.stopped).toBe(1);
  });
});
