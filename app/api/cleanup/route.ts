import { deleteExpiredGifts } from "../../../lib/server/gift-store.ts";
import { cleanupStaleAccountData } from "../../../lib/server/accounts.ts";
import { clearOldGuesses } from "../../../lib/server/vip.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Vercel Cron calls this every hour (see vercel.json) with `Authorization: Bearer <CRON_SECRET>`, so expired gifts
// don't pile up in the database, a wrapped gift nobody paid to send is gone within about 7 hours of wrapping, and
// orphan gift pointers / expired open entries / stale usages on expired accounts are pruned automatically.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Not allowed." }, 401);
  try {
    const deleted = await deleteExpiredGifts();
    const accounts = await cleanupStaleAccountData().catch(() => null);
    const guessTalliesCleared = await clearOldGuesses().catch(() => 0);
    return json({ deleted, accounts, guessTalliesCleared });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Cleanup failed." }, 500);
  }
}
