import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildWalletActivityItems } from "@/lib/payment-state";
import { reconcilePendingWalletActivity } from "@/lib/payment-reconcile";

// ============ Client-facing server functions ============

const PURCHASE_LIMIT_BY_TIER: Record<string, number> = {
  bronze: 1,
  silver: 2,
  gold: 3,
  diamond: 5,
  platinum: 10,
};

export type PackagePayoutMode = "locked" | "daily";
export type CopyTradeType = "daily" | "locked7" | "locked30";

function money(amount: number) {
  return Math.round(Number(amount) * 100) / 100;
}

const COPY_TRADE_PROFIT_RATE = 0.15;
const DAILY_COPY_TRADE_MINUTES = 30;
const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const KYC_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

async function ensureAppStorageBuckets(supabaseAdmin: any) {
  const buckets = [
    {
      id: "kyc-documents",
      public: false,
      fileSizeLimit: 10 * 1024 * 1024,
      allowedMimeTypes: KYC_MIME_TYPES,
    },
    {
      id: "profile-avatars",
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: IMAGE_MIME_TYPES,
    },
  ];

  for (const bucket of buckets) {
    const { error } = await supabaseAdmin.storage.createBucket(bucket.id, {
      public: bucket.public,
      fileSizeLimit: bucket.fileSizeLimit,
      allowedMimeTypes: [...bucket.allowedMimeTypes],
    });
    if (error && !/already exists|duplicate/i.test(error.message ?? "")) {
      throw error;
    }
    if (error) {
      await supabaseAdmin.storage.updateBucket(bucket.id, {
        public: bucket.public,
        fileSizeLimit: bucket.fileSizeLimit,
        allowedMimeTypes: [...bucket.allowedMimeTypes],
      });
    }
  }
}

function storageExt(fileName: string, mimeType: string) {
  const fromName = fileName
    .split(".")
    .pop()
    ?.toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (fromName) return fromName;
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "application/pdf") return "pdf";
  return "jpg";
}

async function uploadStorageBase64({
  supabaseAdmin,
  bucket,
  path,
  contentBase64,
  contentType,
}: {
  supabaseAdmin: any;
  bucket: string;
  path: string;
  contentBase64: string;
  contentType: string;
}) {
  const { Buffer } = await import("node:buffer");
  const body = Buffer.from(contentBase64, "base64");
  const { error } = await supabaseAdmin.storage.from(bucket).upload(path, body, {
    contentType,
    upsert: true,
  });
  if (error) throw error;
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function readXmlTag(item: string, tag: string) {
  const match = item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1]) : "";
}

function readXmlImage(item: string) {
  const candidates = [
    item.match(/<(?:media:content|media:thumbnail|enclosure)[^>]*\burl=["']([^"']+)["']/i)?.[1],
    item.match(/<img[^>]*\bsrc=["']([^"']+)["']/i)?.[1],
  ];
  const image = candidates.find((value) => value?.startsWith("https://"));
  return image ? decodeXml(image) : "";
}

