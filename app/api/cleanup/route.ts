import { deleteExpiredGifts } from "../../../lib/server/gift-store.ts";
import { clearOldGuesses } from "../../../lib/server/vip.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Vercel Cron calls this every hour (see vercel.json) with `Authorization: Bearer <CRON_SECRET>`, so expired gifts
// don't pile up in the database, and a wrapped gift nobody paid to send is gone within about 7 hours of wrapping.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Not allowed." }, 401);
  try {
    return json({ deleted: await deleteExpiredGifts(), guessTalliesCleared: await clearOldGuesses().catch(() => 0) });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Cleanup failed." }, 500);
  }
}
