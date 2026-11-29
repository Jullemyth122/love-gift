import { unsubscribe } from "../../../../lib/server/reminders.ts";
import { SITE_NAME, SITE_URL } from "../../../../lib/site.ts";

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="margin:0;padding:48px 16px;background:#f3f6fb;font-family:Arial,sans-serif;color:#0e1a2e;text-align:center">
<h1 style="font-size:22px;color:#132a52">${title}</h1><p style="font-size:15px;line-height:1.6">${body}</p>
<p><a href="${SITE_URL}" style="color:#1d3a6e">Back to ${SITE_NAME}</a></p></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );

async function handle(request: Request) {
  const url = new URL(request.url);
  const ok = await unsubscribe(url.searchParams.get("u") || "", url.searchParams.get("t") || "").catch(() => false);
  return ok
    ? page("Reminders turned off", "You won’t get any more reminder emails from us. To turn them back on, tick the box the next time you sign in.")
    : page("This link didn’t work", "Please use the link from your most recent reminder email.", 400);
}

// The "Turn off reminders" link in each email…
export const GET = handle;
// …and the one-click unsubscribe button Gmail shows next to the sender.
export const POST = handle;
