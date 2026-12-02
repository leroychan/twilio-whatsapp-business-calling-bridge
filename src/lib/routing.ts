// Routing decision: (caller, called business number, extension) -> order + buyer.
// This is the only business logic your platform owns; everything else is Twilio.
import { bindings } from "./store";
import type { Binding } from "./types";

export type RouteResult =
  | { ok: true; binding: Binding }
  | { ok: false; reason: "ORDER_NOT_FOUND" | "NO_PERMISSION"; binding?: Binding };

export function resolveRoute(input: { sellerNumber: string; businessNumber: string; extension: string }): RouteResult {
  const binding = bindings
    .list()
    .find(
      (b) =>
        b.extension === input.extension &&
        // The caller must be the seller on the order, so an extension alone can't reach a buyer.
        b.sellerNumber === input.sellerNumber &&
        (!b.businessNumber || b.businessNumber === input.businessNumber),
    );
  if (!binding) return { ok: false, reason: "ORDER_NOT_FOUND" };
  // Only an explicit rejection blocks the call. "unknown" and "pending" are attempted:
  // the buyer may have accepted without the reply reaching us, and Meta/Twilio fail
  // the leg (DialCallStatus=failed) if permission really is missing.
  if (binding.buyerPermission === "rejected") {
    return { ok: false, reason: "NO_PERMISSION", binding };
  }
  return { ok: true, binding };
}
