import { createFileRoute } from "@tanstack/react-router";
import { COPICHAT_CONTENT_LIBRARY, formatCopiChatLibraryPost, formatCopitredClosing } from "@/lib/copichat-content";
import { DEFAULT_COPY_TRADE_PROFIT_RATE, generateSignalCode, getSignalDurationMs, type CopyTradeSignalType } from "@/lib/copy-trade-signal";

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
  const items: Array<{ title: string; source: string; url: string }> = [];
  for (const feed of feeds) {
    try {
      const response = await fetch(feed, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) continue;
      const xml = await response.text();
      for (const item of xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []) {
        const title = decodeXml(item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
        const articleUrl = decodeXml(item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? "");
        const url = /^https?:\/\//i.test(articleUrl) ? articleUrl : "";
        if (title) items.push({ title: title.slice(0, 240), source: new URL(feed).hostname.replace(/^www\./, ""), url });
        if (items.length >= 4) return items;
      }
    } catch { /* Other feeds may still be available. */ }
  }
  return items;
}

async function generateAssistantSignals(admin: any, agentUserId: string, now: Date, hourSlot: number) {
  const hourStart = new Date(hourSlot * 3_600_000).toISOString();
  const hourEnd = new Date((hourSlot + 1) * 3_600_000).toISOString();
  const { data: generatedThisHour, error: generatedError } = await admin.from("copy_trade_signals")
    .select("trade_type")
    .eq("created_by", agentUserId)
    .gte("created_at", hourStart)
    .lt("created_at", hourEnd);
  if (generatedError) return { generated: 0, errors: [`Signal generation check: ${generatedError.message}`] };

  const alreadyGenerated = new Set((generatedThisHour ?? []).map((row: { trade_type: string }) => row.trade_type));
  const nowIso = now.toISOString();
  const types: CopyTradeSignalType[] = ["daily"];
  const errors: string[] = [];
  let generated = 0;

  for (const tradeType of types) {
    if (alreadyGenerated.has(tradeType)) continue;
    const { error: insertError } = await admin.from("copy_trade_signals").insert({
      code: generateSignalCode(tradeType),
      trade_type: tradeType,
      profit_rate: DEFAULT_COPY_TRADE_PROFIT_RATE,
      min_copy_amount: 500,
      valid_from: nowIso,
      expires_at: new Date(now.getTime() + getSignalDurationMs(tradeType)).toISOString(),
      created_by: agentUserId,
    });
    if (insertError) errors.push(`${tradeType} signal creation: ${insertError.message}`);
    else {
      generated += 1;
      alreadyGenerated.add(tradeType);
    }
  }

  return { generated, errors };
}

async function runAgentCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided = request.headers.get("x-cron-secret") ?? request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? new URL(request.url).searchParams.get("secret");
  if (!secret || provided !== secret) return new Response("Unauthorized", { status: 401 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: agent, error: agentError } = await supabaseAdmin.from("copichat_bots")
    .select("user_id,news_enabled,trading_tips_enabled,motivation_enabled")
    .eq("agent_key", "primary").eq("enabled", true).maybeSingle();
  if (agentError) throw agentError;
  if (!agent) return Response.json({ ok: true, skipped: "agent not provisioned" });

  const now = new Date();
  const hour = localHour(now);
  const interval = 2;
  const scheduledContentDue = hour % interval === 0;
  const dateKey = localDateKey(now);
  const hourSlot = Math.floor(now.getTime() / 3_600_000);
  const runSlot = new Date(hourSlot * 3_600_000).toISOString();
  const [year, month, day] = dateKey.split("-").map(Number);
  const localDayOrdinal = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
  const scheduledPostIndex = Math.floor((localDayOrdinal * 24 + hour) / interval);

  const { data: memberships, error: membershipError } = await supabaseAdmin.from("copichat_members").select("room_id").eq("user_id", agent.user_id);
  if (membershipError) throw membershipError;
  const roomIds = [...new Set((memberships ?? []).map((row: any) => row.room_id))];
  if (!roomIds.length) return Response.json({ ok: true, posted: 0, skipped: "agent has no groups" });
  const { data: rooms, error: roomsError } = await supabaseAdmin.from("copichat_rooms").select("id,name").eq("kind", "group").in("id", roomIds);
  if (roomsError) throw roomsError;

  let posted = 0;
  let signalsPosted = 0;
  const errors: string[] = [];
  let type: "news" | "trading_tip" | "motivation" | null = null;
  let content = "";
  const isNewsSlot = scheduledContentDue && agent.news_enabled && scheduledPostIndex % 4 === 3;
  if (isNewsSlot) {
    const headlines = await getMarketHeadlines();
    if (headlines.length) {
      type = "news";
      content = `MARKET PULSE | The stories shaping the conversation\n\nMarkets move on expectations, new information, and the questions people ask next. Here are today's headlines to explore:\n\n${headlines.map((item) => `• ${item.title} (${item.source})${item.url ? `\n  Read: ${item.url}` : ""}`).join("\n")}\n\nA headline is a starting point for research, not a prediction or a verified trade signal. Open the source, check when it was published, and look for the full context before making any decision. Trading involves risk, and losses are possible.\n\n${formatCopitredClosing(dateKey)}`;
    }
  }

  if (scheduledContentDue && !content) {
    const library = COPICHAT_CONTENT_LIBRARY.filter((item) =>
      item.kind === "motivation" ? agent.motivation_enabled : agent.trading_tips_enabled,
    );
    if (library.length) {
      const canonicalRoom = [...(rooms ?? [])].sort((a, b) => a.id.localeCompare(b.id))[0];
      if (canonicalRoom) {
        const { count: priorLibraryPosts, error: countError } = await supabaseAdmin.from("copichat_agent_runs")
          .select("room_id", { count: "exact", head: true })
          .eq("room_id", canonicalRoom.id)
          .neq("run_type", "news");
        if (countError) errors.push(`Content library: ${countError.message}`);
        const libraryIndex = (priorLibraryPosts ?? 0) % library.length;
        const item = library[libraryIndex];
        type = item.kind === "motivation" ? "motivation" : "trading_tip";
        content = formatCopiChatLibraryPost(item);
      }
    }
  }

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

  // Generate the 30-minute daily code at 10:00 and 21:00 Nairobi time only.
  const signalGeneration = hour === 10 || hour === 21
    ? await generateAssistantSignals(supabaseAdmin, agent.user_id, now, hourSlot)
    : { generated: 0, errors: [] as string[] };
  errors.push(...signalGeneration.errors);

  // Announce each currently valid code once in each group.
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
  return Response.json({ ok: errors.length === 0, date: dateKey, localHour: hour, runSlot, posted, signalsGenerated: signalGeneration.generated, signalsPosted, errors });
}

export const Route = createFileRoute("/api/public/cron/copichat-agent")({
  server: { handlers: { GET: async ({ request }) => runAgentCron(request), POST: async ({ request }) => runAgentCron(request) } },
});
