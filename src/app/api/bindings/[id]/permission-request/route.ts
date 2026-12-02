// Sends the WhatsApp VOICE_CALL_REQUEST template to the buyer. Their answer
// arrives on /api/twilio/messaging.
import { emit } from "@/lib/events";
import { permissionRequestCooldown, sendPermissionRequest } from "@/lib/flow";
import { bindings } from "@/lib/store";

export async function POST(_request: Request, ctx: RouteContext<"/api/bindings/[id]/permission-request">) {
  const { id } = await ctx.params;
  const binding = bindings.get(id);
  if (!binding) return Response.json({ error: "not found" }, { status: 404 });
  if (permissionRequestCooldown(binding) > 0) {
    // Meta would reject it with 63005 and it counts against the 2-per-7-days limit.
    return Response.json({ error: "A permission request was already sent in the last 24 h; WhatsApp allows only 1 per 24 h." }, { status: 429 });
  }
  try {
    const messageSid = await sendPermissionRequest(binding);
    emit(null, "permission.requested", { orderId: binding.orderId, buyerNumber: binding.buyerNumber, messageSid });
    return Response.json({ ok: true, messageSid });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
