import { useEffect, useState } from 'react';
import { readSessionJson, writeSessionJson } from '../storage';
import { cartSchema, type CartItem } from './cart';

/**
 * The request cart in memory, copied to sessionStorage so a reload keeps it (plan Section 10.1).
 * The drop order is a separate cart (`kind` 'drop'), so it never mixes with a request (BK-02).
 */
export function useCart(shopId: string, kind: 'request' | 'drop' = 'request') {
  const key = kind === 'drop' ? `cart:${shopId}:drop` : `cart:${shopId}`;
  const [cart, setCart] = useState<CartItem[]>(() => readSessionJson(key, cartSchema) ?? []);
  useEffect(() => writeSessionJson(key, cart), [key, cart]);
  return [cart, setCart] as const;
}
