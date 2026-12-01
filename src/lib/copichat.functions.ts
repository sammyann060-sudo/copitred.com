import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { readEnvValue } from "@/lib/env";

const createCopiChatAccountSchema = z.object({
  tradeEmail: z.string().email().max(255),
  tradePassword: z.string().min(6).max(72),
  chatEmail: z.string().email().max(255),
  chatPassword: z.string().min(8).max(72),
});
const copichatTradeLoginSchema = z.object({
  tradeEmail: z.string().email().max(255),
  tradePassword: z.string().min(6).max(72),
});

export const checkCopiChatTradeAccount = createServerFn({ method: "POST" })
  .validator((data: unknown) => copichatTradeLoginSchema.parse(data))
  .handler(async ({ data }) => {
    const url = readEnvValue("SUPABASE_URL", "VITE_SUPABASE_URL");
    const publishableKey = readEnvValue("SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY");
    if (!url || !publishableKey) throw new Error("CopiChat account check is unavailable. Contact support.");

    const verifier = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storage: undefined },
    });
    const { data: trade, error: verifyError } = await verifier.auth.signInWithPassword({
      email: data.tradeEmail,
      password: data.tradePassword,
    });
    if (verifyError || !trade.user) throw new Error("The copitred Trade email or password is incorrect.");
    if (trade.user.user_metadata?.copichat_account === true) {
      throw new Error("Enter your copitred Trade login, not your CopiChat login.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: tradeRoles, error: roleError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", trade.user.id)
      .in("role", ["client", "admin", "super_admin"])
      .limit(1);
    if (roleError) throw roleError;
    if (!tradeRoles?.length) throw new Error("This login is not linked to a copitred Trade account.");

    const { data: existing, error: lookupError } = await admin
      .from("copichat_accounts")
      .select("user_id")
      .eq("trade_user_id", trade.user.id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    return { hasCopiChatAccount: Boolean(existing) };
  });

export const createCopiChatAccount = createServerFn({ method: "POST" })
  .validator((data: unknown) => createCopiChatAccountSchema.parse(data))
  .handler(async ({ data }) => {
    const url = readEnvValue("SUPABASE_URL", "VITE_SUPABASE_URL");
    const publishableKey = readEnvValue("SUPABASE_PUBLISHABLE_KEY", "VITE_SUPABASE_PUBLISHABLE_KEY");
    if (!url || !publishableKey) throw new Error("CopiChat account setup is unavailable. Contact support.");

    const verifier = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storage: undefined },
    });
    const { data: trade, error: verifyError } = await verifier.auth.signInWithPassword({
      email: data.tradeEmail,
      password: data.tradePassword,
    });
    if (verifyError || !trade.user) throw new Error("The copitred Trade email or password is incorrect.");
    if (trade.user.user_metadata?.copichat_account === true) {
      throw new Error("Use your copitred Trade account in step 1, not an existing CopiChat login.");
    }

    const tradeEmail = (trade.user.email ?? data.tradeEmail).trim().toLowerCase();
    const chatEmail = data.chatEmail.trim().toLowerCase();
    if (tradeEmail === chatEmail) throw new Error("Choose a different email address for CopiChat so your two logins stay separate.");
    if (data.tradePassword === data.chatPassword) throw new Error("Choose a new password for CopiChat. It must be different from your copitred Trade password.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as any;
    const { data: tradeRoles, error: roleError } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", trade.user.id)
      .in("role", ["client", "admin", "super_admin"])
      .limit(1);
    if (roleError) throw roleError;
    if (!tradeRoles?.length) throw new Error("This login is not linked to a copitred Trade account.");

    const { data: existing, error: lookupError } = await admin
      .from("copichat_accounts")
      .select("user_id")
      .eq("trade_user_id", trade.user.id)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) throw new Error("This copitred Trade account already has a CopiChat login. Sign in with your CopiChat email and password.");

    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: chatEmail,
      password: data.chatPassword,
      email_confirm: true,
      user_metadata: { full_name: trade.user.user_metadata?.full_name ?? chatEmail.split("@")[0], copichat_account: true },
    });
    if (createError || !created.user) throw createError ?? new Error("Could not create your CopiChat login.");

    const { error: linkError } = await admin.from("copichat_accounts").insert({
      user_id: created.user.id,
      trade_user_id: trade.user.id,
      trade_email: tradeEmail,
    });
    if (linkError) {
      await admin.auth.admin.deleteUser(created.user.id);
      if (linkError.code === "23505") throw new Error("This copitred Trade account already has a CopiChat login.");
      throw linkError;
    }

    return { email: chatEmail };
  });
