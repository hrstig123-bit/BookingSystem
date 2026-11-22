import { supabase } from './supabase'

const CONNECTED_WITHOUT_SCHEMA = new Set(['PGRST205', 'PGRST106', '42P01', 'PGRST116'])

declare global {
  interface Window {
    __WOKR_SUPABASE_CONNECTION__?: 'ok' | 'mangler-nøgle' | 'fejlet'
  }
}

export async function verifySupabaseConnection(): Promise<boolean> {
  if (!import.meta.env.DEV) {
    return false
  }

  if (!supabase) {
    window.__WOKR_SUPABASE_CONNECTION__ = 'mangler-nøgle'
    console.warn(
      '[Wokr] Supabase: mangler VITE_SUPABASE_URL eller VITE_SUPABASE_PUBLISHABLE_KEY i .env.local',
    )
    return false
  }

  const { error } = await supabase.from('_wokr_connection_probe').select('id').limit(1)

  if (
    !error ||
    CONNECTED_WITHOUT_SCHEMA.has(error.code) ||
    /does not exist|schema cache|Could not find/i.test(error.message)
  ) {
    window.__WOKR_SUPABASE_CONNECTION__ = 'ok'
    console.info('[Wokr] Supabase-forbindelse OK')
    return true
  }

  window.__WOKR_SUPABASE_CONNECTION__ = 'fejlet'
  console.error('[Wokr] Supabase-forbindelse fejlede:', error.message)
  return false
}
