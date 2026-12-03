import { createFileRoute, Link, useNavigate, redirect } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { toast } from "sonner";
import { getCountries, getCountryCallingCode, type CountryCode } from "libphonenumber-js";
import { supabase } from "@/integrations/supabase/client";
import {
  createAccountWithoutConfirmation,
  getDetailedAuthErrorMessage,
  getFriendlyAuthMessage,
  logAuthFailure,
} from "@/lib/auth.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Coins, Loader2, Eye, EyeOff } from "lucide-react";

const searchSchema = z
  .object({
    mode: z.enum(["signin", "signup"]).optional(),
    ref: z.string().optional(),
  })
  .optional();

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  component: AuthPage,
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/home" });
  },
});

function AuthPage() {
  const search = Route.useSearch();
  const initialMode = search?.mode ?? "signin";
  const ref = search?.ref ?? "";
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState<CountryCode>("KE");
  const [refCode, setRefCode] = useState(ref ?? "");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acknowledgedRiskDisclosure, setAcknowledgedRiskDisclosure] = useState(false);
  const [acknowledgedPrivacyNotice, setAcknowledgedPrivacyNotice] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refRequired, setRefRequired] = useState(false);
  const createAccountFn = useServerFn(createAccountWithoutConfirmation);

  useEffect(() => {
    if (ref) setRefCode(ref);
  }, [ref]);

  useEffect(() => {
    let active = true;
    const checkReferralRequirement = async () => {
      try {
        const { count, error } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true });
        if (!active) return;
        if (!error) {
          setRefRequired((count ?? 0) > 0);
          return;
        }
      } catch {
        // Fall back to optional referral codes if the check cannot be performed.
      }
      if (active) setRefRequired(false);
    };

    void checkReferralRequirement();
    return () => {
      active = false;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && refRequired && !refCode.trim()) {
      toast.error("A referral code is required to sign up.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        if (password !== confirmPassword) {
          toast.error("Passwords do not match.");
          setLoading(false);
          return;
        }

        const result = await createAccountFn({
          data: {
            email,
            password,
            fullName,
            phone,
            country,
            refCode: refCode.trim(),
            acceptedTerms,
            acknowledgedRiskDisclosure,
            acknowledgedPrivacyNotice,
          },
        });

        if (result?.ok) {
          const { error: signInError } = await supabase.auth.signInWithPassword({
            email,
            password,
          });
          if (signInError) throw signInError;
          toast.success("Account created successfully.");
          navigate({ to: "/home" });
          return;
        }

        throw new Error("Account creation failed.");
      }

      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast.success("Welcome back!");
      navigate({ to: "/home" });
    } catch (err) {
      const detailMessage = getDetailedAuthErrorMessage(err);
      const friendlyMessage = getFriendlyAuthMessage(err);
      const messageToShow = import.meta.env.DEV && detailMessage ? detailMessage : friendlyMessage;

      logAuthFailure("client.authSubmit", err, {
        mode,
        email: email.trim().toLowerCase(),
      });
      console.error("Authentication failed", detailMessage || friendlyMessage);
      toast.error(messageToShow);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="grid min-h-screen place-items-center bg-cover bg-center bg-fixed px-4"
      style={{
        backgroundImage:
          "linear-gradient(135deg, rgba(0,0,0,.78), rgba(12,12,12,.88)), url('/images/finance-architecture-landscape.jpg')",
      }}
    >
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl gradient-gold">
            <Coins className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold">copitred</span>
        </Link>
        <div className="glass-card rounded-2xl p-6">
          <div className="mb-6 flex rounded-lg bg-muted/40 p-1">
            <button
              onClick={() => setMode("signin")}
              className={`flex-1 rounded-md py-2 text-sm font-medium transition ${mode === "signin" ? "bg-card text-foreground" : "text-muted-foreground"}`}
            >
              Sign in
            </button>
            <button
              onClick={() => setMode("signup")}
              className={`flex-1 rounded-md py-2 text-sm font-medium transition ${mode === "signup" ? "bg-card text-foreground" : "text-muted-foreground"}`}
            >
              Sign up
            </button>
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <>
                <div>
                  <Label htmlFor="name">Full name</Label>
                  <Input
                    id="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    maxLength={80}
                  />
                </div>
                <div>
                  <Label htmlFor="country">Country</Label>
                  <select
                    id="country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value as CountryCode)}
                    required
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {getCountries()
                      .map((code) => ({
                        code,
                        name: new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code,
                      }))
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map(({ code, name }) => (
                        <option key={code} value={code}>
                          {name} (+{getCountryCallingCode(code)})
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    type="tel"
                    autoComplete="tel-national"
                    placeholder={`Phone number (${getCountryCallingCode(country)})`}
                    required
                    maxLength={20}
                  />
                </div>
              </>
            )}
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={255}
              />
            </div>
            <div>
              <Label htmlFor="pw">Password</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="pw"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  maxLength={72}
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-muted-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {mode === "signup" && (
              <>
                <div>
                  <Label htmlFor="pw2">Confirm password</Label>
                  <Input
                    id="pw2"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    maxLength={72}
                  />
                </div>
                <div>
                  <Label htmlFor="ref">
                    Referral code {refRequired ? "(required)" : "(optional)"}
                  </Label>
                  <Input
                    id="ref"
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value)}
                    maxLength={20}
                    placeholder="ABCD1234"
                    required={refRequired}
                  />
                </div>
                <fieldset className="space-y-3 rounded-xl border border-border bg-background/70 p-3 text-sm">
                  <legend className="px-1 text-sm font-semibold">Required acknowledgements</legend>
                  <label className="flex items-start gap-2.5 leading-5">
                    <input type="checkbox" required checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
                    <span>I have read and agree to the <a href="/legal#terms-and-conditions" target="_blank" rel="noreferrer" className="font-semibold text-primary underline">Terms and Conditions</a>.</span>
                  </label>
                  <label className="flex items-start gap-2.5 leading-5">
                    <input type="checkbox" required checked={acknowledgedRiskDisclosure} onChange={(e) => setAcknowledgedRiskDisclosure(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
                    <span>I have read the <a href="/legal#risk-disclosure" target="_blank" rel="noreferrer" className="font-semibold text-primary underline">Risk Disclosure</a> and understand that I may lose money.</span>
                  </label>
                  <label className="flex items-start gap-2.5 leading-5">
                    <input type="checkbox" required checked={acknowledgedPrivacyNotice} onChange={(e) => setAcknowledgedPrivacyNotice(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-primary" />
                    <span>I have read the <a href="/legal#privacy-and-security" target="_blank" rel="noreferrer" className="font-semibold text-primary underline">Privacy Notice</a>.</span>
                  </label>
                  <p className="text-xs text-muted-foreground">Required acknowledgements are recorded with the document versions and date accepted.</p>
                </fieldset>
              </>
            )}
            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-black text-white hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-800 disabled:opacity-100"
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {mode === "signup" ? "Create account" : "Sign in"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

