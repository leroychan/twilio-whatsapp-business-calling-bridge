// WhatsApp approval status of the call-permission Content template.
// GET  -> current approval state;  POST { name, category } -> submit for WhatsApp approval.
import { connection } from "next/server";
import { config } from "@/lib/config";
import { twilioClient } from "@/lib/twilio";

export async function GET() {
  await connection();
  const sid = config.callPermissionContentSid;
  if (!sid) return Response.json({ configured: false });
  try {
    const content = twilioClient().content.v1.contents(sid);
    const [meta, approval] = await Promise.all([content.fetch(), content.approvalFetch().fetch()]);
    const whatsapp = (approval.whatsapp ?? {}) as Record<string, unknown>;
    return Response.json({
      configured: true,
      sid,
      friendlyName: meta.friendlyName,
      types: Object.keys(meta.types ?? {}),
      // "unsubmitted" when no approval request exists yet.
      status: (whatsapp.status as string) || "unsubmitted",
      name: whatsapp.name ?? null,
      category: whatsapp.category ?? null,
      rejectionReason: whatsapp.rejection_reason || null,
    });
  } catch (err) {
    return Response.json({ configured: true, sid, status: "error", error: (err as Error).message });
  }
}

export async function POST(request: Request) {
  const sid = config.callPermissionContentSid;
  if (!sid) return Response.json({ error: "CALL_PERMISSION_CONTENT_SID is not configured" }, { status: 400 });
  const body = (await request.json().catch(() => ({}))) as { name?: string; category?: string };
  const name = (body.name ?? "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
  if (!name) return Response.json({ error: "template name is required (lowercase, digits, underscores)" }, { status: 400 });
  try {
    const result = await twilioClient()
      .content.v1.contents(sid)
      .approvalCreate.create({ name, category: body.category || "UTILITY" });
    return Response.json({ ok: true, status: result.status, name: result.name, category: result.category });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 502 });
  }
}
