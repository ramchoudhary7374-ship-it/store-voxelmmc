import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://store.voxelmmc.fun";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "VOXELMMC Store — Ranks, Keys & Coins for Survival SMP and Lifesteal S2",
  description: "The official VOXELMMC Minecraft store. Ranks, crate keys, coins and more for Survival SMP and Lifesteal Season 2 — pay securely with UPI.",
  alternates: { canonical: SITE },
  openGraph: { title: "VOXELMMC Store", description: "Official store for the VOXELMMC Minecraft network.", url: SITE, siteName: "VOXELMMC", type: "website" },
};

export const viewport: Viewport = { themeColor: "#07090F", colorScheme: "dark" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <a href="#store-top" className="sr-only z-[200] rounded bg-amber-300 px-3 py-2 font-bold text-black focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          Skip to the store
        </a>
        <div className="atmosphere stars" aria-hidden="true" />
        <div className="atmosphere grain" aria-hidden="true" />
        {children}
        <div className="atmosphere vignette" aria-hidden="true" />
      </body>
    </html>
  );
}
