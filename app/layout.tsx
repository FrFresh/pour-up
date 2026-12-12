import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import "./globals.css";

/*
 * Stand-ins for the licensed brand faces. No .woff2 files ship in brand/fonts,
 * so these carry the design. The stacks in globals.css put Tobias and ABC
 * Diatype first: drop the licensed files into /public/fonts using the names in
 * brand/webfonts.css and the real faces take over with no code change.
 */
const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["300", "400"],
  variable: "--font-newsreader",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pour Up — Liquor license application support",
  description:
    "Pour Up itemizes every step, document and fee for an Atlanta liquor license, with a source and a verbatim quote behind each line.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Browser extensions (Feedly Mini, Grammarly, dark-mode add-ons) inject
    // attributes onto <html>/<body> before React hydrates. suppressHydrationWarning
    // covers only this element's own attributes, so real mismatches inside the
    // tree are still reported.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${newsreader.variable} ${geist.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className="flex min-h-full flex-col">
        {children}
      </body>
    </html>
  );
}
