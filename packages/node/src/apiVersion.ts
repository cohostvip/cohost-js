export const apiVersion = '0.1.0';
export const apiVersionDate = '2025-12-15';

// A browser page has no `process` unless its bundler adds one. The names stay written out so that Next.js can inline them.
const hasEnv = typeof process !== 'undefined' && !!process.env;

export const apiBaseUrl =
  (hasEnv && (process.env.COHOST_API_URL || process.env.NEXT_PUBLIC_COHOST_API_URL)) || 'https://api.cohost.vip/v1';

/** The token from the environment, when there is one. */
export const envToken = (): string | undefined =>
  typeof process !== 'undefined' && process.env
    ? process.env.COHOST_API_TOKEN || process.env.NEXT_PUBLIC_COHOST_API_TOKEN || undefined
    : undefined;
