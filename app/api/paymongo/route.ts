import { grantPaidPass } from "../../../lib/server/accounts.ts";
import { unlockGift } from "../../../lib/server/gift-store.ts";
import { giftExpiresAt, PLANS } from "../../../lib/plans.ts";
import { createCheckout, fetchSession, findPaidPayment, methodUsed, paymongoReady, verifyWebhookSignature, type CheckoutSession } from "../../../lib/server/paymongo.ts";

const GIFT_AMOUNT_CENTAVOS = PLANS.month.centavos; // ₱225.00 PHP (~$3.50 USD @ ~₱64.3/$1), for single gifts
const GIFT_AMOUNT_PHP = (GIFT_AMOUNT_CENTAVOS / 100).toFixed(2);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function unlockPaidGift(session: CheckoutSession) {
  const txId = session.attributes.metadata?.txId || "";
  const paid = findPaidPayment(session, GIFT_AMOUNT_CENTAVOS);
  if (!paid || !txId) return null;
  const method = methodUsed(session, paid);
  await unlockGift({
    txId,
    paymentMethod: "paymongo",
    paymentRef: paid.id,
    amount: `${GIFT_AMOUNT_PHP} PHP`,
    // A single paid gift stays open as long as one sent on the 1-month pass.
    expiresAt: giftExpiresAt(PLANS.month),
    details: { paymongoSessionId: session.id, paymongoChannel: method },
  });
  return { paid, txId, method };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get("sessionId") || "";
  const txId = url.searchParams.get("txId") || "";

  if (!sessionId) {
    const key = process.env.PAYMONGO_SECRET_KEY?.trim() || "";
    const configured = key ? await paymongoReady() : false;
    return json({ configured, mode: key.startsWith("sk_live_") ? "live" : "test", amountPhp: GIFT_AMOUNT_PHP });
  }

  try {
    const session = await fetchSession(sessionId);
    const targetTxId = session.attributes.metadata?.txId || "";
    if (!targetTxId || (txId && txId !== targetTxId)) return json({ error: "This checkout does not belong to this gift." }, 400);
    const unlocked = await unlockPaidGift(session);
    if (!unlocked) return json({ status: "unpaid", sessionId: session.id });
    return json({ status: "paid", paymentId: unlocked.paid.id, txId: targetTxId, methodUsed: unlocked.method });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Could not verify PayMongo session" }, 400);
  }
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "checkout";

  if (action === "webhook") {
    try {
      const rawBody = await request.text();
      verifyWebhookSignature(rawBody, request.headers.get("paymongo-signature"));
      const event = JSON.parse(rawBody);
      const sessionId = event?.data?.attributes?.data?.id || event?.data?.id || "";
      if (sessionId) {
        // Always re-read the session from PayMongo: the webhook only says where to look.
        const session = await fetchSession(sessionId);
        if (session.attributes.metadata?.kind === "pass") await grantPaidPass(session);
        else await unlockPaidGift(session);
      }
      return json({ received: true });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Webhook error" }, 400);
    }
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { txId?: string; to?: string; from?: string; recipientUrl?: string; origin?: string };
    const txId = (body.txId || "APH-GIFT").trim();
    const toName = (body.to || "someone special").trim();
    const fromName = (body.from || "someone who loves you").trim();
    const origin = (body.origin || new URL(request.url).origin).replace(/\/$/, "");
    const recipientUrl = body.recipientUrl || origin;
    const session = await createCheckout({
      line_items: [{
        name: `Aphrodite 3D Flower Gift & Love Note (${txId})`,
        description: `From ${fromName} to ${toName} · Instant recipient URL unlock`,
        amount: GIFT_AMOUNT_CENTAVOS,
        currency: "PHP",
        quantity: 1,
      }],
      description: `Aphrodite Gift (${txId}) for ${toName}`,
      reference_number: txId,
      metadata: { txId, to: toName, from: fromName, recipientUrl: recipientUrl.slice(0, 450) },
      success_url: `${origin}/?paymongo_tx=${encodeURIComponent(txId)}`,
      cancel_url: `${origin}/?paymongo_cancel=${encodeURIComponent(txId)}`,
      send_email_receipt: true,
      show_description: true,
      show_line_items: true,
    });
    return json({ checkoutUrl: session.attributes.checkout_url, sessionId: session.id, txId });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "PayMongo checkout is not configured yet." }, 400);
  }
}
