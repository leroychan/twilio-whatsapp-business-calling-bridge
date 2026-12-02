// TwiML for each step of the seller -> buyer call, plus the REST actions used
// in async mode. No <Conference> is needed: <Dial><WhatsApp> creates the buyer
// leg from the same WhatsApp sender and bridges it to the seller's call.
import { config } from "./config";
import { emit } from "./events";
import { bindings, sessions } from "./store";
import { callbackUrl, say, toWhatsApp, twilioClient, VoiceResponse, type TwiML } from "./twilio";
import type { Binding, CallSession } from "./types";

/** Step 2: play the configured prompt and collect the extension. */
export function gatherExtensionTwiml(attempt: number, reprompt?: string): TwiML {
  const twiml = new VoiceResponse();
  const gather = twiml.gather({
    input: ["dtmf"],
    numDigits: config.extensionLength,
    finishOnKey: "#",
    timeout: 8,
    action: callbackUrl("/api/twilio/extension", { attempt }),
    method: "POST",
    actionOnEmptyResult: true,
  });
  if (reprompt) say(gather, `${reprompt} Please enter the order extension, followed by the pound key.`);
  else if (config.promptAudioUrl) gather.play(config.promptAudioUrl);
  else say(gather, config.promptText);
  return twiml;
}

/** Step 3: dial the buyer from the same WhatsApp Business number and bridge on answer. */
export function dialBuyerTwiml(session: CallSession, binding: Binding): TwiML {
  const twiml = new VoiceResponse();
  const q = { orderId: binding.orderId, bindingId: binding.id };
  const dial = twiml.dial({
    callerId: toWhatsApp(session.businessNumber || config.businessNumber),
    // Seller keeps hearing ringback until the buyer actually picks up.
    answerOnBridge: true,
    timeout: config.dialTimeoutSeconds,
    action: callbackUrl("/api/twilio/dial-complete", q),
    method: "POST",
  });
  dial.whatsApp(
    {
      // Private announcement to the buyer before the bridge.
      url: callbackUrl("/api/twilio/whisper", q),
      statusCallback: callbackUrl("/api/twilio/call-status", { leg: "buyer", ...q }),
      statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
    },
    binding.buyerNumber,
  );
  return twiml;
}

/** Hold music that re-requests itself, so a routing decision that never arrives can time out. */
export function holdTwiml(loop: number): TwiML {
  const twiml = new VoiceResponse();
  if (loop === 0) say(twiml, "Thank you. Please hold while we connect you.");
  twiml.play(config.holdMusicUrl);
  twiml.redirect({ method: "POST" }, callbackUrl("/api/twilio/hold", { loop: loop + 1 }));
  return twiml;
}

export function sayAndHangup(text: string): TwiML {
  const twiml = new VoiceResponse();
  say(twiml, text);
  twiml.hangup();
  return twiml;
}

/** Marks the session as routed to a buyer and returns the <Dial> TwiML. */
export function startDial(session: CallSession, binding: Binding): TwiML {
  markDialing(session, binding);
  return dialBuyerTwiml(session, binding);
}

function markDialing(session: CallSession, binding: Binding) {
  sessions.update(session.callSid, {
    status: "dialing-buyer",
    orderId: binding.orderId,
    bindingId: binding.id,
    buyerNumber: binding.buyerNumber,
    dialAttempts: session.dialAttempts + 1,
  });
  emit(session.callSid, "buyer.dialing", {
    orderId: binding.orderId,
    buyerNumber: binding.buyerNumber,
    attempt: session.dialAttempts,
  });
}

/**
 * Async mode ("tell us who to call via API"): redirect the live seller
 * call, which is sitting on hold music, into the <Dial>.
 */
export async function connectLiveCall(session: CallSession, binding: Binding) {
  const twiml = dialBuyerTwiml(session, binding);
  await twilioClient().calls(session.callSid).update({ twiml: twiml.toString() });
  markDialing(session, binding);
}

export async function hangupLiveCall(callSid: string, text: string) {
  await twilioClient().calls(callSid).update({ twiml: sayAndHangup(text).toString() });
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Meta rejects a second VOICE_CALL_REQUEST within 24 h (error 63005), so don't send one. */
export function permissionRequestCooldown(binding: Binding): number {
  if (!binding.permissionRequestedAt) return 0;
  return Math.max(0, Date.parse(binding.permissionRequestedAt) + DAY_MS - Date.now());
}

/** Sends the VOICE_CALL_REQUEST template so the buyer can grant call permission. */
export async function sendPermissionRequest(binding: Binding) {
  if (!config.callPermissionContentSid) throw new Error("CALL_PERMISSION_CONTENT_SID is not configured");
  const wait = permissionRequestCooldown(binding);
  if (wait > 0) {
    throw new Error(`A permission request was already sent; WhatsApp allows 1 per 24 h. Try again in ${Math.ceil(wait / 3_600_000)} h.`);
  }
  const message = await twilioClient().messages.create({
    from: toWhatsApp(binding.businessNumber || config.businessNumber),
    to: toWhatsApp(binding.buyerNumber),
    contentSid: config.callPermissionContentSid,
  });
  bindings.update(binding.id, {
    buyerPermission: "pending",
    permissionRequestedAt: new Date().toISOString(),
    permissionUpdatedAt: new Date().toISOString(),
  });
  return message.sid;
}
