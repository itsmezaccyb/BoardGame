import { createClient } from '@supabase/supabase-js';

/**
 * Supabase client whose requests skip Next.js's fetch cache. Next 14 caches
 * GET fetches made inside route handlers even with `dynamic = 'force-dynamic'`,
 * so anything that must show the latest rows (live lists, game state) should
 * read through this client instead of the shared one in ./supabase.
 */
export const supabaseLive = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { persistSession: false },
  global: {
    fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
  },
});
