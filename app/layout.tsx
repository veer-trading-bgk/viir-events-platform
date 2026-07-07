import type React from "react";
import "@/styles/globals.css";
import { Inter, Montserrat } from "next/font/google";
import type { Metadata } from "next";
import { Toaster } from "@/components/ui/toaster";
import Script from "next/script";
import { getPublicEnv } from "@/config/env";
import { getSiteUrl } from "@/lib/site-url";

// Playfair Display and Roboto were loaded here but never referenced by any component (nothing
// uses `font-serif` or the plain `font-sans` utility — `<html>` already sets Inter directly) —
// dropped as dead font weight rather than shipped unused on every page load.
const inter = Inter({ subsets: ["latin"] });
const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-montserrat",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "Viir Trading Events",
    template: "%s | Viir Trading Events",
  },
  description: "Register for upcoming Viir Trading webinars, workshops, and investor programs.",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const metaPixelId = getPublicEnv().NEXT_PUBLIC_META_PIXEL_ID || "688142610680548";

  return (
    <html
      lang="en"
      className={`${inter.className} ${montserrat.variable}`}
    >
      <head>
        {/* ── Meta Pixel — single init, no duplicate ── */}
        <Script id="fb-pixel" strategy="beforeInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${metaPixelId}');
            fbq('track', 'PageView');
          `}
        </Script>
      </head>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
