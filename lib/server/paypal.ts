// Server only. Asks PayPal directly whether an order was really paid for a given gift.
import { GIFT_PRICE_USD_NUM } from "../payment.ts";

const paypalApi = () =>
  process.env.PAYPAL_ENV?.trim() === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";

export interface PaypalOrder {
  status?: string;
  payer?: { email_address?: string };
  purchase_units?: Array<{
    custom_id?: string;
    payments?: { captures?: Array<{ id: string; status: string; amount?: { currency_code?: string; value?: string } }> };
  }>;
}

async function getPaypalToken(): Promise<string> {
  const clientId = (process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID || "").trim();
  const secret = (process.env.PAYPAL_CLIENT_SECRET || "").trim();
  if (!clientId || !secret) throw new Error("PayPal verification is not configured yet.");
  const tokenRes = await fetch(`${paypalApi()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${btoa(`${clientId}:${secret}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const token = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
  if (!tokenRes.ok || !token.access_token) throw new Error("PayPal verification is not configured correctly.");
  return token.access_token;
}

// Whether the server can confirm PayPal payments. If not, the site hides PayPal so nobody pays
// for a gift that can't unlock. Cached briefly so opening the checkout doesn't hit PayPal every time.
let readyCache: { ready: boolean; at: number } | null = null;
export async function paypalReady(): Promise<boolean> {
  if (readyCache && Date.now() - readyCache.at < 10 * 60_000) return readyCache.ready;
  const ready = await getPaypalToken().then(() => true, () => false);
  readyCache = { ready, at: Date.now() };
  return ready;
}

export async function fetchPaypalOrder(orderId: string): Promise<PaypalOrder> {
  const orderRes = await fetch(`${paypalApi()}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${await getPaypalToken()}` },
  });
  if (!orderRes.ok) throw new Error("PayPal could not find this payment.");
  return orderRes.json() as Promise<PaypalOrder>;
}

// The completed USD capture of at least `minUsd` that PayPal recorded under `customId`, if there is one.
export function findCapture(order: PaypalOrder, customId: string, minUsd: string) {
  if (order.status !== "COMPLETED") return undefined;
  const unit = order.purchase_units?.find(u => u.custom_id === customId);
  return unit?.payments?.captures?.find(c =>
    c.status === "COMPLETED" && c.amount?.currency_code === "USD" && Number(c.amount.value) >= Number(minUsd));
}

// The completed $GIFT_PRICE capture that PayPal recorded for this exact gift, if there is one.
export const findPaidCapture = (order: PaypalOrder, txId: string) => findCapture(order, txId, GIFT_PRICE_USD_NUM);
