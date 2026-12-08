import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { VersionGate } from "@/components/VersionGate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Krypton",
  description: "Krypton Telegram Mini App",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
      <head>
        {/* beforeInteractive so window.Telegram.WebApp exists before the app hydrates */}
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body className="min-h-screen bg-bg font-sans text-ink">
        <Script
          src={`https://adexora.com/cdn/ads.js?id=${process.env.NEXT_PUBLIC_ADEXORA_APP_ID}`}
          strategy="afterInteractive"
        />
        <Script src="https://richinfo.co/richpartners/telegram/js/tg-ob.js" strategy="afterInteractive" />
        <Script id="richads-init" strategy="afterInteractive">
          {`
            window.TelegramAdsController = new TelegramAdsController();
            window.TelegramAdsController.initialize({
              pubId: "1028809",
              appId: "9681",
            });
          `}
        </Script>
        <VersionGate />
        {children}
      </body>
    </html>
  );
}
