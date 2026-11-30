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

export async function createCopiChatAccountWithTradePassword(email: string, password: string) {
  // Verify the existing Trade identity without replacing copitred Trade's saved browser session.
  const verifier = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: undefined,
    },
  });
  const { data, error } = await verifier.auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.session) throw new Error("We could not verify your copitred Trade account.");

  const { error: sessionError } = await copichatSupabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (sessionError) throw sessionError;

  const { error: activationError } = await copichatSupabase.rpc("copichat_activate_account");
  if (activationError) {
    await copichatSupabase.auth.signOut();
    throw activationError;
  }
  return data.user;
}
