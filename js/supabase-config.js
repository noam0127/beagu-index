const SUPABASE_URL = "https://snvzwrexuqavnfvzgxqj.supabase.co";

const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_WbByHRhd0RmNiRrYHaINXQ_u5dfegL2";

const supabaseClient = typeof window.supabase?.createClient === 'function' ? window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
) : null;
