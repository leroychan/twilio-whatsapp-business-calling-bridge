import { bindings } from "@/lib/store";
import type { Binding } from "@/lib/types";

export async function PATCH(request: Request, ctx: RouteContext<"/api/bindings/[id]">) {
  const { id } = await ctx.params;
  const patch = (await request.json().catch(() => ({}))) as Partial<Binding>;
  const allowed: Partial<Binding> = {};
  if (patch.buyerPermission) {
    allowed.buyerPermission = patch.buyerPermission;
    allowed.permissionUpdatedAt = new Date().toISOString();
  }
  const binding = bindings.update(id, allowed);
  return binding ? Response.json({ binding }) : Response.json({ error: "not found" }, { status: 404 });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/bindings/[id]">) {
  const { id } = await ctx.params;
  return bindings.remove(id) ? new Response(null, { status: 204 }) : Response.json({ error: "not found" }, { status: 404 });
}
