// Call progress for both legs:
//  - leg=buyer : <WhatsApp statusCallback> (initiated/ringing/answered/completed)
//  - leg=seller: the TwiML App's Status Callback URL (fires when the seller's call ends)
import { emit } from "@/lib/events";
import { sessions } from "@/lib/store";
import { parseTwilioWebhook } from "@/lib/twilio";
import { logged } from "@/lib/webhook-log";

export const POST = logged(handle);

async function handle(request: Request) {
  const parsed = await parseTwilioWebhook(request);
  if (!parsed.ok) return parsed.response;
  const p = parsed.params;
  const leg = parsed.query.get("leg") ?? (p.ParentCallSid ? "buyer" : "seller");

  if (leg === "buyer") {
    const parentSid = p.ParentCallSid || sessions.parentOf(p.CallSid);
    if (!parentSid) return new Response(null, { status: 204 });
    sessions.linkChild(p.CallSid, parentSid);
    const base = { buyerCallSid: p.CallSid, orderId: parsed.query.get("orderId"), sequence: Number(p.SequenceNumber ?? 0) };

    switch (p.CallStatus) {
      case "ringing":
        emit(parentSid, "buyer.ringing", base);
        break;
      case "in-progress":
        sessions.update(parentSid, { status: "connected" });
        // Bridging follows the whisper; call.outcome.bridged (from DialBridged) is authoritative.
        emit(parentSid, "buyer.answered", base);
        break;
      case "initiated":
      case "queued":
        break;
      default: // completed | busy | no-answer | failed | canceled
        emit(parentSid, "buyer.leg_completed", { ...base, status: p.CallStatus, duration: Number(p.CallDuration ?? 0) });
    }
    return new Response(null, { status: 204 });
  }

  // Seller leg finished: close the session. <Dial action> normally sets the outcome
  // first; fill one in for calls that ended before a dial completed.
  const session = sessions.get(p.CallSid);
  if (session && ["completed", "busy", "failed", "no-answer", "canceled"].includes(p.CallStatus)) {
    if (!session.outcome) {
      const outcome = session.status === "dialing-buyer" ? "CANCELED" : session.status === "connected" ? "CONNECTED" : "SELLER_HUNG_UP_IN_IVR";
      sessions.update(p.CallSid, { outcome, hangupBy: outcome === "CONNECTED" ? "seller" : undefined });
      emit(p.CallSid, "call.outcome", { outcome, orderId: session.orderId, source: "seller-status-callback" });
    }
    sessions.update(p.CallSid, { status: "ended", endedAt: new Date().toISOString() });
    emit(p.CallSid, "call.completed", {
      orderId: session.orderId,
      outcome: session.outcome,
      hangupBy: session.hangupBy,
      talkSeconds: session.talkSeconds,
      totalSeconds: Number(p.CallDuration ?? 0),
    });
  }
  return new Response(null, { status: 204 });
}
