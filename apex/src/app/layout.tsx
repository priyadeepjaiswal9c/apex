import type { Metadata } from "next";
import Link from "next/link";
import localFont from "next/font/local";
import "./globals.css";

const archivo = localFont({
  src: "./fonts/archivo-latin-variable.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-archivo",
});

const instrument = localFont({
  src: [
    { path: "./fonts/instrument-serif-latin-regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/instrument-serif-latin-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-instrument",
});

const plexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "APEX — Career Agent",
  description:
    "Autonomous career agent: tailored résumés, opportunity tracking, one hub for jobs, internships and hackathons.",
};

const NAV = [
  { href: "/", label: "Missions" },
  { href: "/radar", label: "Radar" },
  { href: "/profile", label: "Living You" },
  { href: "/feed.json", label: "Feed" },
];

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${instrument.variable} ${plexMono.variable} h-full`}
    >
      <body className="grid-atmosphere min-h-screen">
        <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6">
          <header className="hairline flex items-baseline justify-between border-b py-5">
            <Link href="/" className="group flex items-baseline gap-3">
              <span className="font-display text-2xl tracking-wide">
                APEX<span className="text-amber">.</span>
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-300">
                career agent
              </span>
            </Link>
            <nav className="flex items-baseline gap-6">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="font-mono text-[12px] uppercase tracking-[0.15em] text-paper-dim transition-colors hover:text-amber"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </header>
          <main className="flex-1 py-10">{children}</main>
          <footer className="hairline border-t py-4">
            <p className="font-mono text-[11px] tracking-wide text-ink-500">
              APEX v0.1 · spine + adapters · LaTeX-native tailoring · feed → ODYSSEY
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
