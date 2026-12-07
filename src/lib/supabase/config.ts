// Public project values (safe to ship: the publishable key only grants what RLS allows).
// Environment variables override them, e.g. for a different Supabase project.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://rcbdywkhjlpapohxwqwg.supabase.co";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_DlQsIdmLkjYlt0-0pDLyQw_Mw7TB9vo";
export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
