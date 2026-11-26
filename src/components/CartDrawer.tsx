"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Lock, Minus, Plus, ShoppingCart, Smartphone, Trash2, X } from "lucide-react";
import type { PublicProduct } from "@/lib/catalog-types";
import { cartTotalInr, EMPTY_CART, inr, lineKey, newOrderToken, unitPriceInr, type CartState } from "@/lib/client-utils";
import { formatPaiseClient } from "@/lib/format";
import { isValidPlayerName, NOTE_MAX_LENGTH, playerNameError } from "@/lib/validation";
import { ProductArt } from "./ProductArt";
import type { Account } from "./Sidebar";

type Phase = "awaiting_payment" | "expired" | "delivering" | "success" | "delivery_issue" | "failed";
interface OrderView {
  ref: string;
  phase: Phase;
  totalPaise: number;
  payablePaise: number | null;
  playerName: string | null;
  hasGameItems: boolean;
  items: { name: string; quantity: number; unitPricePaise: number }[];
  payment: { checkoutUrl: string | null; upiIntent: string | null; qrUrl: string | null; expiresAt: string | null } | null;
  testMode: boolean;
}

const STORAGE_KEY = "voxel.order";

export interface CartApi {
  cart: CartState;
  setCart: (c: CartState) => void;
  map: Map<string, PublicProduct>;
  add: (productId: string, variantId?: string) => void;
}

function pickUpsell(cart: CartState, map: Map<string, PublicProduct>): { text: string; actionLabel: string; run: (api: CartApi) => void } | null {
  for (const line of cart.lines) {
    const p = map.get(line.productId);
    if (!p?.variants) continue;
    const idx = p.variants.findIndex((v) => v.id === (line.variantId ?? p.variants![0].id));
    const next = p.variants[idx + 1];
    if (next && line.quantity === 1) {
      return {
        text: `${p.name}: the ${next.label} option is ${inr(next.priceInr)}.`,
        actionLabel: `Switch to ${next.label}`,
        run: ({ cart: c, setCart }) =>
          setCart({ ...c, lines: c.lines.map((l) => (lineKey(l) === lineKey(line) ? { ...l, variantId: next.id } : l)) }),
      };
    }
  }
  const hasLifesteal = cart.lines.some((l) => map.get(l.productId)?.server === "lifesteal");
  const hasKey = cart.lines.some((l) => map.get(l.productId)?.category === "lifesteal-keys");
  if (hasLifesteal && !hasKey) {
    const key = map.get("ls-key-party");
    if (key?.variants) {
      const v = key.variants[1];
      return { text: `Popular add-on for Lifesteal: ${key.name} — ${v.label} for ${inr(v.priceInr)}.`, actionLabel: `Add ${key.name} ${v.id}`, run: (api) => api.add(key.id, v.id) };
    }
  }
  const starter = cart.lines.find((l) => l.productId === "sv-coins-starter");
  const warrior = map.get("sv-coins-warrior");
  if (starter && warrior) {
    return { text: `${warrior.name}: ${warrior.detail} for ${inr(warrior.priceInr)} (${warrior.label}).`, actionLabel: `Add ${warrior.name}`, run: (api) => api.add(warrior.id) };
  }
  return null;
}

