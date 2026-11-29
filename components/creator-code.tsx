"use client";
import { useState, type FormEvent } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { DEV_BYPASS_STORAGE_KEY } from "@/lib/payment";

import { t, useLanguage } from "@/lib/i18n";
/** Told on the window when a creator / VIP passcode has been accepted, so the studio switches to sending for free. */
export const CREATOR_EVENT = "aphrodite:creator";

/**
 * "Creator / VIP passcode?": the site owner's own way to send (photos too) without buying a pass. The server checks
 * the code; once accepted it's remembered on this device and the studio is told.
 */
export function CreatorCode({ onAccepted, className = "" }: { onAccepted?: (code: string) => void; className?: string }) {
  useLanguage();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = code.trim();
    if (!value) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "vip-check", code: value }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || "That passcode isn’t valid.");
      try { window.localStorage.setItem(DEV_BYPASS_STORAGE_KEY, value); } catch { /* optional */ }
      window.dispatchEvent(new CustomEvent(CREATOR_EVENT, { detail: value }));
      setDone(true); setOpen(false); setCode("");
      onAccepted?.(value);
    } catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  }

  if (done) return <p className={`creator-code-done ${className}`} role="status"><KeyRound size={12} /> {t("Creator passcode on: sending is free on this device.")}</p>;
  return (
    <div className={`dev-bypass-footer ${className}`}>
      {!open ? (
        <button type="button" className="dev-code-trigger" onClick={() => { setOpen(true); setError(""); }}><KeyRound size={12} /> {t("Creator / VIP Passcode?")}</button>
      ) : (
        <form className="dev-code-form" onSubmit={submit}>
          <input type="password" value={code} onChange={e => { setCode(e.target.value); setError(""); }} placeholder={t("Enter creator passcode…")} aria-label={t("Creator or VIP passcode")} autoFocus />
          <button type="submit" className="secondary-button" disabled={busy}>{busy ? <Loader2 size={14} className="spin" /> : t("Unlock")}</button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}
