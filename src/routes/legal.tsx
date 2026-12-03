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
          <h1 className="mt-3 text-3xl font-bold sm:text-5xl">Know what you are signing up for.</h1>
          <p className="mt-4 text-base leading-7 text-muted-foreground">Clear information about the service, its features, fees, risks, privacy practices, and support. Please review it before creating an account or making a transaction.</p>
          <p className="mt-3 text-xs text-muted-foreground">Document version {LEGAL_DOCUMENT_VERSION} - Effective 3 December 2026</p>
        </div>

        <div className="mt-9 grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
          <nav aria-label="Information and policies" className="h-fit rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-5">
            <p className="px-3 py-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">On this page</p>
            {contents.map(([id, number, title]) => <a key={id} href={`#${id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-muted"><span className="font-mono text-xs text-primary">{number}</span>{title}</a>)}
          </nav>

          <div className="space-y-5">
            <section id="about-us" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={BookOpen} title="01 - About Us" />
              <p>Copitred brings together account and wallet tools, copy-trading options, referrals, and community messaging through CopiChat. Your Copitred verification status is reflected in CopiChat with a blue verified badge, so you do not need to complete a separate verification process there.</p>
            </section>

            <section id="how-copy-trading-works" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={Users} title="02 - How Copy Trading Works" />
              <p>Review the available signal or analyst option, its duration, minimum amount, and any applicable charges. Choose an amount and confirm only when you understand the terms shown. Account eligibility and available balance are checked before activity is recorded.</p>
              <p className="mt-3"><b>How activity is handled:</b> Copitred's copy-trading feature currently records activity within the platform. It does not connect to an external broker account or place orders in external markets. Please review the details shown in Copitred before taking part.</p>
              <p className="mt-3"><b>Account checks:</b> The platform may check verification status, signal validity, minimum amounts, balance, and duration. These checks help confirm eligibility; they do not prevent losses or remove the risks of using the service.</p>
            </section>

            <section id="performance-and-statistics" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={ReceiptText} title="03 - Performance & Statistics" />
              <p>Copitred does not currently publish an independently verified live-market performance history. Information or rates shown in the app describe the option presented and are not a promise of profit or a forecast of future results.</p>
              <p className="mt-3">Review the terms and outcome details shown before confirming an activity. Only rely on performance information when its source, measurement period, and calculation method are clearly stated.</p>
            </section>

            <section id="fees-and-charges" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={ReceiptText} title="04 - Fees & Charges" />
              <ul className="list-disc space-y-2 pl-5">
                <li>Any applicable Copitred fee is shown on the transaction screen before you confirm. Check the amount you will pay and the amount you will receive.</li>
                <li>Package prices and terms are shown before purchase. Review them carefully, as availability and pricing may change.</li>
                <li>Your bank, payment service, wallet, or network may charge a separate fee. Check with that provider before authorising a payment.</li>
              </ul>
              <p className="mt-3">The confirmation screen is the best place to check the current fee and final amount for a transaction.</p>
            </section>

            <section id="referral-programme" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={Users} title="05 - Referral Programme" />
              <p>You may share your referral code with people who choose to join Copitred. Referral rewards, where available, are calculated according to the programme terms shown in your account.</p>
              <p className="mt-3">A direct referrer may receive 3% of eligible positive copy-trading profit credited to the referred user. Rewards are not guaranteed and depend on eligible activity and the programme rules. A referral does not promise that anyone will earn money. Please describe Copitred accurately and do not present referrals as employment or guaranteed income.</p>
            </section>

            <section id="risk-disclosure" className="scroll-mt-6 rounded-2xl border border-rose-300/60 bg-card p-5 sm:p-7">
              <SectionHeading icon={ShieldAlert} title="06 - Risk Disclosure" />
              <p className="font-semibold">Copy-trading activity involves risk. You may lose some or all of the amount you allocate. Only take part with money you can afford to lose.</p>
              <ul className="mt-3 list-disc space-y-2 pl-5">
                <li>Signals may be inaccurate, change, expire, or be misunderstood. Past results and displayed rates do not predict future outcomes.</li>
                <li>Copitred's copy-trading feature currently records activity within the platform and does not place orders through an external broker or in external markets.</li>
                <li>Payments, wallet balances, and withdrawals may be subject to processing times, checks, and service risks.</li>
                <li>Review the amount, duration, fees, and terms before confirming. Consider independent professional advice if you are unsure whether the service is right for you.</li>
              </ul>
              <p className="mt-3">Information on Copitred is not personalised financial advice, a recommendation to buy or sell an asset, or a promise of profit.</p>
            </section>

            <section id="terms-and-conditions" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={FileCheck2} title="07 - Terms & Conditions" />
              <p>By creating an account, you agree to these Terms and Conditions and acknowledge the Risk Disclosure and Privacy Notice. We record the versions you accept and the date of acceptance. Please do not create or use an account if you do not agree.</p>
              <h3 className="mt-5 font-semibold">Your account</h3>
              <p>Provide accurate information, keep your sign-in details secure, and use only payment methods you are authorised to use. Contact support if you believe someone has accessed your account without permission.</p>
              <h3 className="mt-5 font-semibold">Using Copitred</h3>
              <p>Use the service lawfully and follow the requirements shown in your account. Verification may be required for some features. Review the relevant amounts, durations, fees, and terms before confirming activity. Copy-trading activity currently stays within the Copitred platform and is not sent to an external broker or market.</p>
              <h3 className="mt-5 font-semibold">Changes and account access</h3>
              <p>Features and terms may change as the service develops. We may temporarily limit access when needed to protect accounts, maintain the service, or investigate suspected misuse. Where required, we will present updated terms for acceptance. Your rights under applicable law remain unaffected.</p>
              <p className="mt-4 text-xs text-muted-foreground">Terms version {LEGAL_DOCUMENT_VERSION} - Effective 3 December 2026</p>
            </section>

            <section id="privacy-and-security" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={LockKeyhole} title="08 - Privacy & Security" />
              <h3 className="font-semibold">Information we use</h3>
              <p>Depending on how you use Copitred, we may process your name, email, phone number, country, account and profile details, verification documents and status, wallet and transaction records, referral information, support messages, and CopiChat messages or attachments. Security systems may also process technical information needed to operate and protect the service.</p>
              <h3 className="mt-5 font-semibold">How information is used</h3>
              <p>We use information to provide and secure accounts, support platform features, review verification requests, process transactions, maintain account records, respond to support requests, prevent misuse, and meet applicable obligations. Service providers may help with hosting, storage, authentication, payments, and security.</p>
              <h3 className="mt-5 font-semibold">Retention and your choices</h3>
              <p>Information is kept for as long as needed to provide the service, maintain appropriate account and transaction records, resolve issues, and meet applicable obligations. We use access controls to help protect it, though no online service can guarantee absolute security. Never share your password or one-time sign-in codes.</p>
              <p className="mt-3">For a privacy request, contact support through your account. Requests are handled in line with applicable privacy requirements.</p>
              <p className="mt-4 text-xs text-muted-foreground">Privacy Notice version {LEGAL_DOCUMENT_VERSION} - Effective 3 December 2026</p>
            </section>

            <section id="cookies" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={Cookie} title="09 - Cookies & Choices" />
              <p>Copitred uses essential cookies and browser storage to support sign-in, account security, and site preferences. These are needed for the service to work.</p>
              <p className="mt-3">No analytics or advertising cookies are currently active. You can choose Essential only or Accept cookies in the cookie notice. Your preference is saved in this browser and can be changed by clearing Copitred's site data.</p>
            </section>

            <section id="complaints-and-support" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7">
              <SectionHeading icon={CircleHelp} title="10 - Complaints & Support" />
              <p>For help or to raise a concern, contact support through the Support page in your account. Include a short description and any relevant transaction or ticket reference so the team can assist you.</p>
              <p className="mt-3">For your security, do not include passwords, one-time codes, full payment-card details, or wallet recovery phrases in a support message. If you suspect payment fraud, contact your payment provider promptly.</p>
              <Link to="/auth" className="mt-4 inline-flex items-center gap-2 rounded-xl gradient-gold px-4 py-2.5 text-sm font-semibold">Sign in to contact support <ArrowUpRight className="h-4 w-4" /></Link>
            </section>
          </div>
        </div>
      </div>

      <footer className="border-t border-border/70 px-4 py-6 text-center text-xs text-muted-foreground">Copitred - Information and policies - {LEGAL_DOCUMENT_VERSION}</footer>
    </main>
  );
}

function SectionHeading({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return <div className="mb-4 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span><h2 className="text-xl font-bold">{title}</h2></div>;
}
