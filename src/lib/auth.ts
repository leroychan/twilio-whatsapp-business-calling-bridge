import { config } from "./config";

/** Bearer-token check for backend -> app API calls. Open when INTERNAL_API_KEY is unset (local demo). */
export function requireApiKey(request: Request): Response | null {
  if (!config.internalApiKey) return null;
  const header = request.headers.get("authorization") ?? "";
  if (header === `Bearer ${config.internalApiKey}`) return null;
  return Response.json({ error: "unauthorized" }, { status: 401 });
}
