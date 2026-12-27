/**
 * Row IDs like `good_k3x9q2m7ab` (D-215). The shop script makes most of them; the admin makes the ID of a new good
 * itself, so the screen can show and open the good before the Sheet has it. The script checks the shape before using one.
 */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const LENGTH = 10;

/** An ID from random bytes (at least 10): the prefix, an underscore and 10 lowercase letters or digits. */
export function makeId(prefix: string, randomBytes: readonly number[]): string {
  return `${prefix}_${randomBytes.slice(0, LENGTH).map((byte) => ALPHABET[byte % ALPHABET.length]).join('')}`;
}

/** True when `id` has exactly the shape `makeId(prefix, ...)` gives. */
export function isMadeId(prefix: string, id: string): boolean {
  if (!id.startsWith(`${prefix}_`)) return false;
  const rest = id.slice(prefix.length + 1);
  return rest.length === LENGTH && [...rest].every((char) => ALPHABET.includes(char));
}
