import { AuthError, ensureAccount, grantPaidPass, grantPaypalPass, sendWithAccount, statusOf, verifyUser } from "../../../lib/server/accounts.ts";
import { setReminder } from "../../../lib/server/reminders.ts";
import { createCheckout, fetchSession } from "../../../lib/server/paymongo.ts";
import { passQuote } from "../../../lib/server/price-quote.ts";
import { countryOfRequest } from "../../../lib/pricing.ts";
import { describeLimits, isPlanId, liveWordsMessage, noteTooLongMessage, PLANS, sendBlockedMessage, tooManyPhotosMessage } from "../../../lib/plans.ts";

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
    const body = (await request.json().catch(() => ({}))) as { action?: string; txId?: string; plan?: string; orderId?: string; sessionId?: string; origin?: string; on?: boolean };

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

    // A pass paid with PayMongo: start the checkout…
    if (body.action === "paymongo-checkout") {
      if (!isPlanId(body.plan)) return json({ error: "Choose a plan first." }, 400);
      const plan = PLANS[body.plan];
      const origin = (typeof body.origin === "string" && /^https?:\/\//.test(body.origin) ? body.origin : new URL(request.url).origin).replace(/\/$/, "");
      const back = (key: string) => `${origin}/?${key}=${plan.id}`;
      const session = await createCheckout({
        line_items: [{ name: `Aphrodite ${plan.label} pass`, description: `${plan.note}. ${describeLimits(plan)}${plan.id === "lifetime" ? ", forever" : ""}.`, amount: plan.centavos, currency: "PHP", quantity: 1 }],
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

    return json({ error: "Unknown request." }, 400);
  } catch (err) {
    return failure(err);
  }
}