function readArticleImage(html: string, articleUrl: string) {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    if (!/\b(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["']/i.test(tag)) continue;
    const match = tag.match(/\bcontent=["']([^"']+)["']/i);
    if (!match) continue;
    try {
      const image = new URL(decodeXml(match[1]), articleUrl);
      if (image.protocol === "https:" && image.hostname && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(image.hostname)) {
        return image.href;
      }
    } catch {
      // Ignore malformed image metadata and let the UI use its fallback.
    }
  }
  return "";
}

function getCopyTradeDurationMs(type: CopyTradeType) {
  if (type === "daily") return DAILY_COPY_TRADE_MINUTES * 60 * 1000;
  if (type === "locked7") return 7 * 24 * 3600 * 1000;
  return 30 * 24 * 3600 * 1000;
}

function getCopyTradeLabel(type: CopyTradeType) {
  if (type === "daily") return "30-minute copy trade";
  if (type === "locked7") return "7-day locked copy trade";
  return "30-day locked copy trade";
}

export async function settleCopyTrades(supabaseAdmin: any, userId?: string) {
  const batchSize = userId ? 1000 : 5000;
  const maxBatches = userId ? 3 : 20;
  let settled = 0;
  let expiredSignals = 0;
  let profitEvents = 0;
  let lossEvents = 0;

  for (let i = 0; i < maxBatches; i++) {
    const { data, error } = await supabaseAdmin.rpc("settle_copy_trades_batch", {
      _user_id: userId ?? null,
      _batch_size: batchSize,
    });
    if (error) throw error;

    const result = data ?? {};
    const batchSettled = Number(result.settled ?? 0);
    const batchProfitEvents = Number(result.profitEvents ?? 0);
    const batchLossEvents = Number(result.lossEvents ?? 0);
    settled += batchSettled;
    expiredSignals += Number(result.expiredSignals ?? 0);
    profitEvents += batchProfitEvents;
    lossEvents += batchLossEvents;

    if (batchSettled + batchProfitEvents + batchLossEvents < batchSize) break;
  }

  return { settled, expiredSignals, profitEvents, lossEvents };
}

export function getPackagePayoutMode(pkg: any): PackagePayoutMode {
  const mode = String(pkg?.payout_mode ?? "").toLowerCase();
  if (mode === "locked" || mode === "daily") return mode;
  const code = String(pkg?.code ?? "").toUpperCase();
  if (code.startsWith("L") || Number(pkg?.daily_payout ?? 0) <= 0) return "locked";
  return "daily";
}

export function getPackageMaturityReturnRate(pkg: any) {
  const configured = Number(pkg?.maturity_return_rate ?? 0);
  if (configured > 0) return configured;
  return getPackagePayoutMode(pkg) === "locked" ? 1.35 : 1;
}

export function getPackagePurchaseLimit(pkg: any) {
  const tier = String(pkg?.tier ?? "").toLowerCase();
  if (PURCHASE_LIMIT_BY_TIER[tier]) return PURCHASE_LIMIT_BY_TIER[tier];

  const price = Number(pkg?.price ?? 0);
  if (price >= 50000) return 10;
  if (price >= 20000) return 5;
  if (price >= 10000) return 3;
  if (price >= 5000) return 2;
  return 1;
}

// Claim schedule: package payouts unlock at 01:00 Africa/Nairobi (EAT, UTC+3) each day.
// A boundary at 01:00 EAT of EAT-day D is UTC timestamp D*86400e3 - 3600e3.
const EAT_OFFSET_MS = 3 * 3600 * 1000;
export function computePending(
  refIso: string,
  expiresIso: string,
  dailyPayout: number,
  nowMs = Date.now(),
) {
  const ref = new Date(refIso).getTime();
  const expires = new Date(expiresIso).getTime();
  const cap = Math.min(nowMs, expires);
  const eatDay = (t: number) => Math.floor((t + EAT_OFFSET_MS) / 86400000);
  const boundaryUTC = (D: number) => D * 86400000 - 3600000;
  let firstD = eatDay(ref);
  if (boundaryUTC(firstD) <= ref) firstD += 1;
  let lastD = eatDay(cap);
  if (boundaryUTC(lastD) > cap) lastD -= 1;
  if (lastD < firstD || cap <= ref)
    return {
      days: 0,
      amount: 0,
      lastBoundaryIso: refIso,
      nextBoundaryIso: new Date(boundaryUTC(firstD)).toISOString(),
    };
  const days = lastD - firstD + 1;
  return {
    days,
    amount: days * Number(dailyPayout),
    lastBoundaryIso: new Date(boundaryUTC(lastD)).toISOString(),
    nextBoundaryIso: new Date(boundaryUTC(lastD + 1)).toISOString(),
  };
}

export function computePackageClaim(up: any, nowMs = Date.now()) {
  const pkg = up.packages ?? {};
  const mode = getPackagePayoutMode(pkg);
  const expiresMs = new Date(up.expires_at).getTime();
  const paid = Number(up.total_paid_out ?? 0);
  const price = Number(pkg.price ?? 0);
  const dailyPayout = Number(pkg.daily_payout ?? 0);
  const duration = Number(pkg.duration_days ?? 0);
  const matured = expiresMs <= nowMs;

  if (mode === "locked") {
    const maturityAmount = money(price * getPackageMaturityReturnRate(pkg));
    const remaining = money(Math.max(0, maturityAmount - paid));
    return {
      mode,
      days: 0,
      amount: matured ? remaining : 0,
      dailyAmount: 0,
      principalAmount: 0,
      maturityAmount: matured ? remaining : maturityAmount,
      lastBoundaryIso: up.last_payout_at ?? up.purchased_at,
      nextBoundaryIso: up.expires_at,
      matured,
      completed: matured && remaining > 0,
      expectedTotal: maturityAmount,
    };
  }

  const pending = computePending(
    up.last_payout_at ?? up.purchased_at,
    up.expires_at,
    dailyPayout,
    nowMs,
  );
  const maxDailyTotal = money(dailyPayout * duration);
  const dailyAlreadyPaid = Math.min(paid, maxDailyTotal);
  const dailyAmount = money(
    Math.min(pending.amount, Math.max(0, maxDailyTotal - dailyAlreadyPaid)),
  );
  const principalAlreadyPaid = paid > maxDailyTotal;
  const principalAmount = matured && !principalAlreadyPaid ? price : 0;
  const expectedTotal = money(maxDailyTotal + price);

  return {
    mode,
    days: pending.days,
    amount: money(dailyAmount + principalAmount),
    dailyAmount,
    principalAmount,
    maturityAmount: matured ? principalAmount : price,
    lastBoundaryIso: pending.lastBoundaryIso,
    nextBoundaryIso: pending.nextBoundaryIso,
    matured,
    completed: matured && money(paid + dailyAmount + principalAmount) >= expectedTotal,
    expectedTotal,
  };
}

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await settleCopyTrades(supabaseAdmin, userId);
    const [wallet, profile, activePkgs, activeTrades, recentTxns, refCount] = await Promise.all([
      supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase
        .from("user_packages")
        .select("*, packages(*)")
        .eq("user_id", userId)
        .eq("status", "active")
        .order("purchased_at", { ascending: false }),
      supabase
        .from("copy_trades")
        .select("*")
        .eq("user_id", userId)
        .eq("status", "open")
        .order("opened_at", { ascending: false }),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(5),
      supabase
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("referred_by", userId),
    ]);
    const withPending = (activePkgs.data ?? []).map((up: any) => ({
      ...up,
      pending: computePackageClaim(up),
    }));
    return {
      wallet: wallet.data ?? {
        balance: 0,
        total_earned: 0,
        total_deposited: 0,
        total_withdrawn: 0,
      },
      profile: profile.data,
      activePackages: withPending,
      activeTrades: activeTrades.data ?? [],
      recentTransactions: recentTxns.data ?? [],
      referralCount: refCount.count ?? 0,
    };
  });

