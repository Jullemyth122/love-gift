"use client";

// Owner-only Admin Console:
//  1) Direct QR (GCash / GoTyme Bank / MariBank) receipt verification
//  2) User Accounts, Stacked Passes viewer, instant send-quota refill, and Pass Editor
// Strictly locked both client-side and server-side (RS256 Firebase ID token verification) to mythicalxenon12@gmail.com.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  CreditCard,
  Layers,
  LogOut,
  Mail,
  Pencil,
  PlusCircle,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";
import { SignInButtons } from "@/components/account-button";
import { signOut, startAccount, useAccount } from "@/lib/account-store";
import { ADMIN_EMAIL, formatTransferDateTime, QR_CHANNEL_MAP, type ManualQrOrder, type ManualQrStatus } from "@/lib/manual-qr";
import { PLANS, planIds, type PlanId, type TierId } from "@/lib/plans";

type AdminSection = "receipts" | "payments" | "accounts";
type FilterTab = "pending_verification" | "approved" | "rejected" | "all";
type PaymentFilterTab = "integrated" | "polar" | "paymongo" | "paypal" | "hitpay" | "admin";
type AccountFilterTab = "paid" | "paid_ever" | "expired" | "stacked" | "exhausted" | "all";

interface AdminCounts {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
}

interface AdminPassEntry {
  plan: PlanId;
  until: number;
  grantedAt: number;
  active: boolean;
}

interface AdminClaimEntry {
  id: string;
  plan: PlanId | string;
  provider: string;
  ref: string;
  amount: string;
  createdAt: number;
}

interface AdminAccountRow {
  uid: string;
  email: string;
  createdAt: number;
  passUntil: number;
  lastPassGrantedAt: number;
  active: boolean;
  tier: TierId | null;
  sendsLeft: number;
  sendLimit: number;
  perDays: number;
  sendsResetAt: number;
  canSend: boolean;
  usageCount: number;
  usageSince: number;
  giftsSent: number;
  passCount: number;
  activePassCount: number;
  stacked: boolean;
  passes: AdminPassEntry[];
  claims: AdminClaimEntry[];
  adminEditedAt?: number;
  adminEditedBy?: string;
}

interface AdminAccountCounts {
  total: number;
  paidActive: number;
  paidEver: number;
  paidExpired: number;
  stacked: number;
  quotaExhausted: number;
}

interface AdminPaymentRow {
  id: string;
  uid: string;
  email: string;
  provider: string;
  plan: PlanId | string;
  ref: string;
  amount: string;
  createdAt: number;
  accountActive: boolean;
  accountTier: TierId | null;
  accountPassUntil: number;
  accountSendsLeft: number;
  accountSendLimit: number;
  accountStacked: boolean;
}

interface AdminPaymentCounts {
  all: number;
  integrated: number;
  polar: number;
  paymongo: number;
  paypal: number;
  hitpay: number;
  admin: number;
  manualQr: number;
}

function providerLabel(provider: string): string {
  switch (provider) {
    case "polar": return "Polar";
    case "paymongo": return "PayMongo";
    case "paypal": return "PayPal";
    case "hitpay": return "HitPay";
    case "manual_qr": return "Direct QR";
    case "admin": return "Admin Grant";
    default: return provider;
  }
}

function providerPillClass(provider: string): string {
  switch (provider) {
    case "polar": return "admin-pill-polar";
    case "paymongo": return "admin-pill-paymongo";
    case "paypal": return "admin-pill-paypal";
    case "hitpay": return "admin-pill-hitpay";
    case "admin": return "admin-pill-admin";
    default: return "admin-pill-channel";
  }
}

function formatTime(ts: number): string {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return new Date(ts).toISOString();
  }
}

