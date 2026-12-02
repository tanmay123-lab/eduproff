import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

export const SUPABASE_URL = 
  import.meta.env.VITE_SUPABASE_URL || 
  "https://whmugoeeqpcefazonuhk.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY = 
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 
  "sb_publishable_tMsRWpgAqQDIUCxsQmODJA_SHZ0Cl1W";

if (!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  console.warn("VITE_SUPABASE_PUBLISHABLE_KEY is not defined in environment variables. Supabase requests will fail until configured.");
}

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: localStorage,
    persistSession: true,
    autoRefreshToken: true,
  }
});