import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL || "https://missing.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "missing-publishable-key";

// CopiChat deliberately uses a different local session key from copitred Trade.
export const copichatSupabase = createClient(url, key, {
  auth: {
    storageKey: "copichat-auth-token",
    storage: typeof window === "undefined" ? undefined : window.localStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
