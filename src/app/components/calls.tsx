"use client";

import type { MessageKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";
import type { CallSession } from "@/lib/types";

const OUTCOME_STYLE: Record<string, string> = {
  CONNECTED: "bg-emerald-100 text-emerald-800",
  NO_ANSWER: "bg-amber-100 text-amber-800",
  BUSY: "bg-amber-100 text-amber-800",
  CANCELED: "bg-slate-200 text-slate-700",
};

export function Calls({ sessions, onClear }: { sessions: CallSession[]; onClear: () => void }) {
  const { t, locale } = useI18n();
  return (
    <section className="rounded-xl bg-white p-5 shadow-sm lg:h-full lg:overflow-y-auto">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t("calls.title")}</h2>
        {sessions.length > 0 && (
          <button className="text-xs text-slate-500 hover:underline" onClick={onClear}>
            {t("calls.clear")}
          </button>
        )}
      </div>
      {sessions.length === 0 && (
        <p className="text-sm text-slate-500">
          {t("calls.emptyBefore")} <code className="font-mono">npm run simulate</code>.
        </p>
      )}
      <div className="space-y-3">
        {sessions.map((s, idx) => (
          // Newest call open by default; older ones collapsed to keep the panel short.
          <details key={s.callSid} open={idx === 0} className="rounded-lg border border-slate-200 p-3">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {s.simulated && <span className="rounded bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">{t("calls.simulated")}</span>}
              <span className="text-xs text-slate-400">{new Date(s.startedAt).toLocaleTimeString(locale)}</span>
              <span>
                <b>{s.sellerNumber}</b> → {s.buyerNumber ?? "?"}
              </span>
              {s.orderId && <span className="text-slate-600">{t("calls.order", { id: s.orderId })}</span>}
              <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{t(`status.${s.status}`)}</span>
              {s.outcome && (
                <span title={s.outcome} className={`rounded px-2 py-0.5 text-xs font-semibold ${OUTCOME_STYLE[s.outcome] ?? "bg-red-100 text-red-800"}`}>
                  {t(`outcome.${s.outcome}` as MessageKey)}
                  {s.hangupBy && ` · ${t(`calls.hungUp.${s.hangupBy}`)}`}
                  {s.talkSeconds !== undefined && ` · ${t("calls.seconds", { n: s.talkSeconds })}`}
                </span>
              )}
            </summary>
            <p className="mt-2 font-mono text-xs text-slate-400">{s.callSid}</p>
            <ol className="mt-2 space-y-1 border-l-2 border-slate-100 pl-3 font-mono text-xs">
              {s.events.map((e, i) => (
                <li key={i}>
                  <span className="text-slate-400">{new Date(e.at).toLocaleTimeString(locale)}</span> <span className="font-semibold">{e.type}</span>{" "}
                  <span className="break-all text-slate-500">{e.data ? JSON.stringify(e.data) : ""}</span>
                </li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </section>
  );
}
