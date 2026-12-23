/**
 * Browser Supabase client for Client Components.
 * 
 * This client uses the publishable key and is safe to use in the browser.
 * It uses cookies for session persistence.
 */

import { createBrowserClient } from '@supabase/ssr'

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}