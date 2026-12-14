import type { Metadata } from "next";
import { Manrope, Michroma } from "next/font/google";
import "./globals.css";
import { getLocale } from "@/i18n/server";

// next/font lädt die Schriften beim Build herunter und liefert sie selbst aus:
// Besucher stellen keine Verbindung zu Google her (DSGVO).
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const michroma = Michroma({ subsets: ["latin"], weight: "400", variable: "--font-michroma", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Cinematic Sense – Das Betriebssystem für Filmprojekte", template: "%s · Cinematic Sense" },
  description:
    "Organisiere dein Filmprojekt, erkenne die nächsten Schritte und finde die passenden professionellen Services und Anbieter.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await getLocale()} className={`${manrope.variable} ${michroma.variable}`}>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
