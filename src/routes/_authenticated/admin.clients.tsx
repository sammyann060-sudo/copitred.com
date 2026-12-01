import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListClients, adminPromote, adminAdjustWallet, adminResetClientPassword, adminGetAccess, adminUnlinkCryptoWithdrawalAddress, adminEnsureCopiChatAgent } from "@/lib/admin.functions";
import { AdminShell } from "@/components/layout/admin-shell";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { ChevronDown, ChevronRight, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { requireAdminRoute } from "@/lib/admin-route";

export const Route = createFileRoute("/_authenticated/admin/clients")({
  beforeLoad: requireAdminRoute,
  component: AdminClients,
});

const fmt = (n: any) => `$${Number(n ?? 0).toLocaleString()}`;

function AdminClients() {
  const listFn = useServerFn(adminListClients);
  const ensureAgentFn = useServerFn(adminEnsureCopiChatAgent);
  const promoteFn = useServerFn(adminPromote);
  const resetPasswordFn = useServerFn(adminResetClientPassword);
  const unlinkAddressFn = useServerFn(adminUnlinkCryptoWithdrawalAddress);
  const accessFn = useServerFn(adminGetAccess);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["admin-clients"], queryFn: () => listFn() });
  const { data: chatAgent, isLoading: agentLoading, error: agentError } = useQuery({
    queryKey: ["admin-copichat-agent"],
    queryFn: () => ensureAgentFn(),
    retry: false,
  });
  const { data: access } = useQuery({ queryKey: ["admin-access"], queryFn: () => accessFn() });
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [accountView, setAccountView] = useState<Record<string, "copitred" | "copichat">>({});

  const adjustFn = useServerFn(adminAdjustWallet);
  const [adjInput, setAdjInput] = useState<Record<string, string>>({});

  const toggleAdmin = useMutation({
    mutationFn: async (args: { user_id: string; role: "admin" | "super_admin"; grant: boolean }) =>
      promoteFn({ data: args }),
    onSuccess: () => {
      toast.success("Updated");
      qc.invalidateQueries({ queryKey: ["admin-clients"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const adjust = useMutation({
    mutationFn: async (args: { user_id: string; amount: number }) => adjustFn({ data: args }),
    onSuccess: () => {
      toast.success("Balance adjusted");
      qc.invalidateQueries({ queryKey: ["admin-clients"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const resetPassword = useMutation({
    mutationFn: async (user_id: string) => resetPasswordFn({ data: { user_id } }),
    onSuccess: (result: any) => {
      toast.success(`Password reset to phone number: ${result.password}`);
    },
    onError: (e: any) => toast.error(e.message ?? "Could not reset password"),
  });

  const unlinkAddress = useMutation({
    mutationFn: (user_id: string) => unlinkAddressFn({ data: { user_id } }),
    onSuccess: () => {
      toast.success("Withdrawal address unlinked. The client can now link a replacement.");
      qc.invalidateQueries({ queryKey: ["admin-clients"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Could not unlink withdrawal address"),
  });

  return (
    <AdminShell title="Clients">
      <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-sky-200 bg-sky-50 p-4">
        <img src={chatAgent?.profile?.avatar_path ?? "/chat/copichat-agent.svg"} alt="CopiChat Assistant" className="h-12 w-12 rounded-full" />
        <div className="min-w-0 flex-1">
          <div className="font-semibold">CopiChat Assistant <span className="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-sky-800">Automation bot</span></div>
          {agentLoading ? <div className="mt-1 text-xs text-muted-foreground">Preparing the bot profile…</div> : agentError ? <div className="mt-1 text-xs text-destructive">Could not prepare bot profile: {(agentError as Error).message}</div> : <div className="mt-1 text-xs text-muted-foreground">CopiChat number: <span className="font-mono font-semibold text-foreground">{chatAgent?.profile?.chat_number}</span> · This is an automation account, not a funded client.</div>}
        </div>
        {chatAgent?.profile?.chat_number && <p className="w-full text-xs text-slate-600 sm:w-auto">In a group, choose <strong>Add member</strong> and search <strong>CopiChat Assistant</strong> or this number.</p>}
      </div>
      <div className="glass-card overflow-hidden rounded-2xl">
        <div className="grid grid-cols-[1fr_1fr_120px_120px_60px] gap-2 border-b border-border/60 px-4 py-3 text-xs font-semibold uppercase text-muted-foreground">
          <div>Name</div>
          <div>Email</div>
          <div>Balance</div>
          <div>Joined</div>
          <div></div>
        </div>
        {isLoading && <div className="p-8 text-center text-sm text-muted-foreground">Loadingâ€¦</div>}
        {(data ?? []).map((c: any) => {
          const isOpen = !!open[c.id];
          return (
            <div key={c.id} className="border-b border-border/40 text-sm last:border-0">
              <button
                onClick={() => setOpen((o) => ({ ...o, [c.id]: !o[c.id] }))}
                className="grid w-full grid-cols-[1fr_1fr_120px_120px_60px] items-center gap-2 px-4 py-3 text-left hover:bg-muted/40"
              >
                <div className="font-medium">{c.full_name || "â€”"}</div>
                <div className="truncate text-muted-foreground">{c.email}</div>
                <div>{fmt(c.wallet?.balance)}</div>
                <div className="text-xs text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString()}
                </div>
                <div>
                  {isOpen ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </div>
              </button>
              {isOpen && (
                <div className="bg-muted/20 px-4 py-4">
                  {c.copichat_account && <div className="mb-4 flex gap-2 border-b border-border/60 pb-3">
                    <button onClick={() => setAccountView((views) => ({ ...views, [c.id]: "copitred" }))} className={`rounded-lg px-3 py-2 text-xs font-semibold ${accountView[c.id] !== "copichat" ? "bg-black text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}>CopiTrade account</button>
                    <button onClick={() => setAccountView((views) => ({ ...views, [c.id]: "copichat" }))} className={`rounded-lg px-3 py-2 text-xs font-semibold ${accountView[c.id] === "copichat" ? "bg-sky-600 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}>CopiChat account</button>
                  </div>}
                  {c.copichat_account && accountView[c.id] === "copichat" ? (
                    <div className="rounded-xl border border-border/60 bg-card p-4">
                      <h3 className="mb-4 text-sm font-semibold">Linked CopiChat account</h3>
                      <div className="grid gap-4 md:grid-cols-3">
                        <Info label="CopiChat login email" value={c.copichat_account.auth_profile?.email ?? "Unavailable"} />
                        <Info label="Nickname" value={c.copichat_account.profile?.nickname ?? "Profile not set up"} />
                        <Info label="CopiChat number" value={c.copichat_account.profile?.chat_number ?? "—"} />
                        <Info label="Linked to Trade email" value={c.copichat_account.trade_email} />
                        <Info label="CopiChat account created" value={c.copichat_account.activated_at ? new Date(c.copichat_account.activated_at).toLocaleString() : "—"} />
                        <Info label="CopiChat profile photo" value={c.copichat_account.profile?.avatar_path ? "Set" : "Not set"} />
                      </div>
                      <p className="mt-4 text-xs text-muted-foreground">This CopiChat login belongs to this CopiTrade client and is not counted as another client.</p>
                    </div>
                  ) : <>
                  <div className="grid gap-4 md:grid-cols-3">
                    <Info label="Phone" value={c.phone ?? "â€”"} />
                    <Info label="Country" value={c.country_name ? `${c.country_name}${c.country_code ? ` (${c.country_code})` : ""}` : "—"} />
                    <Info label="Referral code" value={c.referral_code} />
                    {access?.role === "super_admin" && <Info label="Access role" value={c.role ?? "client"} />}
                    <Info label="Total deposited" value={fmt(c.wallet?.total_deposited)} />
                    <Info label="Total earned" value={fmt(c.wallet?.total_earned)} />
                    <Info label="Total withdrawn" value={fmt(c.wallet?.total_withdrawn)} />
                    <div className="md:col-span-3">
                      <div className="text-[10px] uppercase text-muted-foreground">Crypto withdrawal address</div>
                      {c.crypto_withdrawal_address ? (
                        <div className="mt-1 flex flex-wrap items-center gap-3">
                          <span className="break-all font-mono text-xs">{c.crypto_withdrawal_address}</span>
                          {access?.role && (
                            <button
                              type="button"
                              onClick={() => {
                                if (confirm(`Unlink the withdrawal address for ${c.full_name || c.email}?`)) unlinkAddress.mutate(c.id);
                              }}
                              disabled={unlinkAddress.isPending}
                              className="rounded-md bg-black px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-70"
                            >
                              Unlink address
                            </button>
                          )}
                        </div>
                      ) : <div className="mt-1 text-xs text-muted-foreground">No address linked</div>}
                    </div>
                    <div>
                      {access?.role === "super_admin" ? (
                        <>
                          <button
                            onClick={() => toggleAdmin.mutate({ user_id: c.id, role: "admin", grant: true })}
                            className="mr-2 inline-flex items-center gap-1 rounded-md bg-primary/15 px-3 py-1.5 text-xs text-primary"
                          >
                            <ShieldCheck className="h-3 w-3" /> Make admin
                          </button>
                          <button
                            onClick={() => toggleAdmin.mutate({ user_id: c.id, role: "super_admin", grant: true })}
                            className="mr-2 inline-flex items-center gap-1 rounded-md bg-destructive/15 px-3 py-1.5 text-xs text-destructive"
                          >
                            Make super admin
                          </button>
                          <button
                            onClick={() => toggleAdmin.mutate({ user_id: c.id, role: "admin", grant: false })}
                            className="inline-flex items-center gap-1 rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground"
                          >
                            <ShieldOff className="h-3 w-3" /> Revoke admin
                          </button>
                          {c.role === "super_admin" && <button
                            onClick={() => toggleAdmin.mutate({ user_id: c.id, role: "super_admin", grant: false })}
                            className="ml-2 inline-flex items-center gap-1 rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground"
                          >
                            <ShieldOff className="h-3 w-3" /> Revoke super admin
                          </button>}
                        </>
                      ) : (
                        <button
                          onClick={() => toggleAdmin.mutate({ user_id: c.id, role: "super_admin", grant: true })}
                          className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-3 py-1.5 text-xs text-primary"
                        >
                          <ShieldCheck className="h-3 w-3" /> Elevate access
                        </button>
                      )}
                      {access?.role === "super_admin" && <button
                          onClick={() => {
                            if (confirm(`Reset ${c.full_name || c.email}'s password to their phone number?`)) {
                              resetPassword.mutate(c.id);
                            }
                          }}
                          className="mt-2 inline-flex items-center gap-1 rounded-md bg-warning/20 px-3 py-1.5 text-xs text-foreground md:mt-0 md:ml-2"
                        >
                          <KeyRound className="h-3 w-3" /> Reset password
                        </button>}
                    </div>
                  </div>
                  {access?.role === "super_admin" && <div className="mt-3 flex items-center gap-2 rounded-lg border border-border/60 bg-card p-2">
                    <span className="text-[11px] text-muted-foreground">
                      Adjust balance (USD, negative to debit):
                    </span>
                    <Input
                      type="number"
                      className="h-8 w-32"
                      value={adjInput[c.id] ?? ""}
                      onChange={(e) => setAdjInput((s) => ({ ...s, [c.id]: e.target.value }))}
                      placeholder="e.g. 500"
                    />
                    <button
                      onClick={() => {
                        const v = Number(adjInput[c.id]);
                        if (!v) return;
                        adjust.mutate({ user_id: c.id, amount: v });
                        setAdjInput((s) => ({ ...s, [c.id]: "" }));
                      }}
                      className="rounded-md bg-primary/15 px-3 py-1.5 text-xs text-primary"
                    >
                      Apply
                    </button>
                  </div>}
                  <h4 className="mt-4 mb-2 text-xs font-semibold uppercase text-muted-foreground">
                    Copy trading history
                  </h4>
                  {(c.trades ?? []).length === 0 ? (
                    <div className="text-xs text-muted-foreground">No copy trades yet.</div>
                  ) : (
                    <div className="space-y-1">
                      {(c.trades ?? []).map((p: any) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-md bg-card px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="font-medium capitalize">{String(p.trade_type).replace("locked", "locked ")}</div>
                            <div className="text-[10px] text-muted-foreground">
                              Opened {new Date(p.opened_at).toLocaleDateString()} - Code {p.code_entered}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-muted-foreground">Profit</div>
                            <div className="font-semibold">{fmt(p.total_profit_paid)}</div>
                          </div>
                          <span
                            className={`ml-3 rounded-full px-2 py-0.5 text-[10px] uppercase ${p.status === "open" ? "bg-primary/15 text-primary" : p.status === "won" ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}
                          >
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  </>}
                </div>
              )}
            </div>
          );
        })}
        {!isLoading && (data ?? []).length === 0 && (
          <div className="p-8 text-center text-sm text-muted-foreground">No clients yet.</div>
        )}
      </div>
    </AdminShell>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className="text-sm font-medium">{value}</div>
    </div>
  );
}

