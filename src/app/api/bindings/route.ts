// Demo-only management API for order <-> number bindings (add auth before exposing).
import { bindings } from "@/lib/store";
import { stripChannel } from "@/lib/twilio";

export async function GET() {
  return Response.json({ bindings: bindings.list() });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const { orderId, extension, sellerNumber, buyerNumber, businessNumber, buyerPermission } = body ?? {};
  const e164 = /^\+[1-9]\d{6,14}$/;
  if (!orderId || !/^\d+$/.test(extension ?? "")) {
    return Response.json({ error: "orderId and a numeric extension are required" }, { status: 400 });
  }
  if (!e164.test(stripChannel(sellerNumber)) || !e164.test(stripChannel(buyerNumber))) {
    return Response.json({ error: "sellerNumber and buyerNumber must be E.164, e.g. +6591234567" }, { status: 400 });
  }
  const binding = bindings.create({
    orderId,
    extension,
    sellerNumber: stripChannel(sellerNumber),
    buyerNumber: stripChannel(buyerNumber),
    businessNumber: businessNumber ? stripChannel(businessNumber) : undefined,
    ...(buyerPermission ? { buyerPermission } : {}),
  });
  return Response.json({ binding }, { status: 201 });
}
