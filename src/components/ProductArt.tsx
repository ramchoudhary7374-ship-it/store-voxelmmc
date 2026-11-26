import { useId } from "react";
import type { ArtKind } from "@/lib/catalog-types";

interface Palette { hi: string; mid: string; lo: string; glow: string }

const CHEST: Palette[] = [
  { hi: "#f0a35e", mid: "#b45309", lo: "#6b3410", glow: "#d97706" }, // bronze
  { hi: "#f1f5f9", mid: "#94a3b8", lo: "#475569", glow: "#cbd5e1" }, // silver
  { hi: "#fef08a", mid: "#f59e0b", lo: "#92400e", glow: "#fde047" }, // gold
  { hi: "#cffafe", mid: "#22d3ee", lo: "#0e7490", glow: "#67e8f9" }, // diamond
  { hi: "#e9d5ff", mid: "#8b5cf6", lo: "#4c1d95", glow: "#a78bfa" }, // mythic
  { hi: "#fff7c2", mid: "#f59e0b", lo: "#7c2d12", glow: "#fde047" }, // emperor
];
const CROWN: Palette[] = [
  { hi: "#f0a35e", mid: "#b45309", lo: "#6b3410", glow: "#d97706" },
  { hi: "#f1f5f9", mid: "#94a3b8", lo: "#475569", glow: "#cbd5e1" },
  { hi: "#fef08a", mid: "#f59e0b", lo: "#92400e", glow: "#fde047" },
  { hi: "#cffafe", mid: "#22d3ee", lo: "#0e7490", glow: "#67e8f9" },
  { hi: "#bbf7d0", mid: "#10b981", lo: "#065f46", glow: "#34d399" },
  { hi: "#e9d5ff", mid: "#8b5cf6", lo: "#4c1d95", glow: "#a78bfa" },
  { hi: "#fff7c2", mid: "#fde047", lo: "#b45309", glow: "#fde047" },
];
const KEY: Palette[] = [
  { hi: "#d1fae5", mid: "#34d399", lo: "#047857", glow: "#34d399" },
  { hi: "#fce7f3", mid: "#f472b6", lo: "#9d174d", glow: "#f472b6" },
  { hi: "#dbeafe", mid: "#60a5fa", lo: "#1d4ed8", glow: "#60a5fa" },
  { hi: "#fef9c3", mid: "#fbbf24", lo: "#b45309", glow: "#fde047" },
  { hi: "#f3e8ff", mid: "#c084fc", lo: "#6b21a8", glow: "#a78bfa" },
];

