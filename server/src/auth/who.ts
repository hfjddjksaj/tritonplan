import { sha256Hex } from './tokens';

/**
 * Whether an address, or a bare domain, is UCSD's. Only what is plainly one address: a mail server could read
 * `x@evil.com,y.ucsd.edu` or `a,me@ucsd.edu` as two, and the mail that is to show who somebody is would reach another.
 */
export const isUcsdDomain = (value: string): boolean => /^(?:[\w.+'-]+@)?(?:[a-z0-9-]+\.)*ucsd\.edu$/i.test(value);

/*
 * Who somebody is, apart from which account they use: one-way codes, the same wherever the gallery needs to know a person.
 */

/** By a normalized address. `me+1@ucsd.edu` and `me+2@ucsd.edu` reach the same person as `me@ucsd.edu`. */
export const whoByEmail = (email: string): string =>
  sha256Hex(`email:${isUcsdDomain(email) ? email.replace(/^([^+@]+)\+[^@]*@/, '$1@') : email}`);

/** By the ID of a Google account. */
export const whoByGoogle = (sub: string): string => sha256Hex(`google:${sub}`);
