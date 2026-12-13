import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

const envUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || "";
const envKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || "";

export const isSupabaseConfigured = Boolean(envUrl && envKey);

// Fail closed when env vars are missing instead of falling back to hardcoded project credentials.
export const SUPABASE_URL = envUrl || "https://unconfigured.supabase.invalid";
export const SUPABASE_PUBLISHABLE_KEY = envKey || "unconfigured-anon-key";

if (!isSupabaseConfigured && import.meta.env.MODE !== "test") {
  console.error("Supabase environment variables (VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY) are not configured.");
}

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
