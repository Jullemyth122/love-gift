import { AuthError } from "../../../../lib/server/accounts.ts";
import { ConflictError, ForbiddenError, ValidationError, verifyAdmin } from "../../../../lib/server/manual-qr.ts";
import {
  adminEditAccountPass,
  adminEmailAccountUser,
  adminRefillAccountSends,
  adminStackPass,
  listAdminAccounts,
} from "../../../../lib/server/admin-accounts.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function handleError(err: unknown) {
  if (err instanceof AuthError) return json({ error: err.message }, 401);
  if (err instanceof ForbiddenError) return json({ error: err.message }, 403);
  if (err instanceof ConflictError) return json({ error: err.message }, 409);
  if (err instanceof ValidationError) return json({ error: err.message }, 400);
  return json({ error: err instanceof Error ? err.message : "Admin accounts request failed." }, 500);
}

/**
 * GET /api/admin/accounts
 * Strictly restricted to mythicalxenon12@gmail.com; returns all accounts, stacked passes, and quota counts.
 */
export async function GET(request: Request) {
  try {
    await verifyAdmin(request);
    return json(await listAdminAccounts());
  } catch (err) {
    return handleError(err);
  }
}

/**
 * POST /api/admin/accounts
 * Strictly restricted to mythicalxenon12@gmail.com:
 *  - action: "refill"     -> resets usage & refills send quota immediately
 *  - action: "stack_pass" -> stacks a new pass onto the account & refills sends
 *  - action: "edit_pass"  -> edits active pass tier, expiry timestamp, and optional send refill
 */
export async function POST(request: Request) {
  try {
    const admin = await verifyAdmin(request);
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      uid?: string;
      plan?: string;
      tier?: string;
      passUntil?: number | null;
      refillSends?: boolean;
      customNote?: string;
    };

    if (!body.uid) throw new ValidationError("Missing account UID.");

    if (body.action === "send_email") {
      const sent = await adminEmailAccountUser({ uid: body.uid, customNote: body.customNote });
      return json({ sent });
    }

    if (body.action === "refill") {
      const account = await adminRefillAccountSends(body.uid, admin.email);
      return json({ account });
    }

    if (body.action === "stack_pass") {
      const account = await adminStackPass(body.uid, body.plan, admin.email);
      return json({ account });
    }

    if (body.action === "edit_pass") {
      const account = await adminEditAccountPass({
        uid: body.uid,
        tier: body.tier,
        passUntil: body.passUntil,
        refillSends: body.refillSends,
        adminEmail: admin.email,
      });
      return json({ account });
    }

    throw new ValidationError("Unknown admin accounts action.");
  } catch (err) {
    return handleError(err);
  }
}
