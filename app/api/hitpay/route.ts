import { grantHitpayPass } from "../../../lib/server/accounts.ts";
import { fetchHitpayPaymentRequest, hitpayConfigured, hitpayStatus, verifyHitpayWebhookSignature } from "../../../lib/server/hitpay.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export async function GET() {
  return json(hitpayStatus());
}

// HitPay webhook (both JSON Event Webhooks with `Hitpay-Signature` and form-urlencoded callbacks with `hmac`):
// always re-reads the payment request directly from HitPay's API so a forged event can never grant an unpaid pass.
export async function POST(request: Request) {
  if (!hitpayConfigured()) {
    return json({ received: false, error: "HitPay is currently disabled." }, 503);
  }
  try {
    const rawBody = await request.text();
    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    let paymentRequestId = "";
    let formParams: URLSearchParams | undefined;

    if (contentType.includes("application/json")) {
      verifyHitpayWebhookSignature(rawBody, request.headers);
      const event = JSON.parse(rawBody) as {
        id?: string;
        payment_request_id?: string;
        data?: { id?: string; payment_request_id?: string };
      };
      paymentRequestId = String(event.payment_request_id || event.data?.payment_request_id || event.data?.id || event.id || "").trim();
    } else {
      formParams = new URLSearchParams(rawBody);
      verifyHitpayWebhookSignature(rawBody, request.headers, formParams);
      paymentRequestId = String(formParams.get("payment_request_id") || formParams.get("id") || "").trim();
    }

    if (!paymentRequestId) return json({ received: true, granted: false });

    const pr = await fetchHitpayPaymentRequest(paymentRequestId);
    const account = await grantHitpayPass(pr);
    return json({ received: true, granted: Boolean(account) });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "HitPay webhook error" }, 400);
  }
}
