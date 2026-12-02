"use client";

import { useState } from "react";
import type { MessageKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";
import type { CheckStatus, SetupCheck, SetupKey } from "@/lib/setup";
import type { SetupResponse } from "./use-twilio-status";

const CONSOLE = {
  twimlApps: "https://console.twilio.com/us1/develop/voice/manage/twiml-apps",
  senders: "https://console.twilio.com/us1/develop/sms/senders/whatsapp-senders",
};

const STATUS_STYLE: Record<CheckStatus | "unchecked", string> = {
  ok: "bg-emerald-100 text-emerald-800",
  mismatch: "bg-red-100 text-red-800",
  missing: "bg-red-100 text-red-800",
  error: "bg-red-100 text-red-800",
  unknown: "bg-amber-100 text-amber-800",
  unchecked: "bg-slate-100 text-slate-600",
};

interface Step {
  key: SetupKey;
  url?: string;
  method?: string;
  console?: string;
  optional?: boolean;
}

/** Tells the user exactly which URL goes into which Twilio Console field, and verifies it. */
export function SetupGuide({
  publicBaseUrl,
  data,
  checking,
  onCheck,
}: {
  publicBaseUrl: string | null;
  data: SetupResponse | null;
  checking: boolean;
  onCheck: () => void;
}) {
  const { t } = useI18n();

  if (!data) return null;
  const e = data.expected;
  const steps: Step[] = [
    { key: "createApp", console: CONSOLE.twimlApps },
    { key: "voiceUrl", url: e.voiceUrl, method: "HTTP POST", console: CONSOLE.twimlApps },
    { key: "statusCallback", url: e.statusCallback, method: "HTTP POST", console: CONSOLE.twimlApps },
    { key: "senderVoiceApp", console: CONSOLE.senders },
    { key: "messagingWebhook", url: e.messagingWebhook, method: "HTTP POST", console: CONSOLE.senders },
    { key: "eventsWebhook", url: e.eventsWebhook, method: "HTTP POST (JSON)", optional: true },
  ];
  const found = (key: SetupKey) => data.checks?.find((c) => c.key === key);
  // "Create a TwiML App" is derived: done once the sender's app points at this app.
  const appCheck = (): SetupCheck | undefined => {
    if (!data.checks) return undefined;
    if (found("senderVoiceApp")?.status !== "ok") return { key: "createApp", status: "missing" };
    return { key: "createApp", status: found("voiceUrl")?.status === "ok" ? "ok" : "mismatch" };
  };
  const check = (key: SetupKey) => (key === "createApp" ? appCheck() : found(key));
  const s = (key: SetupKey, part: string) => t(`setup.step.${key}.${part}` as MessageKey);

  return (
    <section id="setup" className="rounded-xl border-2 border-indigo-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-1">
          <h2 className="text-lg font-semibold">🔧 {t("setup.title")}</h2>
          <p className="text-sm text-slate-600">{t("setup.intro")}</p>
        </div>
        <div className="text-right">
          <button
            className="rounded-md bg-ink px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
            disabled={checking}
            onClick={onCheck}
          >
            {checking ? t("setup.checking") : t("setup.check")}
          </button>
          <p className="mt-1 max-w-64 text-xs text-slate-500">{t("setup.checkHint")}</p>
        </div>
      </div>

      {!publicBaseUrl && <p className="mt-4 rounded-md bg-red-50 px-4 py-2 text-sm text-red-800">{t("setup.noPublicUrl")}</p>}
      {data.error && (
        <p className="mt-4 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-900">
          {data.error === "missing-credentials" ? t("setup.missingCredentials") : t("setup.checkFailed", { error: data.error })}
        </p>
      )}
      {data.appName && <p className="mt-3 text-sm text-slate-600">{t("setup.connectedApp", { name: data.appName })}</p>}

      <ol className="mt-4 space-y-3">
        {steps.map((step, i) => {
          const c = check(step.key);
          const status = step.optional ? undefined : (c?.status ?? "unchecked");
          return (
            <li key={step.key} className="rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
                <h3 className="font-semibold">{s(step.key, "title")}</h3>
                {step.optional && <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{t("setup.optional")}</span>}
                {status && (
                  <span className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>{t(`setup.status.${status}` as MessageKey)}</span>
                )}
                {step.console && (
                  <a className="ml-auto text-xs text-primary hover:underline" href={step.console} target="_blank" rel="noreferrer">
                    {t("setup.openConsole")} ↗
                  </a>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600">{s(step.key, "why")}</p>
              <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">{t("setup.where")}</dt>
                <dd>{s(step.key, "where")}</dd>
                <dt className="text-slate-500">{t("setup.field")}</dt>
                <dd className="font-medium">{s(step.key, "field")}</dd>
                {step.method && (
                  <>
                    <dt className="text-slate-500">{t("setup.method")}</dt>
                    <dd className="font-mono text-xs leading-5">{step.method}</dd>
                  </>
                )}
                <dt className="text-slate-500">{t("setup.value")}</dt>
                <dd>{step.url ? <CopyField value={step.url} /> : s(step.key, "value")}</dd>
                {c?.actual && c.status !== "ok" && (
                  <>
                    <dt className="text-slate-500">{t("setup.current")}</dt>
                    <dd className="font-mono text-xs leading-5 break-all text-red-700">{c.actual}</dd>
                  </>
                )}
                {c?.detail && (
                  <>
                    <dt />
                    <dd className="text-xs text-red-700">{c.detail}</dd>
                  </>
                )}
                {step.key === "createApp" && c?.status === "mismatch" && data.appName && (
                  <>
                    <dt />
                    <dd className="text-xs text-red-700">{t("setup.step.createApp.otherApp", { name: data.appName })}</dd>
                  </>
                )}
                {c?.hint && (
                  <>
                    <dt />
                    <dd className="rounded bg-red-50 px-2 py-1 text-xs text-red-800">{t(`setup.hint.${c.hint.code}`, c.hint.vars)}</dd>
                  </>
                )}
                {step.key === "messagingWebhook" && c?.status === "unknown" && (
                  <>
                    <dt />
                    <dd className="text-xs text-amber-800">{t("setup.unknownMessaging")}</dd>
                  </>
                )}
              </dl>
            </li>
          );
        })}
      </ol>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-slate-600">{t("setup.automatic")}</summary>
        <ul className="mt-2 space-y-0.5 pl-4 font-mono text-xs text-slate-500">
          {e.automatic.map((u) => (
            <li key={u}>{u}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function CopyField({ value }: { value: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs break-all">{value}</code>
      <button
        className="shrink-0 rounded border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? t("setup.copied") : t("setup.copy")}
      </button>
    </span>
  );
}
