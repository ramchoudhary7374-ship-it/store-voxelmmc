"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Copy, ShoppingBag, ShieldCheck } from "lucide-react";
import { Emblem } from "./Emblem";

type Status = { state: "loading" } | { state: "online"; online: number; max: number } | { state: "offline" } | { state: "unavailable" };

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

function VoxelIsland({ className = "", tree = false, crystal = false }: { className?: string; tree?: boolean; crystal?: boolean }) {
  const rows = [8, 7, 5, 3, 1];
  const dirt = ["#7c4a22", "#6b3f1d", "#5b3417", "#4a2a13", "#3a200f"];
  return (
    <svg viewBox="0 0 176 150" className={className} aria-hidden="true" shapeRendering="crispEdges">
      <ellipse cx="88" cy="146" rx="46" ry="4" fill="#000" opacity="0.3" />
      {rows.map((n, r) =>
        Array.from({ length: n }).map((_, i) => {
          const x = 88 - (n * 20) / 2 + i * 20;
          const y = 52 + r * 17;
          return (
            <g key={`${r}-${i}`}>
              <rect x={x} y={y} width="20" height="17" fill={r === 0 ? "#3f9b3a" : dirt[(r + i) % dirt.length]} />
              <rect x={x} y={y} width="20" height="3" fill={r === 0 ? "#7bd35b" : "#9a6a3a"} opacity="0.8" />
              <rect x={x + 17} y={y} width="3" height="17" fill="#000" opacity="0.2" />
            </g>
          );
        }),
      )}
      {tree && (
        <g>
          <rect x="82" y="22" width="10" height="30" fill="#6b3f1d" />
          <rect x="62" y="2" width="50" height="24" fill="#2f8f3a" />
          <rect x="72" y="-6" width="30" height="12" fill="#3fae4a" />
          <rect x="62" y="22" width="50" height="4" fill="#1f6b2b" />
        </g>
      )}
      {crystal && (
        <g stroke="#1e0a3c" strokeWidth="2">
          <path d="M96 52 L90 20 L100 8 L110 20 L106 52Z" fill="#8b5cf6" />
          <path d="M100 8 L110 20 L106 52 L100 52Z" fill="#6d28d9" />
          <path d="M72 52 L68 34 L76 26 L82 36 L80 52Z" fill="#a78bfa" />
        </g>
      )}
    </svg>
  );
}

function Gem({ className = "", color }: { className?: string; color: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 2 L29 12 L16 30 L3 12 Z" fill={color} stroke="rgba(0,0,0,0.5)" strokeWidth="1.5" />
      <path d="M16 2 L29 12 L16 14 L3 12 Z" fill="#fff" opacity="0.35" />
    </svg>
  );
}

