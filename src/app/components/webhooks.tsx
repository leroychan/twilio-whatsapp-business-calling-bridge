"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/use-i18n";
import type { DashboardState } from "./types";

type Tab = "inbound" | "deliveries" | "inbox";

const codeStyle = (status: number | string) =>
  typeof status === "number" && status < 300
    ? "bg-emerald-100 text-emerald-800"
    : typeof status === "number" && status < 400
      ? "bg-slate-100"
      : "bg-red-100 text-red-800";

/** Built-in webhook inspector: what Twilio sent us, what we sent your backend, and what the inbox received. */
export function Webhooks({
  data,
  onClear,
  masked,
}: {
  data: DashboardState["webhooks"];
  onClear: () => void;
  masked: boolean;
}) {
  const { t, locale } = useI18n();
  const [tab, setTab] = useState<Tab>("inbound");
  const time = (at: string) => new Date(at).toLocaleTimeString(locale);
  const tabs: [Tab, number][] = [
    ["inbound", data.inbound.length],
    ["deliveries", data.deliveries.length],
    ["inbox", data.inbox.length],
  ];
  const rows = tab === "inbound" ? data.inbound : tab === "deliveries" ? data.deliveries : data.inbox;

  return (
    <section className="rounded-xl bg-white p-5 shadow-sm lg:h-full lg:overflow-y-auto">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("wh.title")}</h2>
        <div className="flex items-center gap-1 text-sm">
          {tabs.map(([key, count]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1 ${tab === key ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {t(`wh.tab.${key}`)} <span className="opacity-60">({count})</span>
            </button>
          ))}
          <button className="ml-3 text-xs text-slate-500 hover:underline" onClick={onClear}>
            {t("wh.clear")}
          </button>
        </div>
      </div>
      <p className="mb-3 text-xs text-slate-500">{t(`wh.desc.${tab}`)}</p>
      {masked && tab === "inbound" && <p className="mb-3 text-xs text-amber-800">{t("wh.maskNote")}</p>}

      <div className="space-y-1 font-mono text-xs">
        {tab === "inbound" &&
          data.inbound.map((w) => (
            <details key={w.id} className="rounded border border-slate-100 px-3 py-1.5 open:bg-slate-50">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-slate-400">{time(w.at)}</span>
                {w.simulated && <span className="rounded bg-violet-100 px-1.5 font-sans text-violet-800">{t("calls.simulated")}</span>}
                <span className={`rounded px-1.5 ${codeStyle(w.status)}`}>{w.status}</span>
                <span className="font-semibold">{w.endpoint.split("?")[0]}</span>
                <span className="text-slate-600">{w.summary}</span>
                {w.twiml.length > 0 && <span className="text-indigo-700">→ {w.twiml.join(", ")}</span>}
                <span className={w.signature === "invalid" ? "text-red-700" : "text-slate-400"}>{t("wh.sig", { value: w.signature })}</span>
                <span className="text-slate-400">{w.ms}ms</span>
              </summary>
              <RawExchange entry={w} />
            </details>
          ))}
        {tab === "deliveries" &&
          data.deliveries.map((d) => (
            <details key={d.id} className="rounded border border-slate-100 px-3 py-1.5 open:bg-slate-50">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3">
                <span className="text-slate-400">{time(d.at)}</span>
                <span className={`rounded px-1.5 ${codeStyle(d.status)}`}>{d.status}</span>
                <span className="font-semibold">{d.type}</span>
                <span className="text-slate-600">→ {d.target === "built-in inbox" ? t("wh.tab.inbox") : d.target}</span>
                {d.error && <span className="text-red-700">{d.error}</span>}
                <span className="text-slate-400">{d.ms}ms</span>
              </summary>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-slate-600">{JSON.stringify(d.payload, null, 2)}</pre>
            </details>
          ))}
        {tab === "inbox" &&
          data.inbox.map((i) => (
            <details key={i.id} className="rounded border border-slate-100 px-3 py-1.5 open:bg-slate-50">
              <summary className="flex cursor-pointer flex-wrap items-center gap-x-3">
                <span className="text-slate-400">{time(i.at)}</span>
                <span className="font-semibold">{(i.body as { type?: string })?.type ?? "payload"}</span>
                <span className="text-slate-600">{t("wh.from", { source: i.source })}</span>
              </summary>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-slate-600">{JSON.stringify(i.body, null, 2)}</pre>
            </details>
          ))}
        {rows.length === 0 && <p className="font-sans text-sm text-slate-500">{t("wh.empty")}</p>}
      </div>
    </section>
  );
}

/** The HTTP exchange exactly as received and answered. */
function RawExchange({ entry }: { entry: DashboardState["webhooks"]["inbound"][number] }) {
  const { t } = useI18n();
  const raw = entry.raw;
  if (!raw) return null;
  const head = Object.entries(raw.headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
  return (
    <div className="mt-2 space-y-2 text-slate-700">
      <div>
        <p className="font-sans font-semibold text-slate-500">{t("wh.rawRequest")}</p>
        <pre className="overflow-x-auto rounded bg-white p-2 break-all whitespace-pre-wrap">{`${raw.method} ${raw.url}\n${head}\n\n${raw.body}`}</pre>
      </div>
      <div>
        <p className="font-sans font-semibold text-slate-500">{t("wh.decoded")}</p>
        <pre className="overflow-x-auto rounded bg-white p-2 whitespace-pre-wrap">{JSON.stringify(entry.params, null, 2)}</pre>
      </div>
      <div>
        <p className="font-sans font-semibold text-slate-500">{t("wh.response")}</p>
        <pre className="overflow-x-auto rounded bg-white p-2 whitespace-pre-wrap">{`HTTP ${raw.responseStatus}${raw.responseContentType ? `\nContent-Type: ${raw.responseContentType}` : ""}\n\n${raw.responseBody}`}</pre>
      </div>
    </div>
  );
}
