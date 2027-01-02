"use client";
import { useEffect, useState } from "react";
import { Flower2, Heart } from "lucide-react";
import GiftReveal from "@/components/gift-reveal";
import { decodeGift, validateGift, type GiftData } from "@/lib/gift";
import type { CollageLayout, ShownPhoto } from "@/lib/collage";
import { t, useLanguage } from "@/lib/i18n";

type EmbeddedPhotos = { layout: CollageLayout; photos: ShownPhoto[] };

type KeepsakeMessage = {
  type?: string;
  gift?: unknown;
  encoded?: string;
  photos?: EmbeddedPhotos | null;
};

function readHashGift(): GiftData | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash || "";
  if (hash.startsWith("#g=")) {
    try {
      return decodeGift(hash.slice(3));
    } catch {
      return null;
    }
  }
  const params = new URLSearchParams(window.location.search);
  const g = params.get("g");
  if (g) {
    try {
      return decodeGift(g);
    } catch {
      return null;
    }
  }
  return null;
}

export default function KeepsakeViewerPage() {
  useLanguage();
  const [gift, setGift] = useState<GiftData | null>(null);
  const [photos, setPhotos] = useState<EmbeddedPhotos | undefined>(undefined);
  const [motion, setMotion] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setMotion(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    let resolved = false;
    const notifyMounted = () => {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: "aphrodite:keepsake-mounted" }, "*");
        }
      } catch { /* ignore cross-origin restrictions */ }
    };

    const initial = readHashGift();
    if (initial) {
      resolved = true;
      setGift(initial);
      document.title = initial.to ? `Aphrodite — For ${initial.to}` : "Aphrodite 3D Keepsake";
      notifyMounted();
    }

    const onMessage = (event: MessageEvent) => {
      const payload = event.data as KeepsakeMessage | null;
      if (!payload || payload.type !== "aphrodite:keepsake-data") return;
      try {
        const nextGift = payload.gift
          ? validateGift(payload.gift)
          : payload.encoded
            ? decodeGift(payload.encoded)
            : null;
        if (!nextGift) return;
        resolved = true;
        setGift(nextGift);
        setError(null);
        if (payload.photos && Array.isArray(payload.photos.photos) && payload.photos.photos.length) {
          setPhotos(payload.photos);
        }
        document.title = nextGift.to ? `Aphrodite — For ${nextGift.to}` : "Aphrodite 3D Keepsake";
        notifyMounted();
      } catch {
        if (!resolved) setError("This saved gift file could not be read.");
      }
    };

    window.addEventListener("message", onMessage);

    const pingParent = () => {
      try {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: "aphrodite:keepsake-ready" }, "*");
        }
        if (window.opener) {
          window.opener.postMessage({ type: "aphrodite:keepsake-ready" }, "*");
        }
      } catch { /* ignore */ }
    };
    pingParent();
    const t1 = window.setTimeout(pingParent, 150);
    const t2 = window.setTimeout(pingParent, 500);
    const tFail = window.setTimeout(() => {
      if (!resolved) setError("Open your downloaded Aphrodite keepsake HTML file to view this 3D gift.");
    }, 3200);

    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(tFail);
    };
  }, []);

  return (
    <div className="keepsake-viewer-shell">
      <main className="keepsake-viewer-main">
        {gift ? (
          <GiftReveal data={gift} motion={motion} photos={photos} keepsakeMode />
        ) : error ? (
          <div className="sealed-gift broken-gift">
            <Heart size={34} />
            <h1>{t("No saved gift found")}</h1>
            <p role="alert">{error}</p>
          </div>
        ) : (
          <div className="sealed-gift" role="status">
            <Flower2 size={34} />
            <h1>{t("Opening your 3D gift…")}</h1>
            <p>{t("Preparing your flowers, lights, and love note.")}</p>
          </div>
        )}
      </main>
    </div>
  );
}
