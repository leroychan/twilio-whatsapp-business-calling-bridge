"use client";

import type { MessageKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";
import type { DashboardState } from "./types";
import type { SetupResponse, TemplateStatus } from "./use-twilio-status";

// Placeholder numbers seeded when DEMO_SELLER_NUMBER / DEMO_BUYER_NUMBER are unset.
const PLACEHOLDERS = ["+15005550001", "+15005550002", "+15*****0001", "+15*****0002"];

type StepState = "done" | "todo" | "warn";
export type TabId = "live" | "start" | "setup" | "orders";

interface StepInfo {
  key: string;
  state: StepState;
  vars?: Record<string, string>;
  tab?: TabId;
}

/** The demo checklist, derived from live config, Twilio checks and app data. */
export function computeSteps(state: DashboardState, setup: SetupResponse | null, template: TemplateStatus | null): StepInfo[] {
  const { config, bindings, sessions } = state;

  const check = (key: string) => setup?.checks?.find((c) => c.key === key)?.status;
  const core = ["senderVoiceApp", "voiceUrl", "statusCallback"].map(check);
  const webhooks: StepState = core.every((s) => s === "ok") ? (check("messagingWebhook") === "ok" ? "done" : "warn") : "todo";
  const realBinding = bindings.find((b) => !PLACEHOLDERS.includes(b.sellerNumber) && !PLACEHOLDERS.includes(b.buyerNumber));
  const granted = bindings.find((b) => b.buyerPermission === "granted");
  const target = granted ?? realBinding ?? bindings[0];
  const realCall = sessions.find((s) => !s.simulated);
  const connected = sessions.find((s) => !s.simulated && s.outcome === "CONNECTED");

  return [
    { key: "env", state: config.accountSid && config.authToken && config.businessNumber && config.publicBaseUrl ? "done" : "todo" },
    { key: "webhooks", state: webhooks, tab: "setup" },
    { key: "template", state: template?.status === "approved" ? "done" : "todo", tab: "setup" },
    { key: "binding", state: realBinding ? "done" : "todo", tab: "orders" },
    { key: "permission", state: granted ? "done" : "todo", tab: "orders" },
    {
      key: "call",
      tab: "live",
      state: connected ? "done" : realCall ? "warn" : "todo",
      vars: {
        sender: config.businessNumber ?? "—",
        seller: target?.sellerNumber ?? "—",
        ext: target?.extension ?? "—",
      },
    },
  ];
}

/** "Start here": what the customer must do next to run the demo, with live progress. */
export function GettingStarted({ steps, onGo }: { steps: StepInfo[]; onGo: (tab: TabId) => void }) {
  const { t } = useI18n();
  const current = steps.findIndex((s) => s.state !== "done");
  const doneCount = steps.filter((s) => s.state === "done").length;

  return (
    <section className="rounded-xl border-2 border-brand/40 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold">🚀 {t("gs.title")}</h2>
        <span className="text-sm text-slate-500">{t("gs.progress", { done: doneCount, total: steps.length })}</span>
      </div>
      <p className="mt-1 text-sm text-slate-600">{t("gs.intro")}</p>

      <ol className="mt-4 space-y-2">
        {steps.map((step, i) => {
          const isCurrent = i === current;
          const icon = step.state === "done" ? "✅" : step.state === "warn" ? "⚠️" : isCurrent ? "👉" : "⬜";
          return (
            <li
              key={step.key}
              className={`flex gap-3 rounded-lg px-4 py-3 ${isCurrent ? "bg-red-50 ring-2 ring-brand/40" : step.state === "done" ? "bg-emerald-50/60" : "bg-slate-50"}`}
            >
              <span className="text-lg leading-6">{icon}</span>
              <div className="min-w-0 flex-1">
                <p className={`font-semibold ${step.state === "done" ? "text-slate-500 line-through decoration-slate-300" : ""}`}>
                  {i + 1}. {t(`gs.${step.key}.title` as MessageKey)}
                </p>
                {step.state !== "done" && (
                  <p className="mt-0.5 text-sm text-slate-700">
                    {t(`gs.${step.key}.todo` as MessageKey, step.vars)}
                    {step.state === "warn" && <span className="block text-amber-800">{t(`gs.${step.key}.warn` as MessageKey)}</span>}
                  </p>
                )}
              </div>
              {step.tab && step.state !== "done" && (
                <button onClick={() => onGo(step.tab!)} className="self-center text-sm whitespace-nowrap text-primary hover:underline">
                  {t("gs.go")} →
                </button>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 rounded-md bg-slate-50 px-4 py-2 text-sm text-slate-600">
        💡 {t("gs.simulateTip")} <code className="font-mono">npm run simulate -- connected</code>
      </p>
    </section>
  );
}
