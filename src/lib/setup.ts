// The webhooks a human has to paste into the Twilio Console, and a read-only
// check of what's actually configured there.
import { config } from "./config";
import { twilioClient, toWhatsApp } from "./twilio";

export type SetupKey = "createApp" | "voiceUrl" | "statusCallback" | "senderVoiceApp" | "messagingWebhook" | "eventsWebhook";
export type CheckStatus = "ok" | "mismatch" | "missing" | "unknown" | "error";

const base = () => config.publicBaseUrl || "http://localhost:3000";

export function expectedUrls() {
  return {
    voiceUrl: `${base()}/api/twilio/voice`,
    statusCallback: `${base()}/api/twilio/call-status?leg=seller`,
    messagingWebhook: `${base()}/api/twilio/messaging`,
    eventsWebhook: config.eventsWebhookUrl || `${base()}/api/webhooks/inbox`,
    /** Set by this app inside TwiML - listed so nobody pastes them anywhere. */
    automatic: [
      "/api/twilio/extension",
      "/api/twilio/hold",
      "/api/twilio/whisper",
      "/api/twilio/dial-complete",
      "/api/twilio/retry",
      "/api/twilio/call-status?leg=buyer",
    ].map((p) => base() + p),
  };
}

export interface SetupCheck {
  key: SetupKey;
  status: CheckStatus;
  actual?: string | null;
  detail?: string;
  /** Translatable explanation shown under the step: messages key `setup.hint.{code}`. */
  hint?: { code: "messagingService"; vars: Record<string, string> };
}

const pick = (o: unknown, ...keys: string[]) => {
  for (const k of keys) {
    const v = (o as Record<string, unknown> | undefined)?.[k];
    if (typeof v === "string" && v) return v;
  }
  return null;
};

export async function checkSetup(): Promise<{ checks: SetupCheck[]; senderSid?: string; appSid?: string; appName?: string }> {
  const exp = expectedUrls();
  const result: SetupCheck[] = [];
  const client = twilioClient();

  const senders = await client.messaging.v2.channelsSenders.list({ channel: "whatsapp", limit: 200 });
  const sender = senders.find((s) => s.senderId === toWhatsApp(config.businessNumber));
  if (!sender) {
    const detail = `whatsapp:${config.businessNumber} not found on this account`;
    for (const key of ["senderVoiceApp", "voiceUrl", "statusCallback", "messagingWebhook"] as SetupKey[]) {
      result.push({ key, status: "error", detail });
    }
    return { checks: result };
  }

  // The SDK passes these nested objects through untouched, so accept both casings.
  const appSid = pick(sender.configuration, "voice_application_sid", "voiceApplicationSid");
  const messagingUrl = pick(sender.webhook, "callback_url", "callbackUrl");
  result.push({ key: "senderVoiceApp", status: appSid ? "ok" : "missing", actual: appSid });

  let appName: string | undefined;
  if (appSid) {
    const app = await client.applications(appSid).fetch();
    appName = app.friendlyName;
    result.push(compare("voiceUrl", app.voiceUrl, exp.voiceUrl));
    result.push(compare("statusCallback", app.statusCallback, exp.statusCallback));
  } else {
    result.push({ key: "voiceUrl", status: "unknown", detail: "connect a TwiML App to the sender first" });
    result.push({ key: "statusCallback", status: "unknown", detail: "connect a TwiML App to the sender first" });
  }
  result.push(await checkMessagingWebhook(sender.senderId, messagingUrl, exp.messagingWebhook));
  return { checks: result, senderSid: sender.sid, appSid: appSid ?? undefined, appName };
}

/**
 * If the sender belongs to a Messaging Service that doesn't defer to the sender's
 * webhook, inbound messages (including the buyer's VOICE_CALL_REQUEST answer) go to
 * the service's integration (webhook, Conversations, Studio...) and the sender's own
 * webhook is ignored.
 */
async function checkMessagingWebhook(senderId: string, senderUrl: string | null, expected: string): Promise<SetupCheck> {
  const client = twilioClient();
  const e164 = senderId.replace(/^whatsapp:/, "");
  for (const svc of await client.messaging.v1.services.list({ limit: 100 })) {
    const members = await client.messaging.v1.services(svc.sid).channelSenders.list({ limit: 100 }).catch(() => []);
    if (!members.some((m) => m.sender === senderId || m.sender === e164)) continue;
    if (svc.useInboundWebhookOnNumber) break; // service defers to the sender's webhook
    const serviceUrl = svc.inboundRequestUrl || null;
    if (serviceUrl && serviceUrl.replace(/\/$/, "") === expected) return { key: "messagingWebhook", status: "ok", actual: serviceUrl };
    return {
      key: "messagingWebhook",
      status: "mismatch",
      actual: serviceUrl ?? `Messaging Service “${svc.friendlyName}” (${svc.sid})`,
      hint: { code: "messagingService", vars: { name: svc.friendlyName, sid: svc.sid } },
    };
  }
  // No overriding service: the sender's own webhook is what Twilio uses.
  return senderUrl ? compare("messagingWebhook", senderUrl, expected) : { key: "messagingWebhook", status: "missing", actual: null };
}

function compare(key: SetupKey, actual: string | null | undefined, expected: string): SetupCheck {
  if (!actual) return { key, status: "missing", actual: null };
  return { key, status: actual.replace(/\/$/, "") === expected ? "ok" : "mismatch", actual };
}
