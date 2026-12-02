// The sender's Messaging webhook. WhatsApp reports the buyer's answer to a
// VOICE_CALL_REQUEST here: Body=VOICE_CALL_REQUEST, ButtonPayload=ACCEPTED|REJECTED.
import { emit } from "@/lib/events";
import { bindings } from "@/lib/store";
import { parseTwilioWebhook, stripChannel } from "@/lib/twilio";
import { logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const { Body, ButtonPayload, CallPermissionIsPermanent, From } = parsed.params;

  if (Body === "VOICE_CALL_REQUEST" && ButtonPayload) {
    const buyerNumber = stripChannel(From);
    const permission = ButtonPayload === "ACCEPTED" ? "granted" : "rejected";
    const updated = bindings.byBuyer(buyerNumber).map((b) =>
      bindings.update(b.id, {
        buyerPermission: permission,
        permissionIsPermanent: CallPermissionIsPermanent === "true",
        permissionUpdatedAt: new Date().toISOString(),
      }),
    );
    emit(null, "permission.updated", {
      buyerNumber,
      permission,
      permanent: CallPermissionIsPermanent === "true",
      orders: updated.map((b) => b?.orderId),
    });
  }
  return new Response("<Response/>", { headers: { "Content-Type": "text/xml" } });
}
