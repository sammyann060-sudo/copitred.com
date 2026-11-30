import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { copichatSupabase, createCopiChatAccountWithTradePassword } from "@/integrations/supabase/copichat";

export const Route = createFileRoute("/chat_/login")({
  head: () => ({ meta: [{ title: "Sign in to CopiChat" }] }),
  component: CopiChatLogin,
});

function CopiChatLogin() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "create">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void copichatSupabase.auth.getSession()
      .then(async ({ data }) => {
        if (!active || !data.session) return;
        const { data: hasAccount, error } = await copichatSupabase.rpc("copichat_has_account");
        if (!active) return;
        if (!error && hasAccount) {
          navigate({ to: "/chat", replace: true });
          return;
        }
        setEmail(data.session.user.email ?? "");
        setMode("create");
        await copichatSupabase.auth.signOut();
      })
      .catch((error) => {
        if (active) toast.error(error instanceof Error ? error.message : "Could not check your CopiChat session.");
      });
    return () => { active = false; };
  }, [navigate]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "create") {
        await createCopiChatAccountWithTradePassword(email, password);
        setPassword("");
        navigate({ to: "/chat", replace: true });
      } else {
        const { data, error } = await copichatSupabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const { data: hasAccount, error: accountError } = await copichatSupabase.rpc("copichat_has_account");
        if (accountError) throw accountError;
        if (!hasAccount) {
          await copichatSupabase.auth.signOut();
          setMode("create");
          toast.error("Create a CopiChat account with your copitred Trade password first.");
          return;
        }
        if (data.session) navigate({ to: "/chat", replace: true });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not continue.";
      if (mode === "create" && /invalid login credentials|invalid email or password/i.test(message)) {
        toast.error("That copitred Trade email and password did not match. Create a Trade account first if you do not have one.");
      } else {
        toast.error(message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-slate-100 px-4 py-10 text-slate-900">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> copitred.site</Link>
        <div className="mt-8 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-sky-500 text-white"><MessageCircle className="h-6 w-6" /></div><div><div className="text-xl font-bold">CopiChat</div><div className="text-sm text-slate-500">Your team conversations</div></div></div>
        <h1 className="mt-8 text-2xl font-bold">{mode === "signin" ? "Sign in to CopiChat" : "Create a CopiChat account"}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">{mode === "create" ? "Enter your existing copitred Trade email and password to verify your account and create CopiChat. Your Trade password is checked with copitred and is not saved by CopiChat." : "CopiChat keeps its sign-in session separate from copitred Trade."}</p>
        <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm">
          <button onClick={() => setMode("signin")} className={`rounded-lg py-2.5 font-semibold ${mode === "signin" ? "bg-white shadow-sm" : "text-slate-500"}`}>Sign in</button>
          <button onClick={() => setMode("create")} className={`rounded-lg py-2.5 font-semibold ${mode === "create" ? "bg-white shadow-sm" : "text-slate-500"}`}>Create account</button>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-4">
          <label className="block text-sm font-medium">{mode === "create" ? "copitred Trade email" : "Email"}<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={255} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 px-3 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" /></label>
          <label className="block text-sm font-medium">{mode === "create" ? "copitred Trade password" : "Password"}<div className="relative mt-1.5"><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} maxLength={72} className="h-11 w-full rounded-xl border border-slate-200 px-3 pr-12 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" /><button type="button" aria-label="Show password" onClick={() => setShowPassword((shown) => !shown)} className="absolute inset-y-0 right-3 text-slate-400">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></label>
          <button disabled={busy} className="h-11 w-full rounded-xl bg-sky-600 font-semibold text-white hover:bg-sky-700 disabled:opacity-60">{busy ? "Please wait…" : mode === "signin" ? "Sign in to CopiChat" : "Verify Trade account & create CopiChat"}</button>
        </form>
      </section>
    </main>
  );
}
