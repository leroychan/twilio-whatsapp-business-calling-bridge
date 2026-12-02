import { connection } from "next/server";
import { configStatus } from "@/lib/config";
import { maskDeep } from "@/lib/mask";
import { bindings, db, sessions } from "@/lib/store";

export async function GET() {
  await connection(); // in-memory data: never prerender
  const state = {
    config: configStatus(),
    bindings: bindings.list(),
    sessions: sessions.list().slice(0, 25),
    webhooks: { inbound: db.webhookLog, deliveries: db.deliveries, inbox: db.inbox },
  };
  // Masking happens server-side so raw numbers never reach the browser.
  return Response.json({ settings: db.settings, ...(db.settings.maskNumbers ? maskDeep(state, bindings.senderNumbers()) : state) });
}
