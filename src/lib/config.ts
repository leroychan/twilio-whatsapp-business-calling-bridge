// Central place for environment configuration. Everything is read lazily so
// `next build` works without a populated .env.

export type RoutingMode = "sync" | "async" | "external";

function env(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}

export const config = {
  get accountSid() {
    return env("TWILIO_ACCOUNT_SID");
  },
  get authToken() {
    return env("TWILIO_AUTH_TOKEN");
  },
  /** The voice-enabled WhatsApp sender, E.164 without the `whatsapp:` prefix. */
  get businessNumber() {
    return env("WHATSAPP_BUSINESS_NUMBER");
  },
  /** Public HTTPS origin Twilio uses to reach this app (e.g. an ngrok URL). */
  get publicBaseUrl() {
    return env("PUBLIC_BASE_URL").replace(/\/$/, "");
  },
  get validateWebhooks() {
    return env("TWILIO_VALIDATE_WEBHOOKS", "true") !== "false";
  },
  /**
   * sync  - the extension webhook looks up the order and answers with <Dial> immediately.
   * async    - the seller is parked on hold and this app's router redirects the live
   *            call into <Dial> with the REST API (demonstrates the mechanism end to end).
   * external - the seller is parked on hold, `extension.collected` goes to EVENTS_WEBHOOK_URL,
   *            and your backend decides who to call via POST /api/calls/{callSid}/connect.
   */
  get routingMode(): RoutingMode {
    const mode = env("ROUTING_MODE", "sync");
    return mode === "async" || mode === "external" ? mode : "sync";
  },
  /** How many hold-music cycles before giving up on an external routing decision. */
  get maxHoldLoops() {
    return Number(env("MAX_HOLD_LOOPS", "4"));
  },
  get extensionLength() {
    return Number(env("EXTENSION_LENGTH", "4"));
  },
  get maxExtensionAttempts() {
    return Number(env("MAX_EXTENSION_ATTEMPTS", "3"));
  },
  get maxDialAttempts() {
    return Number(env("MAX_DIAL_ATTEMPTS", "2"));
  },
  get dialTimeoutSeconds() {
    return Number(env("DIAL_TIMEOUT_SECONDS", "30"));
  },
  get sayLanguage() {
    return env("SAY_LANGUAGE", "en-US");
  },
  get sayVoice() {
    return env("SAY_VOICE", "Polly.Joanna");
  },
  /** Optional recorded prompt; falls back to <Say> with PROMPT_TEXT. */
  get promptAudioUrl() {
    return env("PROMPT_AUDIO_URL");
  },
  get promptText() {
    return env(
      "PROMPT_TEXT",
      "Welcome to seller support. Please enter the order extension, followed by the pound key.",
    );
  },
  get holdMusicUrl() {
    return env(
      "HOLD_MUSIC_URL",
      "http://com.twilio.sounds.music.s3.amazonaws.com/MARKOVICHAMP-Borghestral.mp3",
    );
  },
  /** Content SID (HX...) of a twilio/call-to-action template with a VOICE_CALL_REQUEST button. */
  get callPermissionContentSid() {
    return env("CALL_PERMISSION_CONTENT_SID");
  },
  /** Where normalized call events are POSTed (your own backend). Optional. */
  get eventsWebhookUrl() {
    return env("EVENTS_WEBHOOK_URL");
  },
  /** Initial value of the dashboard "mask phone numbers" switch (default on). */
  get maskPhoneNumbers() {
    return env("MASK_PHONE_NUMBERS", "true") !== "false";
  },
  /** Bearer token protecting the /api/calls and /api/bindings management APIs. */
  get internalApiKey() {
    return env("INTERNAL_API_KEY");
  },
};

export function configStatus() {
  return {
    accountSid: Boolean(config.accountSid),
    authToken: Boolean(config.authToken),
    businessNumber: config.businessNumber || null,
    publicBaseUrl: config.publicBaseUrl || null,
    validateWebhooks: config.validateWebhooks,
    routingMode: config.routingMode,
    callPermissionContentSid: Boolean(config.callPermissionContentSid),
    eventsWebhookUrl: config.eventsWebhookUrl || null,
    callPermissionContentSidValue: config.callPermissionContentSid || null,
  };
}
