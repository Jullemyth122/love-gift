import { AuthError, dismissPriceNotice, ensureAccount, grantHitpayPass, grantPaidPass, grantPaypalPass, grantPolarCheckoutPass, listAccountGifts, sendWithAccount, statusOf, trackGiftForAccount, updateOwnedGift, verifyUser } from "../../../lib/server/accounts.ts";
import { setReminder } from "../../../lib/server/reminders.ts";
import { createCheckout, fetchSession } from "../../../lib/server/paymongo.ts";
import { createPolarCheckout, fetchPolarCheckout, isPolarCheckoutPending } from "../../../lib/server/polar.ts";
import { createHitpayPaymentRequest, fetchHitpayPaymentRequest, hitpayConfigured, isHitpayPending, parseHitpayReference } from "../../../lib/server/hitpay.ts";
import { getLiveUsdRates, usdToPolarMinor } from "../../../lib/server/fx.ts";
import { passQuote } from "../../../lib/server/price-quote.ts";
import { countryOfRequest } from "../../../lib/pricing.ts";
import { activePlanUsd, describeLimits, isPlanId, liveWordsMessage, noteTooLongMessage, PLANS, sendBlockedMessage, tooManyPhotosMessage } from "../../../lib/plans.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const failure = (err: unknown) =>
  err instanceof AuthError ? json({ error: err.message }, 401) : json({ error: err instanceof Error ? err.message : "Something went wrong. Please try again." }, 500);

// The signed-in person's account and passes. Created on first sign-in.
export async function GET(request: Request) {
  try {
    const { uid, email } = await verifyUser(request);
    return json(statusOf(await ensureAccount(uid, email)));
  } catch (err) {
    return failure(err);
  }
}

