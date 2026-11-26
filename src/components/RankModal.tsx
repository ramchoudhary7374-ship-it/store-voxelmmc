"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Plus, X } from "lucide-react";
import type { PublicProduct } from "@/lib/catalog-types";
import { inr, ribbonFor } from "@/lib/client-utils";
import { ProductArt } from "./ProductArt";

function split(perks: string[]) {
  return {
    hearts: perks.find((p) => /Hearts/.test(p)) ?? "—",
    homes: perks.find((p) => /\/sethome/.test(p)) ?? "—",
    kit: perks.find((p) => p.startsWith("/kit")) ?? "—",
    extras: perks.filter((p) => !/Hearts|\/sethome|^\/kit/.test(p)),
  };
}

export function RankModal({ open, onOpenChange, ranks, onAdd }: { open: boolean; onOpenChange: (o: boolean) => void; ranks: PublicProduct[]; onAdd: (id: string) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="panel panel-amethyst glass fixed left-1/2 top-1/2 z-[90] flex max-h-[88vh] w-[min(980px,94vw)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden focus:outline-none">
          <div className="flex items-start justify-between gap-4 border-b border-white/10 p-5">
            <div>
              <Dialog.Title className="text-xl font-black text-white">Rank Perk Comparison</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-300">Lifesteal Season 2 ranks — perks exactly as listed in the store.</Dialog.Description>
            </div>
            <Dialog.Close className="btn-ghost !min-h-[40px] !px-2.5" aria-label="Close rank comparison">
              <X className="h-5 w-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="overflow-auto p-2 sm:p-4">
            <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
              <caption className="sr-only">Lifesteal rank perks and prices</caption>
              <thead>
                <tr className="text-xs uppercase tracking-wider text-amber-300">
                  {["Rank", "Price", "Hearts", "Homes", "Kit", "Extra perks", ""].map((h, i) => (
                    <th key={h + i} scope="col" className="sticky top-0 z-10 bg-[#10142a] px-3 py-3 first:left-0 first:z-20">
                      {h || <span className="sr-only">Add to cart</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranks.map((r) => {
                  const s = split(r.perks ?? []);
                  const rb = ribbonFor(r.label);
                  return (
                    <tr key={r.id} className="odd:bg-white/[0.03]">
                      <th scope="row" className="sticky left-0 z-[5] border-t border-white/10 bg-[#0e1226] px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <ProductArt kind="crown" tier={r.art.tier} className="h-10 w-10 shrink-0" />
                          <div>
                            <div className="font-extrabold text-white">{r.name}</div>
                            {rb && <div className="text-[0.65rem] font-bold text-amber-300">{rb.text}</div>}
                          </div>
                        </div>
                      </th>
                      <td className="border-t border-white/10 px-3 py-3 font-black tabular-nums text-amber-300">{inr(r.priceInr)}</td>
                      <td className="border-t border-white/10 px-3 py-3 text-rose-200">{s.hearts}</td>
                      <td className="border-t border-white/10 px-3 py-3">{s.homes}</td>
                      <td className="border-t border-white/10 px-3 py-3 font-mono text-xs">{s.kit}</td>
                      <td className="border-t border-white/10 px-3 py-3">
                        {s.extras.length ? (
                          <ul className="flex flex-wrap gap-1">
                            {s.extras.map((e) => (
                              <li key={e} className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-xs text-emerald-200">{e}</li>
                            ))}
                          </ul>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="border-t border-white/10 px-3 py-3 text-right">
                        <button type="button" className="btn-gold !min-h-[40px] !px-3 text-sm" onClick={() => onAdd(r.id)} aria-label={`Add ${r.name} to cart`}>
                          <Plus className="h-4 w-4" aria-hidden /> Add
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
