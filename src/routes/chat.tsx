import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Download, Hash, MessageCircle, MoreHorizontal, Paperclip, Search, Send, Users } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "CopiChat" },
      { name: "description", content: "CopiChat team messaging." },
      { name: "theme-color", content: "#0ea5e9" },
    ],
    links: [
      { rel: "manifest", href: "/chat/manifest.webmanifest" },
      { rel: "icon", href: "/chat/copichat-icon.svg", type: "image/svg+xml" },
    ],
  }),
  component: ChatPreview,
});

const rooms = ["general", "announcements", "trade-room"];
const initialMessages = [
  { room: "general", author: "Amina", initials: "AM", time: "9:42 AM", text: "Welcome to CopiChat 👋 This is the team’s shared space." },
  { room: "general", author: "Brian", initials: "BK", time: "9:46 AM", text: "Great to have everyone here. Keep project updates in the right channel so they’re easy to find." },
  { room: "general", author: "You", initials: "YO", time: "9:51 AM", text: "Sounds good! I’m checking out the new workspace." },
  { room: "announcements", author: "Amina", initials: "AM", time: "10:08 AM", text: "Team check-in is at 2 PM today. Please share your updates before then." },
  { room: "trade-room", author: "Brian", initials: "BK", time: "10:12 AM", text: "Market notes and trade discussions can go here." },
];

function ChatPreview() {
  const [room, setRoom] = useState("general");
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installMessage, setInstallMessage] = useState("");
  const roomMessages = useMemo(() => messages.filter((message) => message.room === room), [messages, room]);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/chat/sw.js", { scope: "/chat/" }).catch(() => undefined);
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function installCopiChat() {
    if (!installPrompt) {
      setInstallMessage("To install, use the install icon in your browser. On iPhone or iPad, tap Share, then Add to Home Screen.");
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    setInstallMessage(choice.outcome === "accepted" ? "CopiChat is installing on your device." : "Install was cancelled.");
    setInstallPrompt(null);
  }

  function sendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((current) => [...current, { room, author: "You", initials: "YO", time: new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" }).format(new Date()), text }]);
    setDraft("");
  }

  return (
    <main className="min-h-screen bg-slate-100 p-3 text-slate-900 sm:p-6">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-7xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <aside className="hidden w-64 shrink-0 flex-col bg-slate-950 p-5 text-slate-200 md:flex">
          <Link to="/" className="mb-9 flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> copitred.site</Link>
          <div className="mb-7 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-500 text-white"><MessageCircle className="h-5 w-5" /></div><div><div className="font-bold text-white">CopiChat</div><div className="text-xs text-slate-400">Team workspace</div></div></div>
          <div className="mb-3 flex items-center justify-between px-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><span>Channels</span><span>+</span></div>
          <nav className="space-y-1">
            {rooms.map((name) => <button key={name} onClick={() => setRoom(name)} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${room === name ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"}`}><Hash className="h-4 w-4" />{name}</button>)}
          </nav>
          <div className="mb-3 mt-9 px-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Direct messages</div>
          <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-400"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Amina</div>
          <div className="flex items-center gap-2 px-3 py-2 text-sm text-slate-400"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Brian</div>
          <div className="mt-auto rounded-xl bg-slate-900 p-3 text-xs leading-5 text-slate-400">Preview mode<br />Messages are only saved in this page.</div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-[72px] items-center justify-between border-b border-slate-100 px-4 sm:px-7">
              <div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600 md:hidden"><MessageCircle className="h-5 w-5" /></div><div><div className="flex items-center gap-1 font-bold"><Hash className="hidden h-4 w-4 text-slate-400 sm:block" />{room}</div><div className="text-xs text-slate-500">CopiChat · Team messages</div></div></div>
            <div className="flex items-center gap-3 text-slate-400"><button onClick={installCopiChat} className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700"><Download className="h-4 w-4" /> Install CopiChat</button><Users className="hidden h-4 w-4 sm:block" /><span className="hidden text-xs sm:block">12</span><Search className="hidden h-4 w-4 sm:block" /><MoreHorizontal className="hidden h-5 w-5 sm:block" /></div>
          </header>
          {installMessage && <p role="status" className="border-b border-slate-100 bg-sky-50 px-5 py-2 text-xs text-sky-900 sm:px-7">{installMessage}</p>}
          <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-7">
            <div className="mx-auto max-w-xl rounded-xl border border-sky-100 bg-sky-50 p-4 text-sm leading-6 text-sky-900"><strong>CopiChat preview</strong><br />Messages you send appear here, but are not shared with other people yet.</div>
            {roomMessages.map((message, index) => <article key={`${message.author}-${message.time}-${index}`} className="flex gap-3"><div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xs font-bold ${message.author === "You" ? "bg-violet-100 text-violet-700" : "bg-sky-100 text-sky-700"}`}>{message.initials}</div><div className="min-w-0"><div className="flex items-baseline gap-2"><span className="text-sm font-bold">{message.author}</span><span className="text-[11px] text-slate-400">{message.time}</span></div><p className="mt-1 text-sm leading-6 text-slate-600">{message.text}</p></div></article>)}
          </div>
          <form onSubmit={sendMessage} className="mx-4 mb-4 flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-2 sm:mx-7 sm:mb-7"><button type="button" aria-label="Attach a file" className="text-slate-400"><Paperclip className="h-5 w-5" /></button><input value={draft} onChange={(event) => setDraft(event.target.value)} aria-label={`Message ${room}`} placeholder={`Message #${room}`} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" /><button type="submit" aria-label="Send message" disabled={!draft.trim()} className="grid h-9 w-9 place-items-center rounded-lg bg-sky-600 text-white disabled:opacity-40"><Send className="h-4 w-4" /></button></form>
        </section>
      </div>
    </main>
  );
}
