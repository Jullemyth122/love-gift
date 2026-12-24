import { verifyUser } from "../../../lib/server/accounts.ts";
import {
  approveManualQrOrder,
  AuthError,
  ConflictError,
  ForbiddenError,
  listAllManualQrOrders,
  listUserManualQrOrders,
  rejectManualQrOrder,
  submitManualQrOrder,
  ValidationError,
  verifyAdmin,
} from "../../../lib/server/manual-qr.ts";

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
  return json({ error: err instanceof Error ? err.message : "Manual QR request failed." }, 500);
}

/**
 * GET /api/manual-qr
 *  - Default: returns the signed-in buyer's own submitted Direct QR receipts.
 *  - ?scope=admin: strictly restricted to mythicalxenon12@gmail.com; returns all receipts & status counts.
 */
export async function GET(request: Request) {
  try {
    const scope = new URL(request.url).searchParams.get("scope");
    if (scope === "admin") {
      await verifyAdmin(request);
      return json(await listAllManualQrOrders());
    }
    const user = await verifyUser(request);
    const orders = await listUserManualQrOrders(user.uid);
    return json({ orders });
  } catch (err) {
    return handleError(err);
  }
}

/**
 * POST /api/manual-qr
 *  - action: "submit"  -> signed-in buyer submits text-only Direct QR receipt proof (no images!)
 *  - action: "approve" -> mythicalxenon12@gmail.com ONLY: approves receipt & activates buyer's pass
 *  - action: "reject"  -> mythicalxenon12@gmail.com ONLY: rejects receipt with optional note
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      plan?: string;
      channel?: string;
      senderName?: string;
      referenceNumber?: string;
      amountSent?: string | number;
      transferDateTime?: string;
      expectedCentavos?: number;
      orderId?: string;
      note?: string;
    };

    if (body.action === "approve") {
      const admin = await verifyAdmin(request);
      if (!body.orderId) throw new ValidationError("Missing orderId.");
      const result = await approveManualQrOrder(body.orderId, admin.email);
      return json(result);
    }

    if (body.action === "reject") {
      const admin = await verifyAdmin(request);
      if (!body.orderId) throw new ValidationError("Missing orderId.");
      const order = await rejectManualQrOrder(body.orderId, admin.email, body.note);
      return json({ order });
    }

    // Default / "submit": signed-in buyer submits a text-only receipt proof
    const user = await verifyUser(request);
    const order = await submitManualQrOrder({
      uid: user.uid,
      email: user.email,
      plan: body.plan,
      channel: body.channel,
      senderName: body.senderName,
      referenceNumber: body.referenceNumber,
      amountSent: body.amountSent,
      transferDateTime: body.transferDateTime,
      expectedCentavos: body.expectedCentavos,
    });
    return json({ order }, 201);
  } catch (err) {
    return handleError(err);
  }
}
