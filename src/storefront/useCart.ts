import { useEffect, useState } from 'react';
import { readSessionJson, writeSessionJson } from '../storage';
import { cartSchema, type CartItem } from './cart';

/** The request cart in memory, copied to sessionStorage so a reload keeps it (plan Section 10.1). */
export function useCart(shopId: string) {
  const key = `cart:${shopId}`;
  const [cart, setCart] = useState<CartItem[]>(() => readSessionJson(key, cartSchema) ?? []);
  useEffect(() => writeSessionJson(key, cart), [key, cart]);
  return [cart, setCart] as const;
}
