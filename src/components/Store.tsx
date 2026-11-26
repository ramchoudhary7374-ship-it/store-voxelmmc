"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Heart, Lock, Scale, ShoppingCart, Sparkles, Swords, Sword } from "lucide-react";
import type { CategoryId, PublicCatalog, ServerId } from "@/lib/catalog-types";
import { DONATION_MAX_INR, DONATION_MIN_INR } from "@/lib/catalog-types";
import { cartCount, cartTotalInr, EMPTY_CART, inr, isHighlight, lineKey, productMap, useReducedMotion, type CartState } from "@/lib/client-utils";
import { NOTE_MAX_LENGTH } from "@/lib/validation";
import { CartDrawer } from "./CartDrawer";
import { DiscordIcon, InstagramIcon, YouTubeIcon } from "./BrandIcons";
import { Embers } from "./Embers";
import { Emblem } from "./Emblem";
import { Hero } from "./Hero";
import { RecentPurchases, TopSupporters } from "./LiveFeeds";
import { ProductCard } from "./ProductCard";
import { RankModal } from "./RankModal";
import { AccountWidget, SocialWidget, type Account } from "./Sidebar";

type Tab = "featured" | "survival" | "lifesteal" | "support";
const TABS: { id: Tab; label: string }[] = [
  { id: "featured", label: "All Featured" },
  { id: "survival", label: "Survival SMP" },
  { id: "lifesteal", label: "Lifesteal S2" },
  { id: "support", label: "Support & Donate" },
];

const EXTERNAL = [
  { label: "YouTube", href: "https://www.youtube.com/channel/UCdNZnu_tmvTwpZR4f1cpMxA", Icon: YouTubeIcon },
  { label: "Instagram", href: "https://www.instagram.com/voxelmmc/", Icon: InstagramIcon },
  { label: "Discord", href: "https://discord.gg/4k7E9VSDyf", Icon: DiscordIcon },
] as const;

const LS_CART = "voxel.cart.v1";
const LS_ACCOUNT = "voxel.account.v1";

interface Toast { id: number; text: string }

