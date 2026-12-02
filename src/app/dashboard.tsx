"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { LANGUAGES, type Lang } from "@/i18n/messages";
import { useI18n } from "@/i18n/use-i18n";
import { Bindings } from "./components/bindings";
import { Calls } from "./components/calls";
import { computeSteps, GettingStarted, type TabId } from "./components/getting-started";
import { SetupGuide } from "./components/setup-guide";
import { TemplateApproval } from "./components/template-approval";
import type { DashboardState } from "./components/types";
import { useTwilioStatus } from "./components/use-twilio-status";
import { Webhooks } from "./components/webhooks";

const TABS: TabId[] = ["live", "start", "setup", "orders"];

// The active tab lives in the URL hash (#live, #setup, ...) so it survives reloads and can be linked.
const subscribeHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
const setHash = (tab: TabId) => {
  history.pushState(null, "", `#${tab}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
};
const readHash = (): TabId | null => {
  const h = location.hash.slice(1) as TabId;
  return TABS.includes(h) ? h : null;
};

export default function Dashboard() {
  const { t, lang, setLang } = useI18n();
  const [state, setState] = useState<DashboardState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hashTab = useSyncExternalStore(subscribeHash, readHash, () => null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/state", { cache: "no-store" });
    setState(await res.json());
  }, []);

  useEffect(() => {
    // Polling keeps the sample dependency-free; use SSE/websockets in production.
    const tick = () => void refresh();
    tick();
    const timer = setInterval(tick, 2000);
    return () => clearInterval(timer);
  }, [refresh]);

  // Re-run the Twilio checks when the relevant config changes (e.g. after editing .env.local).
  const configKey = state ? [state.config.publicBaseUrl, state.config.businessNumber, state.config.callPermissionContentSidValue].join("|") : "";
  const twilio = useTwilioStatus(configKey);

  async function call(url: string, init: RequestInit) {
    setError(null);
    const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error ?? res.statusText);
    await refresh();
  }

  if (!state) return <main className="p-10 text-slate-500">{t("app.loading")}</main>;
  const { config } = state;
  const steps = computeSteps(state, twilio.setup, twilio.template);
  const done = steps.filter((s) => s.state === "done").length;
  // First visit: open "Get started" until setup is complete, then go straight to the live demo.
  const tab: TabId = hashTab ?? (done < steps.length - 1 ? "start" : "live");
  const go = setHash;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[96rem] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- static SVG logo */}
            <img src="/twilio-logo.svg" alt="Twilio" width={88} height={32} className="h-8 w-auto shrink-0" />
            <div className="min-w-0 border-l border-slate-200 pl-3">
              <p className="text-xs font-semibold tracking-wide text-brand uppercase">{t("app.eyebrow")}</p>
              <h1 className="truncate text-lg font-bold">{t("app.title")}</h1>
            </div>
          </div>
          <nav className="flex gap-1 text-sm">
            {TABS.map((id) => (
              <button
                key={id}
                onClick={() => go(id)}
                className={`rounded-md px-3 py-1.5 font-medium ${tab === id ? "bg-ink text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {t(`tab.${id}`)}
                {id === "start" && done < steps.length && (
                  <span className={`ml-1.5 rounded-full px-1.5 text-xs ${tab === id ? "bg-white/20" : "bg-red-100 text-red-700"}`}>
                    {done}/{steps.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-1.5" title={t("app.maskHint")}>
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={state.settings.maskNumbers}
                onChange={(e) => call("/api/settings", { method: "POST", body: JSON.stringify({ maskNumbers: e.target.checked }) })}
              />
              {t("app.mask")}
            </label>
            <select
              aria-label={t("app.language")}
              className="rounded-md border border-slate-300 bg-white px-2 py-1"
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
            >
              {Object.entries(LANGUAGES).map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[96rem] flex-1 px-6 py-5">
        {error && <p className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

        {tab === "live" && (
          // Calls and webhooks side by side; each panel scrolls on its own so the page doesn't.
          <div className="grid gap-4 lg:h-[calc(100vh-7.5rem)] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Calls sessions={state.sessions} onClear={() => call("/api/sessions", { method: "DELETE" })} />
            <Webhooks
              data={state.webhooks}
              masked={state.settings.maskNumbers}
              onClear={() => call("/api/webhooks", { method: "DELETE" })}
            />
          </div>
        )}

        {tab === "start" && (
          <div className="mx-auto max-w-4xl space-y-4">
            <p className="text-slate-600">
              {t("app.introBefore")} <code className="font-mono text-sm">&lt;Dial&gt;&lt;WhatsApp&gt;</code>
              {t("app.introAfter")}
            </p>
            <GettingStarted steps={steps} onGo={go} />
          </div>
        )}

        {tab === "setup" && (
          <div className="mx-auto max-w-5xl space-y-6">
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label={t("stat.sender")} value={config.businessNumber ?? t("stat.notSet")} ok={!!config.businessNumber} />
              <Stat
                label={t("stat.credentials")}
                value={config.accountSid && config.authToken ? t("stat.configured") : t("stat.missing")}
                ok={config.accountSid && config.authToken}
              />
              <Stat label={t("stat.publicUrl")} value={config.publicBaseUrl ?? t("stat.notSet")} ok={!!config.publicBaseUrl} />
              <Stat label={t("stat.routingMode")} value={config.routingMode} ok />
              <Stat label={t("stat.signatures")} value={config.validateWebhooks ? t("stat.validated") : t("stat.notValidated")} ok={config.validateWebhooks} />
              <Stat
                label={t("stat.template")}
                value={config.callPermissionContentSid ? t("stat.configured") : t("stat.notSet")}
                ok={config.callPermissionContentSid}
              />
              <Stat label={t("stat.eventsWebhook")} value={config.eventsWebhookUrl ?? t("stat.builtinInbox")} ok />
            </section>
            <SetupGuide publicBaseUrl={config.publicBaseUrl} data={twilio.setup} checking={twilio.checking} onCheck={() => void twilio.checkSetup()} />
            <TemplateApproval tpl={twilio.template} onReload={twilio.loadTemplate} onError={setError} />
          </div>
        )}

        {tab === "orders" && (
          <div className="mx-auto max-w-5xl">
            <Bindings bindings={state.bindings} canRequestPermission={config.callPermissionContentSid} call={call} />
          </div>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="rounded-lg bg-white px-4 py-3 shadow-sm">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`truncate text-sm font-medium ${ok ? "" : "text-red-700"}`} title={value}>
        {value}
      </p>
    </div>
  );
}
