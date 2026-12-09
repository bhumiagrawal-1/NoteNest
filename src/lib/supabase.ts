import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

const hasValidUrl = /^https?:\/\/.+/i.test(rawUrl) && !rawUrl.includes('MY_SUPABASE');
const hasValidKey = rawAnonKey.length > 20 && !rawAnonKey.includes('MY_SUPABASE');

export const isSupabaseConfigured: boolean = Boolean(hasValidUrl && hasValidKey);

export const NOTES_STORAGE_BUCKET = 'notes-pdfs';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;
