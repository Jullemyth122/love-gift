// Server only. Signs in as the Firebase service account so the server can write what browsers can't
// (marking a gift as paid). Uses Web Crypto so it runs on both Node (Vercel) and Workers (local dev).

type ServiceAccount = { client_email: string; private_key: string; project_id?: string; token_uri?: string };

const SCOPES = [
  "https://www.googleapis.com/auth/firebase.database",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/datastore",
].join(" ");

let cachedToken: { value: string; expiresAt: number; email: string } | null = null;

export function readServiceAccount(): ServiceAccount {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || "").trim();
  if (!raw) throw new Error("Gift unlocking is not configured yet. Please try again later.");
  // Accept the key file's JSON as-is, or base64 of it (easier to paste into some dashboards).
  const account = JSON.parse(raw.startsWith("{") ? raw : atob(raw)) as ServiceAccount;
  if (!account.client_email || !account.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT is not a service account key.");
  return { ...account, private_key: account.private_key.replace(/\\n/g, "\n") };
}

const base64url = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, b => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const encodeJson = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

async function signJwt(account: ServiceAccount, tokenUri: string): Promise<string> {
  const pem = account.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encodeJson({ alg: "RS256", typ: "JWT" })}.${encodeJson({
    iss: account.client_email, scope: SCOPES, aud: tokenUri, iat: now, exp: now + 3600,
  })}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64url(new Uint8Array(signature))}`;
}

export async function getGoogleAccessToken(): Promise<string> {
  const account = readServiceAccount();
  if (cachedToken && cachedToken.email === account.client_email && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }
  const tokenUri = account.token_uri || "https://oauth2.googleapis.com/token";
  const res = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: await signJwt(account, tokenUri),
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !payload.access_token) throw new Error("Could not sign in to Firebase as the server.");
  cachedToken = { value: payload.access_token, expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000, email: account.client_email };
  return payload.access_token;
}
