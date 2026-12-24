import type { Metadata, Viewport } from "next";
import { Assistant, Karantina } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

const body = Assistant({ subsets: ["hebrew", "latin"], variable: "--font-body" });
const display = Karantina({ subsets: ["hebrew", "latin"], weight: "700", variable: "--font-display" });

const title = "אני בהפגנה";
const description = "סמנו שהגעתם וראו על המפה כמה מפגינים יש בכל מקום בארץ. בלי שם ובלי הרשמה.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, locale: "he_IL", type: "website" },
};

export const viewport: Viewport = { themeColor: "#17130f", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
