import { db } from "@/lib/store";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { maskNumbers?: boolean };
  if (typeof body.maskNumbers === "boolean") db.settings.maskNumbers = body.maskNumbers;
  return Response.json({ settings: db.settings });
}
