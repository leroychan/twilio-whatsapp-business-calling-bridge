import { webhooks } from "@/lib/store";

export async function DELETE() {
  webhooks.clear();
  return new Response(null, { status: 204 });
}
