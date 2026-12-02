"use client";

import { useState } from "react";
import type { MessageKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";
import type { TemplateStatus } from "./use-twilio-status";

const APPROVAL_STYLE: Record<string, string> = {
  approved: "border-emerald-300 bg-emerald-50",
  pending: "border-amber-300 bg-amber-50",
  received: "border-amber-300 bg-amber-50",
  rejected: "border-red-300 bg-red-50",
};

const STATE_KEYS: Record<string, MessageKey> = {
  approved: "tpl.state.approved",
  pending: "tpl.state.pending",
  received: "tpl.state.received",
  rejected: "tpl.state.rejected",
  unsubmitted: "tpl.state.unsubmitted",
  error: "tpl.state.error",
};

/** Calls out that the call-permission template must be approved by WhatsApp, with its live status. */
export function TemplateApproval({
  tpl,
  onReload,
  onError,
}: {
  tpl: TemplateStatus | null;
  onReload: () => Promise<void>;
  onError: (e: string | null) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("call_permission_request");

  async function submit() {
    onError(null);
    const res = await fetch("/api/template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, category: "UTILITY" }),
    });
    if (!res.ok) onError((await res.json()).error);
    await onReload();
  }

  const status = tpl?.status ?? (tpl?.configured === false ? "notConfigured" : "checking");
  const label = t(STATE_KEYS[status] ?? (status === "notConfigured" ? "tpl.state.notConfigured" : "tpl.state.checking"));
  return (
    <section id="template" className={`rounded-xl border-2 p-5 ${APPROVAL_STYLE[status] ?? "border-amber-400 bg-amber-50"}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-2">
          <h2 className="text-lg font-semibold">
            {status === "approved" ? "✅" : "⚠️"} {t("tpl.title")}
          </h2>
          <p className="text-sm text-slate-700">
            {t("tpl.body1")} <code className="font-mono">twilio/call-to-action</code> {t("tpl.body2")}{" "}
            <code className="font-mono">VOICE_CALL_REQUEST</code>
            <b>{t("tpl.body3")}</b>
          </p>
          <p className="text-xs text-slate-500">{t("tpl.fine")}</p>
        </div>
        <div className="min-w-56 space-y-1 text-sm">
          <p>
            {t("tpl.status")}: <b className="uppercase">{label}</b>
          </p>
          {tpl?.sid && <p className="font-mono text-xs text-slate-600">{tpl.sid}</p>}
          {tpl?.name && (
            <p className="text-xs text-slate-600">
              {t("tpl.whatsappName")}: {tpl.name} · {tpl.category}
            </p>
          )}
          {tpl?.rejectionReason && <p className="text-xs text-red-700">{t("tpl.rejected", { reason: tpl.rejectionReason })}</p>}
          {tpl?.error && <p className="text-xs text-red-700">{tpl.error}</p>}
          {tpl?.configured === false && <p className="text-xs text-slate-600">{t("tpl.notConfigured")}</p>}
          {tpl?.status === "unsubmitted" && (
            <div className="flex gap-2 pt-1">
              <input className="rounded border border-slate-300 px-2 py-1 font-mono text-xs" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="rounded bg-primary px-3 py-1 text-xs font-semibold text-white" onClick={submit}>
                {t("tpl.submit")}
              </button>
            </div>
          )}
          {tpl?.configured && (
            <button className="text-xs text-primary hover:underline" onClick={() => void onReload()}>
              {t("tpl.refresh")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
