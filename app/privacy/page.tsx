import { CONTACT_EMAIL, LegalPage, legalMetadata } from "../legal";

export const metadata = legalMetadata("Privacy Policy", "What Aphrodite keeps when you send digital flowers and a love note, why we keep it, and how to have it removed.", "/privacy");

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>Aphrodite lets you describe flowers, grow them in 3D, and send them with a personal love note. This page explains what we keep, why, and how to have it removed.</p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Your gift:</strong> the flower description, the occasion, the names you write for yourself and the recipient, and your note. These are what make the gift, and they are stored so the recipient&apos;s link can open it.</li>
        <li><strong>Sign-in (if you sign in):</strong> your name, email address, and profile picture from Google or Facebook, and a user ID from Firebase Authentication. We never see or store your password.</li>
        <li><strong>Reminder emails (if you leave the box ticked when signing in):</strong> we keep your email address, your answer, and when we last emailed you, and send you a reminder about special days such as Valentine&apos;s Day, Christmas and New Year: every two weeks without a pass, once a month with one. To stop them, use the &ldquo;Turn off reminders&rdquo; link in any reminder, or untick the box the next time you sign in.</li>
        <li><strong>Photos (only if you add a photo collage):</strong> your photos are never uploaded to Aphrodite. Your browser makes them smaller, removes the extra details cameras save in them (such as where a photo was taken), and saves them to your own Google Drive, in a folder called &ldquo;Aphrodite gifts&rdquo;. Your gift keeps only each photo&apos;s Drive file ID, its shape, and the caption you write. Video clips you add go the same way: your browser takes a still from each one for the 3D scene, and the clip itself is saved, as it is, to the same folder.</li>
        <li><strong>A song (only if you add one):</strong> a song file you choose is saved to your own Google Drive, in the same &ldquo;Aphrodite gifts&rdquo; folder, never to Aphrodite; your gift keeps only its Drive file ID and its name. If you paste a YouTube link instead, your gift keeps the video&apos;s ID, where it starts and its title, which your browser looks up from YouTube.</li>
        <li><strong>Payments:</strong> when you buy, PayMongo or PayPal handles the payment. We keep only the payment reference, the amount, and its status, to know your purchase went through. We never see or store card or wallet details.</li>
        <li><strong>Your country:</strong> our host, Vercel, tells us which country you&apos;re visiting from, worked out from your internet (IP) address. We use it only to show and charge the prices for your country, and we don&apos;t store it.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To build, unlock, and deliver your gifts, and to show the recipient what you made for them.</li>
        <li>To know which plan you have and how many gifts remain.</li>
        <li>To answer you if you contact us.</li>
      </ul>
      <p>We do not sell your information, show you ads, or share it with anyone except the services that run Aphrodite: Google Firebase (storage and sign-in), Google Drive (your own photos, videos and song, if you add them), YouTube (a song you link to), Vercel (hosting), and PayMongo or PayPal (payments). Each handles data under its own privacy policy.</p>
      <h2>Google Drive</h2>
      <p>When you connect Google Drive to send photos, Aphrodite asks only for permission to create files and to see and change the files it creates (Google calls this &ldquo;drive.file&rdquo;). It cannot see anything else in your Drive. With that permission, your browser saves your gift&apos;s photos, video clips and song in &ldquo;Aphrodite gifts&rdquo; and sets them to &ldquo;anyone with the link can view&rdquo;, so the person you send the gift to can see them without a Google account. The permission stays in your browser for about an hour and is never sent to or stored on our servers. You can remove it anytime in your Google Account&apos;s security settings.</p>
      <p>Aphrodite&apos;s use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
      <h2>Who can see a gift</h2>
      <p>Anyone with a gift&apos;s link can open it, so share it only with the person it&apos;s for. A gift&apos;s photos, videos and song can be seen and heard by anyone with the gift&apos;s link, or with the file&apos;s own Drive link.</p>
      <h2>YouTube songs</h2>
      <p>A gift with a YouTube song plays it in YouTube&apos;s own player, loaded from youtube-nocookie.com, which YouTube says doesn&apos;t use cookies to track viewers until the video is played. Once it plays, YouTube handles it under Google&apos;s privacy policy. Gifts without a YouTube song never load anything from YouTube.</p>
      <h2>How long we keep it</h2>
      <p>Gifts are kept only while their links are open: up to 90 days from sending, depending on your pass. Wrapped gifts that are never sent are deleted after 6 hours. Your account and its sending usage are kept until you ask us to delete them; see <a href="/data-deletion">Data deletion</a>. Payment records may be kept as long as the law requires. Photos, videos and songs you added stay in your own Google Drive after a gift&apos;s link closes, until you delete them; deleting them also removes them from any gift still open.</p>
      <h2>Children</h2>
      <p>Aphrodite is not meant for children under 13, and we do not knowingly collect their information.</p>
      <h2>Changes and contact</h2>
      <p>If this policy changes, the date above changes with it. Questions: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
    </LegalPage>
  );
}
