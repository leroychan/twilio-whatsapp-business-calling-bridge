export type Permission = "granted" | "pending" | "rejected" | "unknown";

/**
 * Mirrors the order <-> number association a virtual-number (number masking)
 * platform typically keeps: a seller dials in, enters an extension, and the
 * (seller number, extension) pair resolves to an order and its buyer.
 */
export interface Binding {
  id: string;
  orderId: string;
  extension: string;
  sellerNumber: string; // E.164
  buyerNumber: string; // E.164
  /** Restrict the binding to one WhatsApp sender; empty = any sender. */
  businessNumber?: string;
  buyerPermission: Permission;
  permissionIsPermanent?: boolean;
  permissionUpdatedAt?: string;
  /** Last VOICE_CALL_REQUEST sent; Meta allows 1 per 24 h and 2 per 7 days. */
  permissionRequestedAt?: string;
  createdAt: string;
}

export type SessionStatus =
  | "collecting-extension"
  | "routing"
  | "on-hold"
  | "dialing-buyer"
  | "connected"
  | "ended";

/** Final, order-level result reported back to your backend. */
export type Outcome =
  | "CONNECTED"
  | "NO_ANSWER"
  | "BUSY" // buyer declined
  | "FAILED" // e.g. no call permission, user unreachable
  | "CANCELED" // seller hung up while the buyer was ringing
  | "ORDER_NOT_FOUND"
  | "NO_PERMISSION"
  | "NO_EXTENSION"
  | "SELLER_HUNG_UP_IN_IVR";

export interface CallEvent {
  at: string;
  type: string;
  data?: Record<string, unknown>;
}

export interface CallSession {
  callSid: string; // seller (parent) leg
  sellerNumber: string;
  businessNumber: string;
  status: SessionStatus;
  extensionAttempts: number;
  dialAttempts: number;
  extension?: string;
  orderId?: string;
  bindingId?: string;
  buyerNumber?: string;
  buyerCallSid?: string;
  outcome?: Outcome;
  hangupBy?: "seller" | "buyer";
  talkSeconds?: number;
  startedAt: string;
  endedAt?: string;
  /** Created by `npm run simulate`, not a real WhatsApp call. */
  simulated?: boolean;
  events: CallEvent[];
}

/** One webhook Twilio sent us, as seen by the built-in webhook inspector. */
export interface WebhookLogEntry {
  id: string;
  at: string;
  endpoint: string; // path + query
  callSid?: string;
  summary: string; // e.g. "CallStatus=ringing" or "Digits=1234"
  params: Record<string, string>;
  status: number;
  signature: "valid" | "invalid" | "skipped";
  twiml: string[]; // verbs returned, e.g. ["Gather", "Say"]
  ms: number;
  /** Sent by `npm run simulate`, not by Twilio. */
  simulated?: boolean;
  /** The HTTP exchange exactly as it happened. */
  raw: {
    method: string;
    url: string; // public URL Twilio called (the one it signed)
    headers: Record<string, string>;
    body: string; // application/x-www-form-urlencoded, untouched
    responseStatus: number;
    responseContentType: string;
    responseBody: string;
  };
}

/** One normalized event we pushed to the events webhook (or the built-in inbox). */
export interface EventDelivery {
  id: string;
  at: string;
  type: string;
  callSid: string | null;
  target: string; // URL or "built-in inbox"
  status: number | "error";
  error?: string;
  ms: number;
  payload: Record<string, unknown>;
}

/** Anything POSTed to /api/webhooks/inbox. */
export interface InboxEntry {
  id: string;
  at: string;
  source: string; // "in-process" or the HTTP user agent
  body: unknown;
}
