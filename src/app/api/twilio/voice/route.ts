// Step 1: the seller calls the WhatsApp Business number. Configure this URL as the
// Voice Request URL of the TwiML App attached to the WhatsApp sender.
import { config } from "@/lib/config";
import { emit } from "@/lib/events";
import { gatherExtensionTwiml } from "@/lib/flow";
import { sessions } from "@/lib/store";
import { parseTwilioWebhook, stripChannel, twimlResponse } from "@/lib/twilio";
import { isSimulated, logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const { CallSid, From, To } = parsed.params;

  const session = sessions.getOrCreate(CallSid, {
    sellerNumber: stripChannel(From),
    businessNumber: stripChannel(To) || config.businessNumber,
  });
  if (isSimulated(request)) sessions.update(CallSid, { simulated: true });
  emit(CallSid, "call.incoming", {
    from: session.sellerNumber,
    to: session.businessNumber,
    channel: From?.startsWith("whatsapp:") ? "whatsapp" : "voice",
  });

  return twimlResponse(gatherExtensionTwiml(1));
}