export function Hero({ onShop, onToast }: { onShop: () => void; onToast: (m: string) => void }) {
  const [status, setStatus] = useState<Status>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/server-status", { cache: "no-store" });
        const data = (await res.json()) as Status;
        if (alive) setStatus(data);
      } catch {
        if (alive) setStatus({ state: "unavailable" });
      }
    };
    load();
    const t = window.setInterval(load, 60_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);

  async function copy(label: string, value: string) {
    const ok = await copyText(value);
    onToast(ok ? `${label} copied: ${value}` : `Couldn't copy automatically — select and copy: ${value}`);
  }

  return (
    <section aria-labelledby="hero-title" className="panel relative overflow-hidden px-5 py-8 sm:px-10 sm:py-12">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_380px_at_85%_20%,rgba(139,92,246,0.28),transparent_65%),radial-gradient(600px_360px_at_10%_90%,rgba(245,158,11,0.22),transparent_65%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70 [background-image:linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />

      {/* floating islands & gems */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <VoxelIsland tree className="floaty absolute -right-6 top-2 hidden w-56 opacity-95 drop-shadow-[0_20px_20px_rgba(0,0,0,0.6)] sm:block lg:w-72 [--dur:8s]" />
        <VoxelIsland crystal className="floaty absolute right-40 bottom-0 hidden w-36 opacity-90 drop-shadow-[0_16px_16px_rgba(0,0,0,0.6)] md:block lg:right-64 [--dur:6.5s]" />
        <VoxelIsland className="floaty absolute -left-8 -bottom-6 w-28 opacity-40 [--dur:9s] sm:w-36" />
        <Gem color="#10b981" className="floaty absolute right-[46%] top-6 hidden h-8 w-8 md:block [--dur:5s] [--r:8deg]" />
        <Gem color="#8b5cf6" className="floaty absolute right-12 top-[58%] hidden h-9 w-9 sm:block [--dur:6s] [--r:-8deg]" />
        <Gem color="#fde047" className="floaty absolute left-[48%] bottom-8 hidden h-6 w-6 lg:block [--dur:4.5s]" />
      </div>

      <div className="relative z-10 grid items-center gap-6 lg:grid-cols-[auto_1fr]">
        <motion.div initial={{ opacity: 0, scale: 0.85, rotate: -4 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ duration: 0.7, ease: "easeOut" }} className="mx-auto lg:mx-0">
          <Emblem size={150} className="drop-shadow-[0_0_28px_rgba(245,158,11,0.55)]" />
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="max-w-xl text-center lg:text-left">
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold tracking-wider ${
              status.state === "online"
                ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_24px_-6px_rgba(16,185,129,0.8)]"
                : "border-white/15 bg-white/5 text-slate-300"
            }`}
          >
            <span className={`relative inline-block h-2.5 w-2.5 rounded-full ${status.state === "online" ? "ping-dot bg-emerald-400 text-emerald-400" : "bg-slate-500"}`} />
            {status.state === "online" && (
              <>
                JOIN OTHER ONLINE PLAYERS
                <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 tabular-nums text-emerald-200">{status.online} online</span>
              </>
            )}
            {status.state === "loading" && "CHECKING SERVER STATUS…"}
            {status.state === "offline" && "SERVER IS CURRENTLY OFFLINE"}
            {status.state === "unavailable" && "LIVE STATUS UNAVAILABLE"}
          </div>

          <p className="pixel mt-4 text-[0.65rem] uppercase tracking-[0.3em] text-amber-300/80">Official network store</p>
          <h1 id="hero-title" className="gold-text mt-2 text-5xl font-black leading-none tracking-tight sm:text-6xl">
            VOXELMMC
          </h1>
          <p className="mt-3 text-base text-slate-200 sm:text-lg">
            Ranks, crate keys, coins &amp; more for <b className="text-white">Survival SMP</b> and <b className="text-white">Lifesteal Season 2</b>. Pick an item, enter your name, pay with UPI — delivered in-game after verified payment.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <button type="button" className="btn-gold" onClick={onShop}>
              <ShoppingBag className="h-4 w-4" aria-hidden /> Shop the store
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
              <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden /> We never ask for your Minecraft password.
            </span>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2.5 lg:justify-start">
            <button type="button" onClick={() => copy("Java address", "play.voxelmmc.fun")} className="btn-ghost !justify-start text-left" aria-label="Copy Java server address play.voxelmmc.fun">
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[0.65rem] font-black text-amber-300">JAVA</span>
              <span className="font-mono text-sm">play.voxelmmc.fun</span>
              <Copy className="h-4 w-4 opacity-70" aria-hidden />
            </button>
            <div className="btn-ghost !cursor-default !gap-1 !p-1 !pl-3">
              <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[0.65rem] font-black text-emerald-300">BEDROCK</span>
              <button type="button" onClick={() => copy("Bedrock address", "coremmcuu.dpdns.org")} className="inline-flex min-h-[36px] items-center gap-2 rounded-lg px-2 hover:bg-white/10" aria-label="Copy Bedrock server address coremmcuu.dpdns.org">
                <span className="font-mono text-sm">coremmcuu.dpdns.org</span>
                <Copy className="h-4 w-4 opacity-70" aria-hidden />
              </button>
              <span className="text-slate-500" aria-hidden>—</span>
              <button type="button" onClick={() => copy("Bedrock port", "19152")} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 hover:bg-white/10" aria-label="Copy Bedrock port 19152">
                <span className="text-xs text-slate-300">Port</span>
                <span className="font-mono text-sm">19152</span>
                <Copy className="h-3.5 w-3.5 opacity-70" aria-hidden />
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
