import { CONTACT_EMAIL, LegalPage, legalMetadata } from "../legal";

export const metadata = legalMetadata("Delete Your Data", "How to delete your Aphrodite account, your gifts and your love notes.", "/data-deletion");

export default function DataDeletion() {
  return (
    <LegalPage title="Delete your data">
      <p>You can ask us to delete your Aphrodite account and everything tied to it at any time.</p>
      <h2>How to ask</h2>
      <ol>
        <li>Email <a href={`mailto:${CONTACT_EMAIL}?subject=Delete%20my%20Aphrodite%20data`}>{CONTACT_EMAIL}</a> with the subject <strong>Delete my Aphrodite data</strong>.</li>
        <li>Send it from the email address you signed in with (Google or Facebook), so we know the account is yours.</li>
        <li>We&apos;ll delete it within 30 days and reply to confirm.</li>
      </ol>
      <h2>What gets deleted</h2>
      <ul>
        <li>Your sign-in account (name, email, profile picture, user ID).</li>
        <li>The gifts you made. Their links stop working, including links you already sent.</li>
      </ul>
      <p>Payment records may be kept where the law requires it. They hold only a payment reference, amount, and status, never card or wallet details.</p>
      <h2>Photos in your Google Drive</h2>
      <p>Photos you added to a gift were never on our servers: they&apos;re in your own Google Drive, in the &ldquo;Aphrodite gifts&rdquo; folder. Delete that folder (or any photo in it) to remove them, and remove Aphrodite&apos;s Drive access in your Google Account under <strong>Security → Your connections to third-party apps &amp; services</strong>.</p>
      <h2>Signed in with Facebook?</h2>
      <p>You can also remove Aphrodite from Facebook under <strong>Settings &amp; privacy → Settings → Apps and websites</strong>. That stops Facebook sharing your information with us. To delete what we already have, email us as above.</p>
    </LegalPage>
  );
}
