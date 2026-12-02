// Hold loop used while waiting for the routing decision in async/external mode.
// Once your backend calls /api/calls/{sid}/connect the call is redirected out of here.
import { config } from "@/lib/config";
import { emit } from "@/lib/events";
import { holdTwiml, sayAndHangup } from "@/lib/flow";
import { sessions } from "@/lib/store";
import { parseTwilioWebhook, twimlResponse } from "@/lib/twilio";
import { logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const loop = Number(parsed.query.get("loop") ?? "1");
  const { CallSid } = parsed.params;

  if (loop >= config.maxHoldLoops) {
    sessions.update(CallSid, { outcome: "FAILED" });
    emit(CallSid, "call.outcome", { outcome: "FAILED", reason: "routing-timeout" });
    return twimlResponse(sayAndHangup("Sorry, we couldn't connect your call right now. Please try again later."));
  }
  return twimlResponse(holdTwiml(loop));
}
