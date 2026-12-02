// Wraps every /api/twilio/* handler so the dashboard's webhook inspector sees
// each request Twilio made, what we answered, and how long it took.
import { config } from "./config";
import { webhooks } from "./store";

/** Header the local simulator adds so its traffic is labelled on the dashboard. */
export const SIMULATOR_HEADER = "x-demo-simulator";
export const isSimulated = (request: Request) => request.headers.get(SIMULATOR_HEADER) === "1";

const SUMMARY_KEYS = ["CallStatus", "DialCallStatus", "DialBridged", "Digits", "ButtonPayload", "Body"];

export function logged(handler: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const started = Date.now();
    const url = new URL(request.url);
    const rawBody = await request.clone().text();
    const params = Object.fromEntries(new URLSearchParams(rawBody));
    const headers: Record<string, string> = {};
    request.headers.forEach((v, k) => {
      headers[k] = v;
    });

    let response: Response;
    try {
      response = await handler(request);
    } catch (err) {
      response = new Response("Internal error", { status: 500 });
      console.error(`[webhook] ${url.pathname} threw`, err);
    }

    const body = await response.clone().text();
    webhooks.logInbound({
      at: new Date().toISOString(),
      endpoint: url.pathname + url.search,
      callSid: params.ParentCallSid || params.CallSid || undefined,
      summary: SUMMARY_KEYS.filter((k) => params[k]).map((k) => `${k}=${params[k]}`).join(" "),
      params,
      status: response.status,
      signature: !config.validateWebhooks ? "skipped" : response.status === 403 ? "invalid" : "valid",
      twiml: [...body.matchAll(/<([A-Z][A-Za-z]+)/g)].map((m) => m[1]).filter((v) => v !== "Response"),
      ms: Date.now() - started,
      simulated: isSimulated(request),
      raw: {
        method: request.method,
        url: (config.publicBaseUrl || url.origin) + url.pathname + url.search,
        headers,
        body: rawBody,
        responseStatus: response.status,
        responseContentType: response.headers.get("content-type") ?? "",
        responseBody: body.slice(0, 10_000),
      },
    });
    return response;
  };
}