export function CartDrawer({
  open,
  onOpenChange,
  api,
  account,
  onAccount,
  note,
  onNote,
  publicDisplay,
  onPublicDisplay,
  checkoutAvailable,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  api: CartApi;
  account: Account;
  onAccount: (a: Account) => void;
  note: string;
  onNote: (n: string) => void;
  publicDisplay: boolean;
  onPublicDisplay: (b: boolean) => void;
  checkoutAvailable: boolean;
}) {
  const { cart, setCart, map } = api;
  const [order, setOrder] = useState<OrderView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tokenRef = useRef<{ token: string; key: string } | null>(null);
  const orderTokenRef = useRef<string | null>(null);

  const total = cartTotalInr(map, cart);
  const hasGame = cart.lines.length > 0;
  const name = account.name.trim();
  const nameOk = !hasGame && name === "" ? true : name !== "" && isValidPlayerName(name, account.edition);
  const canPay = (cart.lines.length > 0 || !!cart.donationInr) && nameOk && checkoutAvailable && !busy;
  const upsell = useMemo(() => pickUpsell(cart, map), [cart, map]);

  const clearResume = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    orderTokenRef.current = null;
  }, []);

  const fetchStatus = useCallback(async (token: string): Promise<OrderView | null> => {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(token)}`, { cache: "no-store" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("status");
      return ((await res.json()) as { order: OrderView }).order;
    } catch {
      return undefined as unknown as null;
    }
  }, []);

  // Resume an in-flight order after refresh / returning from the UPI app.
  useEffect(() => {
    let token: string | null = null;
    try { token = localStorage.getItem(STORAGE_KEY); } catch { /* ignore */ }
    if (!token) return;
    orderTokenRef.current = token;
    fetchStatus(token).then((v) => {
      if (v === undefined) return;
      if (!v) return clearResume();
      setOrder(v);
      if (new URLSearchParams(window.location.search).get("payment") === "returned") {
        onOpenChange(true);
        window.history.replaceState(null, "", window.location.pathname);
      }
    });
  }, [fetchStatus, clearResume, onOpenChange]);

  // Poll the protected status endpoint while an order is in flight.
  const phase = order?.phase;
  useEffect(() => {
    if (!phase || phase === "success" || phase === "failed" || phase === "delivery_issue") return;
    const token = orderTokenRef.current;
    if (!token) return;
    const t = window.setInterval(async () => {
      const v = await fetchStatus(token);
      if (v) setOrder(v);
    }, phase === "delivering" ? 5000 : 4000);
    return () => window.clearInterval(t);
  }, [phase, fetchStatus]);

  // Clear the cart once success is confirmed by the server.
  useEffect(() => {
    if (phase === "success") {
      setCart(EMPTY_CART);
      clearResume();
    }
  }, [phase, setCart, clearResume]);

  async function pay() {
    setError(null);
    setBusy(true);
    const payload = {
      edition: account.edition,
      playerName: name || undefined,
      items: cart.lines.map((l) => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })),
      donationInr: cart.donationInr,
      supporterNote: cart.donationInr && note.trim() ? note : undefined,
      publicDisplay,
    };
    const key = JSON.stringify(payload);
    if (!tokenRef.current || tokenRef.current.key !== key) tokenRef.current = { token: newOrderToken(), key };
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, orderToken: tokenRef.current.token }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; order?: OrderView } | null;
      if (!res.ok || !json?.order) {
        setError(json?.error ?? "Something went wrong. You have not been charged.");
        return;
      }
      orderTokenRef.current = tokenRef.current.token;
      try { localStorage.setItem(STORAGE_KEY, tokenRef.current.token); } catch { /* ignore */ }
      setOrder(json.order);
    } catch {
      setError("Network error. You have not been charged — please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function mockPay() {
    const token = orderTokenRef.current;
    if (!token) return;
    await fetch("/api/dev/mock-pay", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderToken: token }) });
    const v = await fetchStatus(token);
    if (v) setOrder(v);
  }

  function startOver() {
    clearResume();
    tokenRef.current = null;
    setOrder(null);
    setError(null);
  }

  const setQty = (l: { productId: string; variantId?: string }, delta: number) =>
    setCart({
      ...cart,
      lines: cart.lines.map((x) => (lineKey(x) === lineKey(l) ? { ...x, quantity: Math.min(5, Math.max(1, x.quantity + delta)) } : x)),
    });
  const remove = (l: { productId: string; variantId?: string }) => setCart({ ...cart, lines: cart.lines.filter((x) => lineKey(x) !== lineKey(l)) });
  const setVariant = (l: { productId: string; variantId?: string }, variantId: string) => {
    const k = `${l.productId}::${variantId}`;
    const exists = cart.lines.find((x) => lineKey(x) === k);
    if (exists) {
      setCart({ ...cart, lines: cart.lines.filter((x) => lineKey(x) !== lineKey(l)).map((x) => (lineKey(x) === k ? { ...x, quantity: Math.min(5, x.quantity + (cart.lines.find((y) => lineKey(y) === lineKey(l))?.quantity ?? 1)) } : x)) });
    } else {
      setCart({ ...cart, lines: cart.lines.map((x) => (lineKey(x) === lineKey(l) ? { ...x, variantId } : x)) });
    }
  };

  const inFlight = order && order.phase !== "failed";

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="glass fixed inset-y-0 right-0 z-[90] flex w-full max-w-[440px] flex-col border-l border-amber-300/30 shadow-[-30px_0_60px_-20px_rgba(0,0,0,0.9)] focus:outline-none">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
            <div>
              <Dialog.Title className="flex items-center gap-2 text-lg font-black text-white">
                <ShoppingCart className="h-5 w-5 text-amber-300" aria-hidden /> {inFlight ? "Secure UPI payment" : "Your cart"}
              </Dialog.Title>
              <Dialog.Description className="text-xs text-slate-400">
                {inFlight ? "Pay with any UPI app. Delivery starts only after the payment is verified." : "Review everything, then pay securely with UPI."}
              </Dialog.Description>
            </div>
            <Dialog.Close className="btn-ghost !min-h-[40px] !px-2.5" aria-label="Close cart">
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {inFlight && order ? (
              <PaymentPanel order={order} onMockPay={mockPay} onStartOver={startOver} />
            ) : (
              <>
                {order?.phase === "failed" && (
                  <p role="alert" className="mb-3 rounded-lg border border-rose-400/40 bg-rose-500/10 p-3 text-sm text-rose-200">
                    We couldn’t start that payment. You have not been charged.
                  </p>
                )}
                {cart.lines.length === 0 && !cart.donationInr ? (
                  <div className="grid place-items-center gap-2 rounded-xl border border-dashed border-white/15 p-8 text-center">
                    <ShoppingCart className="h-8 w-8 text-slate-500" aria-hidden />
                    <p className="font-bold text-white">Your cart is empty</p>
                    <p className="text-sm text-slate-400">Pick a rank, key, coins or support the server to get started.</p>
                    <button type="button" className="btn-gold mt-2" onClick={() => onOpenChange(false)}>Keep browsing</button>
                  </div>
                ) : (
                  <>
                    <ul className="grid gap-3">
                      {cart.lines.map((l) => {
                        const p = map.get(l.productId);
                        if (!p) return null;
                        const unit = unitPriceInr(p, l.variantId);
                        return (
                          <li key={lineKey(l)} className="panel flex gap-3 p-3">
                            <ProductArt kind={p.art.kind} tier={p.art.tier} className="h-16 w-16 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-extrabold leading-tight text-white">{p.name}</p>
                              {p.detail && <p className="text-xs text-slate-400">{p.detail}</p>}
                              {p.variants && (
                                <label className="mt-1 block">
                                  <span className="sr-only">Bundle size</span>
                                  <select className="field !min-h-[36px] !py-1 text-sm" value={l.variantId} onChange={(e) => setVariant(l, e.target.value)}>
                                    {p.variants.map((v) => (
                                      <option key={v.id} value={v.id}>{v.label} — {inr(v.priceInr)}</option>
                                    ))}
                                  </select>
                                </label>
                              )}
                              <div className="mt-2 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1" role="group" aria-label={`Quantity of ${p.name}`}>
                                  <button type="button" className="btn-ghost !min-h-[36px] !min-w-[36px] !p-0" onClick={() => setQty(l, -1)} disabled={l.quantity <= 1} aria-label="Decrease quantity"><Minus className="h-4 w-4" aria-hidden /></button>
                                  <span className="w-7 text-center text-sm font-bold tabular-nums" aria-live="polite">{l.quantity}</span>
                                  <button type="button" className="btn-ghost !min-h-[36px] !min-w-[36px] !p-0" onClick={() => setQty(l, 1)} disabled={l.quantity >= 5} aria-label="Increase quantity"><Plus className="h-4 w-4" aria-hidden /></button>
                                </div>
                                <span className="font-black tabular-nums text-amber-300">{inr(unit * l.quantity)}</span>
                                <button type="button" className="btn-ghost !min-h-[36px] !min-w-[36px] !p-0 text-rose-300" onClick={() => remove(l)} aria-label={`Remove ${p.name}`}><Trash2 className="h-4 w-4" aria-hidden /></button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                      {cart.donationInr ? (
                        <li className="panel flex items-center gap-3 p-3">
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-rose-500/15 text-2xl" aria-hidden>❤️</span>
                          <div className="flex-1">
                            <p className="text-sm font-extrabold text-white">Support &amp; Donate</p>
                            <p className="text-xs text-slate-400">Thank you! No in-game grant is attached.</p>
                          </div>
                          <span className="font-black tabular-nums text-amber-300">{inr(cart.donationInr)}</span>
                          <button type="button" className="btn-ghost !min-h-[36px] !min-w-[36px] !p-0 text-rose-300" onClick={() => setCart({ ...cart, donationInr: undefined })} aria-label="Remove donation"><Trash2 className="h-4 w-4" aria-hidden /></button>
                        </li>
                      ) : null}
                    </ul>

                    {upsell && (
                      <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm">
                        <p className="text-emerald-100">{upsell.text}</p>
                        <button type="button" className="btn-ghost mt-2 !min-h-[38px] text-emerald-200" onClick={() => upsell.run(api)}>{upsell.actionLabel}</button>
                      </div>
                    )}

                    <div className="mt-5 grid gap-3">
                      <div>
                        <label htmlFor="cart-name" className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          In-game account name {hasGame ? <span className="text-rose-300">*</span> : <span className="text-slate-500">(optional for donations)</span>}
                        </label>
                        <div className="mt-1 flex gap-2">
                          <input id="cart-name" className="field" value={account.name} onChange={(e) => onAccount({ ...account, name: e.target.value })} placeholder={account.edition === "bedrock" ? ".YourGamertag" : "Steve_01"} autoComplete="off" spellCheck={false} maxLength={32} aria-invalid={!nameOk} aria-describedby="cart-name-help" />
                          <select aria-label="Edition" className="field !w-auto" value={account.edition} onChange={(e) => onAccount({ ...account, edition: e.target.value as Account["edition"] })}>
                            <option value="java">Java</option>
                            <option value="bedrock">Bedrock</option>
                          </select>
                        </div>
                        <p id="cart-name-help" className={`mt-1 text-xs ${nameOk ? "text-slate-400" : "text-rose-300"}`} role={nameOk ? undefined : "alert"}>
                          {nameOk ? "Double-check the spelling — items are delivered to exactly this name." : name ? playerNameError(account.edition) : "Enter the name of the account that should receive the items."}
                        </p>
                      </div>

                      {cart.donationInr ? (
                        <div>
                          <label htmlFor="cart-note" className="text-xs font-bold uppercase tracking-wider text-slate-300">Supporter note <span className="text-slate-500">(optional)</span></label>
                          <textarea id="cart-note" className="field mt-1 min-h-[72px] resize-y" value={note} onChange={(e) => onNote(e.target.value.replace(/[\r\n]+/g, " "))} maxLength={NOTE_MAX_LENGTH} />
                          <p className="mt-1 text-right text-xs text-slate-500">{note.length}/{NOTE_MAX_LENGTH} · plain text only</p>
                        </div>
                      ) : null}

                      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-300">
                        <input type="checkbox" className="mt-1 h-4 w-4 accent-amber-400" checked={publicDisplay} onChange={(e) => onPublicDisplay(e.target.checked)} />
                        <span>Show my name in “Recent purchases” and “Top monthly supporters”. <span className="text-slate-500">Unchecked = shown as Anonymous Supporter.</span></span>
                      </label>
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {!(inFlight && order) && (cart.lines.length > 0 || !!cart.donationInr) && (
            <div className="border-t border-white/10 bg-black/30 p-4">
              <div className="flex items-end justify-between">
                <span className="text-sm text-slate-300">Total <span className="text-xs text-slate-500">(INR, no extra fees)</span></span>
                <span className="gold-text text-3xl font-black tabular-nums" aria-live="polite">{inr(total)}</span>
              </div>
              {!checkoutAvailable && (
                <p role="alert" className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs text-amber-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Checkout is temporarily unavailable. You can keep browsing and come back soon — nothing has been charged.
                </p>
              )}
              {error && (
                <p role="alert" className="mt-2 rounded-lg border border-rose-400/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">{error}</p>
              )}
              <button type="button" className="btn-gold mt-3 w-full text-base" onClick={pay} disabled={!canPay}>
                {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Smartphone className="h-5 w-5" aria-hidden />}
                {busy ? "Creating secure payment…" : `Pay ${inr(total)} with UPI`}
              </button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-slate-400">
                <Lock className="h-3.5 w-3.5" aria-hidden /> We never ask for your Minecraft password or UPI PIN.
              </p>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PaymentPanel({ order, onMockPay, onStartOver }: { order: OrderView; onMockPay: () => void; onStartOver: () => void }) {
  const pay = order.payment;
  const amount = formatPaiseClient(order.payablePaise ?? order.totalPaise);
  const diff = order.payablePaise !== null && order.payablePaise !== order.totalPaise;

  if (order.phase === "success") {
    return (
      <div className="grid gap-3 text-center" role="status">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-400" aria-hidden />
        <h3 className="text-xl font-black text-white">Payment verified{order.hasGameItems ? " & delivered" : ""}!</h3>
        <p className="text-sm text-slate-300">
          {order.hasGameItems ? `Your items were delivered to ${order.playerName}. Log in to enjoy them.` : "Thank you for supporting VOXELMMC! ❤️"}
        </p>
        <p className="text-xs text-slate-500">Order reference {order.ref}</p>
        <button type="button" className="btn-gold mx-auto" onClick={onStartOver}>Continue shopping</button>
      </div>
    );
  }
  if (order.phase === "delivering" || order.phase === "delivery_issue") {
    return (
      <div className="grid gap-3 text-center" role="status">
        {order.phase === "delivering" ? <Loader2 className="mx-auto h-12 w-12 animate-spin text-amber-300" aria-hidden /> : <AlertTriangle className="mx-auto h-12 w-12 text-amber-300" aria-hidden />}
        <h3 className="text-xl font-black text-white">{order.phase === "delivering" ? "Payment verified — delivering…" : "Payment received — delivery needs a hand"}</h3>
        <p className="text-sm text-slate-300">
          {order.phase === "delivering"
            ? "Your payment is confirmed. We’re sending your items to the server now."
            : "Your payment is safe and your order is saved. Our team will complete the delivery — please don’t pay again. If it doesn’t arrive shortly, contact us on Discord with your reference."}
        </p>
        <p className="font-mono text-sm text-amber-300">Reference {order.ref}</p>
        {order.phase === "delivery_issue" && <button type="button" className="btn-ghost mx-auto" onClick={onStartOver}>Back to store</button>}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="rounded-xl border border-amber-300/30 bg-amber-400/5 p-3 text-center">
        <p className="text-xs uppercase tracking-wider text-slate-400">Pay exactly</p>
        <p className="gold-text text-4xl font-black tabular-nums">{amount}</p>
        {diff && <p className="mt-1 text-xs text-slate-400">The payment provider added a few paise to identify your payment. Pay the amount shown.</p>}
        <p className="mt-1 text-xs text-slate-500">Reference {order.ref}</p>
      </div>

      {order.phase === "expired" && (
        <p role="alert" className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-100">
          This payment session has expired. If you already paid, don’t pay again — we’ll still pick it up automatically. Otherwise start a new checkout.
        </p>
      )}

      {order.testMode ? (
        <div className="rounded-xl border border-fuchsia-400/40 bg-fuchsia-500/10 p-3 text-sm text-fuchsia-100">
          <b>TEST MODE (development only).</b> No real payment is made.
          <button type="button" className="btn-ghost mt-2 w-full" onClick={onMockPay}>Simulate verified payment</button>
        </div>
      ) : (
        order.phase === "awaiting_payment" && pay && (
          <>
            {pay.qrUrl && (
              <div className="mx-auto w-fit rounded-xl bg-white p-2 shadow-[0_0_30px_-6px_rgba(253,224,71,0.6)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={pay.qrUrl} alt={`UPI QR code to pay ${amount}`} width={208} height={208} className="h-52 w-52" referrerPolicy="no-referrer" />
              </div>
            )}
            <div className="grid gap-2">
              {pay.upiIntent && (
                <a href={pay.upiIntent} className="btn-gold">
                  <Smartphone className="h-5 w-5" aria-hidden /> Open UPI app
                </a>
              )}
              {pay.checkoutUrl && (
                <a href={pay.checkoutUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                  <ExternalLink className="h-4 w-4" aria-hidden /> Open hosted checkout <span className="sr-only">(opens in a new tab)</span>
                </a>
              )}
            </div>
          </>
        )
      )}

      {order.phase === "awaiting_payment" && (
        <p className="flex items-center justify-center gap-2 text-sm text-slate-300" role="status" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Waiting for payment confirmation…
        </p>
      )}
      <ul className="rounded-lg bg-black/30 p-3 text-xs text-slate-300">
        {order.items.map((i, k) => (
          <li key={k} className="flex justify-between gap-2"><span>{i.name} × {i.quantity}</span><span className="tabular-nums">{formatPaiseClient(i.unitPricePaise * i.quantity)}</span></li>
        ))}
      </ul>
      <button type="button" className="btn-ghost" onClick={onStartOver}>{order.phase === "expired" ? "Start a new checkout" : "Cancel & edit cart"}</button>
      <p className="text-center text-xs text-slate-500">Your browser showing “success” is never used as proof — items are delivered only after our server verifies the payment.</p>
    </div>
  );
}
