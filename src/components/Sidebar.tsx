"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { isValidPlayerName, playerNameError, type Edition } from "@/lib/validation";
import { KnightAvatar } from "./Emblem";
import { DiscordIcon, InstagramIcon, YouTubeIcon } from "./BrandIcons";

export interface Account {
  name: string;
  edition: Edition;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

function Skin({ url, size, className, alt }: { url: string | null; size: number; className?: string; alt: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) {
    return <KnightAvatar className={className} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" className={className} onError={() => setFailed(url)} />;
}

export function AccountWidget({ account, onChange }: { account: Account; onChange: (a: Account) => void }) {
  const name = account.name.trim();
  const valid = name.length > 0 && isValidPlayerName(name, account.edition);
  const settled = useDebounced(valid ? name : "", 450);
  // The name goes into a URL *path segment*; encodeURIComponent keeps a leading "." untouched.
  const seg = settled ? encodeURIComponent(settled) : null;
  const bodyUrl = seg ? `https://mc-heads.net/body/${seg}/120` : null;
  const headUrl = seg ? `https://mc-heads.net/avatar/${seg}/64` : null;
  const showError = name.length > 0 && !valid;

  return (
    <section aria-labelledby="acct-title" className="panel panel-amethyst overflow-hidden p-5">
      <h2 id="acct-title" className="pixel text-[0.7rem] leading-relaxed tracking-wider text-amber-300">UPGRADE YOUR ACCOUNT</h2>

      <div className="mt-4 flex items-end gap-4">
        <div className="relative grid h-[150px] w-[100px] shrink-0 place-items-end justify-items-center rounded-xl bg-[radial-gradient(circle_at_50%_30%,rgba(139,92,246,0.4),rgba(0,0,0,0.5)_70%)] p-1 shadow-[inset_0_2px_10px_rgba(0,0,0,0.7)]">
          <Skin url={bodyUrl} size={120} alt={`Minecraft skin of ${settled}`} className="h-[138px] w-auto max-w-full object-contain drop-shadow-[0_10px_8px_rgba(0,0,0,0.6)] [image-rendering:pixelated]" />
        </div>
        <div className="flex flex-col items-center gap-2">
          <div className="rounded-xl border border-amber-300/40 bg-black/40 p-1.5 shadow-[0_0_20px_-4px_rgba(245,158,11,0.5),inset_0_1px_0_rgba(255,255,255,0.15)]">
            <Skin url={headUrl} size={64} alt={`Head of ${settled}`} className="h-16 w-16 rounded-md [image-rendering:pixelated]" />
          </div>
          <p className="max-w-[9rem] break-all text-center text-xs font-bold text-slate-200">{valid ? name : "Your name here"}</p>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="account-name" className="text-xs font-bold uppercase tracking-wider text-slate-300">Account name</label>
        <input
          id="account-name"
          className="field mt-1"
          value={account.name}
          onChange={(e) => onChange({ ...account, name: e.target.value })}
          placeholder={account.edition === "bedrock" ? ".YourGamertag" : "Steve_01"}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={32}
          aria-invalid={showError}
          aria-describedby="account-help"
        />
        <p id="account-help" className={`mt-1.5 text-xs ${showError ? "text-rose-300" : "text-slate-400"}`} role={showError ? "alert" : undefined}>
          {showError ? playerNameError(account.edition) : account.edition === "bedrock" ? "Floodgate names start with “.” — we keep it exactly as typed." : "Exactly as it appears in game."}
        </p>
      </div>

      <fieldset className="mt-3">
        <legend className="sr-only">Edition</legend>
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/40 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]">
          {(["java", "bedrock"] as const).map((ed) => (
            <label key={ed} className={`flex min-h-[40px] cursor-pointer items-center justify-center rounded-lg text-sm font-extrabold capitalize transition ${account.edition === ed ? "bg-[image:var(--gold-grad)] text-amber-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]" : "text-slate-300 hover:bg-white/5"}`}>
              <input type="radio" name="edition" className="sr-only" checked={account.edition === ed} onChange={() => onChange({ ...account, edition: ed })} />
              {ed}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="mt-3 flex items-start gap-2 text-xs text-slate-300">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
        We only need your in-game name. We will never ask for your Minecraft password.
      </p>
    </section>
  );
}

const SOCIALS = [
  { name: "YouTube", handle: "@voxelmmc", href: "https://www.youtube.com/channel/UCdNZnu_tmvTwpZR4f1cpMxA", Icon: YouTubeIcon, grad: "from-red-500 via-red-600 to-red-900", glow: "shadow-[0_10px_30px_-10px_rgba(239,68,68,0.8)]" },
  { name: "Instagram", handle: "@voxelmmc", href: "https://www.instagram.com/voxelmmc/", Icon: InstagramIcon, grad: "from-fuchsia-500 via-pink-600 to-orange-500", glow: "shadow-[0_10px_30px_-10px_rgba(236,72,153,0.8)]" },
  { name: "Discord Community", handle: "discord.gg/4k7E9VSDyf", href: "https://discord.gg/4k7E9VSDyf", Icon: DiscordIcon, grad: "from-indigo-400 via-indigo-600 to-violet-900", glow: "shadow-[0_10px_30px_-10px_rgba(99,102,241,0.8)]" },
] as const;

export function SocialWidget() {
  return (
    <section aria-labelledby="social-title" className="panel p-5">
      <h2 id="social-title" className="pixel text-[0.7rem] leading-relaxed tracking-wider text-amber-300">OFFICIAL SOCIAL MEDIA &amp; COMMUNITY</h2>
      <ul className="mt-4 grid gap-3">
        {SOCIALS.map(({ name, handle, href, Icon, grad, glow }) => (
          <li key={name}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className={`group relative flex min-h-[64px] items-center gap-3 overflow-hidden rounded-xl border border-white/25 bg-gradient-to-br ${grad} p-3 text-white ${glow} transition hover:-translate-y-0.5 hover:brightness-110`}
            >
              <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/30 to-transparent" />
              <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-black/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
                <Icon className="h-6 w-6" />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block text-sm font-black leading-tight">{name}</span>
                <span className="block truncate text-xs text-white/85">{handle}</span>
              </span>
              <ArrowUpRight className="relative h-5 w-5 opacity-80 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
