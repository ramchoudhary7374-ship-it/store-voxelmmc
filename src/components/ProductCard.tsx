"use client";

import { useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import type { PublicProduct } from "@/lib/catalog-types";
import { inr, ribbonFor, unitPriceInr, useFinePointer } from "@/lib/client-utils";
import { ProductArt } from "./ProductArt";

const CATEGORY_EYEBROW: Record<string, string> = {
  "survival-coins": "Survival Coins",
  "survival-money": "Survival Economy",
  "lifesteal-ranks": "Lifesteal Rank",
  "lifesteal-keys": "Lifesteal Crate Key",
  "lifesteal-coins": "Lifesteal Coins",
  "lifesteal-shards": "Lifesteal Shards",
};

export function ProductCard({
  product,
  onAdd,
  index = 0,
}: {
  product: PublicProduct;
  onAdd: (productId: string, variantId?: string) => void;
  index?: number;
}) {
  const fine = useFinePointer();
  const ref = useRef<HTMLDivElement>(null);
  const [variantId, setVariantId] = useState(product.variants?.[0]?.id);
  const [added, setAdded] = useState(false);
  const ribbon = ribbonFor(product.label);
  const saveChip = product.label?.startsWith("SAVE") ? product.label : null;
  const price = unitPriceInr(product, variantId);
  const accent = product.server === "lifesteal" ? "panel-amethyst" : "";

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!fine || !el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.classList.remove("tilt-rest");
    el.style.setProperty("--ry", `${((x - 0.5) * 9).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${((0.5 - y) * 7).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
  }
  function leave() {
    const el = ref.current;
    if (!el) return;
    el.classList.add("tilt-rest");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  }

  function add() {
    onAdd(product.id, variantId);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  }

  return (
    <article
      ref={ref}
      onPointerMove={move}
      onPointerLeave={leave}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className={`panel ${accent} rise tilt ${fine ? "tilt-on sheen sheen-on" : ""} flex flex-col p-4 pt-5`}
      aria-label={product.name}
    >
      {ribbon && <span className={`ribbon ${ribbon.tone === "amethyst" ? "ribbon-amethyst" : ribbon.tone === "emerald" ? "ribbon-emerald" : ""}`}>{ribbon.text}</span>}

      <div className="relative mx-auto -mt-1 grid h-36 w-full place-items-center rounded-xl bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.07),transparent_65%)]">
        <div className="h-32 w-32 drop-shadow-[0_12px_14px_rgba(0,0,0,0.55)] transition-transform duration-300 [transform:translateZ(30px)]">
          <ProductArt kind={product.art.kind} tier={product.art.tier} className="h-full w-full" />
        </div>
      </div>

      <p className="mt-2 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-amber-300/80">{CATEGORY_EYEBROW[product.category]}</p>
      <h3 className="mt-0.5 text-lg font-extrabold leading-tight text-white">{product.name}</h3>
      {product.detail && <p className="mt-1 text-sm leading-snug text-slate-300">{product.detail}</p>}

      {product.perks && (
        <ul className="mt-3 grid gap-1 text-sm text-slate-200">
          {product.perks.map((perk) => (
            <li key={perk} className="flex items-start gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />
              <span>{perk}</span>
            </li>
          ))}
        </ul>
      )}

      {product.variants && (
        <fieldset className="mt-3">
          <legend className="sr-only">Bundle size for {product.name}</legend>
          <div className="grid gap-1.5">
            {product.variants.map((v) => {
              const selected = v.id === variantId;
              return (
                <label
                  key={v.id}
                  className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm transition ${selected ? "border-amber-300/80 bg-amber-400/10 text-white" : "border-white/10 bg-black/20 text-slate-300 hover:border-white/30"}`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      className="accent-amber-400"
                      name={`variant-${product.id}`}
                      value={v.id}
                      checked={selected}
                      onChange={() => setVariantId(v.id)}
                    />
                    {v.label}
                  </span>
                  <span className="font-bold tabular-nums">{inr(v.priceInr)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
        <div>
          <p className="gold-text text-3xl font-black tabular-nums leading-none" aria-label={`Price ${inr(price)}`}>
            {inr(price)}
          </p>
          {saveChip && <span className="chip-save mt-2">{saveChip}</span>}
        </div>
        <button type="button" className="btn-gold shrink-0" onClick={add} aria-label={`Add ${product.name} to cart`}>
          {added ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
          {added ? "Added" : "Add"}
        </button>
      </div>
    </article>
  );
}
