/**
 * The shops this device is connected to, and which one is active (plan Section 5.1).
 * Saved through storage.ts; held in a @mantine/store so every screen sees changes at once.
 */
import { createStore, useStore } from '@mantine/store';
import { z } from 'zod';
import { readJson, writeJson } from '../storage';

/** Apps Script deployment IDs: "AKfyc" followed by URL-safe characters. */
const SHOP_ID = /^AKfyc[A-Za-z0-9_-]{20,200}$/;
const SHOP_URL = /^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec\/?(?:[?#].*)?$/;

export const isShopId = (value: string) => SHOP_ID.test(value);

/** Accepts a pasted web app link or a bare deployment ID; returns the shop ID or null. */
export function parseShopId(input: string): string | null {
  const text = input.trim();
  const id = SHOP_URL.exec(text)?.[1] ?? text;
  return isShopId(id) ? id : null;
}

/** The only URL the app ever calls for a shop. */
export function shopUrl(shopId: string): string {
  if (!isShopId(shopId)) throw new Error('Not a valid shop ID');
  return `https://script.google.com/macros/s/${shopId}/exec`;
}

const connectedShopSchema = z.object({
  id: z.string().regex(SHOP_ID),
  name: z.string().max(200),
  addedAt: z.string(),
});
export type ConnectedShop = z.infer<typeof connectedShopSchema>;

const savedSchema = z.object({
  shops: z.array(connectedShopSchema),
  activeId: z.string().nullable(),
});
type ShopsState = z.infer<typeof savedSchema>;

const KEY = 'shops';

function load(): ShopsState {
  const saved = readJson(KEY, savedSchema);
  if (!saved) return { shops: [], activeId: null };
  const activeId = saved.shops.some((s) => s.id === saved.activeId) ? saved.activeId : (saved.shops[0]?.id ?? null);
  return { shops: saved.shops, activeId };
}

export const shopsStore = createStore<ShopsState>(load());

function save(next: ShopsState) {
  shopsStore.setState(next);
  writeJson(KEY, next);
}

/** Adds the shop (or renames it if already connected) and makes it active. */
export function connectShop(id: string, name: string, now = new Date()) {
  const { shops } = shopsStore.getState();
  const existing = shops.find((s) => s.id === id);
  const next = existing
    ? shops.map((s) => (s.id === id ? { ...s, name } : s))
    : [...shops, { id, name, addedAt: now.toISOString() }];
  save({ shops: next, activeId: id });
}

export function setActiveShop(id: string) {
  const state = shopsStore.getState();
  if (state.shops.some((s) => s.id === id)) save({ ...state, activeId: id });
}

export function disconnectShop(id: string) {
  const state = shopsStore.getState();
  const shops = state.shops.filter((s) => s.id !== id);
  save({ shops, activeId: state.activeId === id ? (shops[0]?.id ?? null) : state.activeId });
}

/** Re-reads saved shops; tests use it after clearing storage. */
export function reloadShops() {
  shopsStore.setState(load());
}

export function useShops() {
  const state = useStore(shopsStore);
  return { ...state, active: state.shops.find((s) => s.id === state.activeId) ?? null };
}
