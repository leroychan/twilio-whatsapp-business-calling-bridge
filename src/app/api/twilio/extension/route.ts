// Step 2: the backend receives the extension and identifies the order and buyer.
import { after } from "next/server";
import { config } from "@/lib/config";
import { emit } from "@/lib/events";
import { connectLiveCall, gatherExtensionTwiml, hangupLiveCall, holdTwiml, sayAndHangup, startDial } from "@/lib/flow";
import { resolveRoute } from "@/lib/routing";
import { sessions } from "@/lib/store";
import { parseTwilioWebhook, stripChannel, twimlResponse } from "@/lib/twilio";
import type { Outcome } from "@/lib/types";
import { logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const { CallSid, From, To, Digits = "" } = parsed.params;
  const attempt = Number(parsed.query.get("attempt") ?? "1");

  const session = sessions.getOrCreate(CallSid, {
    sellerNumber: stripChannel(From),
    businessNumber: stripChannel(To) || config.businessNumber,
  });
  sessions.update(CallSid, { extensionAttempts: attempt, extension: Digits || undefined });

  const retryOrFail = (reprompt: string, outcome: Outcome, goodbye: string) => {
    if (attempt < config.maxExtensionAttempts) {
      return twimlResponse(gatherExtensionTwiml(attempt + 1, reprompt));
    }
    finish(CallSid, outcome);
    return twimlResponse(sayAndHangup(goodbye));
  };

  if (Digits.length === 0) {
    emit(CallSid, "extension.invalid", { attempt, digits: Digits });
    return retryOrFail("We didn't receive an extension.", "NO_EXTENSION", "We didn't receive an extension. Goodbye.");
  }
  emit(CallSid, "extension.collected", { attempt, extension: Digits, from: session.sellerNumber, to: session.businessNumber });

  if (config.routingMode === "external") {
    // Your backend got `extension.collected` and will call POST /api/calls/{CallSid}/connect.
    sessions.update(CallSid, { status: "on-hold" });
    return twimlResponse(holdTwiml(0));
  }

  const route = resolveRoute({ sellerNumber: session.sellerNumber, businessNumber: session.businessNumber, extension: Digits });

  if (!route.ok && route.reason === "ORDER_NOT_FOUND") {
    emit(CallSid, "order.not_found", { extension: Digits, attempt });
    return retryOrFail(
      "We couldn't find an order with that extension.",
      "ORDER_NOT_FOUND",
      "We couldn't find an order with that extension. Goodbye.",
    );
  }

  if (!route.ok) {
    const binding = route.binding!;
    sessions.update(CallSid, { orderId: binding.orderId, bindingId: binding.id, buyerNumber: binding.buyerNumber });
    // The buyer declined calls; re-asking is the business's decision, not the IVR's.
    emit(CallSid, "buyer.permission_missing", { orderId: binding.orderId, permission: binding.buyerPermission });
    finish(CallSid, "NO_PERMISSION");
    return twimlResponse(sayAndHangup("The buyer has not allowed WhatsApp calls. Please contact them by message instead. Goodbye."));
  }

  const { binding } = route;
  emit(CallSid, "order.identified", { orderId: binding.orderId, buyerNumber: binding.buyerNumber });

  if (config.routingMode === "async") {
    // Same mechanism an external backend would use in "external" mode, driven by our own router.
    sessions.update(CallSid, { status: "on-hold", orderId: binding.orderId, bindingId: binding.id });
    after(async () => {
      try {
        await connectLiveCall(sessions.get(CallSid)!, binding);
      } catch (err) {
        console.error("connectLiveCall failed", err);
        finish(CallSid, "FAILED");
        await hangupLiveCall(CallSid, "Sorry, we couldn't connect your call. Goodbye.").catch(() => {});
      }
    });
    return twimlResponse(holdTwiml(0));
  }

  return twimlResponse(startDial(session, binding));
}

function finish(callSid: string, outcome: Outcome) {
  sessions.update(callSid, { outcome });
  emit(callSid, "call.outcome", { outcome, orderId: sessions.get(callSid)?.orderId });
}
