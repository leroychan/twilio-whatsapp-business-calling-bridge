// Runs on the buyer's leg after they answer and before the bridge (<WhatsApp url>).
// Only <Say>/<Play>/<Gather>/<Hangup> are allowed here.
import { parseTwilioWebhook, say, twimlResponse, VoiceResponse } from "@/lib/twilio";
import { logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const orderId = parsed.query.get("orderId") ?? "";

  const twiml = new VoiceResponse();
  say(twiml, `Your seller is calling about order ${orderId.replace(/(\d)(?=\d)/g, "$1 ")}. Connecting you now.`);
  return twimlResponse(twiml);
}
