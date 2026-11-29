import { CHANGES, freeCredits, LICENSE, modelCredits, TRADEMARKS } from "@/lib/credits";
import { CONTACT_EMAIL, LegalPage, legalMetadata } from "../legal";

export const metadata = legalMetadata("Terms of Service", "The terms for using Aphrodite to design and send digital flowers and love notes, including passes, link expiry and what you can send.", "/terms");

export default function Terms() {
  return (
    <LegalPage title="Terms of Service">
      <p>By using Aphrodite you agree to these terms. If you don&apos;t agree, please don&apos;t use the site.</p>
      <h2>Your gifts</h2>
      <p>You own what you write. You give us permission to store and show it so your gift works. Sending a gift requires a pass, with the limits and link expiry shown when you buy. After a link expires, the gift is deleted. Don&apos;t use Aphrodite to send anything unlawful, hateful, harassing, or that you don&apos;t have the right to share.</p>
      <h2>Your photos, videos and songs</h2>
      <p>Photo collages come with a pass. The photos you add are saved to your own Google Drive, not to Aphrodite, and shown to whoever opens your gift&apos;s link. Only add photos you have the right to share, and nothing explicit, violent, or of someone who hasn&apos;t agreed to it. The photos stay yours, in your Drive, until you delete them; if you delete them while a gift is open, it shows the flowers and note without them. The same goes for video clips and song files: they come with a pass, are saved to your own Google Drive, and must be yours to share (a song you bought or made isn&apos;t automatically yours to pass on). A YouTube link plays the song in YouTube&apos;s own player, under YouTube&apos;s terms, and only while its owner keeps it on YouTube.</p>
      <h2>Purchases</h2>
      <p>Prices are shown before you pay. They depend on the country you&apos;re visiting from, and the price shown is the one you pay. Payments are processed by PayMongo or PayPal. A purchase unlocks what it says at the time you buy it. Because a gift is delivered as soon as it unlocks, purchases are not refundable, except where the law requires or a payment was taken by mistake. If something went wrong, write to us and we&apos;ll make it right.</p>
      <h2>Your account</h2>
      <p>If you sign in, keep your account to yourself. We may suspend accounts that abuse the service.</p>
      <h2>The service</h2>
      <p>Aphrodite is provided as it is. We work to keep it running and your gift links working, but we can&apos;t promise it will never be interrupted. We may change or improve features over time.</p>
      <h2>Credits</h2>
      <p>Some 3D models are made by other artists and used under the <a href={LICENSE.url} target="_blank" rel="noopener noreferrer">{LICENSE.name}</a> license:</p>
      <ul>
        {modelCredits.map(m => (
          <li key={m.title}>“<a href={m.url} target="_blank" rel="noopener noreferrer">{m.title}</a>” by <a href={m.authorUrl} target="_blank" rel="noopener noreferrer">{m.author}</a></li>
        ))}
      </ul>
      <p>{CHANGES} {TRADEMARKS}</p>
      <p>Others are in the public domain, with our thanks:</p>
      <ul>
        {freeCredits.map(m => (
          <li key={m.title}>“<a href={m.url} target="_blank" rel="noopener noreferrer">{m.title}</a>” by <a href={m.authorUrl} target="_blank" rel="noopener noreferrer">{m.author}</a> (<a href={m.license.url} target="_blank" rel="noopener noreferrer">{m.license.name}</a>; {m.changes})</li>
        ))}
      </ul>
      <h2>Contact</h2>
      <p><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>
    </LegalPage>
  );
}
