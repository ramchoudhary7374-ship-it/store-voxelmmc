import { useId } from "react";

/** Original VOXELMMC emblem: a blocky crown over a crossed voxel sword. */
export function Emblem({ size = 120, className = "" }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      className={className}
      role="img"
      aria-label="VOXELMMC crown and sword emblem"
    >
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fde047" />
          <stop offset="0.5" stopColor="#f59e0b" />
          <stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#64748b" />
        </linearGradient>
        <radialGradient id={`h${id}`} cx="50%" cy="45%" r="55%">
          <stop offset="0" stopColor="#f59e0b" stopOpacity="0.5" />
          <stop offset="1" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="64" cy="66" r="60" fill={`url(#h${id})`} />
      {/* sword blade (pixel steps) */}
      <g>
        <rect x="58" y="34" width="12" height="60" fill={`url(#b${id})`} />
        <rect x="62" y="34" width="4" height="60" fill="#f8fafc" opacity="0.7" />
        <rect x="60" y="28" width="8" height="8" fill="#e2e8f0" />
        <rect x="62" y="22" width="4" height="8" fill="#f8fafc" />
        {/* guard */}
        <rect x="40" y="94" width="48" height="8" fill={`url(#g${id})`} stroke="#78350f" strokeWidth="2" />
        <rect x="36" y="92" width="8" height="12" fill={`url(#g${id})`} stroke="#78350f" strokeWidth="2" />
        <rect x="84" y="92" width="8" height="12" fill={`url(#g${id})`} stroke="#78350f" strokeWidth="2" />
        {/* grip + pommel */}
        <rect x="60" y="102" width="8" height="14" fill="#7c2d12" stroke="#431407" strokeWidth="2" />
        <rect x="58" y="114" width="12" height="8" fill={`url(#g${id})`} stroke="#78350f" strokeWidth="2" />
      </g>
      {/* crown */}
      <g stroke="#78350f" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M26 66 L26 32 L42 46 L52 24 L64 44 L76 24 L86 46 L102 32 L102 66 Z" fill={`url(#g${id})`} />
        <rect x="26" y="62" width="76" height="12" fill={`url(#g${id})`} />
        <rect x="26" y="62" width="76" height="3" fill="#fff7c2" opacity="0.65" stroke="none" />
      </g>
      <rect x="22" y="26" width="9" height="9" fill="#8b5cf6" stroke="#4c1d95" strokeWidth="2" />
      <rect x="53" y="18" width="9" height="9" fill="#10b981" stroke="#064e3b" strokeWidth="2" />
      <rect x="66" y="18" width="9" height="9" fill="#10b981" stroke="#064e3b" strokeWidth="2" />
      <rect x="97" y="26" width="9" height="9" fill="#8b5cf6" stroke="#4c1d95" strokeWidth="2" />
      <rect x="58" y="50" width="12" height="12" fill="#a78bfa" stroke="#4c1d95" strokeWidth="2" transform="rotate(45 64 56)" />
      <rect x="44" y="65" width="8" height="6" fill="#10b981" />
      <rect x="76" y="65" width="8" height="6" fill="#10b981" />
    </svg>
  );
}

/** Original royal-knight avatar used when a skin image can't be loaded. */
export function KnightAvatar({ className = "", label = "Royal knight placeholder avatar" }: { className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width="64" height="64" fill="#1b2140" />
      <rect y="44" width="64" height="20" fill="#0f1426" />
      {/* plume */}
      <rect x="28" y="2" width="8" height="8" fill="#ef4444" />
      <rect x="32" y="6" width="8" height="6" fill="#b91c1c" />
      {/* helmet */}
      <rect x="16" y="10" width="32" height="30" fill="#94a3b8" />
      <rect x="16" y="10" width="32" height="4" fill="#e2e8f0" />
      <rect x="16" y="36" width="32" height="4" fill="#64748b" />
      <rect x="20" y="22" width="24" height="6" fill="#0b1020" />
      <rect x="30" y="14" width="4" height="26" fill="#cbd5e1" />
      <rect x="23" y="24" width="4" height="2" fill="#fde047" />
      <rect x="37" y="24" width="4" height="2" fill="#fde047" />
      {/* shoulders */}
      <rect x="6" y="44" width="52" height="20" fill="#f59e0b" />
      <rect x="6" y="44" width="52" height="4" fill="#fde047" />
      <rect x="28" y="48" width="8" height="16" fill="#8b5cf6" />
    </svg>
  );
}
