// In-memory store for the demo. Swap for Redis/Postgres in production: Twilio
// webhooks for one call can land on different instances.
import { randomUUID } from "node:crypto";
import { config } from "./config";
import type { Binding, CallEvent, CallSession, EventDelivery, InboxEntry, WebhookLogEntry } from "./types";

interface Db {
  bindings: Map<string, Binding>;
  sessions: Map<string, CallSession>;
  /** child (buyer) CallSid -> parent (seller) CallSid */
  childToParent: Map<string, string>;
  webhookLog: WebhookLogEntry[];
  deliveries: EventDelivery[];
  inbox: InboxEntry[];
  settings: { maskNumbers: boolean };
}

const LOG_LIMIT = 200;

const g = globalThis as unknown as { __waCallingDb?: Db };

function seed(): Map<string, Binding> {
  const now = new Date().toISOString();
  const demo: Binding = {
    id: randomUUID(),
    orderId: "ORD-10001",
    extension: "1234",
    sellerNumber: process.env.DEMO_SELLER_NUMBER || "+15005550001",
    buyerNumber: process.env.DEMO_BUYER_NUMBER || "+15005550002",
    buyerPermission: "unknown",
    createdAt: now,
  };
  return new Map([[demo.id, demo]]);
}

// Kept on globalThis so data survives dev hot-reloads; missing fields are filled
// in so a store created by an older version of this file keeps working.
export const db: Db = (g.__waCallingDb = {
  bindings: seed(),
  sessions: new Map(),
  childToParent: new Map(),
  webhookLog: [],
  deliveries: [],
  inbox: [],
  settings: { maskNumbers: config.maskPhoneNumbers },
  ...g.__waCallingDb,
});

/** Newest-first ring buffers backing the webhook inspector. */
function push<T>(list: T[], entry: T) {
  list.unshift(entry);
  list.length = Math.min(list.length, LOG_LIMIT);
}

export const webhooks = {
  logInbound: (e: Omit<WebhookLogEntry, "id">) => push(db.webhookLog, { id: randomUUID(), ...e }),
  logDelivery: (e: Omit<EventDelivery, "id">) => push(db.deliveries, { id: randomUUID(), ...e }),
  receive: (e: Omit<InboxEntry, "id" | "at">) => push(db.inbox, { id: randomUUID(), at: new Date().toISOString(), ...e }),
  clear() {
    db.webhookLog.length = 0;
    db.deliveries.length = 0;
    db.inbox.length = 0;
  },
};

export const bindings = {
  list: () => [...db.bindings.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  get: (id: string) => db.bindings.get(id),
  create(input: Omit<Binding, "id" | "createdAt" | "buyerPermission"> & Partial<Binding>) {
    const binding: Binding = {
      buyerPermission: "unknown",
      ...input,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    db.bindings.set(binding.id, binding);
    return binding;
  },
  update(id: string, patch: Partial<Binding>) {
    const current = db.bindings.get(id);
    if (!current) return undefined;
    const next = { ...current, ...patch, id };
    db.bindings.set(id, next);
    return next;
  },
  remove: (id: string) => db.bindings.delete(id),
  /** WhatsApp sender numbers: public business identities, never masked. */
  senderNumbers: () => [config.businessNumber, ...[...db.bindings.values()].map((b) => b.businessNumber)].filter((n): n is string => !!n),
  byBuyer: (buyerNumber: string) =>
    [...db.bindings.values()].filter((b) => b.buyerNumber === buyerNumber),
};

export const sessions = {
  list: () => [...db.sessions.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
  get: (callSid: string) => db.sessions.get(callSid),
  clear() {
    db.sessions.clear();
    db.childToParent.clear();
  },
  getOrCreate(callSid: string, init: Pick<CallSession, "sellerNumber" | "businessNumber">) {
    let s = db.sessions.get(callSid);
    if (!s) {
      s = {
        callSid,
        ...init,
        status: "collecting-extension",
        extensionAttempts: 0,
        dialAttempts: 0,
        startedAt: new Date().toISOString(),
        events: [],
      };
      db.sessions.set(callSid, s);
    }
    return s;
  },
  update(callSid: string, patch: Partial<CallSession>) {
    const s = db.sessions.get(callSid);
    if (s) Object.assign(s, patch);
    return s;
  },
  addEvent(callSid: string, event: CallEvent) {
    db.sessions.get(callSid)?.events.push(event);
  },
  linkChild(childSid: string, parentSid: string) {
    db.childToParent.set(childSid, parentSid);
    sessions.update(parentSid, { buyerCallSid: childSid });
  },
  parentOf: (childSid: string) => db.childToParent.get(childSid),
};
