import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import localFont from "next/font/local";
import { Nav } from "@/components/Nav";
import { config } from "@/lib/config";
import "./globals.css";

const display = localFont({ src: "../fonts/InstrumentSerif.woff2", variable: "--font-display-serif", display: "swap" });

// Rendered per request so the sample-data banner reflects the running config.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "shadow-alpha · follow the money that moves first",
  description: "Insider purchases, congressional trades and activist stakes, traced to the stocks they point at — and a $1,000 paper test so you can check the picks yourself.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${display.variable}`}>
      <body className="font-sans">
        {config.fixtures && (
          <div className="bg-congress text-white text-sm text-center px-4 py-2">
            Sample data mode: the people, trades and prices on this page are made up for testing. Turn off SHADOW_ALPHA_FIXTURES for live data.
          </div>
        )}
        <Nav />
        <main className="mx-auto max-w-6xl px-5 pb-24">{children}</main>
        <footer className="mx-auto max-w-6xl px-5 pb-10 text-sm text-ink-3">
          Built from public SEC and congressional disclosures. This is research, not investment advice; the $1,000 is imaginary.
        </footer>
      </body>
    </html>
  );
}
