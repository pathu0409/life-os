import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  /**
   * Optional storage adapter for the auth session token.
   * Web (browser) uses the library's built-in localStorage default.
   * A future native app injects an AsyncStorage-backed adapter here —
   * this is the only platform-specific seam in the client, kept out of
   * every other function in this package.
   */
  storage?: unknown;
}

export function createSupabaseClient(config: SupabaseConfig): SupabaseClient {
  return createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      ...(config.storage ? { storage: config.storage as never } : {}),
    },
  });
}

export type { SupabaseClient };