export async function POST(request: Request) {
  try {
    const { uid, email } = await verifyUser(request);
    const body = (await request.json().catch(() => ({}))) as { action?: string; txId?: string; gift?: unknown; plan?: string; orderId?: string; sessionId?: string; checkoutId?: string; requestId?: string; origin?: string; on?: boolean };

    // List this account's active sent & unpaid gifts (compact name + expiration only).
    if (body.action === "list-gifts") {
      const gifts = await listAccountGifts(uid);
      return json({ gifts });
    }

    // Associate a freshly wrapped (pending/unpaid) gift with the signed-in account so they can recover/edit/pay it.
    if (body.action === "track-gift") {
      const txId = typeof body.txId === "string" ? body.txId.trim() : "";
      if (!txId) return json({ error: "Missing gift ID." }, 400);
      await trackGiftForAccount(uid, txId);
      return json({ status: "tracked" });
    }

    // Update an existing gift owned by this signed-in account in-place.
    if (body.action === "update-gift") {
      const txId = typeof body.txId === "string" ? body.txId.trim() : "";
      if (!txId || !body.gift) return json({ error: "Missing gift details." }, 400);
      const result = await updateOwnedGift(uid, email, txId, body.gift);
      if (!result.updated && "words" in result && result.words !== undefined) return json({ error: noteTooLongMessage(result.words, result.status.wordLimit) }, 413);
      if (!result.updated && "photos" in result && result.photos !== undefined) return json({ error: tooManyPhotosMessage(result.photos, result.status.photoLimit) }, 413);
      return json({ status: "updated", giftStatus: result.giftStatus, expiresAt: result.expiresAt });
    }

    // Acknowledge the one-time price-update thank-you notice for existing paid users.
    if (body.action === "dismiss-price-notice") {
      const account = await dismissPriceNotice(uid);
      return json({ status: "dismissed", ...(account ? { account } : {}) });
    }

    // Their answer to the reminder-emails box on the sign-in screen.
    if (body.action === "email-reminders") {
      if (typeof body.on !== "boolean") return json({ error: "Missing choice." }, 400);
      if (!email) return json({ status: "no-email" }); // e.g. a Facebook sign-in that shares no email: nowhere to remind
      await setReminder(uid, email, body.on);
      return json({ status: "saved", on: body.on });
    }

    // Send a wrapped gift on their pass, within its limits.
    if (body.action === "send") {
      const txId = typeof body.txId === "string" ? body.txId.trim() : "";
      if (!txId) return json({ error: "Missing gift ID." }, 400);
      const result = await sendWithAccount(uid, email, txId);
      if (!result.sent && "words" in result && result.words !== undefined) return json({ error: noteTooLongMessage(result.words, result.status.wordLimit) }, 413);
      if (!result.sent && "photos" in result && result.photos !== undefined) return json({ error: tooManyPhotosMessage(result.photos, result.status.photoLimit) }, 413);
      if (!result.sent && "live" in result && result.live) return json({ error: liveWordsMessage(result.live.held, result.live.words, result.live.cap, result.live.nextAt) }, 413);
      if (!result.sent) return json({ error: sendBlockedMessage(result.status), account: result.status }, result.status.active ? 429 : 402);
      return json({ status: "unlocked", ref: result.ref, expiresAt: result.expiresAt, account: result.status });
    }

    // What a pass costs this buyer (by their country) for PayPal, and the order id that carries that price, signed.
    if (body.action === "paypal-quote") {
      if (!isPlanId(body.plan)) return json({ error: "Choose a plan first." }, 400);
      return json(await passQuote(body.plan, uid, countryOfRequest(request)));
    }

    // A pass paid with PayPal: PayPal must have the completed payment, filed under this person. (The PayPal webhook
    // adds it too, in case they close the page before this.)
    if (body.action === "paypal") {
      const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
      if (!isPlanId(body.plan) || !orderId) return json({ error: "Missing plan or PayPal order." }, 400);
      const account = await grantPaypalPass(orderId, uid, countryOfRequest(request));
      if (!account) return json({ error: "PayPal hasn’t confirmed this payment." }, 402);
      return json({ status: "paid", account });
    }

    // A pass paid with PayMongo: start the checkout at the live PHP equivalent of the uniform USD price…
    if (body.action === "paymongo-checkout") {
      if (!isPlanId(body.plan)) return json({ error: "Choose a plan first." }, 400);
      const plan = PLANS[body.plan];
      const { rates } = await getLiveUsdRates();
      const liveCentavos = usdToPolarMinor("PHP", Number(activePlanUsd(body.plan)), rates);
      const origin = (typeof body.origin === "string" && /^https?:\/\//.test(body.origin) ? body.origin : new URL(request.url).origin).replace(/\/$/, "");
      const back = (key: string) => `${origin}/?${key}=${plan.id}`;
      const session = await createCheckout({
        line_items: [{ name: `Aphrodite ${plan.label} pass`, description: `${plan.note}. ${describeLimits(plan)}${plan.id === "lifetime" ? ", forever" : ""}.`, amount: liveCentavos, currency: "PHP", quantity: 1 }],
        description: `Aphrodite ${plan.label} pass`,
        reference_number: `PASS-${plan.id}-${Date.now().toString(36).toUpperCase()}`,
        metadata: { kind: "pass", uid, plan: plan.id },
        success_url: back("paymongo_pass"),
        cancel_url: back("paymongo_pass_cancel"),
        send_email_receipt: true,
        show_description: true,
        show_line_items: true,
      });
      return json({ checkoutUrl: session.attributes.checkout_url, sessionId: session.id });
    }

    // …and confirm it on the way back.
    if (body.action === "paymongo-verify") {
      const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
      if (!sessionId) return json({ error: "Missing checkout." }, 400);
      const session = await fetchSession(sessionId);
      if (session.attributes.metadata?.kind !== "pass" || session.attributes.metadata?.uid !== uid) return json({ error: "This checkout isn’t yours." }, 403);
      const account = await grantPaidPass(session);
      return account ? json({ status: "paid", account }) : json({ status: "unpaid" });
    }

    // A pass paid with Polar (Card, Apple Pay, Google Pay, Alipay, WeChat Pay, KakaoPay, UPI): start checkout…
    if (body.action === "polar-checkout") {
      if (!isPlanId(body.plan)) return json({ error: "Choose a plan first." }, 400);
      const origin = (typeof body.origin === "string" && /^https?:\/\//.test(body.origin) ? body.origin : new URL(request.url).origin).replace(/\/$/, "");
      const checkout = await createPolarCheckout({ plan: body.plan, uid, email, origin, country: countryOfRequest(request) });
      if (!checkout.url) return json({ error: "Could not start card checkout right now." }, 502);
      return json({ checkoutUrl: checkout.url, checkoutId: checkout.id });
    }

    // …and confirm it on the way back.
    if (body.action === "polar-verify") {
      const checkoutId = typeof body.checkoutId === "string" ? body.checkoutId.trim() : "";
      if (!checkoutId) return json({ error: "Missing checkout." }, 400);
      const checkout = await fetchPolarCheckout(checkoutId);
      const meta = checkout.metadata || {};
      const ownerUid = String(meta.uid || checkout.external_customer_id || "").trim();
      if ((meta.kind && meta.kind !== "pass") || ownerUid !== uid) return json({ error: "This checkout isn’t yours." }, 403);
      const account = await grantPolarCheckoutPass(checkout, uid);
      if (account) return json({ status: "paid", account });
      return json({ status: isPolarCheckoutPending(checkout) ? "pending" : "unpaid" });
    }

    // A pass paid with HitPay (PayNow, DuitNow, PromptPay, VietQR, GrabPay, QR Ph, GCash, Maya, cards): start checkout…
    if (body.action === "hitpay-checkout") {
      if (!hitpayConfigured()) return json({ error: "HitPay is temporarily unavailable." }, 503);
      if (!isPlanId(body.plan)) return json({ error: "Choose a plan first." }, 400);
      const origin = (typeof body.origin === "string" && /^https?:\/\//.test(body.origin) ? body.origin : new URL(request.url).origin).replace(/\/$/, "");
      const pr = await createHitpayPaymentRequest({ plan: body.plan, uid, email, origin, country: countryOfRequest(request) });
      if (!pr.url) return json({ error: "Could not start HitPay checkout right now." }, 502);
      return json({ checkoutUrl: pr.url, requestId: pr.id });
    }

    // …and confirm it on the way back.
    if (body.action === "hitpay-verify") {
      if (!hitpayConfigured()) return json({ error: "HitPay is temporarily unavailable." }, 503);
      const requestId = typeof body.requestId === "string" ? body.requestId.trim() : "";
      if (!requestId) return json({ error: "Missing checkout." }, 400);
      const pr = await fetchHitpayPaymentRequest(requestId);
      const parsed = parseHitpayReference(pr.reference_number);
      if (!parsed || parsed.uid !== uid) return json({ error: "This checkout isn’t yours." }, 403);
      const account = await grantHitpayPass(pr, uid);
      if (account) return json({ status: "paid", account });
      return json({ status: isHitpayPending(pr) ? "pending" : "unpaid" });
    }

    return json({ error: "Unknown request." }, 400);
  } catch (err) {
    return failure(err);
  }
}
