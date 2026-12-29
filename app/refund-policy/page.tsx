import { CONTACT_EMAIL, EFFECTIVE_DATE, LegalBusinessInfo, LegalPage, legalMetadata } from "../legal";

export const metadata = legalMetadata(
  "Return, Refund, and Cancellation Policy",
  "Return, refund, cancellation, and digital gifting policy for Aphrodite's 100% digital interactive 3D virtual flower arrangements and electronic greeting gifts.",
  "/refund-policy",
);

export default function RefundPolicyPage() {
  return (
    <LegalPage title="Return, Refund, and Cancellation Policy" effectiveDate={EFFECTIVE_DATE}>
      <p>
        Aphrodite sells customizable, 100% digital interactive 3D virtual flower arrangements and electronic greeting
        gifts delivered solely via web links. Pricing is displayed in Philippine Pesos (PHP / &#8369;) prior to
        checkout (alongside applicable regional currency where shown). Aphrodite does not sell or ship physical
        flowers, tangible goods, or courier deliveries.
      </p>

      <h2>Returns</h2>
      <p>
        Not applicable. All offerings on Aphrodite are 100% digital goods delivered electronically via a web link.
        Because no physical items or shipped packages are involved, physical returns do not apply.
      </p>

      <h2>Cancellations</h2>
      <p>
        Orders generally cannot be canceled once payment is confirmed and the personalized digital gift link has been
        generated or delivered. If you encounter an issue prior to link generation, please email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> immediately with your payment reference so we can
        review your request before fulfillment completes.
      </p>

      <h2>Refunds</h2>
      <p>
        All sales of digital gifts and passes are final and non-refundable. This includes change of mind, incorrect
        recipient details entered by the buyer, or customization mistakes made prior to checkout.
      </p>
      <p>Narrow refund exceptions apply solely for verified billing or platform technical errors:</p>
      <ul>
        <li>
          <strong>(a)</strong> Duplicate or accidental multiple charges for the same order;
        </li>
        <li>
          <strong>(b)</strong> Payment deducted without a digital gift link being generated or delivered; or
        </li>
        <li>
          <strong>(c)</strong> A broken or inaccessible gift link caused by a fault on Aphrodite&apos;s platform.
        </li>
      </ul>

      <h2>How to Request a Review</h2>
      <p>
        To request a review under one of the exceptions above, email{" "}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> within <strong>7 days of purchase</strong> with your
        payment reference number and a brief description of the issue. Approved refunds are typically processed within{" "}
        <strong>7&ndash;14 business days</strong> depending on the payment method or bank, or a replacement digital
        gift link may be issued where appropriate.
      </p>

      <h2>Gifting Policy &amp; Digital Content Rules</h2>
      <ul>
        <li>
          Senders are solely responsible for the text notes, uploaded photos, media, and customization choices they
          attach to a gift. You must not submit or share unlawful, abusive, harassing, or copyright-infringing content.
        </li>
        <li>
          Aphrodite may remove or disable any gift link that violates these content rules or our{" "}
          <a href="/terms">Terms and Conditions</a>.
        </li>
        <li>
          Aphrodite is not liable for undelivered or unopened gifts caused by wrong recipient contact information
          entered by the sender or by third-party messaging or email platforms.
        </li>
      </ul>

      <LegalBusinessInfo />
    </LegalPage>
  );
}
