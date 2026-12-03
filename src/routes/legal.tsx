import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpRight, BookOpen, CircleHelp, Cookie, FileCheck2, LockKeyhole, ReceiptText, ShieldAlert, Users, type LucideIcon } from "lucide-react";
import { LEGAL_DOCUMENT_VERSION } from "@/lib/legal-versions";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      { title: "About, disclosures & policies | Copitred" },
      { name: "description", content: "About Copitred, how the platform works, fees, risks, privacy, and customer support." },
    ],
  }),
  component: LegalInformation,
});

const contents = [
  ["about-us", "01", "About Us"],
  ["how-copy-trading-works", "02", "How Copy Trading Works"],
  ["performance-and-statistics", "03", "Performance & Statistics"],
  ["fees-and-charges", "04", "Fees & Charges"],
  ["referral-programme", "05", "Referral Programme"],
  ["risk-disclosure", "06", "Risk Disclosure"],
  ["terms-and-conditions", "07", "Terms & Conditions"],
  ["privacy-and-security", "08", "Privacy & Security"],
  ["cookies", "09", "Cookies & Choices"],
  ["complaints-and-support", "10", "Complaints & Support"],
] as const;

function LegalInformation() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border/70 bg-card/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary"><ArrowLeft className="h-4 w-4" /> copitred.site</Link>
          <Link to="/auth" search={{ mode: "signup" }} className="rounded-lg gradient-gold px-4 py-2 text-sm font-semibold">Create account</Link>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
        <div className="max-w-3xl">
          <div className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Copitred information</div>
          <h1 className="mt-3 text-3xl font-bold sm:text-5xl">Know what you’re signing up for.</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">Product details, charges, referral terms, risks, privacy, and customer support in one place. Read these disclosures before creating an account or moving funds.</p>
          <p className="mt-3 text-xs text-muted-foreground">Document version {LEGAL_DOCUMENT_VERSION} · Effective 3 December 2026</p>
        </div>

        <div className="mt-9 grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
          <nav aria-label="Information and policies" className="h-fit rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-5">
            <p className="px-3 py-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">On this page</p>
            {contents.map(([id, number, title]) => <a key={id} href={`#${id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-muted"><span className="font-mono text-xs text-primary">{number}</span>{title}</a>)}
          </nav>

          <div className="space-y-5">
            <section id="about-us" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={BookOpen} title="01 · About Us" />
              <p>Copitred is a web platform with an account dashboard, wallet and transaction history, copy-trade signal and analyst options, KYC review, referrals, and CopiChat messaging. CopiChat verification comes from the linked Copitred Trade account: after KYC is approved in Copitred, the blue verified badge appears beside the user’s name in CopiChat. CopiChat does not run a separate KYC process or ask for documents again.</p>
            </section>

            <section id="how-copy-trading-works" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={Users} title="02 · How Copy Trading Works" />
              <p>In the current app, a user completes account setup and KYC review, chooses a signal code or analyst option, selects a supported term (30 minutes, 7 days, or 30 days), reviews any minimum amount shown, and submits an amount. The app checks the account balance and records the resulting activity in the Copitred wallet and trade ledger.</p>
              <p className="mt-3"><b>Execution and account linking:</b> the current copy-trade feature does not connect an outside trading account or send orders to outside markets. It records and settles activity inside Copitred’s own ledger according to configured signal and settlement rules.</p>
              <p className="mt-3"><b>Risk controls:</b> the software checks KYC status, signal validity, minimums, available wallet balance, and trade expiry. These checks are not market-price protections. The current implementation does not submit market orders or provide an externally executed stop-loss.</p>
            </section>

            <section id="performance-and-statistics" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={ReceiptText} title="03 · Performance & Statistics" />
              <p>Copitred does not currently publish independently audited live-market trading results or verified drawdowns. In-app trade outcomes are generated by the platform’s configured ledger and settlement rules; they are not evidence of orders executed in live markets.</p>
              <p className="mt-3">The current code has a default configured copy-trade profit rate of 15% for a winning ledger entry. This is an app setting, not a market-derived performance statistic, not a promised return, and not a guarantee that a balance can be withdrawn. Do not use it as evidence of expected future results.</p>
              <p className="mt-3">When independently verifiable performance data exists, this page should state its source, measurement period, calculation method, fees, open positions, and drawdowns. No such verified dataset is currently published here.</p>
            </section>

            <section id="fees-and-charges" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={ReceiptText} title="04 · Fees & Charges" />
              <ul className="list-disc space-y-2 pl-5">
                <li>The current platform defaults are 0% deposit fee and 2% withdrawal fee. Administrators can change these settings; the applicable amount and net payout should be checked on the transaction screen before confirming.</li>
                <li>Paid packages show their price and terms before purchase. Review the package details shown in the app; package prices and availability can change.</li>
                <li>The current copy-trade flow does not show a separate fee for opening a trade. A configured trade-profit rate is part of the internal ledger calculation and is not a market-derived return.</li>
                <li>A payment provider, bank, wallet, or blockchain network may charge its own fee. Check its quote before authorising a transfer.</li>
              </ul>
              <p className="mt-3">The currently implemented platform charges include withdrawal fees and paid package purchases. The configured rates and package prices are shown in the app before the relevant transaction.</p>
            </section>

            <section id="referral-programme" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={Users} title="05 · Referral Programme" />
              <p>Accounts receive a referral code. The current signup flow may require a code after the platform has existing profiles. A code records a direct referral relationship; it does not make the referred person an employee, agent, or investment adviser.</p>
              <p className="mt-3">Under the current settlement code, a direct referrer receives 3% of positive copy-trade profit credited to the referred user, when such profit is recorded by the internal ledger. This is not a guaranteed payment, does not apply to losses, and does not promise that a referred user will earn money. The app does not currently calculate a second-level referral commission.</p>
              <p className="mt-3">Referral credit is recorded in the referrer’s Copitred wallet. Any applicable withdrawal fees and payout checks still apply. Do not spam, mislead people about returns, or present a referral as a job or guaranteed income.</p>
            </section>

            <section id="risk-disclosure" className="scroll-mt-6 rounded-2xl border border-rose-300/60 bg-card p-5 sm:p-7">
              <SectionHeading icon={ShieldAlert} title="06 · Risk Disclosure" />
              <p className="font-semibold">Copy trading and financial products involve substantial risk. You may lose some or all of the amount you allocate, and you should not use money you cannot afford to lose.</p>
              <ul className="mt-3 list-disc space-y-2 pl-5">
                <li>Signals can be wrong, expire, or be misunderstood. A previous win or displayed rate does not predict a future result.</li>
                <li>The current Copitred copy-trade implementation is an internal ledger system, not verified market execution. A recorded result must not be taken as proof of a live trade or of available cash.</li>
                <li>Wallet balances, referral credits, pending deposits, and pending withdrawals may be subject to platform checks and do not remove counterparty, technology, payment, custody, liquidity, or operational risks.</li>
                <li>Only act after reading the terms, minimums, fees, and current status shown in your account. Consider obtaining independent financial and legal advice.</li>
              </ul>
              <p className="mt-3">Nothing on this site is personalised financial advice, a recommendation to buy or sell an asset, or a promise of profit.</p>
            </section>

            <section id="terms-and-conditions" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={FileCheck2} title="07 · Terms & Conditions" />
              <p>By creating an account, you must actively accept these Terms and Conditions and acknowledge the Risk Disclosure and Privacy Notice. The system records the accepted document versions and timestamp. If you do not agree, do not create or use an account.</p>
              <h3 className="mt-5 font-semibold">Account responsibilities</h3>
              <p>Provide accurate registration information, keep login details private, use only accounts and payment methods you are authorised to use, and tell support if you suspect unauthorised access. You are responsible for activity performed through your account, subject to applicable law.</p>
              <h3 className="mt-5 font-semibold">Platform and financial activity</h3>
              <p>Use the service only for lawful purposes. KYC approval may be required for deposits, withdrawals, and copy-trade functions. Signal validity, internal ledger calculations, minimum amounts, package availability, and withdrawal checks are controlled by the current software and settings. The copy-trade feature does not provide external market execution.</p>
              <h3 className="mt-5 font-semibold">Changes, suspension, and termination</h3>
              <p>Copitred may update features, pause transactions, or restrict access for security, maintenance, compliance, or suspected abuse. Material changes to these terms should be shown with a new version and require renewed acceptance where appropriate. Nothing in these terms removes rights that cannot legally be waived.</p>
              <p className="mt-4 text-xs text-muted-foreground">Terms version {LEGAL_DOCUMENT_VERSION} · Effective 3 December 2026</p>
            </section>

            <section id="privacy-and-security" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={LockKeyhole} title="08 · Privacy & Security" />
              <h3 className="font-semibold">Information used</h3>
              <p>Depending on the features you use, Copitred processes your name, email, phone number, country, authentication data, profile details, KYC documents and review status, wallet and transaction records, referral relationships, support conversations, and CopiChat messages and attachments. Hosting and security systems may also process technical request and device data.</p>
              <h3 className="mt-5 font-semibold">Why it is used and who helps provide the service</h3>
              <p>Information is used to create and secure accounts, provide the app and chat, review KYC, process and reconcile payments, maintain wallet and referral records, answer support requests, prevent abuse, and meet legal obligations. The service uses Supabase for authentication, database and file storage, Vercel for hosting, and payment providers when you choose a payment method.</p>
              <h3 className="mt-5 font-semibold">Retention, security, and your rights</h3>
              <p>Records are kept while needed to provide the service, maintain financial and security records, resolve disputes, and meet applicable legal obligations. Access is controlled through account and role-based permissions; no online system can guarantee absolute security. Do not send passwords or one-time codes to support.</p>
              <p className="mt-3">You may submit privacy requests relating to your account through the in-app support page. Requests are handled under applicable privacy laws.</p>
              <p className="mt-4 text-xs text-muted-foreground">Privacy Notice version {LEGAL_DOCUMENT_VERSION} · Effective 3 December 2026</p>
            </section>

            <section id="cookies" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={Cookie} title="09 · Cookies & Choices" />
              <p>Copitred uses essential browser storage and cookies to keep sign-in sessions working, protect account access, and remember interface preferences. These are needed for the service to function.</p>
              <p className="mt-3">No analytics or advertising cookies are currently active. The cookie notice lets you save your preference for essential cookies or accept all cookies. Your choice is stored in this browser and can be changed by clearing its site data.</p>
              <p className="mt-3 text-xs text-muted-foreground">Cookie preference is saved on this device and does not change your account or its required policy acknowledgements.</p>
            </section>

            <section id="complaints-and-support" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={CircleHelp} title="10 · Complaints & Support" />
              <p>Signed-in users can open <b>My Account → Support</b> to send a private support message. Include the account email, a clear description, relevant transaction or ticket references, and what outcome you are requesting. Never include passwords, full card details, seed phrases, or one-time codes.</p>
              <p className="mt-3">Include the account email, a clear description, relevant transaction or ticket references, and the outcome you are requesting. Do not include passwords, full payment details, seed phrases, or one-time codes. In-app support is not a substitute for urgent fraud reporting to your payment provider or relevant authorities.</p>
              <Link to="/auth" className="mt-4 inline-flex items-center gap-2 rounded-xl gradient-gold px-4 py-2.5 text-sm font-semibold">Sign in to contact support <ArrowUpRight className="h-4 w-4" /></Link>
            </section>
          </div>
        </div>
      </div>

      <footer className="border-t border-border/70 px-4 py-6 text-center text-xs text-muted-foreground">Copitred · Public information and policy documents · {LEGAL_DOCUMENT_VERSION}</footer>
    </main>
  );
}

function SectionHeading({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return <div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span><h2 className="text-xl font-bold">{title}</h2></div>;
}
