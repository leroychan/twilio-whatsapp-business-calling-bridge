// GET -> the webhook URLs to configure; GET ?check=1 -> also verify them against
// the live Twilio account (read-only).
import { connection } from "next/server";
import { config } from "@/lib/config";
import { checkSetup, expectedUrls } from "@/lib/setup";

export async function GET(request: Request) {
  await connection();
  const expected = expectedUrls();
  if (!new URL(request.url).searchParams.has("check")) return Response.json({ expected });
  if (!config.accountSid || !config.authToken || !config.businessNumber) {
    return Response.json({ expected, error: "missing-credentials" });
  }
  try {
    return Response.json({ expected, ...(await checkSetup()) });
  } catch (err) {
    return Response.json({ expected, error: (err as Error).message });
  }
}
