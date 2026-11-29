import { getApp, getApps, initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getFirestore } from "firebase/firestore";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBXI6eH9cnC_zBSBhhoHjpBMJVNYVuUyfg",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "aphrodite-fafe0.firebaseapp.com",
  databaseURL:
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
    "https://aphrodite-fafe0-default-rtdb.firebaseio.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "aphrodite-fafe0",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "aphrodite-fafe0.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "818135800129",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:818135800129:web:19ac1b8e6e3df20233e9c0",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-CF58WZLM5R",
};

// Initialize Firebase safely for both browser and Next.js SSR
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Firebase Realtime Database (real-time gift & transaction tracking)
export const rtdb = getDatabase(app);

// Cloud Firestore (parallel backup & paymentClaims like aullevo-web)
export const db = getFirestore(app);

// Browser-only Analytics initialization
export const analyticsPromise =
  typeof window !== "undefined"
    ? isSupported().then(yes => (yes ? getAnalytics(app) : null)).catch(() => null)
    : Promise.resolve(null);
