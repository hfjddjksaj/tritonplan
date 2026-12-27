import { sha256Hex } from './tokens';

/** Whether an address, or a bare domain, is UCSD's. */
export function isUcsdDomain(value: string): boolean {
  const domain = value.slice(value.lastIndexOf('@') + 1).toLowerCase();
  return domain === 'ucsd.edu' || domain.endsWith('.ucsd.edu');
}

/*
 * Who somebody is, apart from which account they use: one-way codes, the same wherever the gallery needs to know a person.
 */

/** By a normalized address. `me+1@ucsd.edu` and `me+2@ucsd.edu` reach the same person as `me@ucsd.edu`. */
export const whoByEmail = (email: string): string =>
  sha256Hex(`email:${isUcsdDomain(email) ? email.replace(/^([^+@]+)\+[^@]*@/, '$1@') : email}`);

/** By the ID of a Google account. */
export const whoByGoogle = (sub: string): string => sha256Hex(`google:${sub}`);
