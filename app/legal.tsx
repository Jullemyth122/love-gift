// The shared frame for Aphrodite's policy pages (privacy, terms, data deletion), linked from the footer and from the
// sign-in providers' app settings.
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

export const CONTACT_EMAIL = "mythicalxenon12@gmail.com";
export const UPDATED = "November 27, 2026";

/** A policy page's own title, description and address, in place of the homepage's. */
export const legalMetadata = (title: string, description: string, path: string): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  // Naming these replaces the homepage's whole preview, so the shared image has to be named too.
  openGraph: { type: "website", siteName: "Aphrodite", url: path, title, description, images: "/opengraph-image.jpg" },
  twitter: { card: "summary_large_image", title, description, images: "/opengraph-image.jpg" },
});

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="legal-page page-width">
      <Link className="footer-wordmark" href="/">aphrodite.</Link>
      <h1>{title}</h1>
      <p className="legal-updated">Last updated {UPDATED}</p>
      {children}
      <footer className="legal-links">
        <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/data-deletion">Data deletion</Link><Link href="/">Back to Aphrodite</Link>
      </footer>
    </main>
  );
}
