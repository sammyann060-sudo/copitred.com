import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, LoaderCircle, MessageCircle, RefreshCw, Search, Shield, Trash2, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { copichatSupabase } from "@/integrations/supabase/copichat";

type AdminOverview = { chat_users: number; group_count: number; private_chat_count: number; message_count: number };
type AdminMessage = { id: string; room_id: string; room_name: string; room_kind: "group" | "direct"; sender_id: string; sender_nickname: string; content: string; media_type: string | null; created_at: string };

export const Route = createFileRoute("/chat_/admin")({
  head: () => ({ meta: [{ title: "CopiChat Admin" }, { name: "theme-color", content: "#0ea5e9" }] }),
  component: CopiChatAdmin,
});

function CopiChatAdmin() {
  const navigate = useNavigate();
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [messages, setMessages] = useState<AdminMessage[]>([]);
  const [search, setSearch] = useState("");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const [overviewResult, messageResult] = await Promise.all([
      copichatSupabase.rpc("copichat_admin_overview"),
      copichatSupabase.rpc("copichat_admin_recent_messages", { _limit: 100 }),
    ]);
    setLoading(false);
    if (overviewResult.error || messageResult.error) {
      toast.error(overviewResult.error?.message ?? messageResult.error?.message ?? "Could not load the admin dashboard.");
      return;
    }
    setOverview((overviewResult.data?.[0] ?? null) as AdminOverview | null);
    setMessages((messageResult.data ?? []) as AdminMessage[]);
  }, []);

  useEffect(() => {
    let alive = true;
    const checkSession = async () => {
      const { data } = await copichatSupabase.auth.getSession();
      if (!alive) return;
      if (!data.session) {
        setAuthChecked(true);
        void navigate({ to: "/chat/login", replace: true });
        return;
      }
      const { data: allowed, error } = await copichatSupabase.rpc("copichat_is_admin");
      if (!alive) return;
      setIsAdmin(Boolean(allowed) && !error);
      setAuthChecked(true);
      if (!allowed || error) {
        toast.error("CopiChat app admin access is required.");
        void navigate({ to: "/chat", replace: true });
        return;
      }
      void loadDashboard();
    };
    void checkSession();
    const { data: auth } = copichatSupabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAuthChecked(true);
        void navigate({ to: "/chat/login", replace: true });
      }
    });
    return () => {
      alive = false;
      auth.subscription.unsubscribe();
    };
  }, [loadDashboard, navigate]);

  async function deleteMessage(messageId: string) {
    if (!window.confirm("Delete this message for everyone? This cannot be undone.")) return;
    const { data: attachmentPath, error } = await copichatSupabase.rpc("copichat_delete_message", { _message: messageId });
    if (error) {
      toast.error(error.message);
      return;
    }
    if (attachmentPath) {
      const { error: storageError } = await copichatSupabase.storage.from("copichat-media").remove([attachmentPath as string]);
      if (storageError) toast.message("Message deleted. Its attachment could not be removed from storage.");
    }
    toast.success("Message deleted for everyone.");
    await loadDashboard();
  }

  const filteredMessages = useMemo(() => messages.filter((message) =>
    `${message.room_name} ${message.sender_nickname} ${message.content}`.toLowerCase().includes(search.toLowerCase()),
  ), [messages, search]);

  if (!authChecked || (isAdmin && loading && !overview)) {
    return <div className="grid min-h-screen place-items-center bg-slate-100"><LoaderCircle className="h-7 w-7 animate-spin text-sky-600" /></div>;
  }
  if (!isAdmin) return null;

  return <main className="min-h-screen bg-slate-100 p-4 text-slate-900 sm:p-6 lg:p-8">
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-sky-100 text-sky-700"><Shield className="h-5 w-5" /></span><div><h1 className="text-lg font-bold">CopiChat Admin</h1><p className="text-xs text-slate-500">Platform activity and message moderation</p></div></div>
        <div className="flex items-center gap-2"><Link to="/chat" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-medium hover:bg-slate-50"><ArrowLeft className="h-4 w-4" /> Back to CopiChat</Link><button onClick={() => void loadDashboard()} disabled={loading} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50" aria-label="Refresh admin dashboard"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></button></div>
      </header>

      <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["CopiChat accounts", overview?.chat_users, Users], ["Groups", overview?.group_count, Users],
          ["Private chats", overview?.private_chat_count, MessageCircle], ["Messages", overview?.message_count, MessageCircle],
        ].map(([label, value, Icon]: any) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs text-slate-500">{label}</span><Icon className="h-4 w-4 text-sky-600" /></div><div className="mt-3 text-2xl font-bold">{Number(value ?? 0).toLocaleString()}</div></article>)}
      </section>

      <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5"><div><h2 className="font-semibold">Recent messages</h2><p className="mt-1 text-xs text-slate-500">Latest 100 messages across CopiChat. Deletion removes a message and its attachment for all members.</p></div><label className="flex h-10 min-w-48 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 sm:max-w-xs"><Search className="h-4 w-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search messages" className="min-w-0 flex-1 text-sm outline-none" /></label></div>
        <div className="divide-y divide-slate-100">{filteredMessages.map((message) => <article key={message.id} className="flex items-start gap-3 p-4 sm:px-5"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-sm font-semibold">{message.sender_nickname}</span><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">{message.room_kind === "group" ? `#${message.room_name}` : "Private chat"}</span><time className="text-[11px] text-slate-400">{new Date(message.created_at).toLocaleString()}</time></div><p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{message.content || (message.media_type ? `Sent a ${message.media_type} attachment` : "Attachment")}</p></div><button onClick={() => void deleteMessage(message.id)} title="Delete message for everyone" aria-label="Delete message for everyone" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button></article>)}
          {!loading && filteredMessages.length === 0 && <div className="p-10 text-center text-sm text-slate-500">{messages.length ? "No messages match your search." : "No messages to review yet."}</div>}
          {loading && messages.length === 0 && <div className="p-10 text-center text-sm text-slate-500"><LoaderCircle className="mr-2 inline h-4 w-4 animate-spin" /> Loading CopiChat activity…</div>}
        </div>
      </section>
    </div>
  </main>;
}
