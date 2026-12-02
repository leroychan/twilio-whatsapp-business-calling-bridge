// "Tell us who to call": your backend picks the buyer for a seller
// call that's on hold (ROUTING_MODE=external) and we redirect the live call into
// <Dial><WhatsApp>. Body: { bindingId } | { orderId } | { buyerNumber, orderId? }
//                  or   { action: "reject", message? } to end the call.
import { requireApiKey } from "@/lib/auth";
import { emit } from "@/lib/events";
import { connectLiveCall, hangupLiveCall } from "@/lib/flow";
import { bindings, sessions } from "@/lib/store";
import { stripChannel } from "@/lib/twilio";
import type { Binding } from "@/lib/types";

export async function POST(request: Request, ctx: RouteContext<"/api/calls/[callSid]/connect">) {
  const denied = requireApiKey(request);
  if (denied) return denied;
  const { callSid } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as {
    action?: "connect" | "reject";
    bindingId?: string;
    orderId?: string;
    buyerNumber?: string;
    message?: string;
  };

  const session = sessions.get(callSid);
  if (!session) return Response.json({ error: "unknown call" }, { status: 404 });
  if (session.status !== "on-hold") {
    return Response.json({ error: `call is ${session.status}, expected on-hold` }, { status: 409 });
  }

  if (body.action === "reject") {
    sessions.update(callSid, { outcome: "ORDER_NOT_FOUND" });
    emit(callSid, "call.outcome", { outcome: "ORDER_NOT_FOUND", source: "api" });
    await hangupLiveCall(callSid, body.message || "We couldn't find that order. Goodbye.");
    return Response.json({ ok: true, callSid, action: "reject" });
  }

  let binding: Binding | undefined =
    (body.bindingId && bindings.get(body.bindingId)) ||
    (body.orderId ? bindings.list().find((b) => b.orderId === body.orderId) : undefined);
  if (!binding && body.buyerNumber) {
    // Ad-hoc target resolved by your backend; no local binding required.
    binding = {
      id: "adhoc",
      orderId: body.orderId ?? "unknown",
      extension: session.extension ?? "",
      sellerNumber: session.sellerNumber,
      buyerNumber: stripChannel(body.buyerNumber),
      buyerPermission: "unknown",
      createdAt: new Date().toISOString(),
    };
  }
  if (!binding) return Response.json({ error: "provide bindingId, orderId or buyerNumber" }, { status: 400 });

  emit(callSid, "order.identified", { orderId: binding.orderId, buyerNumber: binding.buyerNumber, source: "api" });
  try {
    await connectLiveCall(session, binding);
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
  return Response.json({ ok: true, callSid, orderId: binding.orderId, buyerNumber: binding.buyerNumber });
}
