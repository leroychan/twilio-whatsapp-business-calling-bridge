import type { Binding, CallSession, EventDelivery, InboxEntry, WebhookLogEntry } from "@/lib/types";

export interface DashboardState {
  config: {
    accountSid: boolean;
    authToken: boolean;
    businessNumber: string | null;
    publicBaseUrl: string | null;
    validateWebhooks: boolean;
    routingMode: string;
    callPermissionContentSid: boolean;
    eventsWebhookUrl: string | null;
    callPermissionContentSidValue: string | null;
  };
  settings: { maskNumbers: boolean };
  bindings: Binding[];
  sessions: CallSession[];
  webhooks: { inbound: WebhookLogEntry[]; deliveries: EventDelivery[]; inbox: InboxEntry[] };
}
