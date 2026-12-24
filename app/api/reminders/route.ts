import { sendChristmasBroadcast, sendDueReminders } from "../../../lib/server/reminders.ts";

// Sending a day's reminders can take a few minutes.
export const maxDuration = 300;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// Vercel Cron calls this twice each morning, 9 and 11 AM Manila (see vercel.json), with `Authorization: Bearer <CRON_SECRET>`: it emails everyone
// who ticked "remind me" and is due (every 2 weeks without a pass, monthly with one), within today's cap.
// `?dry=1` only counts who's due; `?force=christmas` sends the one-time idempotent Christmas broadcast to every non-unsubscribed user within Gmail's safe cap.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return json({ error: "Not allowed." }, 401);
  try {
    const params = new URL(request.url).searchParams;
    const dryRun = params.get("dry") === "1";
    if (params.get("force") === "christmas") {
      return json(await sendChristmasBroadcast({ dryRun }));
    }
    return json(await sendDueReminders({ dryRun }));
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : "Reminders failed." }, 500);
  }
}
