import type { Metadata, Viewport } from "next";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";
import "./aphrodite.css"; // Aphrodite's shared visual language.

// The homepage is a client component and can't export metadata, so its title, description and canonical address live
// here. Other pages set their own (see legalMetadata); gifts share the homepage's, so previews of a link never show a note.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_TITLE} | ${SITE_NAME}`, template: `%s | ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  category: "lifestyle",
  creator: SITE_NAME,
  publisher: SITE_NAME,
  alternates: { canonical: "/" },
  appleWebApp: { title: SITE_NAME, capable: true, statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", url: "/", title: SITE_TITLE, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  // A vercel.app address can only be proven to Search Console with this tag. Set in Vercel's environment settings.
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  // Our own cartoon blue flower, drawn with shapes, not a font, so it looks the same everywhere (Vercel, Google, tabs). app/favicon.ico covers
  // crawlers that only ask for /favicon.ico; Google wants a square PNG at a multiple of 48px.
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
  },
};

export const viewport: Viewport = {
  themeColor: "#1d3a6e",
  colorScheme: "light",
};

// Development only: browser extensions (MetaMask and the like) throw their own errors into every page, and the dev
// error overlay would report them as ours. Drop errors whose stack comes from an extension before the overlay sees
// them; the site's own errors still show.
const ignoreExtensionErrors = `(() => {
  const fromExtension = e => /(chrome|moz)-extension:\\/\\//.test(String((e.reason && e.reason.stack) || (e.error && e.error.stack) || e.filename || ""));
  const drop = e => { if (fromExtension(e)) { e.stopImmediatePropagation(); e.preventDefault(); } };
  addEventListener("error", drop, true);
  addEventListener("unhandledrejection", drop, true);
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {process.env.NODE_ENV !== "production" && <script dangerouslySetInnerHTML={{ __html: ignoreExtensionErrors }} />}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500&family=Courier+Prime&family=Dancing+Script:wght@500&family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;500;600&display=swap" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
