// Seller chose to retry the buyer after no-answer/busy. The seller leg never
// dropped, so we just <Dial> again.
import { emit } from "@/lib/events";
import { sayAndHangup, startDial } from "@/lib/flow";
import { bindings, sessions } from "@/lib/store";
import { parseTwilioWebhook, twimlResponse } from "@/lib/twilio";
import { logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const { CallSid, Digits } = parsed.params;
  const binding = bindings.get(parsed.query.get("bindingId") ?? "");
  const session = sessions.get(CallSid);

  if (Digits !== "1" || !binding || !session) return twimlResponse(sayAndHangup("Goodbye."));
  emit(CallSid, "buyer.dialing", { retry: true });
  return twimlResponse(startDial(session, binding));
}