export const getCopyTradingData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await settleCopyTrades(supabaseAdmin, userId);
    const [wallet, trades, kyc, analysts, platformSettings] = await Promise.all([
      supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle(),
      supabase
        .from("copy_trades")
        .select("*")
        .eq("user_id", userId)
        .order("opened_at", { ascending: false })
        .limit(50),
      supabase
        .from("kyc_verifications")
        .select("*")
        .eq("user_id", userId)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("copy_trade_analysts")
        .select("*")
        .eq("active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      (supabaseAdmin as any)
        .from("treasury_settings")
        .select("trade_profit_rate,kyc_enabled")
        .eq("id", 1)
        .maybeSingle(),
    ]);
    const kycRequired = platformSettings.data?.kyc_enabled !== false;
    return {
      wallet: wallet.data,
      trades: trades.data ?? [],
      profitRate: Number(platformSettings.data?.trade_profit_rate ?? COPY_TRADE_PROFIT_RATE),
      kyc: kyc.data ?? null,
      kycRequired,
      kycApproved: !kycRequired || kyc.data?.status === "approved",
      analysts: analysts.data ?? [],
    };
  });

export const getClientTransactions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await settleCopyTrades(supabaseAdmin, userId);
    const [txns, deposits, withdrawals, trades, earnings] = await Promise.all([
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200),
      supabase
        .from("deposits")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("withdrawals")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("copy_trades")
        .select("*")
        .eq("user_id", userId)
        .order("opened_at", { ascending: false })
        .limit(100),
      supabase
        .from("referral_earnings")
        .select("*")
        .eq("referrer_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);

    const rows = [
      ...(txns.data ?? []).map((row: any) => ({
        id: `txn:${row.id}`,
        kind: row.kind,
        title: row.description || String(row.kind).replaceAll("_", " "),
        amount: Number(row.amount ?? 0),
        status: "success",
        created_at: row.created_at,
        source: "Ledger",
      })),
      ...(deposits.data ?? []).map((row: any) => ({
        id: `deposit:${row.id}`,
        kind: "deposit",
        title: "Deposit",
        amount: Number(row.amount ?? 0),
        status: row.status,
        created_at: row.created_at,
        source: "Crypto",
      })),
      ...(withdrawals.data ?? []).map((row: any) => ({
        id: `withdrawal:${row.id}`,
        kind: "withdrawal",
        title: "Withdrawal",
        amount: -Number(row.amount ?? 0),
        status: row.status,
        created_at: row.created_at,
        source: "Crypto",
      })),
      ...(trades.data ?? []).map((row: any) => ({
        id: `trade:${row.id}`,
        kind: row.status === "lost" ? "copy_trade_loss" : "copy_trade",
        title: `${String(row.trade_type).replace("locked", "locked ")} copy trade`,
        amount: -Number(row.amount ?? 0),
        status: row.status,
        created_at: row.opened_at,
        source: "Copy trading",
      })),
      ...(earnings.data ?? []).map((row: any) => ({
        id: `earning:${row.id}`,
        kind: "direct_income",
        title: "Direct income from referred trade profit",
        amount: Number(row.amount ?? 0),
        status: "success",
        created_at: row.created_at,
        source: "Referral",
      })),
    ];

    const seen = new Set<string>();
    const items = rows
      .filter((row) => {
        const key = `${row.kind}:${row.amount}:${row.created_at}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return { items };
  });

export const getMarketData = createServerFn({ method: "GET" }).handler(async () => {
  const symbols = [
    { symbol: "AAPL.US", label: "AAPL", name: "Apple Inc." },
    { symbol: "TSLA.US", label: "TSLA", name: "Tesla Inc." },
    { symbol: "NVDA.US", label: "NVDA", name: "NVIDIA Corp." },
    { symbol: "AMD.US", label: "AMD", name: "Advanced Micro Devices" },
    { symbol: "AMZN.US", label: "AMZN", name: "Amazon.com Inc." },
    { symbol: "NFLX.US", label: "NFLX", name: "Netflix Inc." },
    { symbol: "MSFT.US", label: "MSFT", name: "Microsoft Corp." },
    { symbol: "META.US", label: "META", name: "Meta Platforms Inc." },
    { symbol: "GOOGL.US", label: "GOOGL", name: "Alphabet Inc. Class A" },
    { symbol: "GME.US", label: "GME", name: "GameStop Corp." },
    { symbol: "^NDQ", label: "Nasdaq", name: "Nasdaq" },
    { symbol: "^DJI", label: "Dow Jones", name: "Dow Jones" },
    { symbol: "^SPX", label: "S&P 500", name: "S&P 500" },
  ];

  const quoteUrl = `https://stooq.com/q/l/?s=${symbols.map((s) => s.symbol).join("+")}&f=sd2t2ohlcv&h&e=csv`;
  let markets = symbols.map((s) => ({ ...s, price: 0, change: 0, open: 0, high: 0, low: 0 }));
  try {
    const res = await fetch(quoteUrl);
    const csv = await res.text();
    const rows = csv.trim().split(/\r?\n/).slice(1);
    markets = rows.map((row, index) => {
      const [symbol, date, time, open, high, low, close] = row.split(",");
      const meta =
        symbols.find((s) => s.symbol.toLowerCase() === symbol.toLowerCase()) ?? symbols[index];
      const openValue = Number(open);
      const price = Number(close);
      return {
        ...meta,
        time: `${date} ${time}`,
        price,
        open: openValue,
        high: Number(high),
        low: Number(low),
        change: openValue > 0 ? ((price - openValue) / openValue) * 100 : 0,
      };
    });
  } catch {
    // The UI falls back to zeroed quotes if the free source is unavailable.
  }

  const hourlyChanges = new Map<string, number>();
  await Promise.allSettled(
    symbols.filter((item) => item.symbol.endsWith(".US")).map(async (item) => {
      const yahooSymbol = item.symbol.replace(/\.US$/i, "");
      const response = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${yahooSymbol}?range=1d&interval=5m`, {
        headers: { "user-agent": "Mozilla/5.0 copitred/1.0" },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return;
      const payload: any = await response.json();
      const chart = payload?.chart?.result?.[0];
      const timestamps: number[] = chart?.timestamp ?? [];
      const closes: Array<number | null> = chart?.indicators?.quote?.[0]?.close ?? [];
      const validBars = timestamps.map((timestamp, index) => ({ timestamp, close: Number(closes[index]) }))
        .filter((bar) => Number.isFinite(bar.close) && bar.close > 0);
      if (validBars.length < 2) return;
      const latest = validBars[validBars.length - 1];
      const target = latest.timestamp - 60 * 60;
      const earlier = [...validBars].reverse().find((bar) => bar.timestamp <= target);
      if (!earlier || latest.timestamp - earlier.timestamp > 3 * 60 * 60 || earlier.close <= 0) return;
      hourlyChanges.set(item.label, ((latest.close - earlier.close) / earlier.close) * 100);
    }),
  );
  markets = markets.map((item: any) => ({ ...item, change1h: hourlyChanges.get(item.label) ?? null }));

  const feedUrls = [
    "https://feeds.finance.yahoo.com/rss/2.0/headline?s=AAPL,TSLA,NVDA,MSFT,META,GOOGL&region=US&lang=en-US",
    "https://feeds.content.dowjones.io/public/rss/mw_marketpulse",
    "https://www.investing.com/rss/news_25.rss",
  ];
  let news: Array<{ title: string; link: string; pubDate: string; source?: string; image?: string }> = [];
  for (const url of feedUrls) {
    try {
      const res = await fetch(url, {
        headers: {
          "user-agent": "Mozilla/5.0 copitred/1.0",
          accept: "application/rss+xml, application/xml, text/xml",
        },
      });
      if (!res.ok) continue;
      const xml = await res.text();
      const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)]
        .map((m) => m[0])
        .map((item) => ({
          title: readXmlTag(item, "title"),
          link: readXmlTag(item, "link") || readXmlTag(item, "guid"),
          pubDate:
            readXmlTag(item, "pubDate") || readXmlTag(item, "dc:date") || new Date().toISOString(),
          source: new URL(url).hostname.replace(/^www\./, ""),
          image: readXmlImage(item),
        }))
        .filter((item) => item.title && item.link);
      news = [...news, ...items];
      if (news.length >= 8) break;
    } catch {
      // Try the next public feed before falling back to market-generated briefs.
    }
  }

  if (!news.length) {
    news = markets.slice(0, 6).map((item) => ({
      title: `${item.label} ${Number(item.change ?? 0) >= 0 ? "moves higher" : "pulls back"} as the latest market quote updates`,
      link: "https://finance.yahoo.com/markets/",
      pubDate: new Date().toISOString(),
      source: "Market pulse",
    }));
  }

  // Most RSS feeds omit image tags. Read the publisher's preview metadata so
  // each story can use its own image instead of repeating the generic fallback.
  news = await Promise.all(news.map(async (item) => {
    if (item.image) return item;
    try {
      const article = new URL(item.link);
      if (article.protocol !== "https:" || !article.hostname || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(article.hostname)) return item;
      const response = await fetch(article.href, {
        headers: { "user-agent": "Mozilla/5.0 copitred/1.0", accept: "text/html" },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return item;
      const html = (await response.text()).slice(0, 1_000_000);
      return { ...item, image: readArticleImage(html, article.href) || undefined };
    } catch {
      return item;
    }
  }));

  return { markets, news };
});

export const applyCopyTrade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      code?: string;
      amount: number;
      trade_type: CopyTradeType;
      source?: "signal" | "analyst";
      analyst_id?: string;
    }) =>
      z
        .object({
          code: z.string().max(32).optional().default(""),
          amount: z.number().min(1).max(1_000_000),
          trade_type: z.enum(["daily", "locked7", "locked30"]),
          source: z.enum(["signal", "analyst"]).optional().default("signal"),
          analyst_id: z.string().uuid().optional(),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await settleCopyTrades(supabaseAdmin, userId);
    const { data: platformSettings } = await (supabaseAdmin as any)
      .from("treasury_settings")
      .select("trade_profit_rate,kyc_enabled")
      .eq("id", 1)
      .maybeSingle();
    const kycRequired = platformSettings?.kyc_enabled !== false;
    const { data: kyc } = await supabaseAdmin
      .from("kyc_verifications")
      .select("status")
      .eq("user_id", userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (kycRequired && kyc?.status !== "approved") {
      throw new Error("KYC verification must be approved before you can trade.");
    }
    const profitRate = Number(platformSettings?.trade_profit_rate ?? COPY_TRADE_PROFIT_RATE);
    const source = data.source ?? "signal";
    const code = (data.code ?? "").trim().toUpperCase();
    if (source === "signal" && code.length < 3) {
      throw new Error("Enter a signal code before applying.");
    }
    if (source === "analyst" && !data.analyst_id) {
      throw new Error("Choose a partner portfolio before applying.");
    }
    const { data: signal } =
      source === "signal"
        ? await supabaseAdmin
            .from("copy_trade_signals")
            .select("*")
            .eq("code", code)
            .eq("trade_type", data.trade_type)
            .eq("active", true)
            .lte("valid_from", new Date().toISOString())
            .gt("expires_at", new Date().toISOString())
            .maybeSingle()
        : { data: null };

    if (signal && Number(data.amount) < Number(signal.min_copy_amount ?? 1)) {
      const minimum = money(Number(signal.min_copy_amount ?? 1));
      throw new Error(
        `You cannot open this copy trade because this signal has a minimum limit of $${minimum.toLocaleString()} USD. Enter another code or quit trading.`,
      );
    }

    const { data: analyst } =
      source === "analyst"
        ? await supabaseAdmin
            .from("copy_trade_analysts")
            .select("id,name,min_copy_amount,max_copy_amount,active")
            .eq("id", data.analyst_id)
            .eq("active", true)
            .maybeSingle()
        : { data: null };

    if (source === "analyst" && !analyst) {
      throw new Error("This partner portfolio is unavailable.");
    }
    if (analyst && Number(data.amount) < Number(analyst.min_copy_amount ?? 1)) {
      const minimum = money(Number(analyst.min_copy_amount ?? 1));
      throw new Error(
        `You cannot open this copy trade because ${analyst.name} has a minimum limit of $${minimum.toLocaleString()} USD. Choose another portfolio or quit trading.`,
      );
    }
    if (
      analyst?.max_copy_amount != null &&
      Number(analyst.max_copy_amount) > 0 &&
      Number(data.amount) > Number(analyst.max_copy_amount)
    ) {
      throw new Error(
        `This partner portfolio has a maximum limit of $${money(Number(analyst.max_copy_amount)).toLocaleString()} USD.`,
      );
    }

    const closesAt = new Date(Date.now() + getCopyTradeDurationMs(data.trade_type)).toISOString();
    const openDescription = signal
      ? `Opened ${getCopyTradeLabel(data.trade_type)}`
      : source === "signal"
        ? `Opened ${getCopyTradeLabel(data.trade_type)} with invalid signal code`
        : `Opened analyst copy trade without a signal code`;
    const { data: trade, error } = await supabaseAdmin.rpc("open_copy_trade_atomic", {
      _user_id: userId,
      _signal_id: signal?.id ?? null,
      _code_entered: code,
      _trade_type: data.trade_type,
      _amount: data.amount,
      _profit_rate: profitRate,
      _closes_at: closesAt,
      _description: openDescription,
    });
    if (error) throw error;

    if (!signal) {
      return {
        ok: true,
        status: "open",
        closes_at: closesAt,
        expected_profit: 0,
        will_win: false,
        message:
          source === "signal"
            ? "Trade opened. This signal code will settle as a loss after the cycle."
            : "Analyst copy opened. No-code copies settle as a loss after the cycle.",
      };
    }

    return {
      ok: true,
      status: "open",
      closes_at: closesAt,
        expected_profit: money(Number(data.amount) * profitRate),
      will_win: true,
    };
  });

export const listPackages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [{ data }, { data: purchases }] = await Promise.all([
      supabase.from("packages").select("*").eq("active", true).order("sort_order"),
      supabase.from("user_packages").select("package_id").eq("user_id", userId),
    ]);

    const purchaseCounts = (purchases ?? []).reduce<Record<string, number>>((acc, row: any) => {
      acc[row.package_id] = (acc[row.package_id] ?? 0) + 1;
      return acc;
    }, {});

    return (data ?? []).map((pkg: any) => {
      const limit = getPackagePurchaseLimit(pkg);
      const purchasedCount = purchaseCounts[pkg.id] ?? 0;
      return {
        ...pkg,
        purchase_limit: limit,
        purchased_count: purchasedCount,
        purchases_remaining: Math.max(0, limit - purchasedCount),
      };
    });
  });

export const getWalletData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await settleCopyTrades(supabaseAdmin, userId);
    await expireStalePendingWithdrawals(supabaseAdmin);
    try {
      await reconcilePendingWalletActivity(supabaseAdmin, userId);
    } catch (e) {
      console.error("reconcilePendingWalletActivity err", e);
    }
    const [wallet, deposits, withdrawals, txns, platformSettings, kyc] = await Promise.all([
      supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle(),
      supabase
        .from("deposits")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("withdrawals")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(30),
      (supabaseAdmin as any)
        .from("treasury_settings")
        .select("min_deposit,min_withdrawal,deposit_fee_rate,withdrawal_fee_rate,crypto_deposits_enabled,maintenance_mode,kyc_enabled")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("kyc_verifications")
        .select("status")
        .eq("user_id", userId)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const kycRequired = platformSettings.data?.kyc_enabled !== false;
    const activity = buildWalletActivityItems(
      deposits.data ?? [],
      withdrawals.data ?? [],
      txns.data ?? [],
    );
    return {
      wallet: wallet.data,
      deposits: deposits.data ?? [],
      withdrawals: withdrawals.data ?? [],
      transactions: txns.data ?? [],
      canWithdraw: !kycRequired || kyc.data?.status === "approved",
      kycRequired,
      kycApproved: !kycRequired || kyc.data?.status === "approved",
      settings: platformSettings.data ?? {
        min_deposit: 10,
        min_withdrawal: 1,
        deposit_fee_rate: 0,
        withdrawal_fee_rate: WITHDRAWAL_FEE_RATE,
        crypto_deposits_enabled: true,
        kyc_enabled: true,
      },
      activity,
    };
  });

export const getCryptoDepositSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any)
      .from("crypto_deposit_settings")
      .select("wallet_address,currency,network")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw error;
    return data ?? { wallet_address: "", currency: "USDT", network: "TRC20" };
  });

export const linkCryptoWithdrawalAddress = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { address: string }) =>
    z.object({ address: z.string().trim().min(12).max(180) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .select("crypto_withdrawal_address")
      .eq("id", context.userId)
      .maybeSingle();
    if (error) throw error;
    if (profile?.crypto_withdrawal_address) {
      throw new Error("A withdrawal address is already linked. Contact support to request an admin unlink before replacing it.");
    }
    const { data: updated, error: updateError } = await supabaseAdmin
      .from("profiles")
      .update({ crypto_withdrawal_address: data.address })
      .eq("id", context.userId)
      .is("crypto_withdrawal_address", null)
      .select("crypto_withdrawal_address")
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) throw new Error("A withdrawal address is already linked. Contact support to request an admin unlink.");
    return { ok: true, address: updated.crypto_withdrawal_address };
  });

export const submitCryptoDeposit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { amount: number; crypto_amount: number; tx_hash: string }) =>
    z.object({
      amount: z.number().positive().max(1_000_000),
      crypto_amount: z.number().positive().max(1_000_000_000),
      tx_hash: z.string().trim().min(8).max(180),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: settings, error: settingsError } = await (supabaseAdmin as any)
      .from("crypto_deposit_settings")
      .select("wallet_address,currency,network")
      .eq("id", 1)
      .maybeSingle();
    if (settingsError) throw settingsError;
    if (!settings?.wallet_address) throw new Error("Crypto deposits are not configured yet.");
    const { data: platformSettings } = await (supabaseAdmin as any)
      .from("treasury_settings")
      .select("min_deposit,crypto_deposits_enabled,maintenance_mode,kyc_enabled")
      .eq("id", 1)
      .maybeSingle();
    if (platformSettings?.crypto_deposits_enabled === false) throw new Error("Crypto deposits are currently disabled.");
    if (platformSettings?.maintenance_mode) throw new Error("Deposits are temporarily paused for maintenance.");
    if (platformSettings?.kyc_enabled !== false) {
      const { data: kyc } = await supabaseAdmin
        .from("kyc_verifications")
        .select("status")
        .eq("user_id", context.userId)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (kyc?.status !== "approved") throw new Error("KYC verification must be approved before depositing.");
    }
    if (Number(data.amount) < Number(platformSettings?.min_deposit ?? 10)) {
      throw new Error(`Minimum deposit is $${Number(platformSettings?.min_deposit ?? 10).toLocaleString()} USD.`);
    }
    const { data: deposit, error } = await (supabaseAdmin as any)
      .from("deposits")
      .insert({
        user_id: context.userId,
        amount: Math.round(data.amount * 100) / 100,
        deposit_method: "crypto",
        crypto_amount: data.crypto_amount,
        crypto_currency: settings.currency,
        crypto_network: settings.network,
        crypto_tx_hash: data.tx_hash,
        crypto_wallet_address: settings.wallet_address,
        purpose: "Crypto deposit",
        metadata: { submitted_via: "crypto", wallet_address: settings.wallet_address },
        status: "pending",
      })
      .select("id,status")
      .single();
    if (error) throw error;
    return { ok: true, deposit_id: deposit.id, status: deposit.status };
  });

export const WITHDRAWAL_FEE_RATE = 0.02;
const STALE_WITHDRAWAL_HOURS = 24;

async function expireStalePendingWithdrawals(supabaseAdmin: any) {
  const cutoff = new Date(Date.now() - STALE_WITHDRAWAL_HOURS * 60 * 60 * 1000).toISOString();
  const { data: stale } = await supabaseAdmin
    .from("withdrawals")
    .select("id,user_id")
    .eq("status", "pending")
    .lt("created_at", cutoff);

  if (!stale?.length) return 0;

  await Promise.all(
    stale.map((wd: any) =>
      supabaseAdmin
        .from("withdrawals")
        .update({
          status: "failed",
          admin_note: `Auto-expired after ${STALE_WITHDRAWAL_HOURS} hours because no payout was confirmed.`,
        })
        .eq("id", wd.id),
    ),
  );

  return stale.length;
}

export const requestWithdrawal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { amount: number }) =>
    z.object({ amount: z.number().positive().max(1_000_000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await expireStalePendingWithdrawals(supabaseAdmin);
    const { data: platformSettings } = await (supabaseAdmin as any)
      .from("treasury_settings")
      .select("min_withdrawal,withdrawal_fee_rate,maintenance_mode,kyc_enabled")
      .eq("id", 1)
      .maybeSingle();
    const minimumWithdrawal = Number(platformSettings?.min_withdrawal ?? 1);
    if (data.amount < minimumWithdrawal) throw new Error(`Minimum withdrawal is $${minimumWithdrawal.toLocaleString()} USD.`);
    if (platformSettings?.maintenance_mode) throw new Error("Withdrawals are temporarily paused for maintenance.");
    if (platformSettings?.kyc_enabled !== false) {
      const { data: kyc } = await supabaseAdmin
        .from("kyc_verifications")
        .select("status")
        .eq("user_id", userId)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (kyc?.status !== "approved") throw new Error("KYC verification must be approved before withdrawing.");
    }
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("crypto_withdrawal_address")
      .eq("id", userId)
      .maybeSingle();
    const address = profile?.crypto_withdrawal_address?.trim();
    if (!address) throw new Error("Link a crypto withdrawal address before requesting a payout.");
    const { data: cryptoSettings } = await supabaseAdmin
      .from("crypto_deposit_settings")
      .select("currency,network")
      .eq("id", 1)
      .maybeSingle();
    const { data: wallet } = await supabaseAdmin
      .from("wallets")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();
    if (!wallet || Number(wallet.balance) < data.amount) throw new Error("Insufficient balance");
    const { data: settings } = await supabaseAdmin
      .from("treasury_settings")
      .select("withdrawals_frozen")
      .eq("id", 1)
      .maybeSingle();
    if (settings?.withdrawals_frozen) {
      throw new Error(
        "Withdrawals are temporarily paused by treasury controls. Please try again later.",
      );
    }
    const withdrawalFeeRate = Number(platformSettings?.withdrawal_fee_rate ?? WITHDRAWAL_FEE_RATE);
    const fee = Math.round(Number(data.amount) * withdrawalFeeRate * 100) / 100;
    const net = Math.round((Number(data.amount) - fee) * 100) / 100;

    const { data: wd, error } = await supabaseAdmin
      .from("withdrawals")
      .insert({
        user_id: userId,
        amount: data.amount,
        fee,
        fee_rate: withdrawalFeeRate,
        net_amount: net,
        crypto_address: address,
        crypto_currency: cryptoSettings?.currency ?? "USDT",
        crypto_network: cryptoSettings?.network ?? "TRC20",
        metadata: { payout_method: "crypto", crypto_address: address, crypto_currency: cryptoSettings?.currency ?? "USDT", crypto_network: cryptoSettings?.network ?? "TRC20" },
        status: "pending",
      })
      .select()
      .single();
    if (error) throw error;

    return { ok: true, fee, net, status: "pending", withdrawal_id: wd.id };
  });

export const purchasePackage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { package_id: string }) =>
    z.object({ package_id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pkg } = await supabaseAdmin
      .from("packages")
      .select("*")
      .eq("id", data.package_id)
      .eq("active", true)
      .maybeSingle();
    if (!pkg) throw new Error("Package unavailable");

    const purchaseLimit = getPackagePurchaseLimit(pkg);
    const { count, error: countErr } = await supabaseAdmin
      .from("user_packages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("package_id", pkg.id);
    if (countErr) throw countErr;
    if ((count ?? 0) >= purchaseLimit) {
      throw new Error(
        `You can buy ${pkg.name} only ${purchaseLimit} time${purchaseLimit === 1 ? "" : "s"}.`,
      );
    }

    const expiresAt = new Date(Date.now() + pkg.duration_days * 24 * 3600 * 1000).toISOString();
    const { data: up, error: upErr } = await supabaseAdmin.rpc("purchase_package_atomic", {
      _user_id: userId,
      _package_id: pkg.id,
      _price: Number(pkg.price),
      _expires_at: expiresAt,
      _purchase_limit: purchaseLimit,
      _description: `Purchased ${pkg.name}`,
    });
    if (upErr) throw upErr;

    return { ok: true };
  });

export const getMyTeam = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [profile, direct, earnings] = await Promise.all([
      supabase.from("profiles").select("referral_code").eq("id", userId).maybeSingle(),
      supabase
        .from("profiles")
        .select("id, full_name, email, created_at")
        .eq("referred_by", userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("referral_earnings")
        .select("*")
        .eq("referrer_id", userId)
        .order("created_at", { ascending: false }),
    ]);
    // 2nd-level indirect
    const directIds = (direct.data ?? []).map((d) => d.id);
    let indirect: Array<{ id: string; full_name: string | null }> = [];
    let tradeRows: any[] = [];
    if (directIds.length) {
      const [{ data }, { data: trades }] = await Promise.all([
        supabase.from("profiles").select("id, full_name").in("referred_by", directIds),
        supabase
          .from("copy_trades")
          .select("id,user_id,amount,total_profit_paid,status")
          .in("user_id", directIds),
      ]);
      indirect = data ?? [];
      tradeRows = trades ?? [];
    }
    const totalEarned = (earnings.data ?? []).reduce((s, e) => s + Number(e.amount), 0);
    const earnedByUser = (earnings.data ?? []).reduce<Record<string, number>>((acc, row: any) => {
      acc[row.referred_user_id] = (acc[row.referred_user_id] ?? 0) + Number(row.amount ?? 0);
      return acc;
    }, {});
    const tradesByUser = tradeRows.reduce<
      Record<string, { count: number; amount: number; profit: number }>
    >((acc, row: any) => {
      const item = acc[row.user_id] ?? { count: 0, amount: 0, profit: 0 };
      item.count += 1;
      item.amount += Number(row.amount ?? 0);
      item.profit += Number(row.total_profit_paid ?? 0);
      acc[row.user_id] = item;
      return acc;
    }, {});
    return {
      referralCode: profile.data?.referral_code ?? "",
      directReferrals: (direct.data ?? []).map((ref: any) => ({
        ...ref,
        trade_count: tradesByUser[ref.id]?.count ?? 0,
        traded_amount: tradesByUser[ref.id]?.amount ?? 0,
        trade_profit: tradesByUser[ref.id]?.profit ?? 0,
        earned_from_trades: earnedByUser[ref.id] ?? 0,
      })),
      indirectCount: indirect.length,
      earnings: earnings.data ?? [],
      totalEarned,
    };
  });

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [profile, wallet, roles, kyc] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("wallets").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId),
      supabase
        .from("kyc_verifications")
        .select("*")
        .eq("user_id", userId)
        .order("submitted_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    return {
      profile: profile.data,
      wallet: wallet.data,
      kyc: kyc.data ?? null,
      kycApproved: kyc.data?.status === "approved",
      isAdmin: (roles.data ?? []).some((r) => r.role === "admin" || r.role === "super_admin"),
    };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { full_name?: string; phone?: string; avatar_url?: string }) =>
    z
      .object({
        full_name: z.string().max(80).optional(),
        phone: z.string().max(15).optional(),
        avatar_url: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("profiles").update(data).eq("id", userId);
    if (error) throw error;
    return { ok: true };
  });

export const uploadProfileAvatar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { file_name: string; mime_type: string; content_base64: string }) =>
    z
      .object({
        file_name: z.string().min(1).max(160),
        mime_type: z.enum(IMAGE_MIME_TYPES),
        content_base64: z.string().min(20),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await ensureAppStorageBuckets(supabaseAdmin);
    const ext = storageExt(data.file_name, data.mime_type);
    const path = `${userId}/avatar-${Date.now()}.${ext}`;
    await uploadStorageBase64({
      supabaseAdmin,
      bucket: "profile-avatars",
      path,
      contentBase64: data.content_base64,
      contentType: data.mime_type,
    });
    const { data: publicUrl } = supabaseAdmin.storage.from("profile-avatars").getPublicUrl(path);
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ avatar_url: publicUrl.publicUrl })
      .eq("id", userId);
    if (error) throw error;
    return { ok: true, avatar_url: publicUrl.publicUrl };
  });

export const uploadKycDocument = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      file_name: string;
      mime_type: string;
      content_base64: string;
      document_type: "id-front" | "id-back" | "selfie-holding-id";
    }) =>
      z
        .object({
          file_name: z.string().min(1).max(160),
          mime_type: z.enum(KYC_MIME_TYPES),
          content_base64: z.string().min(20),
          document_type: z.enum(["id-front", "id-back", "selfie-holding-id"]),
        })
        .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await ensureAppStorageBuckets(supabaseAdmin);
    const ext = storageExt(data.file_name, data.mime_type);
    const path = `${userId}/${data.document_type}-${Date.now()}.${ext}`;
    await uploadStorageBase64({
      supabaseAdmin,
      bucket: "kyc-documents",
      path,
      contentBase64: data.content_base64,
      contentType: data.mime_type,
    });
    return { path };
  });

export const getTransactions = getClientTransactions;

export const submitKycVerification = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id_front_path: string; id_back_path: string; selfie_path: string }) =>
    z
      .object({
        id_front_path: z.string().min(5).max(500),
        id_back_path: z.string().min(5).max(500),
        selfie_path: z.string().min(5).max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ownsPaths = [data.id_front_path, data.id_back_path, data.selfie_path].every((path) =>
      path.startsWith(`${context.userId}/`),
    );
    if (!ownsPaths) throw new Error("Invalid KYC upload path.");
    const { data: existing } = await supabaseAdmin
      .from("kyc_verifications")
      .select("status")
      .eq("user_id", context.userId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing?.status === "pending") throw new Error("Your KYC is already under review.");
    const { error } = await supabaseAdmin.from("kyc_verifications").insert({
      user_id: context.userId,
      status: "pending",
      id_front_path: data.id_front_path,
      id_back_path: data.id_back_path,
      selfie_path: data.selfie_path,
      rejection_reason: null,
    });
    if (error) throw error;
    return { ok: true };
  });

export const getSupportContext = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const [settings, messages] = await Promise.all([
      supabase.from("support_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("support_messages").select("*").eq("user_id", userId).order("created_at"),
    ]);
    return { settings: settings.data, messages: messages.data ?? [] };
  });

export const sendSupportMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { message: string }) =>
    z.object({ message: z.string().min(1).max(1000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("support_messages")
      .insert({ user_id: userId, sender: "user", message: data.message });
    if (error) throw error;
    return { ok: true };
  });

export const claimPackagePayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { user_package_id: string }) =>
    z.object({ user_package_id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: up } = await supabaseAdmin
      .from("user_packages")
      .select("*, packages(*)")
      .eq("id", data.user_package_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!up) throw new Error("Package not found");
    if (!["active", "completed"].includes(up.status))
      throw new Error("Package is no longer payable");
    const pkg: any = up.packages;
    const pend = computePackageClaim(up);
    if (pend.amount <= 0) throw new Error("Nothing to claim yet. Come back after 01:00.");
    const pieces = [
      pend.dailyAmount > 0 ? `${pend.days} day${pend.days > 1 ? "s" : ""}` : null,
      pend.principalAmount > 0 ? "principal" : null,
      pend.mode === "locked" ? "locked maturity" : null,
    ]
      .filter(Boolean)
      .join(" + ");
    const { error } = await supabaseAdmin.rpc("claim_package_payout_atomic", {
      _user_id: userId,
      _user_package_id: up.id,
      _amount: pend.amount,
      _last_boundary_at: pend.lastBoundaryIso,
      _previous_last_payout_at: up.last_payout_at,
      _status: pend.completed ? "completed" : "active",
      _description: `Claimed ${pieces || "package payout"} - ${pkg.name}`,
    });
    if (error) throw error;
    return { ok: true, amount: pend.amount, days: pend.days };
  });

