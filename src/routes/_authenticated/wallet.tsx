import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { getWalletData, getMyProfile, linkCryptoWithdrawalAddress, requestWithdrawal, WITHDRAWAL_FEE_RATE, getCryptoDepositSettings, submitCryptoDeposit } from "@/lib/app.functions";
import { ClientShell } from "@/components/layout/client-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/wallet")({ component: WalletPage });
const fmt = (n: any) => `$${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function WalletPage() {
  const fn = useServerFn(getWalletData);
  const profileFn = useServerFn(getMyProfile);
  const linkAddressFn = useServerFn(linkCryptoWithdrawalAddress);
  const wd = useServerFn(requestWithdrawal);
  const cryptoSettingsFn = useServerFn(getCryptoDepositSettings);
  const cryptoDepositFn = useServerFn(submitCryptoDeposit);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["wallet"], queryFn: () => fn() });
  const { data: profileData } = useQuery({ queryKey: ["profile"], queryFn: () => profileFn() });
  const { data: cryptoSettings } = useQuery({ queryKey: ["crypto-deposit-settings"], queryFn: () => cryptoSettingsFn() });
  const [wdAmt, setWdAmt] = useState("");
  const [newWithdrawalAddress, setNewWithdrawalAddress] = useState("");
  const [cryptoAmt, setCryptoAmt] = useState("");
  const [cryptoValue, setCryptoValue] = useState("");
  const [cryptoHash, setCryptoHash] = useState("");
  const [pendingActivity, setPendingActivity] = useState<any[]>([]);
  const minDeposit = Number(data?.settings?.min_deposit ?? 10);
  const minWithdrawal = Number(data?.settings?.min_withdrawal ?? 1);
  const feeRate = Number(data?.settings?.withdrawal_fee_rate ?? WITHDRAWAL_FEE_RATE);
  const linkedAddress = profileData?.profile?.crypto_withdrawal_address ?? "";
  const linkAddress = useMutation({
    mutationFn: () => linkAddressFn({ data: { address: newWithdrawalAddress } }),
    onSuccess: () => {
      toast.success("Withdrawal address linked");
      setNewWithdrawalAddress("");
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["profile-shell"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Could not link address"),
  });
  const cryptoDeposit = useMutation({
    mutationFn: () => cryptoDepositFn({ data: { amount: Number(cryptoValue), crypto_amount: Number(cryptoAmt), tx_hash: cryptoHash } }),
    onSuccess: () => { toast.success("Crypto deposit submitted for review"); setCryptoAmt(""); setCryptoValue(""); setCryptoHash(""); qc.invalidateQueries({ queryKey: ["wallet"] }); },
    onError: (e: any) => toast.error(e.message ?? "Could not submit crypto deposit"),
  });
  const withdraw = useMutation({
    mutationFn: () => wd({ data: { amount: Number(wdAmt) } }),
    onSuccess: (r: any) => {
      const amount = Number(wdAmt); const fee = Math.round(amount * feeRate * 100) / 100;
      setPendingActivity((prev) => [{ id: r?.withdrawal_id ?? `withdrawal:${Date.now()}`, kind: "withdrawal", title: "Crypto withdrawal pending", amount: -amount, status: "pending", created_at: new Date().toISOString(), meta: { pending: true, fee, address: linkedAddress } }, ...prev]);
      toast.success("Crypto withdrawal request submitted for review"); setWdAmt("");
      void qc.invalidateQueries({ queryKey: ["wallet"] }).then(() => setPendingActivity([]));
  },
    onError: (e: any) => toast.error(e.message ?? "Could not submit withdrawal"),
  });
  const copyAddress = async () => { const address = cryptoSettings?.wallet_address; if (!address) return; try { await navigator.clipboard.writeText(address); toast.success("Address copied"); } catch { toast.error("Could not copy address"); } };
  const activityItems = useMemo(() => {
    const merged = [...(data?.activity ?? []), ...pendingActivity]; const seen = new Set<string>();
    return merged.filter((item: any) => { const id = String(item?.id ?? ""); if (!id || seen.has(id)) return false; seen.add(id); return true; }).sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [data?.activity, pendingActivity]);

  return <ClientShell title="Wallet">
    <div className="glass-card rounded-2xl p-6 md:p-8">
      <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Available balance · USD</div>
      <div className="mt-2 text-4xl font-semibold tracking-tight md:text-5xl">{fmt(data?.wallet?.balance)}</div>
      <div className="mt-6 grid grid-cols-3 gap-4 text-xs text-muted-foreground">
        <div>Deposited<br/><span className="mt-1 inline-block text-base text-foreground">{fmt(data?.wallet?.total_deposited)}</span></div>
        <div>Earned<br/><span className="mt-1 inline-block text-base text-foreground">{fmt(data?.wallet?.total_earned)}</span></div>
        <div>Withdrawn<br/><span className="mt-1 inline-block text-base text-foreground">{fmt(data?.wallet?.total_withdrawn)}</span></div>
      </div>
    </div>
    <section className="glass-card mt-4 rounded-2xl p-5 md:p-6">
      <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Withdrawal address</div>
      {linkedAddress ? (
        <>
          <div className="mt-3 break-all rounded-lg border border-border bg-muted/30 p-3 font-mono text-sm">{linkedAddress}</div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">For your security, only an administrator can unlink this address. <Link to="/my/support" className="font-semibold text-foreground underline underline-offset-4">Contact support</Link> to request a change.</p>
        </>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <div><Label htmlFor="withdraw-address">Link a wallet address</Label><Input id="withdraw-address" value={newWithdrawalAddress} onChange={(e) => setNewWithdrawalAddress(e.target.value)} placeholder="Paste your crypto address" autoComplete="off" /></div>
          <Button type="button" onClick={() => linkAddress.mutate()} disabled={linkAddress.isPending || newWithdrawalAddress.trim().length < 12} className="bg-black text-white hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-800 disabled:opacity-100">{linkAddress.isPending ? "Linking…" : "Link address"}</Button>
          <p className="text-xs leading-5 text-muted-foreground sm:col-span-2">Double-check the address and network. It cannot be changed here after linking.</p>
        </div>
      )}
    </section>
    <Tabs defaultValue="deposit" className="mt-6">
      <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="deposit">Deposit crypto</TabsTrigger><TabsTrigger value="withdraw">Withdraw crypto</TabsTrigger></TabsList>
      <TabsContent value="deposit" className="glass-card mt-4 rounded-2xl p-5 md:p-7"><div className="mx-auto max-w-3xl space-y-4">
        <div className="rounded-xl border border-border bg-muted/30 p-4"><div className="text-xs uppercase tracking-widest text-muted-foreground">Send only this asset and network</div><div className="mt-2 font-semibold">{cryptoSettings?.currency ?? "USDT"} · {cryptoSettings?.network ?? "TRC20"}</div><div className="mt-2 flex items-start gap-3"><div className="min-w-0 flex-1 break-all font-mono text-sm">{cryptoSettings?.wallet_address || "Treasury address not configured"}</div>{cryptoSettings?.wallet_address && <Button type="button" size="sm" variant="outline" onClick={copyAddress}><Copy className="mr-2 h-3 w-3"/>Copy</Button>}</div></div>
        <div className="grid gap-4 md:grid-cols-2"><div><Label>Crypto amount sent</Label><Input type="number" min="0" step="any" value={cryptoAmt} onChange={(e) => setCryptoAmt(e.target.value)} /></div><div><Label>Wallet credit value (USD)</Label><Input type="number" min={minDeposit} value={cryptoValue} onChange={(e) => setCryptoValue(e.target.value)} /></div></div>
        <div><Label>Blockchain transaction hash</Label><Input value={cryptoHash} onChange={(e) => setCryptoHash(e.target.value)} placeholder="Paste transaction hash" /></div>
        <Button onClick={() => cryptoDeposit.mutate()} disabled={cryptoDeposit.isPending || !cryptoSettings?.wallet_address || !cryptoAmt || !cryptoValue || !cryptoHash} className="w-full bg-black text-white hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-800 disabled:opacity-100">{cryptoDeposit.isPending ? "Submitting…" : "Submit deposit for review"}</Button>
        <p className="text-xs text-muted-foreground">Minimum deposit {fmt(minDeposit)}. Treasury confirms the USD credit after verifying the transfer.</p>
      </div></TabsContent>
      <TabsContent value="withdraw" className="glass-card mt-4 rounded-2xl p-5 md:p-7"><div className="mx-auto max-w-3xl space-y-4">
        <div className="grid gap-4 md:grid-cols-2"><div><Label>Amount (USD)</Label><Input type="number" min={minWithdrawal} value={wdAmt} onChange={(e) => setWdAmt(e.target.value)} /></div><div><Label>Receive as</Label><Input readOnly value={`${cryptoSettings?.currency ?? "USDT"} · ${cryptoSettings?.network ?? "TRC20"}`} /></div></div>
        <div><Label>Linked destination</Label><div className="mt-1 break-all rounded-md border border-input bg-muted/40 px-3 py-2 font-mono text-xs">{linkedAddress || "Link a withdrawal address above"}</div></div>
        {Number(wdAmt) > 0 && <div className="rounded-lg bg-muted/40 px-3 py-3 text-sm"><div className="flex justify-between"><span className="text-muted-foreground">Requested</span><span>{fmt(Number(wdAmt))}</span></div><div className="mt-2 flex justify-between border-t border-border pt-2 font-medium"><span>Estimated payout</span><span>{fmt(Math.round(Number(wdAmt) * (1 - feeRate) * 100) / 100)}</span></div></div>}
        <Button onClick={() => withdraw.mutate()} disabled={withdraw.isPending || !wdAmt || !linkedAddress || !data?.canWithdraw} className="w-full bg-black text-white hover:bg-zinc-800 disabled:bg-zinc-300 disabled:text-zinc-800 disabled:opacity-100">{withdraw.isPending ? "Submitting…" : "Request crypto withdrawal"}</Button>
        <p className="text-xs text-muted-foreground">Minimum withdrawal {fmt(minWithdrawal)}. Requests are reviewed and paid by treasury to your linked address.</p>
      </div></TabsContent>
    </Tabs>
    <section className="mt-8"><h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Transactions</h2><div className="space-y-2">
      {activityItems.length === 0 && <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No transactions yet.</div>}
      {activityItems.map((t: any) => <div key={t.id} className="flex items-center justify-between rounded-xl border border-border/70 bg-card px-4 py-3 text-sm"><div><div className="font-medium">{t.title}</div><div className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString()} · {t.status}</div></div><div className="font-medium">{Number(t.amount) >= 0 ? "+" : "−"}{fmt(Math.abs(Number(t.amount)))}</div></div>)}
    </div></section>
  </ClientShell>;
}
