export type PaymentMethodId = "paypal" | "paymongo";

const rawUsd = (process.env.NEXT_PUBLIC_GIFT_PRICE_USD || "1.99").replace(/^\$/, "").trim() || "1.99";
export const GIFT_PRICE_USD_NUM = rawUsd; // e.g. "1.99" for PayPal SDK
export const GIFT_PRICE_USD = `$${rawUsd}`; // e.g. "$1.99" for display
export const GIFT_PRICE_PHP = process.env.NEXT_PUBLIC_GIFT_PRICE_PHP || "₱115";

export const PAYPAL_CLIENT_ID =
  process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ||
  "Ae-KjBc16ZJVwwAxNQZYqMuSZ5wm9UwMf77FLB2Nq8HbU3CW8CzPr32H1mW5cdqM8idqh49qTCbZT215";

// The creator's own passcode, remembered on their browser only. The server checks it on every unlock.
export const DEV_BYPASS_STORAGE_KEY = "aphrodite_creator_code";

export function generateGiftTransactionId(prefix = "APH"): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  let token = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) {
      token += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 8; i++) {
      token += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `${prefix}-${token}`;
}

// Short share link: just the gift ID. The scene + note are loaded from the database by tx.
export function buildRecipientUrl(baseUrl: string, txId: string): string {
  const url = new URL("/", baseUrl);
  url.searchParams.set("tx", txId);
  return url.toString();
}

export interface PaymentChannel {
  id: PaymentMethodId;
  label: string;
  badge: string;
  tagline: string;
  recipientLabel: string;
  recipientValue: string;
  checkoutUrl: string;
  instructions: string;
}

export const PAYMENT_CHANNELS: Record<PaymentMethodId, PaymentChannel> = {
  paypal: {
    id: "paypal",
    label: "PayPal",
    badge: `${GIFT_PRICE_USD} USD`,
    tagline: "PayPal or debit / credit card",
    recipientLabel: "Pay with",
    recipientValue: "PayPal or card",
    checkoutUrl: "",
    instructions: `Pay ${GIFT_PRICE_USD} USD with the button below. Your gift unlocks as soon as PayPal confirms the payment.`,
  },
  paymongo: {
    id: "paymongo",
    label: "PayMongo",
    badge: `${GIFT_PRICE_PHP} PHP`,
    tagline: "GCash · Maya · QR Ph",
    recipientLabel: "Philippine payments",
    recipientValue: "GCash · Maya · QR Ph",
    checkoutUrl: "",
    instructions: `Pay ${GIFT_PRICE_PHP} through PayMongo’s secure checkout. Scan QR Ph with a supported bank app such as GoTyme, or choose an available e-wallet. Your gift unlocks after payment is confirmed.`,
  },
};