function formatDateOnly(ts: number): string {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function toDateInputValue(ts: number): string {
  const base = ts > Date.now() ? ts : Date.now() + 30 * 24 * 60 * 60 * 1000;
  const d = new Date(base);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function planLabel(tier: string | null | undefined): string {
  if (!tier) return "No Pass";
  if (tier === "trial") return "Free Trial";
  if (tier in PLANS) return PLANS[tier as PlanId].label;
  return tier;
}

export default function AdminQrVerificationPage() {
  const { user } = useAccount();
  const ready = user !== undefined;
  useEffect(() => {
    startAccount();
  }, []);

  const [section, setSection] = useState<AdminSection>("receipts");

  // Direct QR Receipts state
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

  // Accounts, Stacked Passes & Direct Payments state
  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [accountCounts, setAccountCounts] = useState<AdminAccountCounts>({
    total: 0,
    paidActive: 0,
    paidEver: 0,
    paidExpired: 0,
    stacked: 0,
    quotaExhausted: 0,
  });
  const [payments, setPayments] = useState<AdminPaymentRow[]>([]);
  const [paymentCounts, setPaymentCounts] = useState<AdminPaymentCounts>({
    all: 0,
    integrated: 0,
    polar: 0,
    paymongo: 0,
    paypal: 0,
    hitpay: 0,
    admin: 0,
    manualQr: 0,
  });
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilterTab>("integrated");
  const [paymentQuery, setPaymentQuery] = useState("");
  const [accountFilter, setAccountFilter] = useState<AccountFilterTab>("paid_ever");
  const [accountQuery, setAccountQuery] = useState("");
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountBusyUid, setAccountBusyUid] = useState<string | null>(null);
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [editTier, setEditTier] = useState<PlanId | "none">("month");
  const [editExpiryDate, setEditExpiryDate] = useState<string>("");
  const [editRefill, setEditRefill] = useState<boolean>(true);
  const [stackPlan, setStackPlan] = useState<PlanId>("month");
  const [emailNote, setEmailNote] = useState<string>("");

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

  const loadAccounts = useCallback(async () => {
    if (!user || !isAdmin) return;
    setAccountsLoading(true);
    setError("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/accounts", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const data = (await res.json()) as {
        accounts?: AdminAccountRow[];
        counts?: AdminAccountCounts;
        payments?: AdminPaymentRow[];
        paymentCounts?: AdminPaymentCounts;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || `Failed to load accounts (${res.status})`);
      setAccounts(data.accounts || []);
      if (data.counts) setAccountCounts(data.counts);
      setPayments(data.payments || []);
      if (data.paymentCounts) setPaymentCounts(data.paymentCounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load accounts.");
    } finally {
      setAccountsLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadOrders();
      void loadAccounts();
    }
  }, [isAdmin, loadOrders, loadAccounts]);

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

  const filteredPayments = useMemo(() => {
    const q = paymentQuery.trim().toLowerCase();
    return payments.filter(p => {
      // Keep Direct QR receipts strictly separate in the Direct QR Receipts tab.
      if (p.provider === "manual_qr") return false;
      if (paymentFilter !== "integrated" && p.provider !== paymentFilter) return false;
      if (!q) return true;
      return (
        p.email.toLowerCase().includes(q) ||
        p.uid.toLowerCase().includes(q) ||
        p.provider.toLowerCase().includes(q) ||
        p.ref.toLowerCase().includes(q) ||
        p.amount.toLowerCase().includes(q) ||
        String(p.plan).toLowerCase().includes(q)
      );
    });
  }, [payments, paymentFilter, paymentQuery]);

  const filteredAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    return accounts.filter(acc => {
      const isPaidActive = Boolean(acc.active && acc.tier && acc.tier !== "trial");
      const isPaidEver = acc.passUntil > 0 || acc.claims.length > 0;
      if (accountFilter === "paid" && !isPaidActive) return false;
      if (accountFilter === "paid_ever" && !isPaidEver) return false;
      if (accountFilter === "expired" && !(isPaidEver && !isPaidActive)) return false;
      if (accountFilter === "stacked" && !acc.stacked) return false;
      if (accountFilter === "exhausted" && !(isPaidActive && !acc.canSend)) return false;
      if (!q) return true;
      return (
        acc.email.toLowerCase().includes(q) ||
        acc.uid.toLowerCase().includes(q) ||
        (acc.tier || "").toLowerCase().includes(q) ||
        acc.claims.some(c => c.provider.toLowerCase().includes(q) || c.ref.toLowerCase().includes(q))
      );
    });
  }, [accounts, accountFilter, accountQuery]);

  function inspectAccountFromPayment(emailOrUid: string) {
    setAccountFilter("paid_ever");
    setAccountQuery(emailOrUid);
    setSection("accounts");
    setError("");
  }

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
      await Promise.all([loadOrders(), loadAccounts()]);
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

  function openAccountEditor(acc: AdminAccountRow) {
    if (editingUid === acc.uid) {
      setEditingUid(null);
      return;
    }
    setEditingUid(acc.uid);
    const currentTier: PlanId | "none" = acc.tier && acc.tier !== "trial" ? acc.tier : "month";
    setEditTier(currentTier);
    setEditExpiryDate(toDateInputValue(acc.passUntil));
    setEditRefill(true);
    setStackPlan("month");
  }

  async function handleRefillSends(acc: AdminAccountRow) {
    if (!user) return;
    setAccountBusyUid(acc.uid);
    setError("");
    setToast("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "refill", uid: acc.uid }),
      });
      const data = (await res.json()) as { account?: AdminAccountRow; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not refill sends.");
      setToast(`Refilled send quota for ${acc.email || acc.uid} (${data.account?.sendsLeft ?? acc.sendLimit}/${data.account?.sendLimit ?? acc.sendLimit} ready now).`);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refill failed.");
    } finally {
      setAccountBusyUid(null);
    }
  }

  async function handleStackPass(acc: AdminAccountRow, plan: PlanId) {
    if (!user) return;
    setAccountBusyUid(acc.uid);
    setError("");
    setToast("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "stack_pass", uid: acc.uid, plan }),
      });
      const data = (await res.json()) as { account?: AdminAccountRow; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not stack pass.");
      setToast(`Stacked ${PLANS[plan].label} pass onto ${acc.email || acc.uid} and refilled sends (${data.account?.sendsLeft}/${data.account?.sendLimit} ready).`);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Stack pass failed.");
    } finally {
      setAccountBusyUid(null);
    }
  }

  async function handleSavePassEdit(acc: AdminAccountRow) {
    if (!user) return;
    setAccountBusyUid(acc.uid);
    setError("");
    setToast("");
    try {
      const token = await user.getIdToken();
      const parsedUntil =
        editTier === "none"
          ? 0
          : editTier === "lifetime"
            ? null
            : editExpiryDate
              ? new Date(`${editExpiryDate}T23:59:59`).getTime()
              : null;
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: "edit_pass",
          uid: acc.uid,
          tier: editTier,
          passUntil: parsedUntil,
          refillSends: editRefill,
        }),
      });
      const data = (await res.json()) as { account?: AdminAccountRow; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save pass changes.");
      setEditingUid(null);
      setToast(
        editTier === "none"
          ? `Removed pass from ${acc.email || acc.uid}.`
          : `Updated ${acc.email || acc.uid} to ${PLANS[editTier].label} (${data.account?.sendsLeft}/${data.account?.sendLimit} sends ready).`,
      );
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setAccountBusyUid(null);
    }
  }

  async function handleSendUnlockEmail(acc: AdminAccountRow, customNote?: string) {
    if (!user || !acc.email) return;
    setAccountBusyUid(acc.uid);
    setError("");
    setToast("");
    try {
      const token = await user.getIdToken();
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: "send_email", uid: acc.uid, customNote: customNote?.trim() || undefined }),
      });
      const data = (await res.json()) as { sent?: { sentTo: string; subject: string }; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not send email.");
      setEmailNote("");
      setToast(`Sent English pass-ready email to ${data.sent?.sentTo || acc.email}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send email.");
    } finally {
      setAccountBusyUid(null);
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
            <h1>
              {section === "receipts"
                ? "Direct QR Receipt Verification"
                : section === "payments"
                  ? "Direct Payments (Polar · PayMongo · PayPal · HitPay)"
                  : "Accounts & Stacked Passes"}
            </h1>
            <p className="admin-sub">
              {section === "receipts"
                ? "Match the unique centavo amount and reference number in your GCash, GoTyme Bank, or MariBank app, then approve in one tap to activate the pass immediately."
                : section === "payments"
                  ? "Track every automatic gateway payment (Polar, PayMongo, PayPal, HitPay) — both active and expired — kept separate from manual Direct QR receipts."
                  : "Inspect all paid accounts (active & expired), see who stacked multiple passes, refill exhausted send quotas in one click, or edit any account's tier and expiry date."}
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
            <p className="admin-muted">Sign in with <strong>{ADMIN_EMAIL}</strong> to review receipts and manage accounts.</p>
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
            <nav className="admin-section-nav" aria-label="Admin sections">
              <button
                type="button"
                className={`admin-section-btn${section === "receipts" ? " is-active" : ""}`}
                onClick={() => { setSection("receipts"); setError(""); }}
              >
                <ReceiptText size={16} />
                Direct QR Receipts
                {counts.pending > 0 ? (
                  <span className="admin-section-badge is-alert">{counts.pending} pending</span>
                ) : (
                  <span className="admin-section-badge">{counts.total}</span>
                )}
              </button>
              <button
                type="button"
                className={`admin-section-btn${section === "payments" ? " is-active" : ""}`}
                onClick={() => { setSection("payments"); setError(""); }}
              >
                <CreditCard size={16} />
                Direct Payments
                <span className="admin-section-badge">{paymentCounts.integrated}</span>
              </button>
              <button
                type="button"
                className={`admin-section-btn${section === "accounts" ? " is-active" : ""}`}
                onClick={() => { setSection("accounts"); setError(""); }}
              >
                <Users size={16} />
                Accounts &amp; Passes
                <span className="admin-section-badge">{accountCounts.paidEver} paid</span>
                {accountCounts.stacked > 0 && (
                  <span className="admin-section-badge is-alert" title="Users with stacked passes">
                    {accountCounts.stacked} stacked
                  </span>
                )}
              </button>
            </nav>

            {toast && <p className="admin-toast" role="status"><CheckCircle2 size={15} /> {toast}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}

            {section === "receipts" ? (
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
            ) : section === "payments" ? (
              <>
                <section className="admin-stats" aria-label="Direct payment gateway counts">
                  <div className="admin-stat is-approved">
                    <span>Integrated payments</span>
                    <strong>{paymentCounts.integrated}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>Polar</span>
                    <strong>{paymentCounts.polar}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>PayMongo</span>
                    <strong>{paymentCounts.paymongo}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>PayPal · HitPay</span>
                    <strong>{paymentCounts.paypal + paymentCounts.hitpay}</strong>
                  </div>
                </section>

                <section className="admin-toolbar">
                  <div className="admin-tabs" role="tablist">
                    {([
                      ["integrated", `All Direct Pay (${paymentCounts.integrated})`],
                      ["polar", `Polar (${paymentCounts.polar})`],
                      ["paymongo", `PayMongo (${paymentCounts.paymongo})`],
                      ["paypal", `PayPal (${paymentCounts.paypal})`],
                      ["hitpay", `HitPay (${paymentCounts.hitpay})`],
                      ...(paymentCounts.admin > 0 ? ([["admin", `Admin (${paymentCounts.admin})`]] as const) : []),
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={paymentFilter === key}
                        className={`admin-tab${paymentFilter === key ? " is-active" : ""}`}
                        onClick={() => setPaymentFilter(key)}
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
                        value={paymentQuery}
                        onChange={e => setPaymentQuery(e.target.value)}
                        placeholder="Search buyer email, payment ref, amount, plan…"
                      />
                    </label>
                    <button type="button" className="secondary-button admin-refresh-btn" onClick={() => loadAccounts()} disabled={accountsLoading}>
                      <RefreshCw size={14} className={accountsLoading ? "is-spinning" : ""} />
                      {accountsLoading ? "Refreshing…" : "Refresh"}
                    </button>
                  </div>
                </section>

                {filteredPayments.length === 0 ? (
                  <section className="admin-card admin-center">
                    <CreditCard size={28} className="admin-muted" />
                    <p className="admin-muted">
                      {accountsLoading ? "Loading payments…" : "No direct gateway payments match this filter."}
                    </p>
                  </section>
                ) : (
                  <section className="admin-list" aria-label="Integrated gateway payments">
                    {filteredPayments.map(p => (
                      <article
                        key={p.id}
                        className={`admin-order-card ${p.accountActive ? "is-approved" : "is-rejected"}`}
                      >
                        <div className="admin-order-top">
                          <div className="admin-order-amount">
                            <strong>{p.amount || planLabel(String(p.plan))}</strong>
                            <span className={`admin-pill ${providerPillClass(p.provider)}`}>{providerLabel(p.provider)}</span>
                            <span className="admin-pill admin-pill-plan">{planLabel(String(p.plan))}</span>
                            {p.accountStacked && (
                              <span className="admin-pill admin-pill-stacked">
                                <Layers size={11} style={{ verticalAlign: "-1px", marginRight: 3 }} />
                                Stacked
                              </span>
                            )}
                          </div>
                          <span className={`admin-status-badge ${p.accountActive ? "is-approved" : "is-rejected"}`}>
                            {p.accountActive ? "Pass Active" : "Pass Expired"}
                          </span>
                        </div>

                        <div className="admin-order-grid">
                          <div>
                            <small>Buyer Account</small>
                            <p>{p.email || p.uid}</p>
                          </div>
                          <div>
                            <small>Paid Date &amp; Time</small>
                            <p>{formatTime(p.createdAt)}</p>
                          </div>
                          <div>
                            <small>Payment Reference</small>
                            <div className="admin-ref-row">
                              <code>{p.ref}</code>
                              <button
                                type="button"
                                className="admin-copy-btn"
                                onClick={() => copyRef(p.ref, p.id)}
                              >
                                {copiedId === p.id ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy</>}
                              </button>
                            </div>
                          </div>
                          <div>
                            <small>Current Pass Status</small>
                            <p>
                              {p.accountActive
                                ? `${p.accountSendsLeft}/${p.accountSendLimit} sends ready · expires ${p.accountTier === "lifetime" ? "Never" : formatDateOnly(p.accountPassUntil)}`
                                : `Expired on ${formatDateOnly(p.accountPassUntil)}`}
                            </p>
                          </div>
                        </div>

                        <div className="admin-order-actions">
                          <button
                            type="button"
                            className="admin-btn-subtle"
                            onClick={() => inspectAccountFromPayment(p.email || p.uid)}
                          >
                            <Users size={14} />
                            Inspect / Edit Account
                          </button>
                        </div>
                      </article>
                    ))}
                  </section>
                )}
              </>
            ) : (
              <>
                <section className="admin-stats" aria-label="Account summary counts">
                  <div className="admin-stat is-approved">
                    <span>Active paid passes</span>
                    <strong>{accountCounts.paidActive}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>All paid ever</span>
                    <strong>{accountCounts.paidEver}</strong>
                  </div>
                  <div className="admin-stat is-stacked">
                    <span>Stacked passes (2+)</span>
                    <strong>{accountCounts.stacked}</strong>
                  </div>
                  <div className="admin-stat is-pending">
                    <span>Expired paid</span>
                    <strong>{accountCounts.paidExpired}</strong>
                  </div>
                </section>

                <section className="admin-toolbar">
                  <div className="admin-tabs" role="tablist">
                    {([
                      ["paid_ever", `All Paid Ever (${accountCounts.paidEver})`],
                      ["paid", `Active Paid (${accountCounts.paidActive})`],
                      ["expired", `Expired Paid (${accountCounts.paidExpired})`],
                      ["stacked", `Stacked (${accountCounts.stacked})`],
                      ["exhausted", `0 Sends (${accountCounts.quotaExhausted})`],
                      ["all", `All Accounts (${accountCounts.total})`],
                    ] as const).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={accountFilter === key}
                        className={`admin-tab${accountFilter === key ? " is-active" : ""}`}
                        onClick={() => setAccountFilter(key)}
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
                        value={accountQuery}
                        onChange={e => setAccountQuery(e.target.value)}
                        placeholder="Search email, UID, tier, provider (polar, paypal, manual_qr)…"
                      />
                    </label>
                    <button type="button" className="secondary-button admin-refresh-btn" onClick={() => loadAccounts()} disabled={accountsLoading}>
                      <RefreshCw size={14} className={accountsLoading ? "is-spinning" : ""} />
                      {accountsLoading ? "Refreshing…" : "Refresh"}
                    </button>
                  </div>
                </section>

                {filteredAccounts.length === 0 ? (
                  <section className="admin-card admin-center">
                    <Users size={28} className="admin-muted" />
                    <p className="admin-muted">
                      {accountsLoading ? "Loading accounts…" : "No accounts match this filter."}
                    </p>
                  </section>
                ) : (
                  <section className="admin-list" aria-label="User accounts">
                    {filteredAccounts.map(acc => {
                      const busy = accountBusyUid === acc.uid;
                      const isEditing = editingUid === acc.uid;
                      const cardCls = acc.stacked
                        ? "is-stacked"
                        : acc.active && !acc.canSend
                          ? "is-exhausted"
                          : acc.active
                            ? "is-approved"
                            : "";
                      return (
                        <article key={acc.uid} className={`admin-order-card admin-account-card ${cardCls}`}>
                          <div className="admin-order-top">
                            <div className="admin-account-title">
                              <strong>{acc.email || "(no email recorded)"}</strong>
                              <div className="admin-ref-row">
                                <code>{acc.uid}</code>
                                <button
                                  type="button"
                                  className="admin-copy-btn"
                                  onClick={() => copyRef(acc.email || acc.uid, acc.uid)}
                                >
                                  {copiedId === acc.uid ? <><Check size={12} /> Copied</> : <><Copy size={12} /> Copy email</>}
                                </button>
                              </div>
                            </div>
                            <div className="admin-order-amount">
                              <span className="admin-pill admin-pill-plan">{planLabel(acc.tier)}</span>
                              {acc.stacked && (
                                <span className="admin-pill admin-pill-stacked">
                                  <Layers size={11} style={{ verticalAlign: "-1px", marginRight: 3 }} />
                                  Stacked ×{Math.max(acc.passCount, acc.claims.length)}
                                </span>
                              )}
                              {acc.active ? (
                                acc.canSend ? (
                                  <span className="admin-pill admin-pill-ok">
                                    {acc.sendsLeft}/{acc.sendLimit} sends ready
                                  </span>
                                ) : (
                                  <span className="admin-pill admin-pill-exhausted">
                                    0/{acc.sendLimit} sends left
                                  </span>
                                )
                              ) : (
                                <span className="admin-status-badge is-rejected">Inactive</span>
                              )}
                            </div>
                          </div>

                          <div className="admin-order-grid">
                            <div>
                              <small>Pass Expires</small>
                              <p>
                                {acc.tier === "lifetime"
                                  ? "Never (Lifetime)"
                                  : acc.passUntil > 0
                                    ? formatDateOnly(acc.passUntil)
                                    : "None"}
                              </p>
                            </div>
                            <div>
                              <small>Sends Quota</small>
                              <p>
                                {acc.active
                                  ? `${acc.sendsLeft} of ${acc.sendLimit} left (every ${acc.perDays} days)${acc.sendsResetAt ? ` · refills ${formatDateOnly(acc.sendsResetAt)}` : ""}`
                                  : "Needs pass"}
                              </p>
                            </div>
                            <div>
                              <small>Gifts Sent · Joined</small>
                              <p>{acc.giftsSent} gift{acc.giftsSent === 1 ? "" : "s"} · {formatDateOnly(acc.createdAt)}</p>
                            </div>
                            <div>
                              <small>Last Pass Granted</small>
                              <p>{acc.lastPassGrantedAt ? formatTime(acc.lastPassGrantedAt) : "—"}</p>
                            </div>
                          </div>

                          {(acc.passes.length > 0 || acc.claims.length > 0) && (
                            <div className="admin-order-grid">
                              <div>
                                <small>Stacked Passes ({acc.passes.length})</small>
                                <div className="admin-stack-list">
                                  {acc.passes.length === 0 ? (
                                    <span className="admin-review-meta">Legacy pass (pre-tiers)</span>
                                  ) : (
                                    acc.passes.map((p, idx) => (
                                      <span key={`${p.plan}-${p.until}-${idx}`} className={`admin-stack-chip${p.active ? "" : " is-ended"}`}>
                                        <strong>#{idx + 1} {planLabel(p.plan)}</strong>
                                        <span>→ {p.plan === "lifetime" ? "Lifetime" : formatDateOnly(p.until)}</span>
                                      </span>
                                    ))
                                  )}
                                </div>
                              </div>
                              <div>
                                <small>Payment Claims ({acc.claims.length})</small>
                                <div className="admin-stack-list">
                                  {acc.claims.length === 0 ? (
                                    <span className="admin-review-meta">No recorded claims</span>
                                  ) : (
                                    acc.claims.map(c => (
                                      <span key={c.id} className="admin-stack-chip">
                                        <strong>{c.provider}</strong>
                                        <span>{c.amount || planLabel(c.plan)} · {formatDateOnly(c.createdAt)}</span>
                                      </span>
                                    ))
                                  )}
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="admin-order-actions">
                            {acc.active && (
                              <button
                                type="button"
                                className="admin-btn-approve"
                                disabled={busy}
                                onClick={() => handleRefillSends(acc)}
                              >
                                <RotateCcw size={14} />
                                {busy ? "Updating…" : "Refill Sends Now"}
                              </button>
                            )}
                            {acc.active && acc.email && (
                              <button
                                type="button"
                                className="admin-btn-subtle"
                                disabled={busy}
                                onClick={() => handleSendUnlockEmail(acc, isEditing ? emailNote : undefined)}
                              >
                                <Mail size={14} />
                                {busy ? "Sending…" : "Send Pass Ready Email"}
                              </button>
                            )}
                            <button
                              type="button"
                              className="admin-btn-subtle"
                              disabled={busy}
                              onClick={() => openAccountEditor(acc)}
                            >
                              <Pencil size={14} />
                              {isEditing ? "Close Editor" : "Edit / Stack Pass"}
                            </button>
                          </div>

                          {isEditing && (
                            <div className="admin-edit-panel">
                              <div className="admin-order-actions">
                                <strong style={{ fontSize: 12.5, color: "var(--aegean)" }}>Quick Stack Pass:</strong>
                                <select
                                  value={stackPlan}
                                  onChange={e => setStackPlan(e.target.value as PlanId)}
                                  style={{ padding: "6px 10px", borderRadius: 10, border: "1px solid var(--line-strong)", fontSize: 12.5 }}
                                >
                                  {planIds.map(id => (
                                    <option key={id} value={id}>{PLANS[id].label} (+{PLANS[id].days}d · {PLANS[id].sends} sends)</option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  className="admin-btn-approve"
                                  disabled={busy}
                                  onClick={() => handleStackPass(acc, stackPlan)}
                                >
                                  <PlusCircle size={14} />
                                  {busy ? "Stacking…" : `Stack +${PLANS[stackPlan].label}`}
                                </button>
                              </div>

                              <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "2px 0" }} />

                              <div className="admin-edit-row">
                                <div className="admin-edit-field">
                                  <label htmlFor={`tier-${acc.uid}`}>Direct Edit Tier</label>
                                  <select
                                    id={`tier-${acc.uid}`}
                                    value={editTier}
                                    onChange={e => setEditTier(e.target.value as PlanId | "none")}
                                  >
                                    <option value="month">1 Month (3 / 14d)</option>
                                    <option value="quarter">3 Months (6 / 30d)</option>
                                    <option value="year">1 Year (12 / 60d)</option>
                                    <option value="lifetime">Lifetime (20 / 90d)</option>
                                    <option value="none">None (Revoke Pass)</option>
                                  </select>
                                </div>
                                <div className="admin-edit-field">
                                  <label htmlFor={`exp-${acc.uid}`}>Expiry Date</label>
                                  <input
                                    id={`exp-${acc.uid}`}
                                    type="date"
                                    disabled={editTier === "none" || editTier === "lifetime"}
                                    value={editExpiryDate}
                                    onChange={e => setEditExpiryDate(e.target.value)}
                                  />
                                </div>
                                <div className="admin-edit-field" style={{ alignContent: "end" }}>
                                  <label className="admin-edit-check" style={{ textTransform: "none", letterSpacing: 0 }}>
                                    <input
                                      type="checkbox"
                                      checked={editRefill}
                                      disabled={editTier === "none"}
                                      onChange={e => setEditRefill(e.target.checked)}
                                    />
                                    Reset send quota now
                                  </label>
                                </div>
                              </div>

                              <div className="admin-order-actions">
                                <button
                                  type="button"
                                  className={editTier === "none" ? "admin-btn-danger" : "admin-btn-approve"}
                                  disabled={busy}
                                  onClick={() => handleSavePassEdit(acc)}
                                >
                                  <Check size={14} />
                                  {busy ? "Saving…" : editTier === "none" ? "Revoke Pass" : "Save Pass Changes"}
                                </button>
                                <button type="button" className="secondary-button" disabled={busy} onClick={() => setEditingUid(null)}>
                                  Cancel
                                </button>
                              </div>

                              {acc.email && (
                                <>
                                  <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "2px 0" }} />
                                  <div className="admin-reject-box">
                                    <input
                                      type="text"
                                      value={emailNote}
                                      onChange={e => setEmailNote(e.target.value)}
                                      placeholder="Optional custom English note (leave blank for default apology + pass-ready message)"
                                      maxLength={400}
                                    />
                                    <button
                                      type="button"
                                      className="admin-btn-subtle"
                                      disabled={busy}
                                      onClick={() => handleSendUnlockEmail(acc, emailNote)}
                                    >
                                      <Mail size={14} />
                                      {busy ? "Sending…" : `Email ${acc.email}`}
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          )}

                          {acc.adminEditedAt && (
                            <p className="admin-review-meta">
                              Last edited on {formatTime(acc.adminEditedAt)}
                              {acc.adminEditedBy ? ` by ${acc.adminEditedBy}` : ""}
                            </p>
                          )}
                        </article>
                      );
                    })}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
