"use client";

import { useEffect, useState } from "react";
import { Crown, Radio } from "lucide-react";
import { formatPaiseClient } from "@/lib/format";

interface RecentOrder { name: string; items: string[]; extra: number; paidAt: string }
interface Supporter { rank: number; name: string; anonymous: boolean; totalPaise: number }

type Load<T> = { s: "loading" } | { s: "error" } | { s: "ok"; data: T };

function useFeed<T>(url: string, pick: (j: unknown) => T, everyMs: number): [Load<T>, () => void] {
  const [state, setState] = useState<Load<T>>({ s: "loading" });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error("bad status");
        const json: unknown = await res.json();
        if (alive) setState({ s: "ok", data: pick(json) });
      } catch {
        if (alive) setState({ s: "error" });
      }
    };
    load();
    const t = window.setInterval(load, everyMs);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, everyMs, nonce]);
  return [state, () => { setState({ s: "loading" }); setNonce((n) => n + 1); }];
}

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function RecentPurchases() {
  const [feed, retry] = useFeed<RecentOrder[]>("/api/recent-orders", (j) => ((j as { items?: RecentOrder[] }).items ?? []), 30_000);
  return (
    <section aria-labelledby="recent-title" className="panel overflow-hidden px-4 py-3">
      <div className="flex items-center gap-3">
        <h2 id="recent-title" className="flex shrink-0 items-center gap-2 text-xs font-black uppercase tracking-widest text-emerald-300">
          <Radio className="h-4 w-4" aria-hidden /> Recent purchases
        </h2>
        <div className="ticker-wrap min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]" aria-live="off">
          {feed.s === "loading" && <p className="text-sm text-slate-400">Loading recent purchases…</p>}
          {feed.s === "error" && (
            <p className="text-sm text-slate-400">
              Recent purchases are unavailable right now.{" "}
              <button type="button" onClick={retry} className="font-bold text-amber-300 underline underline-offset-2">Retry</button>
            </p>
          )}
          {feed.s === "ok" && feed.data.length === 0 && <p className="text-sm text-slate-300">No purchases yet — be the first to support VOXELMMC.</p>}
          {feed.s === "ok" && feed.data.length > 0 && (
            <ul className="ticker-track gap-8 [--dur:45s]" style={{ ["--dur" as string]: `${Math.max(24, feed.data.length * 7)}s` }}>
              {[...feed.data, ...feed.data].map((o, i) => (
                <li key={i} aria-hidden={i >= feed.data.length} className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-slate-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <b className="text-white">{o.name}</b> purchased <span className="text-amber-300">{o.items.join(", ")}{o.extra > 0 ? ` +${o.extra} more` : ""}</span>
                  <span className="text-xs text-slate-500">{ago(o.paidAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

export function TopSupporters() {
  const [feed, retry] = useFeed<Supporter[]>("/api/top-supporters", (j) => ((j as { supporters?: Supporter[] }).supporters ?? []), 60_000);
  const order = (s: Supporter[]) => [s.find((x) => x.rank === 2), s.find((x) => x.rank === 1), s.find((x) => x.rank === 3)];
  const heights = ["h-24", "h-32", "h-20"];
  const medals = ["from-slate-200 to-slate-500", "from-yellow-200 to-amber-500", "from-orange-300 to-amber-800"];
  return (
    <section aria-labelledby="top-title" className="panel p-5">
      <h2 id="top-title" className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-amber-300">
        <Crown className="h-4 w-4" aria-hidden /> Top monthly supporters
      </h2>
      <p className="mt-1 text-xs text-slate-400">Real verified purchases this month (IST). Names appear only with the supporter’s consent.</p>
      {feed.s === "loading" && <p className="mt-4 text-sm text-slate-400">Loading supporters…</p>}
      {feed.s === "error" && (
        <p className="mt-4 text-sm text-slate-300">
          Supporters are unavailable right now.{" "}
          <button type="button" onClick={retry} className="font-bold text-amber-300 underline underline-offset-2">Retry</button>
        </p>
      )}
      {feed.s === "ok" && feed.data.length === 0 && <p className="mt-4 rounded-lg border border-dashed border-white/15 p-4 text-sm text-slate-300">No supporters yet this month. The podium is waiting for you.</p>}
      {feed.s === "ok" && feed.data.length > 0 && (
        <ol className="mt-5 grid grid-cols-3 items-end gap-2" aria-label="Top supporters podium">
          {order(feed.data).map((s, i) =>
            s ? (
              <li key={s.rank} className="flex flex-col items-center text-center">
                <span className="max-w-full truncate px-1 text-xs font-bold text-white">{s.name}</span>
                <span className="mb-1 text-[0.7rem] font-semibold text-emerald-300">{formatPaiseClient(s.totalPaise)}</span>
                <div className={`${heights[i]} grid w-full place-items-start justify-items-center rounded-t-lg border border-white/20 bg-gradient-to-b ${medals[i]} pt-2 shadow-[inset_0_2px_0_rgba(255,255,255,0.5),0_10px_20px_-8px_rgba(0,0,0,0.8)]`}>
                  <span className="pixel text-lg text-black/70">{s.rank}</span>
                </div>
              </li>
            ) : (
              <li key={`e${i}`} aria-hidden className="h-8" />
            ),
          )}
        </ol>
      )}
    </section>
  );
}
