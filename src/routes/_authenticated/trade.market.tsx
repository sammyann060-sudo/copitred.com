import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDownRight, ArrowUpRight, Newspaper, Search, Star, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { getMarketData } from "@/lib/app.functions";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/_authenticated/trade/market")({ component: MarketPage });

const fmtUsd = (n: any) =>
  `$${Number(n ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const brandColors: Record<string, string> = {
  AAPL: "bg-black text-white",
  TSLA: "bg-zinc-800 text-white",
  NVDA: "bg-zinc-700 text-white",
  AMD: "bg-zinc-950 text-white",
  AMZN: "bg-zinc-700 text-white",
  NFLX: "bg-black text-white",
  MSFT: "bg-zinc-600 text-white",
  META: "bg-zinc-700 text-white",
  GOOGL: "bg-white text-black",
  GME: "bg-zinc-800 text-white",
};

function MarketPage() {
  const fn = useServerFn(getMarketData);
  const { data, isLoading } = useQuery({
    queryKey: ["market-data"],
    queryFn: () => fn(),
    staleTime: 0,
    refetchInterval: 60000,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  const [period, setPeriod] = useState<"24h" | "1h">("24h");
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("copitred-market-favorites") ?? "[]");
      if (Array.isArray(saved)) setFavorites(saved.filter((value) => typeof value === "string"));
    } catch {
      setFavorites([]);
    }
  }, []);
  const toggleFavorite = (label: string) => {
    setFavorites((current) => {
      const next = current.includes(label) ? current.filter((value) => value !== label) : [...current, label];
      try { localStorage.setItem("copitred-market-favorites", JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const markets = data?.markets ?? [];
  const indices = markets.filter((item: any) => ["Nasdaq", "Dow Jones", "S&P 500"].includes(item.label));
  const stocks = markets.filter((item: any) => !["Nasdaq", "Dow Jones", "S&P 500"].includes(item.label));
  const filtered = stocks.filter((item: any) => (!showFavorites || favorites.includes(item.label)) &&
    `${item.label} ${item.name}`.toLowerCase().includes(search.toLowerCase()),
  );
  const ordered = [...filtered].sort((a: any, b: any) => {
    const changeA = period === "1h" ? a.change1h : a.change;
    const changeB = period === "1h" ? b.change1h : b.change;
    return Number(changeB ?? -Infinity) - Number(changeA ?? -Infinity);
  });
  const hot = stocks.slice(0, 5);

  return (
    <div className="space-y-5">
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-12 rounded-full bg-muted/70 pl-11"
            placeholder="Search"
          />
        </div>
        <Link
          to="/settings"
          className="grid h-12 w-12 place-items-center rounded-full bg-muted text-foreground"
          aria-label="Profile"
        >
          <UserRound className="h-5 w-5" />
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {(indices.length ? indices : hot.slice(0, 3)).map((item: any) => (
          <MarketTile key={item.label} item={item} />
        ))}
      </div>

      <div className="grid grid-cols-2 overflow-hidden rounded-full bg-muted text-sm font-semibold">
        <button type="button" onClick={() => setShowFavorites(false)} className={`rounded-full py-3 ${!showFavorites ? "bg-foreground text-background" : "text-muted-foreground"}`}>Hot</button>
        <button type="button" onClick={() => setShowFavorites(true)} className={`rounded-full py-3 ${showFavorites ? "bg-foreground text-background" : "text-muted-foreground"}`}>Favorites{favorites.length ? ` · ${favorites.length}` : ""}</button>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border/70 rounded-xl border border-border/70 bg-card/70">
        {hot.map((item: any) => (
          <QuoteMini key={item.label} item={item} />
        ))}
        <div className="flex min-h-20 flex-col items-center justify-center text-muted-foreground">
          <span className="text-2xl leading-none">...</span>
          <span className="text-xs font-semibold">More</span>
        </div>
      </div>

      <div className="flex items-center gap-8 border-b border-border/70 text-sm font-semibold">
        <button type="button" onClick={() => setPeriod("24h")} className={`${period === "24h" ? "border-b-4 border-foreground text-foreground" : "text-muted-foreground"} pb-3`}>24H Change</button>
        <button type="button" onClick={() => setPeriod("1h")} className={`${period === "1h" ? "border-b-4 border-foreground text-foreground" : "text-muted-foreground"} pb-3`}>1H Change</button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-full bg-muted/70 pl-11"
          placeholder="Search"
        />
      </div>

      <div className="divide-y divide-border/50">
        {ordered.map((item: any) => (
          <div key={item.label} className="flex items-center gap-3 py-3">
            <Link to="/trade/mine" className="flex min-w-0 flex-1 items-center gap-4">
              <LogoBubble label={item.label} />
              <div className="min-w-0 flex-1"><div className="font-bold">{item.label}</div><div className="truncate text-sm font-medium text-muted-foreground">{item.name}</div></div>
              <QuoteValue item={item} period={period} />
            </Link>
            <button type="button" onClick={() => toggleFavorite(item.label)} aria-label={`${favorites.includes(item.label) ? "Remove" : "Add"} ${item.label} ${favorites.includes(item.label) ? "from" : "to"} favorites`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-muted">
              <Star className={`h-5 w-5 ${favorites.includes(item.label) ? "fill-current text-foreground" : "text-muted-foreground"}`} />
            </button>
          </div>
        ))}
        {showFavorites && filtered.length === 0 && <div className="py-8 text-center text-sm text-muted-foreground">No favorites yet. Use the star beside a market to save it.</div>}
      </div>

      <div className="glass-card rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Market News</h2>
          </div>
          {isLoading ? <span className="text-xs text-muted-foreground">Loading...</span> : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(data?.news ?? []).map((item: any) => (
            <a
              key={`${item.title}-${item.pubDate}`}
              href={item.link}
              target="_blank"
              rel="noreferrer"
              className="overflow-hidden rounded-xl border border-border/70 bg-card transition hover:bg-muted/30"
            >
              <img src={item.image || "/images/finance-architecture-landscape.jpg"} alt="" loading="lazy" onError={(e) => { e.currentTarget.src = "/images/finance-architecture-landscape.jpg"; }} className="h-36 w-full object-cover grayscale sm:h-44" />
              <div className="p-4">
                <div className="line-clamp-3 text-sm font-semibold leading-snug">{item.title}</div>
                <div className="mt-2 text-xs text-muted-foreground">{item.source ? `${item.source} · ` : ""}{new Date(item.pubDate).toLocaleString()}</div>
              </div>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

function MarketTile({ item }: { item: any }) {
  const positive = Number(item.change ?? 0) >= 0;
  return (
    <div className="rounded-xl border border-border bg-card p-3 text-center">
      <div className="text-sm font-bold">{item.label}</div>
      <div className={`mt-2 text-sm font-bold ${positive ? "text-success" : "text-destructive"}`}>
        {fmtUsd(item.price)}
      </div>
      <div className={`text-xs font-bold ${positive ? "text-success" : "text-destructive"}`}>
        {positive ? "+" : ""}
        {Number(item.change ?? 0).toFixed(2)}%
      </div>
      <svg viewBox="0 0 80 50" className="mt-3 h-16 w-full">
        <polyline
          points={positive ? "4,44 16,30 28,34 40,22 52,26 64,12 76,18" : "4,16 16,30 28,20 40,28 52,22 64,32 76,44"}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          className={positive ? "text-success" : "text-destructive"}
        />
      </svg>
    </div>
  );
}

function QuoteMini({ item }: { item: any }) {
  const positive = Number(item.change ?? 0) >= 0;
  return (
    <div className="min-h-20 p-3 text-center">
      <div className="text-sm font-bold">{item.label}</div>
      <div className={`mt-1 font-bold ${positive ? "text-success" : "text-destructive"}`}>
        {fmtUsd(item.price)}
      </div>
      <div className={`text-xs font-bold ${positive ? "text-success" : "text-destructive"}`}>
        {positive ? "+" : ""}
        {Number(item.change ?? 0).toFixed(2)}%
      </div>
    </div>
  );
}

function LogoBubble({ label }: { label: string }) {
  const text = label === "GOOGL" ? "G" : label.slice(0, 1);
  return (
    <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-black ${brandColors[label] ?? "bg-muted text-foreground"}`}>
      {text}
    </div>
  );
}

function QuoteValue({ item, period }: { item: any; period: "24h" | "1h" }) {
  const change = period === "1h" ? item.change1h : item.change;
  const positive = change != null && Number(change) >= 0;
  const Icon = positive ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="text-right">
      <div className="font-bold">{fmtUsd(item.price)}</div>
      <div className={`flex items-center justify-end text-sm font-bold ${change == null ? "text-muted-foreground" : positive ? "text-success" : "text-destructive"}`}>
        {change == null ? "—" : <><Icon className="h-3 w-3" />{positive ? "+" : ""}{Number(change).toFixed(2)}%</>}
      </div>
    </div>
  );
}
