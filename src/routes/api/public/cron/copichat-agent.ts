import { createFileRoute } from "@tanstack/react-router";

const timeZone = "Africa/Nairobi";

function localDateKey(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function localWeekday(date: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(date);
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

async function getWeeklyHeadlines() {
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
        if (!title) continue;
        items.push({ title: title.slice(0, 240), source: new URL(feed).hostname.replace(/^www\./, "") });
        if (items.length >= 4) return items;
      }
    } catch {
      // Keep gathering headlines from any feed that is available.
    }
  }
  return items;
}

function motivationFor(day: number) {
  const messages = [
    "Good morning! Small, consistent steps build strong results. Keep learning and support one another today. 🌱",
    "Good morning! Progress comes from patience, good questions, and steady effort. Have a focused day. ☀️",
    "Good morning! Make today useful: share what you learn, listen well, and keep moving forward. 💪",
    "Good morning! Every skilled team member started as a learner. Encourage someone and keep growing. ✨",
    "Good morning! Stay curious, stay disciplined, and celebrate the progress you make together. 🤝",
    "Good morning! A thoughtful decision today can make tomorrow better. Wishing the group a productive day. 🌟",
    "Good morning! Keep your goals clear, your effort steady, and your teamwork strong. 🚀",
  ];
  return messages[day % messages.length];
}

async function runAgentCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  const provided =
    request.headers.get("x-cron-secret") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    new URL(request.url).searchParams.get("secret");
  if (!secret || provided !== secret) return new Response("Unauthorized", { status: 401 });

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: agent, error: agentError } = await supabaseAdmin
    .from("copichat_bots")
    .select("user_id")
    .eq("agent_key", "primary")
    .eq("enabled", true)
    .maybeSingle();
  if (agentError) throw agentError;
  if (!agent) return Response.json({ ok: true, skipped: "agent not provisioned" });

  const { data: memberships, error: membershipError } = await supabaseAdmin
    .from("copichat_members")
    .select("room_id")
    .eq("user_id", agent.user_id);
  if (membershipError) throw membershipError;
  const roomIds = [...new Set((memberships ?? []).map((row: any) => row.room_id))];
  if (!roomIds.length) return Response.json({ ok: true, posted: 0, skipped: "agent has no groups" });

  const { data: rooms, error: roomsError } = await supabaseAdmin
    .from("copichat_rooms")
    .select("id,name")
    .eq("kind", "group")
    .in("id", roomIds);
  if (roomsError) throw roomsError;

  const now = new Date();
  const dateKey = localDateKey(now);
  const date = new Date(`${dateKey}T00:00:00Z`);
  const motivation = motivationFor(date.getUTCDate() + date.getUTCMonth());
  const runTypes: Array<{ type: "motivation" | "news"; content: string }> = [
    { type: "motivation", content: motivation },
  ];
  let headlines: Array<{ title: string; source: string }> = [];
  if (localWeekday(now) === "Mon") {
    headlines = await getWeeklyHeadlines();
    if (headlines.length) {
      runTypes.push({
        type: "news",
        content: `📰 Weekly market headlines from the CopiTrade news feeds:\n${headlines.map((item) => `• ${item.title} (${item.source})`).join("\n")}\n\nHeadlines are for discussion and are not verified trade signals.`,
      });
    }
  }

  let posted = 0;
  const errors: string[] = [];
  for (const room of rooms ?? []) {
    for (const job of runTypes) {
      const { error: runError } = await supabaseAdmin
        .from("copichat_agent_runs")
        .insert({ room_id: room.id, run_date: dateKey, run_type: job.type });
      if (runError?.code === "23505") continue;
      if (runError) { errors.push(`${room.name}: ${runError.message}`); continue; }

      const { data: message, error: messageError } = await supabaseAdmin
        .from("copichat_messages")
        .insert({ room_id: room.id, sender_id: agent.user_id, content: job.content, message_type: "user" })
        .select("id")
        .single();
      if (messageError) {
        await supabaseAdmin
          .from("copichat_agent_runs")
          .delete()
          .eq("room_id", room.id)
          .eq("run_date", dateKey)
          .eq("run_type", job.type);
        errors.push(`${room.name}: ${messageError.message}`);
        continue;
      }
      await supabaseAdmin
        .from("copichat_agent_runs")
        .update({ message_id: message.id })
        .eq("room_id", room.id)
        .eq("run_date", dateKey)
        .eq("run_type", job.type);
      posted += 1;
    }
  }

  return Response.json({ ok: errors.length === 0, date: dateKey, posted, errors });
}

export const Route = createFileRoute("/api/public/cron/copichat-agent")({
  server: {
    handlers: {
      GET: async ({ request }) => runAgentCron(request),
      POST: async ({ request }) => runAgentCron(request),
    },
  },
});