function Defs({ id, p }: { id: string; p: Palette }) {
  return (
    <defs>
      <linearGradient id={`m${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={p.hi} />
        <stop offset="0.45" stopColor={p.mid} />
        <stop offset="1" stopColor={p.lo} />
      </linearGradient>
      <linearGradient id={`s${id}`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={p.lo} />
        <stop offset="0.5" stopColor={p.mid} />
        <stop offset="1" stopColor={p.lo} />
      </linearGradient>
      <radialGradient id={`o${id}`} cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor={p.glow} stopOpacity="0.65" />
        <stop offset="1" stopColor={p.glow} stopOpacity="0" />
      </radialGradient>
      <filter id={`b${id}`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="2.2" />
      </filter>
    </defs>
  );
}

function Chest({ tier, id }: { tier: number; id: string }) {
  const p = CHEST[tier] ?? CHEST[0];
  const wood = tier >= 4 ? "#2e1065" : "#5b3417";
  const woodHi = tier >= 4 ? "#4c1d95" : "#7c4a22";
  return (
    <>
      <Defs id={id} p={p} />
      <ellipse cx="60" cy="108" rx="44" ry="7" fill="#000" opacity="0.45" />
      <circle cx="60" cy="62" r="52" fill={`url(#o${id})`} />
      {tier >= 3 && (
        <g stroke={p.glow} strokeWidth="2" opacity="0.7" strokeLinecap="round">
          <path d="M60 10v14M34 18l8 12M86 18l-8 12" />
        </g>
      )}
      {/* body */}
      <rect x="20" y="62" width="80" height="42" rx="3" fill={wood} stroke="#1a0f08" strokeWidth="2.5" />
      <rect x="20" y="62" width="80" height="8" fill={woodHi} opacity="0.55" />
      {[32, 46, 60, 74, 88].map((x) => (
        <rect key={x} x={x - 6} y="70" width="12" height="32" fill="#000" opacity="0.12" />
      ))}
      {/* metal bands */}
      <rect x="24" y="62" width="10" height="42" fill={`url(#m${id})`} stroke="#1a0f08" strokeWidth="1.5" />
      <rect x="86" y="62" width="10" height="42" fill={`url(#m${id})`} stroke="#1a0f08" strokeWidth="1.5" />
      <rect x="20" y="96" width="80" height="8" fill={`url(#m${id})`} stroke="#1a0f08" strokeWidth="1.5" />
      {/* coins spilling */}
      <g stroke="#1a0f08" strokeWidth="1.5">
        <ellipse cx="60" cy="58" rx="30" ry="6" fill={`url(#m${id})`} />
        <ellipse cx="46" cy="55" rx="9" ry="3.5" fill={p.hi} />
        <ellipse cx="68" cy="53" rx="9" ry="3.5" fill={p.mid} />
        {tier >= 2 && <ellipse cx="57" cy="50" rx="8" ry="3" fill={p.hi} />}
        {tier >= 4 && <ellipse cx="76" cy="57" rx="7" ry="3" fill={p.hi} />}
      </g>
      {/* lid */}
      <path d="M20 62 Q20 34 60 34 Q100 34 100 62 Z" fill={wood} stroke="#1a0f08" strokeWidth="2.5" transform="translate(0,-8)" />
      <path d="M26 54 Q28 40 60 40 Q92 40 94 54" fill="none" stroke={woodHi} strokeWidth="3" opacity="0.7" />
      <rect x="24" y="30" width="10" height="24" fill={`url(#m${id})`} stroke="#1a0f08" strokeWidth="1.5" transform="skewY(-6) translate(0,6)" />
      <rect x="86" y="30" width="10" height="24" fill={`url(#m${id})`} stroke="#1a0f08" strokeWidth="1.5" transform="skewY(6) translate(0,-6)" />
      <path d="M20 54 Q20 26 60 26 Q100 26 100 54" fill="none" stroke={`url(#m${id})`} strokeWidth="5" />
      {/* lock */}
      <rect x="52" y="58" width="16" height="20" rx="2" fill={`url(#m${id})`} stroke="#1a0f08" strokeWidth="2" />
      <circle cx="60" cy="66" r="3" fill="#1a0f08" />
      <rect x="59" y="66" width="2" height="7" fill="#1a0f08" />
      {tier === 5 && (
        <g transform="translate(40 2) scale(0.34)" stroke="#78350f" strokeWidth="6">
          <path d="M10 70 L10 20 L40 44 L60 6 L80 44 L110 20 L110 70 Z" fill={`url(#m${id})`} />
        </g>
      )}
      <g fill="#fff" opacity="0.9">
        <rect x="30" y="36" width="3" height="3" />
        <rect x="88" y="44" width="3" height="3" />
        {tier >= 3 && <rect x="74" y="30" width="3" height="3" />}
      </g>
    </>
  );
}

function Vault({ tier, id }: { tier: number; id: string }) {
  const p: Palette = { hi: "#a7f3d0", mid: "#10b981", lo: "#064e3b", glow: "#34d399" };
  const steel: Palette = { hi: "#e2e8f0", mid: "#64748b", lo: "#1e293b", glow: "#34d399" };
  const gems = Math.min(tier + 1, 5);
  return (
    <>
      <Defs id={id} p={p} />
      <linearGradient id={`k${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={steel.hi} />
        <stop offset="0.4" stopColor={steel.mid} />
        <stop offset="1" stopColor={steel.lo} />
      </linearGradient>
      <ellipse cx="60" cy="109" rx="42" ry="6" fill="#000" opacity="0.45" />
      <circle cx="60" cy="62" r="52" fill={`url(#o${id})`} />
      {/* isometric block */}
      <path d="M60 18 L100 34 L100 90 L60 106 L20 90 L20 34 Z" fill={`url(#k${id})`} stroke="#0b1220" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M60 18 L100 34 L60 50 L20 34 Z" fill={steel.hi} opacity="0.55" />
      <path d="M60 50 L100 34 L100 90 L60 106 Z" fill="#000" opacity="0.28" />
      <path d="M28 40 L28 86 L56 98 L56 54 Z" fill="none" stroke="#0b1220" strokeWidth="2" opacity="0.8" />
      {/* door + dial */}
      <path d="M26 44 L26 84 L58 96 L58 56 Z" fill={`url(#m${id})`} stroke="#022c22" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="42" cy="70" r="9" fill="#022c22" stroke={p.hi} strokeWidth="2" />
      <circle cx="42" cy="70" r="3.5" fill={p.hi} />
      <path d="M42 62v-3M42 78v3M34 70h-3M50 70h3" stroke={p.hi} strokeWidth="2" />
      {/* emerald gems on the lid */}
      {Array.from({ length: gems }).map((_, i) => {
        const x = 60 - (gems - 1) * 7 + i * 14;
        return (
          <g key={i} transform={`translate(${x} ${30 - (i % 2) * 4})`}>
            <path d="M0 -8 L7 0 L0 8 L-7 0 Z" fill={`url(#m${id})`} stroke="#022c22" strokeWidth="1.8" />
            <path d="M0 -8 L7 0 L0 0 Z" fill="#fff" opacity="0.5" />
          </g>
        );
      })}
      {/* $ stamp */}
      <text x="80" y="76" textAnchor="middle" fontSize="20" fontWeight="900" fill={p.hi} stroke="#022c22" strokeWidth="1.2" transform="skewY(-12)" fontFamily="ui-monospace,monospace">$</text>
    </>
  );
}

function Crown({ tier, id }: { tier: number; id: string }) {
  const p = CROWN[tier] ?? CROWN[0];
  const jewels = Math.min(tier + 1, 5);
  const tips = [18, 39, 60, 81, 102];
  return (
    <>
      <Defs id={id} p={p} />
      <ellipse cx="60" cy="106" rx="38" ry="6" fill="#000" opacity="0.45" />
      <circle cx="60" cy="60" r="52" fill={`url(#o${id})`} />
      <g stroke="#1a0f08" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M18 88 L12 34 L38 58 L48 26 L60 56 L72 26 L82 58 L108 34 L102 88 Z" fill={`url(#m${id})`} />
        <path d="M18 88 L12 34 L38 58 L28 88Z" fill="#000" opacity="0.18" stroke="none" />
        <rect x="16" y="84" width="88" height="16" rx="2" fill={`url(#s${id})`} />
        <rect x="16" y="84" width="88" height="4" fill="#fff" opacity="0.4" stroke="none" />
      </g>
      {[12, 48, 72, 108].map((x, i) => (
        <circle key={x} cx={x} cy={i === 0 || i === 3 ? 32 : 24} r="5" fill={p.hi} stroke="#1a0f08" strokeWidth="2" />
      ))}
      <circle cx="60" cy="52" r="5" fill={p.hi} stroke="#1a0f08" strokeWidth="2" />
      {tips.slice(0, jewels).map((x, i) => (
        <g key={x} transform={`translate(${x} 92)`}>
          <path d="M0 -5 L5 0 L0 5 L-5 0 Z" fill={["#ef4444", "#22d3ee", "#a78bfa", "#34d399", "#fde047"][i]} stroke="#1a0f08" strokeWidth="1.5" />
        </g>
      ))}
      <path d="M50 70 L60 60 L70 70 L60 80 Z" fill={tier === 6 ? "#ef4444" : "#8b5cf6"} stroke="#1a0f08" strokeWidth="2" />
      <path d="M60 60 L70 70 L60 70 Z" fill="#fff" opacity="0.45" />
    </>
  );
}

function Key({ tier, id }: { tier: number; id: string }) {
  const p = KEY[tier] ?? KEY[0];
  return (
    <>
      <Defs id={id} p={p} />
      <circle cx="60" cy="60" r="54" fill={`url(#o${id})`} />
      <g filter={`url(#b${id})`} opacity="0.8">
        <circle cx="38" cy="38" r="20" fill={p.glow} opacity="0.5" />
      </g>
      <g transform="rotate(-38 60 60)" stroke="#0b0712" strokeWidth="2.5" strokeLinejoin="round">
        <circle cx="26" cy="60" r="19" fill={`url(#m${id})`} />
        <circle cx="26" cy="60" r="8" fill="#0b0712" />
        <circle cx="26" cy="60" r="8" fill="none" stroke={p.hi} strokeWidth="1.5" />
        <rect x="42" y="55" width="62" height="10" fill={`url(#m${id})`} />
        <rect x="42" y="55" width="62" height="3" fill="#fff" opacity="0.5" stroke="none" />
        <rect x="84" y="62" width="9" height="16" fill={`url(#m${id})`} />
        <rect x="97" y="62" width="9" height="11" fill={`url(#m${id})`} />
        <rect x="70" y="62" width="8" height="8" fill={`url(#m${id})`} />
        <rect x="102" y="52" width="6" height="16" fill={`url(#s${id})`} />
      </g>
      <g fill="#fff">
        <path d="M96 20 L98 26 L104 28 L98 30 L96 36 L94 30 L88 28 L94 26 Z" opacity="0.95" />
        <path d="M20 96 L21.5 100 L26 101.5 L21.5 103 L20 107 L18.5 103 L14 101.5 L18.5 100 Z" opacity="0.8" />
      </g>
    </>
  );
}

function Shard({ tier, id }: { tier: number; id: string }) {
  const p: Palette = { hi: "#f3e8ff", mid: "#8b5cf6", lo: "#3b0764", glow: "#a78bfa" };
  const clusters = [
    { x: 60, y: 100, h: 74, w: 22, r: 0 },
    { x: 38, y: 102, h: 48, w: 16, r: -22 },
    { x: 82, y: 102, h: 52, w: 16, r: 24 },
    { x: 24, y: 104, h: 30, w: 12, r: -42 },
    { x: 96, y: 104, h: 32, w: 12, r: 44 },
  ].slice(0, Math.min(2 + tier, 5));
  const order = [1, 2, 0, 3, 4].filter((i) => i < clusters.length);
  return (
    <>
      <Defs id={id} p={p} />
      <ellipse cx="60" cy="108" rx="40" ry="6" fill="#000" opacity="0.45" />
      <circle cx="60" cy="62" r="52" fill={`url(#o${id})`} />
      {order.map((i) => {
        const c = clusters[i];
        return (
          <g key={i} transform={`translate(${c.x} ${c.y}) rotate(${c.r})`} stroke="#1e0a3c" strokeWidth="2.2" strokeLinejoin="round">
            <path d={`M${-c.w / 2} 0 L${-c.w / 2 + 2} ${-c.h * 0.72} L0 ${-c.h} L${c.w / 2 - 2} ${-c.h * 0.72} L${c.w / 2} 0 Z`} fill={`url(#m${id})`} />
            <path d={`M0 ${-c.h} L${c.w / 2 - 2} ${-c.h * 0.72} L${c.w / 2} 0 L0 0 Z`} fill="#000" opacity="0.28" stroke="none" />
            <path d={`M${-c.w / 2 + 3} ${-c.h * 0.6} L0 ${-c.h + 4} L0 ${-c.h * 0.2} Z`} fill="#fff" opacity="0.28" stroke="none" />
          </g>
        );
      })}
      <g fill="#fff">
        <path d="M100 22 L102 28 L108 30 L102 32 L100 38 L98 32 L92 30 L98 28 Z" />
        <path d="M18 40 L19.5 44 L24 45.5 L19.5 47 L18 51 L16.5 47 L12 45.5 L16.5 44 Z" opacity="0.8" />
      </g>
    </>
  );
}

export function ProductArt({ kind, tier, className = "" }: { kind: ArtKind; tier: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true" focusable="false">
      {kind === "chest" && <Chest tier={tier} id={id} />}
      {kind === "vault" && <Vault tier={tier} id={id} />}
      {kind === "crown" && <Crown tier={tier} id={id} />}
      {kind === "key" && <Key tier={tier} id={id} />}
      {kind === "shard" && <Shard tier={tier} id={id} />}
    </svg>
  );
}
