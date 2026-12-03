import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Download,
  CheckCircle2,
  Coins,
  IdCard,
  KeyRound,
  ReceiptText,
  Signal,
  TrendingUp,
  Users,
  Wallet,
  Zap,
  MessageCircle,
  Smartphone,
} from "lucide-react";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "manifest", href: "/manifest.webmanifest" }],
  }),
  component: Landing,
});

const tradeCycles = [
  { label: "Signal trade", value: "30 min", detail: "fast cycle" },
  { label: "Locked copy", value: "7 days", detail: "fixed term" },
  { label: "Locked copy", value: "30 days", detail: "fixed term" },
];

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function Landing() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installMessage, setInstallMessage] = useState("");

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function installTradeApp() {
    if (!installPrompt) {
      setInstallMessage("Open this page in Chrome or Edge and use the install icon in the address bar or browser menu.");
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallMessage(choice?.outcome === "accepted" ? "copitred Trade is installing on your device." : "Install was cancelled.");
    setInstallPrompt(null);
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center overflow-hidden rounded-lg bg-slate-950 ring-1 ring-primary/40">
            <img src="/favicon.png" alt="copitred" className="h-7 w-7 object-contain" />
          </div>
          <span className="text-lg font-bold tracking-tight">copitred.site</span>
        </div>
        <div className="flex items-center gap-3">
          <a href="#downloads" className="hidden text-sm font-medium text-muted-foreground hover:text-foreground sm:block">Downloads</a>
          <Link
            to="/auth"
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            className="inline-flex items-center gap-2 rounded-lg gradient-gold px-4 py-2 text-sm font-semibold"
          >
            Start <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main>
        <section className="border-y border-border/50 bg-card/35">
          <div className="mx-auto grid min-h-[calc(100vh-74px)] max-w-6xl content-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_420px]">
            <div className="flex flex-col justify-center">
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border/60 bg-background/70 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                <Signal className="h-3.5 w-3.5 text-primary" />
                Copy trading signals, KYC, wallet, and team income
              </div>
              <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
                Follow trading signals with a clear view of every position.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
                Choose a copy-trade term, review its signal and trading details, then decide how much
                to allocate. Results depend on market movements: trades can make a profit or a loss,
                and returns are never guaranteed.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="inline-flex items-center gap-2 rounded-xl gradient-gold px-6 py-3 text-sm font-semibold"
                >
                  Create account <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/auth"
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-6 py-3 text-sm font-semibold"
                >
                  Open dashboard
                </Link>
              </div>
            </div>

            <div className="grid content-center gap-3">
              <div className="rounded-2xl border border-border bg-background p-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs uppercase text-muted-foreground">Copy signal</div>
                    <div className="mt-1 text-2xl font-bold">MH-7194</div>
                  </div>
                  <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">
                    Active
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {tradeCycles.map((cycle) => (
                    <div
                      key={`${cycle.label}-${cycle.value}`}
                      className="rounded-xl bg-muted/45 p-3"
                    >
                      <div className="text-[11px] text-muted-foreground">{cycle.label}</div>
                      <div className="mt-1 font-bold">{cycle.value}</div>
                      <div className="text-[11px] text-muted-foreground">{cycle.detail}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 rounded-xl bg-primary/10 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Trade outcome</span>
                    <span className="font-bold">Market dependent</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-background">
                    <div className="h-full w-2/3 rounded-full bg-primary" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Metric icon={Wallet} label="Wallet" value="Deposits + withdrawals" />
                <Metric icon={ReceiptText} label="Transactions" value="Trades, bonuses, income" />
                <Metric icon={Users} label="My Team" value="Trade count + earnings" />
                <Metric icon={IdCard} label="KYC" value="Secure document review" />
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-4 px-4 py-10 sm:px-6 md:grid-cols-3">
          <Feature
            icon={TrendingUp}
            title="How copy trading works"
            body="Choose an available signal or strategy, select a trade term, and set an amount that fits your plan. The trade follows the selected signal while you track its progress in your account."
          />
          <Feature
            icon={Coins}
            title="Potential gains, with risk"
            body="A profitable trade can increase your balance after any applicable fees. Market prices can also move against a position, so you may lose some or all of the amount you allocate."
          />
          <Feature
            icon={KeyRound}
            title="Clear activity and control"
            body="Review your open and completed trades, wallet activity, and results from your dashboard. Choose carefully and only commit funds you can afford to put at risk."
          />
        </section>

        <section id="downloads" className="border-y border-border/50 bg-card/35">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Downloads</div>
              <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Your tools, ready when you are.</h2>
              <p className="mt-3 text-muted-foreground">Install copitred Trade or CopiChat as separate apps on this device.</p>
            </div>
            <div className="mt-8 grid gap-4 md:grid-cols-2">
              <article className="rounded-2xl border border-border bg-background p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="grid h-12 w-12 place-items-center rounded-xl gradient-gold"><TrendingUp className="h-6 w-6" /></div>
                  <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">Available now</span>
                </div>
                <h3 className="mt-5 text-xl font-bold">copitred Trade</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Install the trading dashboard as an app on your phone or computer.</p>
                <button onClick={installTradeApp} className="mt-5 inline-flex items-center gap-2 rounded-xl gradient-gold px-5 py-3 text-sm font-semibold">
                  <Download className="h-4 w-4" /> Install Trade
                </button>
              </article>
              <article className="rounded-2xl border border-border bg-background p-6 shadow-sm">
                <div className="flex items-start justify-between gap-4">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-sky-500/10 text-sky-600"><MessageCircle className="h-6 w-6" /></div>
                  <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">Installable app</span>
                </div>
                <h3 className="mt-5 text-xl font-bold">CopiChat</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">Open your chat workspace directly, then install CopiChat from its screen.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link to="/chat" className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white">
                    <Smartphone className="h-4 w-4" /> Open CopiChat <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            </div>
            {installMessage && <p role="status" className="mt-4 text-sm text-muted-foreground">{installMessage}</p>}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl items-center justify-between border-t border-border/40 px-4 py-6 text-xs text-muted-foreground sm:px-6">
        <div className="w-full">
          <div className="grid gap-2 border-b border-border/40 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ["about-us", "About Us"], ["how-copy-trading-works", "How Copy Trading Works"],
              ["performance-and-statistics", "Performance & Statistics"], ["fees-and-charges", "Fees & Charges"],
              ["referral-programme", "Referral Programme"], ["risk-disclosure", "Risk Disclosure"],
              ["terms-and-conditions", "Terms & Conditions"], ["privacy-and-security", "Privacy & Security"],
              ["complaints-and-support", "Complaints & Support"],
            ].map(([id, label]) => <a key={id} href={`/legal#${id}`} className="py-1 hover:text-foreground">{label}</a>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <span>Copyright {new Date().getFullYear()} copitred.site</span>
            <span className="inline-flex items-center gap-1"><Zap className="h-3 w-3" /> Copy trading system</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Metric({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <Icon className="h-5 w-5 text-primary" />
      <div className="mt-3 text-sm font-semibold">{label}</div>
      <div className="mt-1 text-xs text-muted-foreground">{value}</div>
    </div>
  );
}

function Feature({ icon: Icon, title, body }: { icon: any; title: string; body: string }) {
  return (
    <article className="rounded-2xl border border-border bg-card p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
        <span className="grid h-8 w-8 place-items-center rounded-lg gradient-gold">
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{body}</p>
      <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-success">
        <CheckCircle2 className="h-3.5 w-3.5" /> New system ready
      </div>
    </article>
  );
}
