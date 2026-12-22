import { grantPolarOrderPass, grantPolarCheckoutPass } from "../../../lib/server/accounts.ts";
import { fetchPolarCheckout, fetchPolarOrder, polarConfigured, verifyPolarWebhookSignature } from "../../../lib/server/polar.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export async function GET() {
  return json({ configured: polarConfigured() });
}

// Polar's webhook (`order.paid`, or `checkout.updated`): always re-reads the order/checkout directly from Polar's API
// so a forged event can never grant a pass that wasn't truly paid.
export async function POST(request: Request) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "webhook";
  if (action !== "webhook") return json({ error: "Unknown request." }, 400);

  try {
    const rawBody = await request.text();
    verifyPolarWebhookSignature(rawBody, request.headers);
    const event = JSON.parse(rawBody) as { type?: string; data?: { id?: string; checkout_id?: string | null } };
    const id = event?.data?.id || "";

    if (id && (event.type === "order.paid" || event.type === "order.created" || event.type === "order.updated")) {
      const order = await fetchPolarOrder(id);
      const account = await grantPolarOrderPass(order);
      return json({ received: true, granted: Boolean(account) });
    }
    if (id && event.type === "checkout.updated") {
      const checkout = await fetchPolarCheckout(id);
      const account = await grantPolarCheckoutPass(checkout);
      return json({ received: true, granted: Boolean(account) });
    }
    return json({ received: true });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Polar webhook error" }, 400);
  }
}
