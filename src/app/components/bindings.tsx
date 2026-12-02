"use client";

import { useState } from "react";
import type { MessageKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";
import type { Binding, Permission } from "@/lib/types";

const PERMISSION_STYLE: Record<Permission, string> = {
  granted: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  rejected: "bg-red-100 text-red-800",
  unknown: "bg-slate-200 text-slate-700",
};

export function Bindings({
  bindings,
  canRequestPermission,
  call,
}: {
  bindings: Binding[];
  canRequestPermission: boolean;
  call: (url: string, init: RequestInit) => Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <section className="rounded-xl bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-lg font-semibold">{t("bind.title")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="py-2 pr-4">{t("bind.order")}</th>
              <th className="py-2 pr-4">{t("bind.extension")}</th>
              <th className="py-2 pr-4">{t("bind.seller")}</th>
              <th className="py-2 pr-4">{t("bind.buyer")}</th>
              <th className="py-2 pr-4">{t("bind.permission")}</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {bindings.map((b) => (
              <tr key={b.id} className="border-t border-slate-100">
                <td className="py-2 pr-4 font-medium">{b.orderId}</td>
                <td className="py-2 pr-4 font-mono">{b.extension}</td>
                <td className="py-2 pr-4 font-mono">{b.sellerNumber}</td>
                <td className="py-2 pr-4 font-mono">{b.buyerNumber}</td>
                <td className="py-2 pr-4">
                  <select
                    className={`rounded px-2 py-1 text-xs font-medium ${PERMISSION_STYLE[b.buyerPermission]}`}
                    value={b.buyerPermission}
                    onChange={(e) => call(`/api/bindings/${b.id}`, { method: "PATCH", body: JSON.stringify({ buyerPermission: e.target.value }) })}
                  >
                    {(["unknown", "pending", "granted", "rejected"] as const).map((p) => (
                      <option key={p} value={p}>
                        {t(`perm.${p}`)}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="space-x-3 py-2 text-right whitespace-nowrap">
                  <button
                    className="text-primary hover:underline disabled:opacity-40"
                    disabled={!canRequestPermission}
                    title={canRequestPermission ? "" : t("bind.needsTemplate")}
                    onClick={() => call(`/api/bindings/${b.id}/permission-request`, { method: "POST" })}
                  >
                    {t("bind.requestPermission")}
                  </button>
                  <button className="text-slate-500 hover:underline" onClick={() => call(`/api/bindings/${b.id}`, { method: "DELETE" })}>
                    {t("bind.delete")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <AddBinding onAdd={(body) => call("/api/bindings", { method: "POST", body: JSON.stringify(body) })} />
    </section>
  );
}

function AddBinding({ onAdd }: { onAdd: (b: Record<string, string>) => void }) {
  const { t } = useI18n();
  const empty = { orderId: "", extension: "", sellerNumber: "", buyerNumber: "" };
  const [form, setForm] = useState(empty);
  const field = (key: keyof typeof form, placeholder: MessageKey) => (
    <input
      className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
      placeholder={t(placeholder)}
      value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}
    />
  );
  return (
    <form
      className="mt-4 flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(form);
        setForm(empty);
      }}
    >
      {field("orderId", "bind.ph.order")}
      {field("extension", "bind.ph.extension")}
      {field("sellerNumber", "bind.ph.seller")}
      {field("buyerNumber", "bind.ph.buyer")}
      <button className="rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-white">{t("bind.add")}</button>
    </form>
  );
}
