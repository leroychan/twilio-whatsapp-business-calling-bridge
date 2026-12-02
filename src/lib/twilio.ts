import twilio from "twilio";
import { config } from "./config";

export const VoiceResponse = twilio.twiml.VoiceResponse;
export type TwiML = InstanceType<typeof VoiceResponse>;

let client: ReturnType<typeof twilio> | undefined;
export function twilioClient() {
  if (!config.accountSid || !config.authToken) {
    throw new Error("TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN are not configured");
  }
  return (client ??= twilio(config.accountSid, config.authToken));
}

/** "whatsapp:+15551234567" -> "+15551234567" */
export function stripChannel(address: string | undefined | null): string {
  return (address ?? "").replace(/^whatsapp:/i, "").trim();
}

export const toWhatsApp = (e164: string) => `whatsapp:${stripChannel(e164)}`;

/** Absolute URL for a callback path; Twilio requires absolute URLs in REST-supplied TwiML. */
export function callbackUrl(path: string, query: Record<string, string | number | undefined> = {}) {
  const url = new URL(path, config.publicBaseUrl || "http://localhost:3000");
  for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));
  return url.toString();
}

export function twimlResponse(twiml: TwiML | string) {
  return new Response(twiml.toString(), { headers: { "Content-Type": "text/xml" } });
}

export type TwilioParams = Record<string, string>;

/**
 * Parses a Twilio webhook and verifies X-Twilio-Signature. The signature is
 * computed over the public URL Twilio called, so we rebuild it from
 * PUBLIC_BASE_URL instead of trusting the (possibly proxied) request URL.
 */
export async function parseTwilioWebhook(
  request: Request,
): Promise<{ ok: true; params: TwilioParams; query: URLSearchParams } | { ok: false; response: Response }> {
  const reqUrl = new URL(request.url);
  const params: TwilioParams = {};
  const form = await request.formData();
  form.forEach((value, key) => {
    params[key] = String(value);
  });

  if (config.validateWebhooks) {
    if (!config.authToken || !config.publicBaseUrl) {
      return {
        ok: false,
        response: new Response("Webhook validation requires TWILIO_AUTH_TOKEN and PUBLIC_BASE_URL", { status: 500 }),
      };
    }
    const publicUrl = config.publicBaseUrl + reqUrl.pathname + reqUrl.search;
    const signature = request.headers.get("x-twilio-signature") ?? "";
    if (!twilio.validateRequest(config.authToken, signature, publicUrl, params)) {
      return { ok: false, response: new Response("Invalid Twilio signature", { status: 403 }) };
    }
  }
  return { ok: true, params, query: reqUrl.searchParams };
}

/** Speak with the configured voice/language. */
export function say(twiml: TwiML | ReturnType<TwiML["gather"]>, text: string) {
  twiml.say({ voice: config.sayVoice as never, language: config.sayLanguage as never }, text);
}
