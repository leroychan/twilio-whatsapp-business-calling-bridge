// Step 4: <Dial action> fires when the buyer leg ends - whether or not it was
// answered - and tells us the outcome. The seller's call is still up here if
// the buyer side ended first, so we can retry without a conference.
import { config } from "@/lib/config";
import { emit } from "@/lib/events";
import { sayAndHangup } from "@/lib/flow";
import { sessions } from "@/lib/store";
import { callbackUrl, parseTwilioWebhook, say, twimlResponse, VoiceResponse } from "@/lib/twilio";
import type { Outcome } from "@/lib/types";
import { logged } from "@/lib/webhook-log";

const OUTCOMES: Record<string, Outcome> = {
  completed: "CONNECTED",
  answered: "CONNECTED",
  "no-answer": "NO_ANSWER",
  busy: "BUSY",
  failed: "FAILED",
  canceled: "CANCELED",
};

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const { CallSid, CallStatus, DialCallStatus = "failed", DialCallSid, DialCallDuration, DialBridged } = parsed.params;
  const orderId = parsed.query.get("orderId") ?? undefined;
  const bindingId = parsed.query.get("bindingId") ?? undefined;

  const bridged = DialBridged ? DialBridged === "true" : DialCallStatus === "completed" || DialCallStatus === "answered";
  let outcome = OUTCOMES[DialCallStatus] ?? "FAILED";
  if (outcome === "CONNECTED" && !bridged) outcome = "FAILED";

  // CallStatus is the *parent* (seller) leg: if it's already over, the seller hung up.
  const sellerGone = CallStatus === "completed" || CallStatus === "canceled";
  const hangupBy = outcome === "CONNECTED" ? (sellerGone ? "seller" : "buyer") : undefined;
  const talkSeconds = DialCallDuration ? Number(DialCallDuration) : undefined;

  const session = sessions.update(CallSid, {
    status: sellerGone || outcome === "CONNECTED" ? "ended" : "routing",
    outcome,
    hangupBy,
    talkSeconds,
    buyerCallSid: DialCallSid,
  });
  emit(CallSid, "call.outcome", {
    outcome,
    orderId,
    dialCallStatus: DialCallStatus,
    bridged,
    hangupBy,
    talkSeconds,
    buyerCallSid: DialCallSid,
  });

  if (sellerGone) return twimlResponse(new VoiceResponse()); // ignored by Twilio

  if (outcome === "CONNECTED") return twimlResponse(sayAndHangup("The buyer has ended the call. Goodbye."));

  const dialAttempts = session?.dialAttempts ?? 1;
  if ((outcome === "NO_ANSWER" || outcome === "BUSY") && dialAttempts < config.maxDialAttempts) {
    const twiml = new VoiceResponse();
    const gather = twiml.gather({
      input: ["dtmf"],
      numDigits: 1,
      timeout: 6,
      action: callbackUrl("/api/twilio/retry", { bindingId }),
      method: "POST",
      actionOnEmptyResult: true,
    });
    say(gather, outcome === "BUSY" ? "The buyer declined the call." : "The buyer didn't answer.");
    say(gather, "Press 1 to try again, or hang up.");
    return twimlResponse(twiml);
  }

  const reason = { NO_ANSWER: "The buyer didn't answer.", BUSY: "The buyer declined the call." }[outcome as string] ?? "We couldn't reach the buyer.";
  return twimlResponse(sayAndHangup(`${reason} Goodbye.`));
}
