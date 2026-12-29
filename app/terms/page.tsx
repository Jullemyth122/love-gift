import Link from "next/link";
import { CHANGES, freeCredits, LICENSE, modelCredits, TRADEMARKS } from "@/lib/credits";
import { EFFECTIVE_DATE, LegalBusinessInfo, LegalPage, legalMetadata } from "../legal";

export const metadata = legalMetadata(
  "Terms and Conditions",
  "Terms and Conditions for using Aphrodite to create and send 100% digital 3D virtual flower arrangements and electronic greeting gifts.",
  "/terms",
);

export default function Terms() {
  return (
    <LegalPage title="Terms and Conditions" effectiveDate={EFFECTIVE_DATE}>
      <p>
        By accessing or using Aphrodite, you agree to these Terms and Conditions. Aphrodite offers customizable, 100%
        digital interactive 3D virtual flower arrangements and electronic greeting gifts delivered via web links—there
        are no physical flowers, tangible goods, or courier deliveries. If you do not agree, please do not use the site.
      </p>

      <h2>Gifting Policy &amp; Digital Content Rules</h2>
      <p>
        You retain ownership of the personal messages and customization choices you create, and grant Aphrodite
        permission to store and display them solely so your gift link works. Sending a gift requires an eligible pass,
        with the sending limits and link expiry shown prior to checkout. Once a link expires, the gift is deleted.
      </p>
      <ul>
        <li>
          Senders are solely responsible for all text notes, uploaded photos, media, and customization choices they
          attach. You must not use Aphrodite to send or share unlawful, abusive, harassing, hateful, explicit, or
          copyright-infringing content.
        </li>
        <li>
          Aphrodite reserves the right to remove or disable any gift link or suspend accounts that violate these terms.
        </li>
        <li>
          Aphrodite is not liable for undelivered or unopened gifts caused by incorrect recipient contact information
          entered by the sender or by third-party messaging or email platforms.
        </li>
      </ul>

      <h2>Your photos, videos and songs</h2>
      <p>
        Photo collages come with a pass. The photos you add are saved to your own Google Drive, not to Aphrodite, and
        shown to whoever opens your gift&apos;s link. Only add photos you have the right to share, and nothing
        explicit, violent, or of someone who hasn&apos;t agreed to it. The photos stay yours, in your Drive, until you
        delete them; if you delete them while a gift is open, it shows the flowers and note without them. The same goes
        for video clips and song files: they come with a pass, are saved to your own Google Drive, and must be yours to
        share (a song you bought or made isn&apos;t automatically yours to pass on). A YouTube link plays the song in
        YouTube&apos;s own player, under YouTube&apos;s terms, and only while its owner keeps it on YouTube.
      </p>

      <h2>Pricing, Payments, Returns &amp; Refunds</h2>
      <p>
        All offerings are digital-only passes and electronic gifts delivered via web link. Prices are clearly displayed
        in Philippine Pesos (PHP / &#8369;) prior to checkout (alongside applicable regional currency where shown), with
        no shipping or physical fulfillment fees. Payments are processed by PayMongo, PayPal, or Polar. A purchase
        unlocks the digital pass features stated at checkout.
      </p>
      <p>
        All return, refund, and cancellation rules—including non-refundability of digital goods and the narrow
        exceptions for verified billing or platform technical errors—are governed exclusively by our{" "}
        <Link href="/refund-policy">Return, Refund, and Cancellation Policy</Link>.
      </p>

      <h2>Your account</h2>
      <p>If you sign in, keep your account to yourself. We may suspend accounts that abuse the service.</p>

      <h2>The service</h2>
      <p>
        Aphrodite is provided as it is. We work to keep it running and your gift links working, but we can&apos;t
        promise it will never be interrupted. We may change or improve features over time.
      </p>

      <h2>Credits</h2>
      <p>Some 3D models are made by other artists and used under the <a href={LICENSE.url} target="_blank" rel="noopener noreferrer">{LICENSE.name}</a> license:</p>
      <ul>
        {modelCredits.map(m => (
          <li key={m.title}>&ldquo;<a href={m.url} target="_blank" rel="noopener noreferrer">{m.title}</a>&rdquo; by <a href={m.authorUrl} target="_blank" rel="noopener noreferrer">{m.author}</a></li>
        ))}
      </ul>
      <p>{CHANGES} {TRADEMARKS}</p>
      <p>Others are in the public domain, with our thanks:</p>
      <ul>
        {freeCredits.map(m => (
          <li key={m.title}>&ldquo;<a href={m.url} target="_blank" rel="noopener noreferrer">{m.title}</a>&rdquo; by <a href={m.authorUrl} target="_blank" rel="noopener noreferrer">{m.author}</a> (<a href={m.license.url} target="_blank" rel="noopener noreferrer">{m.license.name}</a>; {m.changes})</li>
        ))}
      </ul>

      <LegalBusinessInfo />
    </LegalPage>
  );
}
