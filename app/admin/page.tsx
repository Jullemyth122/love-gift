"use client";

// Owner-only Admin Verification Console for Direct QR (GCash / GoTyme Bank / MariBank) text receipts.
// Strictly locked both client-side and server-side (RS256 Firebase ID token verification) to mythicalxenon12@gmail.com.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, Clock3, Copy, LogOut, RefreshCw, Search, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { SignInButtons } from "@/components/account-button";
import { signOut, startAccount, useAccount } from "@/lib/account-store";
import { ADMIN_EMAIL, formatTransferDateTime, QR_CHANNEL_MAP, type ManualQrOrder, type ManualQrStatus } from "@/lib/manual-qr";
import { PLANS } from "@/lib/plans";

type FilterTab = "pending_verification" | "approved" | "rejected" | "all";

interface AdminCounts {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString("en-PH", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return new Date(ts).toISOString();
  }
}

export default function AdminQrVerificationPage() {
  const { user } = useAccount();
  const ready = user !== undefined;
  useEffect(() => {
    startAccount();
  }, []);
  const [orders, setOrders] = useState<ManualQrOrder[]>([]);
  const [counts, setCounts] = useState<AdminCounts>({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [filter, setFilter] = useState<FilterTab>("pending_verification");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  const isAdmin = Boolean(user?.email && user.email.toLowerCase() === ADMIN_EMAIL);

  const loadOrders = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/manual-qr?scope=admin", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = (await res.json()) as { orders?: ManualQrOrder[]; counts?: AdminCounts; error?: string };
      if (!res.ok) throw new Error(data.error || `Failed to load receipts (${res.status})`);
      setOrders(data.orders || []);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load receipts.");
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (isAdmin) loadOrders();
  }, [isAdmin, loadOrders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter(o => {
      if (filter !== "all" && o.status !== filter) return false;
      if (!q) return true;
      return (
        o.orderId.toLowerCase().includes(q) ||
        o.referenceNumber.toLowerCase().includes(q) ||
        o.normalizedRef.toLowerCase().includes(q) ||
        o.senderName.toLowerCase().includes(q) ||
        o.buyerEmail.toLowerCase().includes(q) ||
        o.amountDisplay.toLowerCase().includes(q) ||
        (o.amountSentDisplay || "").toLowerCase().includes(q) ||
        (o.transferDateTime || "").toLowerCase().includes(q) ||
        formatTransferDateTime(o.transferDateTime).toLowerCase().includes(q)
      );
    });
  }, [orders, filter, query]);

  async function handleApprove(order: ManualQrOrder) {
    if (!user) return;
    setActionBusyId(order.orderId);
    setError("");
    setToast("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/manual-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "approve", orderId: order.orderId }),
      });
      const data = (await res.json()) as { order?: ManualQrOrder; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not approve receipt.");
      setToast(`Approved ${order.orderId} (${order.amountDisplay}) — ${PLANS[order.plan].label} pass activated for ${order.buyerEmail || order.senderName}!`);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Approval failed.");
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleReject(order: ManualQrOrder) {
    if (!user) return;
    setActionBusyId(order.orderId);
    setError("");
    setToast("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/manual-qr", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "reject", orderId: order.orderId, note: rejectNote.trim() }),
      });
      const data = (await res.json()) as { order?: ManualQrOrder; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not reject receipt.");
      setRejectingId(null);
      setRejectNote("");
      setToast(`Rejected ${order.orderId}. Reference lock released so the buyer can resubmit if they mistyped.`);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rejection failed.");
    } finally {
      setActionBusyId(null);
    }
  }

  function copyRef(text: string, key: string) {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(prev => (prev === key ? null : prev)), 1600);
    }).catch(() => {});
  }

  const statusMeta: Record<ManualQrStatus, { label: string; cls: string }> = {
    pending_verification: { label: "Pending", cls: "is-pending" },
    approved: { label: "Approved", cls: "is-approved" },
    rejected: { label: "Rejected", cls: "is-rejected" },
  };

  return (
    <main className="admin-shell">
      <div className="admin-wrap">
        <header className="admin-header">
          <div className="admin-title-block">
            <Link href="/" className="admin-back-link">
              <ArrowLeft size={14} /> Back to Aphrodite
            </Link>
            <p className="eyebrow">APHRODITE OWNER ADMIN</p>
            <h1>Direct QR Receipt Verification</h1>
            <p className="admin-sub">
              Match the unique centavo amount and reference number in your GCash, GoTyme Bank, or MariBank app, then approve in one tap to activate the pass immediately.
            </p>
          </div>
          {user && (
            <div className="admin-user-pill">
              <ShieldCheck size={15} />
              <span>{user.email}</span>
              <button type="button" className="admin-signout-btn" onClick={() => signOut()} title="Sign out">
                <LogOut size={14} />
              </button>
            </div>
          )}
        </header>

        {!ready ? (
          <section className="admin-card admin-center">
            <p className="admin-muted">Checking sign-in…</p>
          </section>
        ) : !user ? (
          <section className="admin-card admin-center">
            <ShieldCheck size={32} className="admin-icon-accent" />
            <h2>Owner sign-in required</h2>
            <p className="admin-muted">Sign in with <strong>{ADMIN_EMAIL}</strong> to review and approve Direct QR receipts.</p>
            <div className="admin-signin-wrap">
              <SignInButtons />
            </div>
          </section>
        ) : !isAdmin ? (
          <section className="admin-card admin-center">
            <ShieldAlert size={34} className="admin-icon-danger" />
            <h2>Access restricted</h2>
            <p className="admin-muted">
              You are signed in as <strong>{user.email}</strong>. This admin panel is strictly locked to <strong>{ADMIN_EMAIL}</strong>.
            </p>
            <div className="admin-actions-row">
              <button type="button" className="secondary-button" onClick={() => signOut()}>Switch Google account</button>
              <Link href="/" className="primary-button">Return to Aphrodite</Link>
            </div>
          </section>
        ) : (
          <>
            <section className="admin-stats" aria-label="Receipt counts">
              <div className="admin-stat is-pending">
                <span>Pending review</span>
                <strong>{counts.pending}</strong>
              </div>
              <div className="admin-stat is-approved">
                <span>Approved</span>
                <strong>{counts.approved}</strong>
              </div>
              <div className="admin-stat is-rejected">
                <span>Rejected</span>
                <strong>{counts.rejected}</strong>
              </div>
              <div className="admin-stat">
                <span>Total receipts</span>
                <strong>{counts.total}</strong>
              </div>
            </section>

            <section className="admin-toolbar">
              <div className="admin-tabs" role="tablist">
                {([
                  ["pending_verification", `Pending (${counts.pending})`],
                  ["approved", `Approved (${counts.approved})`],
                  ["rejected", `Rejected (${counts.rejected})`],
                  ["all", `All (${counts.total})`],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={filter === key}
                    className={`admin-tab${filter === key ? " is-active" : ""}`}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="admin-search-row">
                <label className="admin-search">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Search ref no., sender, amount, email…"
                  />
                </label>
                <button type="button" className="secondary-button admin-refresh-btn" onClick={() => loadOrders()} disabled={loading}>
                  <RefreshCw size={14} className={loading ? "is-spinning" : ""} />
                  {loading ? "Refreshing…" : "Refresh"}
                </button>
              </div>
            </section>

            {toast && <p className="admin-toast" role="status"><CheckCircle2 size={15} /> {toast}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}

            {filtered.length === 0 ? (
              <section className="admin-card admin-center">
                <Clock3 size={28} className="admin-muted" />
                <p className="admin-muted">
                  {loading ? "Loading receipts…" : filter === "pending_verification" ? "No pending Direct QR receipts right now. You’re all caught up!" : "No receipts match this filter."}
                </p>
              </section>
            ) : (
              <section className="admin-list" aria-label="Submitted receipts">
                {filtered.map(order => {
                  const ch = QR_CHANNEL_MAP[order.channel];
                  const plan = PLANS[order.plan];
                  const busy = actionBusyId === order.orderId;
                  const meta = statusMeta[order.status];
                  const sentDisplay = order.amountSentDisplay || order.amountDisplay;
                  const hasSentField = typeof order.amountSentCentavos === "number";
                  const amountExact = !hasSentField || order.amountSentCentavos === order.expectedCentavos;
                  const prettyTransferTime = formatTransferDateTime(order.transferDateTime);
                  return (
                    <article key={order.orderId} className={`admin-order-card ${meta.cls}`}>
                      <div className="admin-order-top">
                        <div className="admin-order-amount">
                          <strong>{sentDisplay}</strong>
                          <span className="admin-pill admin-pill-channel">{ch?.label || order.channel}</span>
                          <span className="admin-pill admin-pill-plan">{plan?.label || order.plan}</span>
                          {hasSentField && (
                            amountExact
                              ? <span className="admin-pill admin-pill-match">Exact match</span>
                              : <span className="admin-pill admin-pill-mismatch">Expected {order.amountDisplay}</span>
                          )}
                        </div>
                        <span className={`admin-status-badge ${meta.cls}`}>{meta.label}</span>
                      </div>

                      <div className="admin-order-grid">
                        <div>
                          <small>Reference Number</small>
                          <div className="admin-ref-row">
                            <code>{order.referenceNumber}</code>
                            <button
                              type="button"
                              className="admin-copy-btn"
                              onClick={() => copyRef(order.referenceNumber, order.orderId)}
                            >
                              {copiedId === order.orderId ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                            </button>
                          </div>
                        </div>
                        <div>
                          <small>Receipt Date &amp; Time</small>
                          <p>{prettyTransferTime || formatTime(order.createdAt)}</p>
                        </div>
                        <div>
                          <small>Sender Name</small>
                          <p>{order.senderName}</p>
                        </div>
                        <div>
                          <small>Buyer Account</small>
                          <p>{order.buyerEmail || order.uid}</p>
                        </div>
                        <div>
                          <small>Amount Sent · Expected</small>
                          <p>{sentDisplay}{!amountExact ? ` (expected ${order.amountDisplay})` : ""}</p>
                        </div>
                        <div>
                          <small>Order ID · Submitted</small>
                          <p><code>{order.orderId}</code> · {formatTime(order.createdAt)}</p>
                        </div>
                      </div>

                      {order.status === "pending_verification" ? (
                        <div className="admin-order-actions">
                          {rejectingId === order.orderId ? (
                            <div className="admin-reject-box">
                              <input
                                type="text"
                                value={rejectNote}
                                onChange={e => setRejectNote(e.target.value)}
                                placeholder="Optional reason (e.g. Ref number not found or amount mismatch)"
                                maxLength={180}
                              />
                              <button type="button" className="admin-btn-danger" disabled={busy} onClick={() => handleReject(order)}>
                                {busy ? "Rejecting…" : "Confirm reject"}
                              </button>
                              <button type="button" className="secondary-button" disabled={busy} onClick={() => { setRejectingId(null); setRejectNote(""); }}>
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <button type="button" className="admin-btn-approve" disabled={busy} onClick={() => handleApprove(order)}>
                                <CheckCircle2 size={15} />
                                {busy ? "Activating pass…" : `Approve & Activate ${plan?.label || "Pass"}`}
                              </button>
                              <button type="button" className="admin-btn-reject" disabled={busy} onClick={() => { setRejectingId(order.orderId); setRejectNote(""); }}>
                                <XCircle size={15} /> Reject
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <p className="admin-review-meta">
                          {order.status === "approved" ? "Approved" : "Rejected"}
                          {order.reviewedAt ? ` on ${formatTime(order.reviewedAt)}` : ""}
                          {order.reviewedBy ? ` by ${order.reviewedBy}` : ""}
                          {order.reviewNote ? ` — ${order.reviewNote}` : ""}
                        </p>
                      )}
                    </article>
                  );
                })}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
