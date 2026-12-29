// The shared frame for Aphrodite's guide pages (the occasion pages under /flowers and the flower meanings guide):
// a header back to the studio, visible breadcrumbs, and a footer that links every guide page to every other, so
// search engines can find them all from any one of them.
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { HUB_PATH, MEANINGS_PATH, occasionPages, occasionPath } from "../lib/seo-pages.ts";
import { SITE_NAME, SITE_URL } from "../lib/site.ts";

/** A guide page's own title, description and address, with the shared preview image. */
export const guideMetadata = (title: string, description: string, path: string, keywords: string[] = []): Metadata => ({
  title,
  description,
  ...(keywords.length ? { keywords } : {}),
  alternates: { canonical: path },
  openGraph: { type: "article", siteName: SITE_NAME, url: path, title, description, images: "/opengraph-image.jpg" },
  twitter: { card: "summary_large_image", title, description, images: "/opengraph-image.jpg" },
});

export type Crumb = { name: string; path: string };

/** The breadcrumb trail as structured data, matching the trail shown on the page. */
export const breadcrumbSchema = (crumbs: Crumb[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.path === "/" ? "/" : c.path}` })),
});

/** Structured data for a page, escaped as the Next.js JSON-LD guide advises. */
export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

export function GuidePage({ crumbs, children }: { crumbs: Crumb[]; children: ReactNode }) {
  return (
    <>
      <header className="guide-header page-width">
        <Link className="footer-wordmark" href="/">aphrodite.</Link>
        <nav aria-label="Guides">
          <Link href={HUB_PATH}>Occasions</Link>
          <Link href={MEANINGS_PATH}>Flower meanings</Link>
          <Link className="guide-header-cta" href="/#create">Send flowers</Link>
        </nav>
      </header>
      <main className="guide-page page-width">
        <nav className="guide-crumbs" aria-label="Breadcrumb">
          <ol>
            {crumbs.map((c, i) => (
              <li key={c.path}>{i < crumbs.length - 1 ? <Link href={c.path}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}</li>
            ))}
          </ol>
        </nav>
        {children}
      </main>
      <footer className="guide-footer page-width">
        <p className="guide-footer-title">Digital flowers for every occasion</p>
        <nav aria-label="All occasions">
          {occasionPages.map(p => <Link key={p.slug} href={occasionPath(p.slug)}>{p.label}</Link>)}
          <Link href={MEANINGS_PATH}>Flower meanings</Link>
        </nav>
        <nav className="legal-links" aria-label="Site">
          <Link href="/">Aphrodite</Link>
          <Link href="/refund-policy">Return, Refund, and Cancellation Policy</Link>
          <Link href="/terms">Terms and Conditions</Link>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/data-deletion">Data deletion</Link>
        </nav>
        <div className="footer-compliance">
          <span>&copy; 2026 Aphrodite</span>
          <span className="footer-sep" aria-hidden="true">&middot;</span>
          <address>PMS Bldg Brgy 186 Tala, Caloocan City, Philippines, NCR</address>
          <span className="footer-sep" aria-hidden="true">&middot;</span>
          <a href="mailto:mythicalxenon12@gmail.com">mythicalxenon12@gmail.com</a>
        </div>
      </footer>
    </>
  );
}
