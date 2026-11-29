import { GIFT_PRICE_USD_NUM } from "../../../lib/payment.ts";
import { giftExpiresAt, PLANS } from "../../../lib/plans.ts";
import { unlockGift } from "../../../lib/server/gift-store.ts";
import { fetchPaypalOrder, findPaidCapture, paypalReady } from "../../../lib/server/paypal.ts";
import { checkVipCode, visitorIp } from "../../../lib/server/vip.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Which payment methods can be verified right now.
export async function GET() {
  return json({ paypal: await paypalReady() });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { action?: string; txId?: string; code?: string; orderId?: string };
  const txId = typeof body.txId === "string" ? body.txId.trim() : "";

  try {
    // Creator / VIP passcodes: wrong guesses are limited (5 an hour for each visitor, 100 for the whole site).
    if (body.action === "vip-check" || body.action === "vip") {
      const check = await checkVipCode(body.code, visitorIp(request));
      if (!check.ok) return json({ error: check.message, retryAt: check.retryAt || undefined }, check.locked ? 429 : 403);
    }

    if (body.action === "vip-check") return json({ ok: true });

    if (body.action === "vip") {
      if (!txId) return json({ error: "Missing gift ID." }, 400);
      // The creator's own gifts stay open.
      await unlockGift({ txId, paymentMethod: "dev_vip", paymentRef: "VIP", amount: "0.00", expiresAt: null });
      return json({ status: "unlocked", ref: txId });
    }

    if (body.action === "paypal") {
      const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
      if (!txId || !orderId) return json({ error: "Missing gift or PayPal order ID." }, 400);
      const order = await fetchPaypalOrder(orderId);
      const capture = findPaidCapture(order, txId);
      if (!capture) return json({ error: "PayPal hasn’t confirmed this payment for this gift." }, 402);
      await unlockGift({
        txId,
        paymentMethod: "paypal_sdk",
        paymentRef: capture.id,
        amount: capture.amount?.value || GIFT_PRICE_USD_NUM,
        // A single paid gift stays open as long as one sent on the 1-month pass.
        expiresAt: giftExpiresAt(PLANS.month),
        details: { paypalOrderId: orderId, payerEmail: order.payer?.email_address || "" },
      });
      return json({ status: "unlocked", ref: capture.id });
    }

    return json({ error: "Unknown request." }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Could not unlock this gift." }, 500);
  }
}
