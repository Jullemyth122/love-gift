// The shared frame for Aphrodite's policy pages (refund policy, terms, privacy, data deletion), linked from the footer
// and from the sign-in providers' app settings.
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SITE_URL } from "@/lib/site";

export const CONTACT_EMAIL = "mythicalxenon12@gmail.com";
export const OPERATOR_NAME = "XENEXASHURA INFORMATION TECHNOLOGY SERVICES";
export const BUSINESS_ADDRESS = "PMS Bldg Brgy 186 Tala, Caloocan City, Philippines, NCR";
export const EFFECTIVE_DATE = "December 29, 2026";
export const UPDATED = "December 29, 2026";

/** A policy page's own title, description and address, in place of the homepage's. */
export const legalMetadata = (title: string, description: string, path: string): Metadata => ({
  title,
  description,
  alternates: { canonical: path },
  // Naming these replaces the homepage's whole preview, so the shared image has to be named too.
  openGraph: { type: "website", siteName: "Aphrodite", url: path, title, description, images: "/opengraph-image.jpg" },
  twitter: { card: "summary_large_image", title, description, images: "/opengraph-image.jpg" },
});

/** Muted operator & contact block shown strictly at the bottom of policy pages (never in header/hero/footer). */
export function LegalBusinessInfo() {
  return (
    <section className="legal-operator" aria-labelledby="business-contact-heading">
      <h2 id="business-contact-heading">Business &amp; Contact Information</h2>
      <dl className="legal-operator-list">
        <div>
          <dt>Website</dt>
          <dd><a href={`${SITE_URL}/`}>{SITE_URL}/</a></dd>
        </div>
        <div>
          <dt>Operated by</dt>
          <dd>{OPERATOR_NAME}</dd>
        </div>
        <div>
          <dt>Registered Business Address</dt>
          <dd>{BUSINESS_ADDRESS}</dd>
        </div>
        <div>
          <dt>Customer Support Email</dt>
          <dd><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></dd>
        </div>
      </dl>
    </section>
  );
}

export function LegalPage({
  title,
  effectiveDate,
  updated,
  children,
}: {
  title: string;
  effectiveDate?: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <main className="legal-page page-width">
      <Link className="footer-wordmark" href="/">aphrodite.</Link>
      <h1>{title}</h1>
      <p className="legal-updated">{effectiveDate ? `Effective Date: ${effectiveDate}` : `Last updated ${updated ?? UPDATED}`}</p>
      {children}
      <footer className="legal-footer">
        <nav className="legal-links" aria-label="Policies and site">
          <Link href="/refund-policy">Return, Refund, and Cancellation Policy</Link>
          <Link href="/terms">Terms and Conditions</Link>
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/data-deletion">Data deletion</Link>
          <Link href="/">Back to Aphrodite</Link>
        </nav>
        <div className="footer-compliance">
          <span>&copy; 2026 Aphrodite</span>
          <span className="footer-sep" aria-hidden="true">&middot;</span>
          <address>{BUSINESS_ADDRESS}</address>
          <span className="footer-sep" aria-hidden="true">&middot;</span>
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </div>
      </footer>
    </main>
  );
}