export function Store({ catalog, checkoutAvailable }: { catalog: PublicCatalog; checkoutAvailable: boolean }) {
  const map = useMemo(() => productMap(catalog), [catalog]);
  const [tab, setTab] = useState<Tab>("featured");
  const [cart, setCartState] = useState<CartState>(EMPTY_CART);
  const [cartOpen, setCartOpen] = useState(false);
  const [rankOpen, setRankOpen] = useState(false);
  const [account, setAccount] = useState<Account>({ name: "", edition: "java" });
  const [note, setNote] = useState("");
  const [publicDisplay, setPublicDisplay] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const hydrated = useRef(false);
  const toastId = useRef(0);
  const reduced = useReducedMotion();
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Restore cart + account after hydration (kept off the server render to avoid mismatches).
  useEffect(() => {
    Promise.resolve().then(() => {
      try {
        const c = JSON.parse(localStorage.getItem(LS_CART) ?? "null") as CartState | null;
        if (c && Array.isArray(c.lines)) {
          const lines = c.lines.filter((l) => map.has(l.productId) && Number.isInteger(l.quantity) && l.quantity >= 1 && l.quantity <= 5);
          setCartState({ lines, donationInr: Number.isInteger(c.donationInr) ? c.donationInr : undefined });
        }
        const a = JSON.parse(localStorage.getItem(LS_ACCOUNT) ?? "null") as Account | null;
        if (a && typeof a.name === "string" && (a.edition === "java" || a.edition === "bedrock")) setAccount({ name: a.name.slice(0, 32), edition: a.edition });
      } catch { /* ignore corrupt storage */ }
      hydrated.current = true;
    });
  }, [map]);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      localStorage.setItem(LS_CART, JSON.stringify(cart));
      localStorage.setItem(LS_ACCOUNT, JSON.stringify(account));
    } catch { /* storage unavailable */ }
  }, [cart, account]);

  const toast = useCallback((text: string) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  const setCart = useCallback((c: CartState) => setCartState(c), []);

  const add = useCallback(
    (productId: string, variantId?: string) => {
      const p = map.get(productId);
      if (!p) return;
      const v = p.variants ? (variantId ?? p.variants[0].id) : undefined;
      const key = lineKey({ productId, variantId: v });
      const existing = cart.lines.find((l) => lineKey(l) === key);
      if (existing && existing.quantity >= 5) {
        toast(`You can buy up to 5 of ${p.name} per order.`);
        return;
      }
      setCartState({
        ...cart,
        lines: existing ? cart.lines.map((l) => (lineKey(l) === key ? { ...l, quantity: l.quantity + 1 } : l)) : [...cart.lines, { productId, variantId: v, quantity: 1 }],
      });
      toast(`Added ${p.name}${v && p.variants ? ` (${p.variants.find((x) => x.id === v)?.label})` : ""} to your cart`);
    },
    [cart, map, toast],
  );

  const byCategory = (cat: CategoryId) => catalog.products.filter((p) => p.category === cat);
  const ranks = byCategory("lifesteal-ranks");
  const count = cartCount(cart);

  function goShop() {
    document.getElementById("store-top")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }
  function selectTab(t: Tab, scroll = false) {
    setTab(t);
    if (scroll) goShop();
  }
  function onTabKey(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const n = e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    selectTab(TABS[n].id);
    tabRefs.current[TABS[n].id]?.focus();
  }

  const grid = (cat: CategoryId) => (
    <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {byCategory(cat).map((p, i) => (
        <ProductCard key={p.id} product={p} onAdd={add} index={i} />
      ))}
    </div>
  );

  const heading = (title: string, sub?: string, extra?: React.ReactNode) => (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-2xl font-black text-white sm:text-3xl">
          <span className="gold-text">{title}</span>
        </h2>
        {sub && <p className="mt-1 text-sm text-slate-400">{sub}</p>}
      </div>
      {extra}
    </div>
  );

  return (
    <div className="relative z-10">
      <Embers />

      {/* ---------- NAV ---------- */}
      <header className="glass sticky top-0 z-40 border-b border-amber-300/25 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.9),0_1px_0_rgba(253,224,71,0.35)]">
        <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-2.5">
          <a href="#store-top" onClick={(e) => { e.preventDefault(); selectTab("featured", true); }} className="flex shrink-0 items-center gap-2" aria-label="VOXELMMC store home">
            <Emblem size={38} />
            <span className="gold-text pixel hidden text-sm sm:inline">VOXELMMC</span>
          </a>

          <nav aria-label="Store sections" className="mx-2 hidden min-w-0 flex-1 items-center gap-1 md:flex">
            <div role="tablist" aria-label="Store sections" className="flex items-center gap-1">
              {TABS.map((t, i) => (
                <TabButton key={t.id} tab={t} active={tab === t.id} onSelect={() => selectTab(t.id)} onKeyDown={(e) => onTabKey(e, i)} refCb={(el) => { tabRefs.current[t.id] = el; }} />
              ))}
            </div>
            <span className="mx-1 h-6 w-px bg-white/15" aria-hidden />
            <ul className="flex items-center gap-1">
              {EXTERNAL.map(({ label, href, Icon }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="btn-ghost !min-h-[40px] !gap-1.5 !px-2.5 text-sm" aria-label={`${label} (opens in a new tab)`}>
                    <Icon className="h-4 w-4" /> <span className="hidden xl:inline">{label}</span>
                  </a>
                </li>
              ))}
              <li>
                <button type="button" disabled aria-disabled="true" className="inline-flex min-h-[40px] cursor-not-allowed items-center gap-1.5 rounded-xl border border-dashed border-white/15 px-3 text-sm font-bold text-slate-500">
                  <Lock className="h-3.5 w-3.5" aria-hidden /> Voting • Coming Soon
                </button>
              </li>
            </ul>
          </nav>

          <div className="ml-auto flex items-center gap-2 md:ml-0">
            <ul className="flex items-center gap-1 md:hidden">
              {EXTERNAL.map(({ label, href, Icon }) => (
                <li key={label}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="btn-ghost !min-h-[44px] !min-w-[44px] !p-0" aria-label={`${label} (opens in a new tab)`}>
                    <Icon className="h-5 w-5" />
                  </a>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setCartOpen(true)} className={`btn-gold ${count > 0 ? "cart-glow" : ""}`} aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}>
              <ShoppingCart className="h-5 w-5" aria-hidden />
              <span className="hidden sm:inline">Cart</span>
              <span className="grid min-w-[22px] place-items-center rounded-full bg-black/80 px-1.5 text-xs font-black text-amber-300 tabular-nums">{count}</span>
              {count > 0 && <span className="hidden text-sm sm:inline tabular-nums">· {inr(cartTotalInr(map, cart))}</span>}
            </button>
          </div>
        </div>

        {/* mobile tab strip */}
        <nav aria-label="Store sections" className="scroll-hide border-t border-white/5 md:hidden">
          <div role="tablist" aria-label="Store sections" className="scroll-hide flex gap-1 overflow-x-auto px-3 py-1.5">
            {TABS.map((t, i) => (
              <TabButton key={t.id} tab={t} active={tab === t.id} onSelect={() => selectTab(t.id)} onKeyDown={(e) => onTabKey(e, i)} compact />
            ))}
            <span className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-dashed border-white/15 px-3 text-sm font-bold text-slate-500" aria-disabled="true">
              <Lock className="h-3.5 w-3.5" aria-hidden /> Voting • Coming Soon
            </span>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 pb-20 pt-6">
        <Hero onShop={goShop} onToast={toast} />

        <div className="mt-6"><RecentPurchases /></div>

        <div id="store-top" className="mt-8 grid scroll-mt-32 gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={tab}
                role="tabpanel"
                id={`panel-${tab}`}
                aria-label={TABS.find((t) => t.id === tab)?.label}
                tabIndex={-1}
                initial={reduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="focus:outline-none"
              >
                {tab === "featured" && (
                  <div className="grid gap-10">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <PortalCard icon={<Swords className="h-6 w-6" aria-hidden />} title="Survival SMP" text="Coins & economy to spend in /coinshop — ranks, spawners and keys." tone="gold" onClick={() => selectTab("survival", true)} />
                      <PortalCard icon={<Sword className="h-6 w-6" aria-hidden />} title="Lifesteal Season 2" text="Ranks, crate keys, coins and shards for the hearts-on-the-line server." tone="amethyst" onClick={() => selectTab("lifesteal", true)} />
                    </div>
                    <section aria-labelledby="featured-title">
                      <h2 id="featured-title" className="sr-only">Featured items</h2>
                      {heading("Featured artifacts", "Highlighted picks from both servers — prices exactly as listed.")}
                      <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                        {catalog.products.filter(isHighlight).map((p, i) => (
                          <ProductCard key={p.id} product={p} onAdd={add} index={i} />
                        ))}
                      </div>
                    </section>
                    <HowItWorks />
                    <TopSupporters />
                  </div>
                )}

                {tab === "survival" && (
                  <div className="grid gap-10">
                    <p className="panel rounded-2xl border-amber-300/40 bg-gradient-to-r from-amber-500/10 to-transparent p-4 text-sm font-semibold leading-relaxed text-amber-100 sm:text-base">{catalog.survivalBanner}</p>
                    <section aria-labelledby="sv-coins">
                      {heading("Survival Coins")}
                      <span id="sv-coins" className="sr-only">Survival Coins</span>
                      {grid("survival-coins")}
                    </section>
                    <section aria-labelledby="sv-money">
                      {heading("Survival Economy / Money")}
                      <span id="sv-money" className="sr-only">Survival Economy / Money</span>
                      {grid("survival-money")}
                    </section>
                  </div>
                )}

                {tab === "lifesteal" && (
                  <div className="grid gap-10">
                    <section>
                      {heading("Lifesteal Ranks", undefined, (
                        <button type="button" className="btn-ghost" onClick={() => setRankOpen(true)}>
                          <Scale className="h-4 w-4" aria-hidden /> Compare rank perks
                        </button>
                      ))}
                      {grid("lifesteal-ranks")}
                    </section>
                    <section>
                      {heading("Lifesteal Crate Keys", "Pick a bundle size on each key.")}
                      {grid("lifesteal-keys")}
                    </section>
                    <section>
                      {heading("Lifesteal Coins")}
                      {grid("lifesteal-coins")}
                    </section>
                    <section>
                      {heading("Lifesteal Shards")}
                      {grid("lifesteal-shards")}
                    </section>
                  </div>
                )}

                {tab === "support" && (
                  <SupportPanel
                    min={catalog.donation.min}
                    max={catalog.donation.max}
                    presets={catalog.donation.presets}
                    note={note}
                    onNote={setNote}
                    current={cart.donationInr}
                    onAdd={(amount) => {
                      setCartState({ ...cart, donationInr: amount });
                      toast(`Added ${inr(amount)} donation to your cart`);
                      setCartOpen(true);
                    }}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          <aside className="grid content-start gap-6 lg:sticky lg:top-28 lg:self-start" aria-label="Account and community">
            <AccountWidget account={account} onChange={setAccount} />
            <SocialWidget />
          </aside>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/10 bg-black/40 px-4 py-8 text-center text-xs text-slate-400">
        <p className="mx-auto max-w-2xl leading-relaxed">
          VOXELMMC Store · store.voxelmmc.fun · All prices in Indian rupees (₹) · Payments by UPI only · We never ask for your Minecraft password.
          VOXELMMC is not affiliated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Synergies AB.
        </p>
      </footer>

      <RankModal open={rankOpen} onOpenChange={setRankOpen} ranks={ranks} onAdd={(id) => add(id)} />
      <CartDrawer
        open={cartOpen}
        onOpenChange={setCartOpen}
        api={{ cart, setCart, map, add }}
        account={account}
        onAccount={setAccount}
        note={note}
        onNote={setNote}
        publicDisplay={publicDisplay}
        onPublicDisplay={setPublicDisplay}
        checkoutAvailable={checkoutAvailable}
      />

      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite" aria-atomic="false">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} className="glass pointer-events-auto max-w-[92vw] rounded-xl border border-amber-300/40 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_12px_30px_-8px_rgba(0,0,0,0.9),0_0_20px_-6px_rgba(245,158,11,0.6)]">
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function TabButton({ tab, active, onSelect, onKeyDown, refCb, compact }: { tab: { id: Tab; label: string }; active: boolean; onSelect: () => void; onKeyDown: (e: React.KeyboardEvent) => void; refCb?: (el: HTMLButtonElement | null) => void; compact?: boolean }) {
  return (
    <button
      ref={refCb}
      type="button"
      role="tab"
      id={`tab-${tab.id}${compact ? "-m" : ""}`}
      aria-selected={active}
      aria-controls={`panel-${tab.id}`}
      tabIndex={active ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={`relative inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-xl px-3.5 text-sm font-extrabold tracking-wide transition ${active ? "bg-gradient-to-b from-amber-400/25 to-amber-600/10 text-amber-200 shadow-[inset_0_1px_0_rgba(253,224,71,0.5),0_0_22px_-6px_rgba(245,158,11,0.7)]" : "text-slate-300 hover:bg-white/5 hover:text-white"}`}
    >
      {tab.label}
      {active && <span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded bg-[image:var(--gold-grad)]" />}
    </button>
  );
}

function PortalCard({ icon, title, text, tone, onClick }: { icon: React.ReactNode; title: string; text: string; tone: "gold" | "amethyst"; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`panel ${tone === "amethyst" ? "panel-amethyst" : ""} group flex items-center gap-4 p-4 text-left transition hover:-translate-y-0.5`}>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${tone === "amethyst" ? "bg-violet-500/20 text-violet-200" : "bg-amber-400/15 text-amber-300"}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-black text-white">{title}</span>
        <span className="block text-sm text-slate-400">{text}</span>
      </span>
      <ArrowRight className="h-5 w-5 text-slate-400 transition group-hover:translate-x-1 group-hover:text-amber-300" aria-hidden />
    </button>
  );
}

function HowItWorks() {
  const steps = [
    ["1", "Pick your items", "Add ranks, keys, coins or shards to your cart."],
    ["2", "Enter your name", "Java or Bedrock — exactly as it appears in game."],
    ["3", "Pay with UPI", "Review the exact total and pay in any UPI app."],
    ["4", "Delivered in-game", "Only after our server verifies your payment."],
  ];
  return (
    <section aria-labelledby="how-title" className="panel p-5">
      <h2 id="how-title" className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-amber-300"><Sparkles className="h-4 w-4" aria-hidden /> How it works</h2>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map(([n, t, d]) => (
          <li key={n} className="rounded-xl border border-white/10 bg-black/25 p-3">
            <span className="pixel grid h-8 w-8 place-items-center rounded-md bg-[image:var(--gold-grad)] text-xs text-amber-950">{n}</span>
            <p className="mt-2 font-extrabold text-white">{t}</p>
            <p className="text-sm text-slate-400">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SupportPanel({ min, max, presets, note, onNote, current, onAdd }: { min: number; max: number; presets: number[]; note: string; onNote: (n: string) => void; current?: number; onAdd: (amount: number) => void }) {
  const [preset, setPreset] = useState<number | null>(100);
  const [custom, setCustom] = useState("");
  const customActive = custom.trim() !== "";
  const customNum = /^\d+$/.test(custom.trim()) ? Number(custom.trim()) : NaN;
  const customValid = Number.isInteger(customNum) && customNum >= min && customNum <= max;
  const amount = customActive ? (customValid ? customNum : null) : preset;
  return (
    <section aria-labelledby="support-title" className="panel panel-amethyst p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-rose-500/15 text-rose-300"><Heart className="h-6 w-6" aria-hidden /></span>
        <div>
          <h2 id="support-title" className="text-2xl font-black text-white sm:text-3xl"><span className="gold-text">Support &amp; Donate</span></h2>
          <p className="text-sm text-slate-400">Help keep VOXELMMC running. Donations are voluntary and don’t grant any in-game items.</p>
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="text-xs font-bold uppercase tracking-wider text-slate-300">Choose an amount</legend>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {presets.map((p) => {
            const on = !customActive && preset === p;
            return (
              <button key={p} type="button" aria-pressed={on} onClick={() => { setPreset(p); setCustom(""); }} className={`min-h-[52px] rounded-xl border text-lg font-black tabular-nums transition ${on ? "border-amber-300 bg-[image:var(--gold-grad)] text-amber-950 shadow-[0_0_24px_-6px_rgba(245,158,11,0.9)]" : "border-white/15 bg-black/30 text-white hover:border-amber-300/60"}`}>
                {inr(p)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-4 max-w-xs">
        <label htmlFor="custom-amount" className="text-xs font-bold uppercase tracking-wider text-slate-300">Custom amount (₹{min}–₹{max.toLocaleString("en-IN")})</label>
        <div className="relative mt-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden>₹</span>
          <input id="custom-amount" className="field !pl-8" inputMode="numeric" pattern="[0-9]*" placeholder="Whole rupees" value={custom} onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, "").slice(0, 6))} aria-invalid={customActive && !customValid} aria-describedby="custom-help" />
        </div>
        <p id="custom-help" className={`mt-1 text-xs ${customActive && !customValid ? "text-rose-300" : "text-slate-500"}`} role={customActive && !customValid ? "alert" : undefined}>
          {customActive && !customValid ? `Enter a whole number from ${min} to ${max.toLocaleString("en-IN")}.` : "Whole rupees only."}
        </p>
      </div>

      <div className="mt-4">
        <label htmlFor="support-note" className="text-xs font-bold uppercase tracking-wider text-slate-300">Supporter note <span className="text-slate-500">(optional)</span></label>
        <textarea id="support-note" className="field mt-1 min-h-[84px] resize-y" maxLength={NOTE_MAX_LENGTH} value={note} onChange={(e) => onNote(e.target.value.replace(/[\r\n]+/g, " "))} placeholder="Say something nice — plain text only" />
        <p className="mt-1 text-right text-xs text-slate-500">{note.length}/{NOTE_MAX_LENGTH}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-gold" disabled={amount === null} onClick={() => amount !== null && onAdd(amount)}>
          <Heart className="h-4 w-4" aria-hidden /> {amount === null ? "Choose an amount" : `Add ${inr(amount)} donation to cart`}
        </button>
        {current ? <span className="text-sm text-emerald-300">Currently in cart: {inr(current)}</span> : null}
      </div>
    </section>
  );
}

export type { ServerId };
