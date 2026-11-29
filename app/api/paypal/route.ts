import { grantPaypalPass } from "../../../lib/server/accounts.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// PayPal's webhook (PAYMENT.CAPTURE.COMPLETED): adds a paid pass even if the buyer closed the page before the site
// could. The event only says which order to look at; the order is always re-read from PayPal, so a forged event can't
// add anything that wasn't really paid.
export async function POST(request: Request) {
  const event = (await request.json().catch(() => null)) as {
    event_type?: string;
    resource?: { id?: string; supplementary_data?: { related_ids?: { order_id?: string } } };
  } | null;
  const orderId = event?.event_type === "PAYMENT.CAPTURE.COMPLETED" ? event.resource?.supplementary_data?.related_ids?.order_id
    : event?.event_type === "CHECKOUT.ORDER.COMPLETED" ? event.resource?.id
    : "";
  if (!orderId) return json({ received: true });
  try {
    const account = await grantPaypalPass(orderId);
    return json({ received: true, granted: Boolean(account) });
  } catch (err) {
    // A failure makes PayPal send the event again later.
    return json({ error: err instanceof Error ? err.message : "Webhook error" }, 500);
  }
}
