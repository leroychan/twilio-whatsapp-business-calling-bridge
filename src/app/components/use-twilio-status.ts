"use client";

// Setup-check and template-approval status, fetched once and shared by the
// "Start here" checklist, the setup guide and the template banner.
import { useCallback, useEffect, useState } from "react";
import type { SetupCheck } from "@/lib/setup";

export interface SetupResponse {
  expected: Record<"voiceUrl" | "statusCallback" | "messagingWebhook" | "eventsWebhook", string> & { automatic: string[] };
  checks?: SetupCheck[];
  appName?: string;
  error?: string;
}

export interface TemplateStatus {
  configured: boolean;
  sid?: string;
  status?: string;
  name?: string | null;
  category?: string | null;
  rejectionReason?: string | null;
  error?: string;
}

export function useTwilioStatus(configKey: string) {
  const [setup, setSetup] = useState<SetupResponse | null>(null);
  const [template, setTemplate] = useState<TemplateStatus | null>(null);
  const [checking, setChecking] = useState(false);

  const checkSetup = useCallback(async () => {
    setChecking(true);
    try {
      setSetup(await (await fetch("/api/setup?check=1", { cache: "no-store" })).json());
    } finally {
      setChecking(false);
    }
  }, []);
  const loadTemplate = useCallback(async () => {
    setTemplate(await (await fetch("/api/template", { cache: "no-store" })).json());
  }, []);

  useEffect(() => {
    // Both are read-only Twilio lookups that change slowly: load once, then on demand.
    const load = () => {
      void checkSetup();
      void loadTemplate();
    };
    load();
  }, [checkSetup, loadTemplate, configKey]);

  return { setup, template, checking, checkSetup, loadTemplate };
}
