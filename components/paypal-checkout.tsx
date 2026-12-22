"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { GIFT_PRICE_USD_NUM, PAYPAL_CLIENT_ID } from "@/lib/payment";

import { t, useLanguage } from "@/lib/i18n";
export interface PaypalCapture {
  id?: string;
  payer?: { email_address?: string };
  purchase_units?: Array<{ payments?: { captures?: Array<{ id?: string; amount?: { value?: string } }> } }>;
}

interface PaypalButtons {
  render: (container: HTMLElement) => Promise<void>;
  close: () => Promise<void>;
}

interface PaypalSdk {
  Buttons: (options: {
    style: Record<string, string | number | boolean>;
    createOrder: (_data: unknown, actions: { order: { create: (order: unknown) => Promise<string> } }) => Promise<string>;
    onApprove: (_data: unknown, actions: { order: { capture: () => Promise<PaypalCapture> }; restart: () => Promise<void> }) => Promise<void>;
    onCancel?: () => void;
    onError: (err?: unknown) => void;
  }) => PaypalButtons;
}

let sdkPromise: Promise<PaypalSdk> | null = null;

function loadPaypalSdk(): Promise<PaypalSdk> {
  const win = window as Window & { paypal?: PaypalSdk };
  if (win.paypal?.Buttons) return Promise.resolve(win.paypal);
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<PaypalSdk>((resolve, reject) => {
    if (!PAYPAL_CLIENT_ID) { reject(new Error("PayPal is unavailable.")); return; }
    const script = document.createElement("script");
    script.id = "aphrodite-paypal-sdk";
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(PAYPAL_CLIENT_ID)}&currency=USD&intent=capture&components=buttons`;
    script.async = true;
    const timer = window.setTimeout(() => fail(), 20000);
    function fail() {
      window.clearTimeout(timer);
      script.remove();
      reject(new Error("PayPal could not load."));
    }
    script.onload = () => {
      window.clearTimeout(timer);
      if (win.paypal?.Buttons) resolve(win.paypal);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  }).catch(error => {
    sdkPromise = null;
    throw error;
  });
  return sdkPromise;
}

/** What a PayPal order is for: a single gift by default, or a pass. */
export type PaypalOrderSpec = { value: string; customId: string; description: string };

export default function PaypalCheckout({ txId, order, onCaptured, onBusy, onError }: {
  txId: string;
  order?: PaypalOrderSpec;
  onCaptured: (details: PaypalCapture) => Promise<void>;
  onBusy: (busy: boolean) => void;
  onError: (message: string) => void;
}) {
  useLanguage();
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  // Callback changes must not destroy an active payment iframe.
  const captured = useEffectEvent(onCaptured);
  const busy = useEffectEvent(onBusy);
  const failed = useEffectEvent(onError);
  const value = order?.value ?? GIFT_PRICE_USD_NUM;
  const customId = order?.customId ?? txId;
  const description = order?.description ?? `Aphrodite 3D Flower Gift & Love Note (${txId})`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let buttons: PaypalButtons | undefined;
    // Each mount owns its host, including React's development cleanup/remount cycle.
    const host = document.createElement("div");
    container.appendChild(host);
    setStatus("loading");

    void loadPaypalSdk().then(async sdk => {
      if (disposed) return;
      buttons = sdk.Buttons({
        style: { layout: "vertical", color: "gold", shape: "pill", label: "pay", height: 44, tagline: false },
        createOrder: (_data, actions) => actions.order.create({
          intent: "CAPTURE",
          purchase_units: [{ amount: { currency_code: "USD", value }, description, custom_id: customId }],
        }),
        onApprove: async (_data, actions) => {
          busy(true);
          try {
            const details = await actions.order.capture();
            // Finish a confirmed payment even if the dialog was closed meanwhile.
            await captured(details);
          } catch (error) {
            if (error instanceof Error && error.message.includes("INSTRUMENT_DECLINED")) {
              await actions.restart();
              return;
            }
            failed("PayPal could not finish this payment. Please try again or choose another payment method.");
          } finally {
            busy(false);
          }
        },
        onCancel: () => {
          if (!disposed) busy(false);
        },
        onError: () => {
          if (!disposed) {
            busy(false);
            failed("PayPal encountered a problem. Please try again or choose another payment method.");
          }
        },
      });
      await buttons.render(host);
      if (!disposed) setStatus("ready");
    }).catch(() => {
      if (!disposed) setStatus("error");
    });

    return () => {
      disposed = true;
      void buttons?.close().catch(() => {});
      host.remove();
    };
  }, [value, customId, description, attempt]);

  return (
    <div className="paypal-checkout" aria-busy={status === "loading"}>
      {status === "loading" && <p className="payment-provider-status" role="status">{t("Loading PayPal securely…")}</p>}
      <div ref={containerRef} className="paypal-sdk-slot" aria-label={t("PayPal instant checkout")} />
      {status === "error" && <div className="payment-provider-status" role="status">
        <p>{t("PayPal could not load. Retry, or pay with PayMongo instead.")}</p>
        <button type="button" className="secondary-button" onClick={() => setAttempt(value => value + 1)}>{t("Retry PayPal")}</button>
      </div>}
    </div>
  );
}
