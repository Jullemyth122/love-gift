// Browser only. One shared picture of who is signed in and how long they can send, for the
// header, the studio's send step, and the pricing cards. Firebase loads on demand, after the page is up.
import { useSyncExternalStore } from "react";
import type { AccountStatus, PlanId } from "./plans";
import type { Provider, User } from "./firebase-client";

type Client = typeof import("./firebase-client");

export type AccountState = {
  /** undefined while we don't know yet, null when signed out. */
  user: User | null | undefined;
  account: AccountStatus | null;
  /** The sign-in dialog, and why it opened (shown as its message). */
  signIn: { open: boolean; reason?: string };
  /** The plans dialog, opened from the pricing cards or the account menu. */
  plans: { open: boolean; plan?: PlanId };
};

let state: AccountState = { user: undefined, account: null, signIn: { open: false }, plans: { open: false } };
const listeners = new Set<() => void>();
const set = (patch: Partial<AccountState>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
const initial = state;

export const useAccount = () => useSyncExternalStore(subscribe, () => state, () => initial);
export const accountState = () => state;

let client: Promise<Client> | null = null;
export const loadClient = () => (client ??= import("./firebase-client"));

let started = false;
let lastFocusRefresh = 0;
/** Starts watching who is signed in (once). */
export function startAccount() {
  if (started) return;
  started = true;
  if (typeof window !== "undefined") {
    const syncOnReturn = () => {
      if (document.visibilityState === "hidden" || !state.user) return;
      const now = Date.now();
      if (now - lastFocusRefresh < 8000) return;
      lastFocusRefresh = now;
      refreshAccount().catch(() => {});
    };
    window.addEventListener("focus", syncOnReturn);
    document.addEventListener("visibilitychange", syncOnReturn);
  }
  loadClient().then(c => {
    c.watchUser(user => {
      set({ user, account: user ? state.account : null });
      if (user) { refreshAccount().catch(() => {}); saveRemindersChoice(); }
    });
    c.finishRedirect().catch(error => {
      const message = signInMessage(error);
      if (message) set({ signIn: { open: true, reason: message } });
    });
  }).catch(() => set({ user: null }));
}

/** Calls the account API as the signed-in person. */
export async function accountRequest<T = Record<string, unknown>>(body?: Record<string, unknown>): Promise<T> {
  const user = state.user;
  if (!user) throw new Error("Please sign in first.");
  const res = await fetch("/api/account", {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await user.getIdToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = (await res.json().catch(() => ({}))) as T & { error?: string; account?: AccountStatus };
  if (payload.account) set({ account: payload.account });
  if (!res.ok) throw Object.assign(new Error(payload.error || "Something went wrong. Please try again."), { status: res.status });
  return payload;
}

export async function refreshAccount() {
  const account = await accountRequest<AccountStatus>();
  set({ account });
  return account;
}

const messages: Record<string, string> = {
  "auth/popup-closed-by-user": "",
  "auth/cancelled-popup-request": "",
  "auth/account-exists-with-different-credential": "You already have an account with this email through the other sign-in. Please use that one.",
  "auth/network-request-failed": "No connection. Check your internet and try again.",
  "auth/unauthorized-domain": "Sign-in isn’t set up for this address yet.",
  "auth/operation-not-allowed": "This sign-in option isn’t turned on yet.",
};
export function signInMessage(error: unknown) {
  const code = (error as { code?: string }).code ?? "";
  return code in messages ? messages[code] : "Sign-in didn’t work. Please try again.";
}

/* The "remind me before special days" box on the sign-in screen: ticked unless they untick it. The answer waits in
   the browser until sign-in finishes (sign-in can leave the page and come back), then goes to their account once. */
const REMINDERS_KEY = "aphrodite.emailReminders";
let remindMe = true;
export const remindersChoice = () => remindMe;
export const setRemindersChoice = (on: boolean) => { remindMe = on; };

function saveRemindersChoice() {
  let pending: string | null = null;
  try { pending = window.localStorage.getItem(REMINDERS_KEY); window.localStorage.removeItem(REMINDERS_KEY); } catch { /* optional */ }
  if (pending !== "1" && pending !== "0") return;
  accountRequest({ action: "email-reminders", on: pending === "1" }).catch(() => {});
}

export async function signIn(provider: Provider) {
  const c = await loadClient();
  try { window.localStorage.setItem(REMINDERS_KEY, remindMe ? "1" : "0"); } catch { /* optional */ }
  try {
    await c.signIn(provider);
  } catch (err) {
    try { window.localStorage.removeItem(REMINDERS_KEY); } catch { /* optional */ }
    throw err;
  }
  set({ signIn: { open: false } });
}

export async function signOut() {
  await (await loadClient()).signOutUser();
  set({ account: null });
}

export const openSignIn = (reason?: string) => { set({ signIn: { open: true, reason } }); loadClient(); };
export const closeSignIn = () => set({ signIn: { open: false } });
/** Opens the plans; signed out, asks them to sign in first. */
export function openPlans(plan?: PlanId) {
  if (!state.user) { openSignIn("Sign in first, then choose your pass."); return; }
  set({ plans: { open: true, plan } });
}
export const closePlans = () => set({ plans: { open: false } });

/** In-app browsers (TikTok, Instagram, Facebook, Messenger, LINE), where Google refuses to sign anyone in. */
export function inAppBrowser() {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  if (/TikTok|musical_ly|BytedanceWebview|trill/i.test(ua)) return "TikTok";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) return "Facebook";
  if (/\bLine\//i.test(ua)) return "LINE";
  return null;
}

/** Set when the page came back from a pass checkout with a gift waiting to send: the page shows that instead. */
let giftWaiting = false;
export const markGiftWaiting = () => { giftWaiting = true; };
export const isGiftWaiting = () => giftWaiting;
