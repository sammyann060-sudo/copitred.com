import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { copichatSupabase, verifyTradeAccount } from "@/integrations/supabase/copichat";
import { checkCopiChatTradeAccount, createCopiChatAccount } from "@/lib/copichat.functions";

export const Route = createFileRoute("/chat_/login")({
  head: () => ({
    meta: [
      { title: "Sign in to CopiChat" },
      { name: "theme-color", content: "#0ea5e9" },
    ],
    links: [
      { rel: "manifest", href: "/chat/manifest.webmanifest" },
      { rel: "icon", href: "/chat/copichat-icon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/chat/copichat-icon.svg" },
    ],
  }),
  component: CopiChatLogin,
});

type TradeIdentity = { tradeEmail: string; tradePassword: string };
const linkedCopiChatMessage = "This copitred Trade account already has a CopiChat login. Your Trade credentials cannot sign in to CopiChat; use the separate CopiChat email and password you created.";

function CopiChatLogin() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "verify-trade" | "create-chat">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [tradeIdentity, setTradeIdentity] = useState<TradeIdentity | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const createAccountFn = useServerFn(createCopiChatAccount);
  const checkTradeAccountFn = useServerFn(checkCopiChatTradeAccount);

  async function verifyTradeAndCheckExisting(tradeEmail: string, tradePassword: string) {
    const identity = await verifyTradeAccount(tradeEmail, tradePassword);
    const status = await checkTradeAccountFn({ data: identity });
    if (status.hasCopiChatAccount) throw new Error(linkedCopiChatMessage);
    return identity;
  }

  useEffect(() => {
    let active = true;
    void copichatSupabase.auth.getSession().then(async ({ data }) => {
      if (!active || !data.session) return;
      const { data: hasAccount, error } = await copichatSupabase.rpc("copichat_has_account");
      if (!active) return;
      if (!error && hasAccount) {
        navigate({ to: "/chat", replace: true });
        return;
      }
      await copichatSupabase.auth.signOut();
    }).catch((error) => {
      if (active) toast.error(error instanceof Error ? error.message : "Could not check your CopiChat session.");
    });
    return () => { active = false; };
  }, [navigate]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "verify-trade") {
        const identity = await verifyTradeAndCheckExisting(email, password);
        setTradeIdentity(identity);
        setEmail("");
        setPassword("");
        setMode("create-chat");
        toast.success("copitred Trade account verified. Now make your CopiChat login.");
      } else if (mode === "create-chat") {
        if (!tradeIdentity) throw new Error("Verify your copitred Trade account first.");
        if (password !== confirmPassword) throw new Error("The CopiChat passwords do not match.");
        if (password === tradeIdentity.tradePassword) throw new Error("Choose a new password that is different from your copitred Trade password.");
        if (email.trim().toLowerCase() === tradeIdentity.tradeEmail.trim().toLowerCase()) throw new Error("Choose a different email address for CopiChat.");
        const result = await createAccountFn({
          data: { ...tradeIdentity, chatEmail: email, chatPassword: password },
        });
        const { error: signInError } = await copichatSupabase.auth.signInWithPassword({ email: result.email, password });
        if (signInError) throw signInError;
        setPassword("");
        setConfirmPassword("");
        setTradeIdentity(null);
        navigate({ to: "/chat", replace: true });
      } else {
        const { data, error } = await copichatSupabase.auth.signInWithPassword({ email, password });
        if (error) {
          let identity: TradeIdentity;
          try {
            identity = await verifyTradeAccount(email, password);
          } catch {
            throw new Error("Incorrect CopiChat email or password.");
          }
          const tradeStatus = await checkTradeAccountFn({ data: identity });
          if (tradeStatus.hasCopiChatAccount) throw new Error(linkedCopiChatMessage);
          setTradeIdentity(identity);
          setEmail("");
          setPassword("");
          setMode("create-chat");
          toast.success("copitred Trade account verified. Create a separate CopiChat login.");
          return;
        }
        const { data: hasAccount, error: accountError } = await copichatSupabase.rpc("copichat_has_account");
        if (accountError) throw accountError;
        if (!hasAccount) {
          await copichatSupabase.auth.signOut();
          setMode("verify-trade");
          toast.error("First verify your copitred Trade login, then create new CopiChat login details.");
          return;
        }
        if (data.session) navigate({ to: "/chat", replace: true });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not continue.";
      if (message === linkedCopiChatMessage || message.includes("already has a CopiChat login")) {
        setMode("signin");
        setTradeIdentity(null);
        setEmail("");
        setPassword("");
        setConfirmPassword("");
      }
      if (mode === "verify-trade" && /invalid login credentials|invalid email or password/i.test(message)) {
        toast.error("That copitred Trade email and password did not match.");
      } else {
        toast.error(message);
      }
    } finally {
      setBusy(false);
    }
  }

  function changeMode(next: "signin" | "verify-trade") {
    setMode(next);
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setTradeIdentity(null);
  }

  const isTradeStep = mode === "verify-trade";
  const isChatStep = mode === "create-chat";

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-4 py-10 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> copitred.site</Link>
        <div className="mt-8 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-500 text-white"><MessageCircle className="h-6 w-6" /></div><div><div className="text-xl font-bold">CopiChat</div><div className="text-sm text-slate-500">Your team conversations</div></div></div>
        <h1 className="mt-8 text-2xl font-bold">{mode === "signin" ? "Sign in to CopiChat" : isTradeStep ? "Step 1 · Verify copitred Trade" : "Step 2 · Create your CopiChat login"}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{isTradeStep ? "Enter the email and password you already use for copitred Trade. After verification, you will choose separate CopiChat credentials." : isChatStep ? `Trade account verified (${tradeIdentity?.tradeEmail ?? ""}). Choose a different email and a new password for CopiChat. Neither Trade login detail can be reused.` : "Use your CopiChat login here. It is separate from your copitred Trade password."}</p>
        <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm">
          <button onClick={() => changeMode("signin")} className={`rounded-lg py-2.5 font-semibold ${mode === "signin" ? "bg-white shadow-sm" : "text-slate-500"}`}>Sign in</button>
          <button onClick={() => changeMode("verify-trade")} className={`rounded-lg py-2.5 font-semibold ${mode !== "signin" ? "bg-white shadow-sm" : "text-slate-500"}`}>Create account</button>
        </div>
        {isChatStep && <div className="mt-4 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800"><span>Step 1 complete · copitred Trade verified</span><button type="button" onClick={() => changeMode("verify-trade")} className="font-semibold underline">Change</button></div>}
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-sm font-medium">{isTradeStep ? "copitred Trade email" : isChatStep ? "New CopiChat email" : "CopiChat email"}<input type="email" autoComplete={isTradeStep ? "username" : "email"} value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={255} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" /></label>
          <label className="block text-sm font-medium">{isTradeStep ? "copitred Trade password" : isChatStep ? "New CopiChat password" : "CopiChat password"}<div className="relative mt-1.5"><input type={showPassword ? "text" : "password"} autoComplete={isTradeStep || mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={isChatStep ? 8 : 6} maxLength={72} className="h-11 w-full rounded-xl border border-slate-200 px-3 pr-12 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" /><button type="button" aria-label="Show password" onClick={() => setShowPassword((shown) => !shown)} className="absolute inset-y-0 right-3 text-slate-400">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></label>
          {isChatStep && <label className="block text-sm font-medium">Confirm new CopiChat password<input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={8} maxLength={72} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" /></label>}
          <button disabled={busy} className="h-11 w-full rounded-xl bg-sky-600 font-semibold text-white hover:bg-sky-700 disabled:opacity-60">{busy ? "Please wait…" : mode === "signin" ? "Sign in to CopiChat" : isTradeStep ? "Verify copitred Trade account" : "Create CopiChat login"}</button>
        </form>
      </section>
    </main>
  );
}
