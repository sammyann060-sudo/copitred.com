import { createFileRoute } from "@tanstack/react-router";

const timeZone = "Africa/Nairobi";

function localDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localHour(date: Date) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(date));
}

function decodeXml(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
}

async function getMarketHeadlines() {
  const feeds = [
    "https://feeds.finance.yahoo.com/rss/2.0/headline?s=AAPL,TSLA,NVDA,MSFT,META,GOOGL&region=US&lang=en-US",
    "https://feeds.content.dowjones.io/public/rss/mw_marketpulse",
    "https://www.investing.com/rss/news_25.rss",
  ];
  const items: Array<{ title: string; source: string }> = [];
  for (const feed of feeds) {
    try {
      const response = await fetch(feed, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) continue;
      const xml = await response.text();
      for (const item of xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []) {
        const title = decodeXml(item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
        if (title) items.push({ title: title.slice(0, 240), source: new URL(feed).hostname.replace(/^www\./, "") });
        if (items.length >= 4) return items;
      }
    } catch { /* Other feeds may still be available. */ }
  }
  return items;
}

const motivations = [
  "Small, consistent steps build strong results. Keep learning and support one another today. 🌱",
  "Progress comes from patience, good questions, and steady effort. Have a focused day. ☀️",
  "Make today useful: share what you learn, listen well, and keep moving forward. 💪",
  "Every skilled team member started as a learner. Encourage someone and keep growing. ✨",
  "Stay curious, stay disciplined, and celebrate the progress you make together. 🤝",
  "A thoughtful decision today can make tomorrow better. Wishing the group a productive day. 🌟",
  "Keep your goals clear, your effort steady, and your teamwork strong. 🚀",
];

const tradingTips = [
  "Trading reminder: decide your risk limit before entering a position, and stick to it. This is general education, not a trade signal.",
  "Trading reminder: a setup you cannot explain clearly may be one to skip. Protecting capital is part of the process.",
  "Trading reminder: keep a journal of your plan, entry, exit, and lesson. Review patterns over time instead of chasing one result.",
  "Trading reminder: markets can move against any position. Size trades carefully and never risk money you cannot afford to lose.",
  "Trading reminder: check the source and timestamp of market news before acting. Headlines alone are not a verified signal.",
];

async function runAgentCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = request.headers.get("x-cron-secret") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? new URL(request.url).searchParams.get("secret");
  if (!secret || provided !== secret) return new Response("Unauthorized", { status: 401 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: agent, error: agentError } = await supabaseAdmin.from("copichat_bots")
    .select("user_id,post_interval_hours,news_enabled,trading_tips_enabled,motivation_enabled")
    .eq("agent_key", "primary").eq("enabled", true).maybeSingle();
  if (agentError) throw agentError;
  if (!agent) return Response.json({ ok: true, skipped: "agent not provisioned" });

  const now = new Date();
  const hour = localHour(now);
  const interval = Math.max(1, Math.min(24, Number(agent.post_interval_hours) || 2));
  const scheduledContentDue = hour % interval === 0;

  const enabledTypes = [
    ...(agent.news_enabled ? ["news"] : []),
    ...(agent.trading_tips_enabled ? ["trading_tip"] : []),
    ...(agent.motivation_enabled ? ["motivation"] : []),
  ] as Array<"news" | "trading_tip" | "motivation">;
  const dateKey = localDateKey(now);
  const hourSlot = Math.floor(now.getTime() / 3_600_000);
  const runSlot = new Date(hourSlot * 3_600_000).toISOString();
  let type: "news" | "trading_tip" | "motivation" | null = scheduledContentDue && enabledTypes.length
    ? enabledTypes[hourSlot % enabledTypes.length]
    : null;
  let content = type === "motivation" ? motivations[Math.floor(hourSlot / 24) % motivations.length]
    : type === "trading_tip" ? tradingTips[hourSlot % tradingTips.length] : "";
  if (type === "news") {
    const headlines = await getMarketHeadlines();
    if (headlines.length) {
      content = `📰 Market headlines for discussion:\n${headlines.map((item) => `• ${item.title} (${item.source})`).join("\n")}\n\nThese headlines are not verified trade signals. Check reliable sources and manage risk.`;
    } else {
      if (!agent.trading_tips_enabled && !agent.motivation_enabled) type = null;
      else {
        type = agent.trading_tips_enabled ? "trading_tip" : "motivation";
        content = type === "trading_tip" ? tradingTips[hourSlot % tradingTips.length] : motivations[Math.floor(hourSlot / 24) % motivations.length];
      }
    }
  }

  const { data: memberships, error: membershipError } = await supabaseAdmin.from("copichat_members").select("room_id").eq("user_id", agent.user_id);
  if (membershipError) throw membershipError;
  const roomIds = [...new Set((memberships ?? []).map((row: any) => row.room_id))];
  if (!roomIds.length) return Response.json({ ok: true, posted: 0, skipped: "agent has no groups" });
  const { data: rooms, error: roomsError } = await supabaseAdmin.from("copichat_rooms").select("id,name").eq("kind", "group").in("id", roomIds);
  if (roomsError) throw roomsError;

  let posted = 0;
  let signalsPosted = 0;
  const errors: string[] = [];
  if (type && content) {
    for (const room of rooms ?? []) {
      const { error: runError } = await supabaseAdmin.from("copichat_agent_runs").insert({ room_id: room.id, run_date: dateKey, run_slot: runSlot, run_type: type });
      if (runError?.code === "23505") continue;
      if (runError) { errors.push(`${room.name}: ${runError.message}`); continue; }
      const { data: message, error: messageError } = await supabaseAdmin.from("copichat_messages")
        .insert({ room_id: room.id, sender_id: agent.user_id, content, message_type: "user" }).select("id").single();
      if (messageError) {
        await supabaseAdmin.from("copichat_agent_runs").delete().eq("room_id", room.id).eq("run_slot", runSlot);
        errors.push(`${room.name}: ${messageError.message}`);
        continue;
      }
      await supabaseAdmin.from("copichat_agent_runs").update({ message_id: message.id }).eq("room_id", room.id).eq("run_slot", runSlot);
      posted += 1;
    }
  }

  // Announce currently valid signal codes once in each group. Signal creation
  // remains an explicit, verified operation; the assistant only distributes them.
  const { data: signals, error: signalError } = await supabaseAdmin.from("copy_trade_signals")
    .select("id,code,trade_type,min_copy_amount,valid_from,expires_at")
    .eq("active", true).lte("valid_from", now.toISOString()).gt("expires_at", now.toISOString());
  if (signalError) errors.push(`Signals: ${signalError.message}`);
  const validityLabels: Record<string, string> = { daily: "30 Minutes", locked7: "7 Days", locked30: "30 Days" };
  for (const signal of signals ?? []) {
    for (const room of rooms ?? []) {
      const { error: postRecordError } = await supabaseAdmin.from("copichat_agent_signal_posts")
        .insert({ signal_id: signal.id, room_id: room.id });
      if (postRecordError?.code === "23505") continue;
      if (postRecordError) { errors.push(`${room.name}: ${postRecordError.message}`); continue; }
      const minimum = Number(signal.min_copy_amount ?? 500).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
      const content = `📢 TRADING SIGNAL\n\n🔑 Signal Code: "${signal.code}"\n⏳ Validity: ${validityLabels[signal.trade_type] ?? "30 Minutes"}\n💰 Minimum Amount: $${minimum} USD\n\n⚠️ Use the code only while it is valid. Confirm the requirements before executing the trade. Trade responsibly.`;
      const { data: message, error: signalMessageError } = await supabaseAdmin.from("copichat_messages")
        .insert({ room_id: room.id, sender_id: agent.user_id, content, message_type: "user" }).select("id").single();
      if (signalMessageError) {
        await supabaseAdmin.from("copichat_agent_signal_posts").delete().eq("signal_id", signal.id).eq("room_id", room.id);
        errors.push(`${room.name}: ${signalMessageError.message}`);
        continue;
      }
      await supabaseAdmin.from("copichat_agent_signal_posts").update({ message_id: message.id }).eq("signal_id", signal.id).eq("room_id", room.id);
      signalsPosted += 1;
    }
  }
  return Response.json({ ok: errors.length === 0, date: dateKey, localHour: hour, runSlot, posted, signalsPosted, errors });
}

export const Route = createFileRoute("/api/public/cron/copichat-agent")({
  server: { handlers: { GET: async ({ request }) => runAgentCron(request), POST: async ({ request }) => runAgentCron(request) } },
});
