// The browser side of Firebase: the app and its sign-in. Loaded on demand (after the page is up), never on the server.
import {
  FacebookAuthProvider, GoogleAuthProvider, getAuth, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut,
  type User,
} from "firebase/auth";
import { app } from "../config/firebase.js";

const auth = getAuth(app);

export type Provider = "google" | "facebook";
export type { User };

const providerFor = (which: Provider) => {
  if (which === "google") return new GoogleAuthProvider();
  const facebook = new FacebookAuthProvider();
  facebook.addScope("email");
  return facebook;
};

/** Watches who is signed in; returns the unsubscribe. */
export const watchUser = (on: (user: User | null) => void) => onAuthStateChanged(auth, on);

/**
 * Signs in with a popup, or by leaving for the provider's page and coming back where popups can't open (some phone
 * browsers block them).
 */
export async function signIn(which: Provider) {
  try {
    await signInWithPopup(auth, providerFor(which));
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, providerFor(which));
      return;
    }
    throw error;
  }
}

/** After coming back from a provider's page: throws if that sign-in failed. */
export const finishRedirect = () => getRedirectResult(auth);

export const signOutUser = () => signOut(auth);
