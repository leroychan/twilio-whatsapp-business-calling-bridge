// Normalized call events. Every event is stored on the session (for the
// dashboard) and delivered as a webhook: to EVENTS_WEBHOOK_URL if set,
// otherwise to the built-in inbox (/api/webhooks/inbox) so the whole pipeline
// is visible on the dashboard without a second backend.
import { after } from "next/server";
import { config } from "./config";
import { maskText } from "./mask";
import { bindings, db, sessions, webhooks } from "./store";
import type { CallSession } from "./types";

export type EventType =
  | "call.incoming"
  | "extension.collected"
  | "extension.invalid"
  | "order.identified"
  | "order.not_found"
  | "buyer.permission_missing"
  | "buyer.dialing"
  | "buyer.ringing"
  | "buyer.answered"
  | "buyer.leg_completed"
  | "call.outcome"
  | "call.completed"
  | "permission.requested"
  | "permission.updated";

export const BUILTIN_TARGET = "built-in inbox";

export function emit(callSid: string | null, type: EventType, data: Record<string, unknown> = {}) {
  const at = new Date().toISOString();
  if (callSid) sessions.addEvent(callSid, { at, type, data });
  const line = `[event] ${type} ${callSid ?? ""} ${JSON.stringify(data)}`;
  console.log(db.settings.maskNumbers ? maskText(line, bindings.senderNumbers()) : line);

  const session = callSid ? sessions.get(callSid) : undefined;
  // Your backend gets real numbers; masking only applies to what this app displays and logs.
  const payload = { type, at, callSid, orderId: session?.orderId, data, session: summarize(session) };
  const url = config.eventsWebhookUrl;

  if (!url) {
    webhooks.receive({ source: "in-process", body: payload });
    webhooks.logDelivery({ at, type, callSid, target: BUILTIN_TARGET, status: 200, ms: 0, payload });
    return;
  }

  // Never delay TwiML on our own downstream webhook.
  after(async () => {
    const started = Date.now();
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
      webhooks.logDelivery({ at, type, callSid, target: url, status: res.status, ms: Date.now() - started, payload });
    } catch (err) {
      const error = (err as Error).message;
      webhooks.logDelivery({ at, type, callSid, target: url, status: "error", error, ms: Date.now() - started, payload });
      console.error(`[event] failed to deliver ${type} to ${url}: ${error}`);
    }
  });
}

function summarize(s?: CallSession) {
  if (!s) return undefined;
  return { ...s, events: undefined };
}
