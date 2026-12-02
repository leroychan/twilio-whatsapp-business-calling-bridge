import { sessions } from "@/lib/store";

export async function DELETE() {
  sessions.clear();
  return new Response(null, { status: 204 });
}
