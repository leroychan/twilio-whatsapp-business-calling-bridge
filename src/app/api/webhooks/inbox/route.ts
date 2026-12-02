// Built-in webhook receiver. Events land here by default (EVENTS_WEBHOOK_URL
// unset), and you can point any other webhook at it - e.g. EVENTS_WEBHOOK_URL=
// http://localhost:3000/api/webhooks/inbox to exercise real HTTP delivery.
import { webhooks } from "@/lib/store";

export async function POST(request: Request) {
  const text = await request.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    if (request.headers.get("content-type")?.includes("form")) body = Object.fromEntries(new URLSearchParams(text));
  }
  webhooks.receive({ source: request.headers.get("user-agent") ?? "unknown", body });
  return Response.json({ received: true });
}
