# WhatsApp Business Calling: seller → buyer bridge (Twilio + Next.js)

**📖 Guide: https://leroychan.github.io/twilio-whatsapp-business-calling-bridge/** (English / [简体中文](https://leroychan.github.io/twilio-whatsapp-business-calling-bridge/?lang=zh))

This repo is a **complete, working demo**. The guide's Part 1 explains the solution, and Part 2 walks you through setting up and running this code.

This is an end-to-end sample of a marketplace masked-calling use case. A **seller calls the platform's WhatsApp Business number** and enters an order extension. Your backend resolves the order, and Twilio **calls the buyer on WhatsApp from the same business number** and bridges the two calls. Every outcome is reported back so it can be recorded against the order.

Your platform doesn't run a SIP server or any media infrastructure. Twilio Programmable Voice answers, plays prompts, collects DTMF, dials, bridges and reports. Your backend only exposes webhooks, which answer with TwiML, and calls one REST API. That's the same split of responsibilities as a typical virtual-number (number masking) setup.

## ✅ What you need to do

Work through these in order. The dashboard at `http://localhost:3000` walks you through the same steps:

- **🚀 Start here** is a live checklist. Each step turns green automatically, and the current step is highlighted.
- **🔧 Setup: which webhook goes where** lists the exact URL for every Twilio Console field, with a **Copy** button and an **Open in Console** link. **Check my Twilio configuration** does a read-only lookup of your WhatsApp sender and its TwiML App, then marks each field *Configured*, *Points elsewhere* (showing the current value), or *Not set*.
- **⚠️ Template approval** shows the live WhatsApp approval status of the call-permission template.

The UI is available in **English (default)** and **Simplified Chinese (简体中文)**. Use the **Language** switcher at the top right; the choice is saved in the browser. Links can force a language with `?lang=zh` or `?lang=en`.

| # | Where | Action | Done when |
|---|---|---|---|
| 1 | Meta Business Manager | **Business-verify** the WhatsApp Business Account and reach a messaging limit of **≥ 2,000 business-initiated conversations / 24 h**. Use a sender whose country supports business-initiated calls (**not** US, CA, EG, NG, TR, VN). | Twilio lets you save the sender's Voice configuration |
| 2 | This repo | `cp .env.example .env.local`, then fill in `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `WHATSAPP_BUSINESS_NUMBER`. Start `ngrok http 3000` and set `PUBLIC_BASE_URL` to the https URL. | Dashboard header tiles are no longer red |
| 3 | Twilio Console → Voice → TwiML Apps | **Create a new TwiML App** dedicated to this demo. A WhatsApp sender can't take a webhook URL directly; it's connected to a TwiML App, which holds the voice webhooks. Don't repoint an app another demo still uses. Set the **Voice Request URL** to `{PUBLIC_BASE_URL}/api/twilio/voice` (POST) and the **Status Callback URL** to `{PUBLIC_BASE_URL}/api/twilio/call-status?leg=seller`. | — |
| 4 | Twilio Console → Messaging → Senders → WhatsApp | On your sender, set **Voice Endpoint Configuration → Connect to a TwiML Application** to the app from step 3, and set the **Messaging webhook** to `{PUBLIC_BASE_URL}/api/twilio/messaging`. | Calling the sender plays the extension prompt |
| 5 | Twilio Console → Content Template Builder | Create a **`twilio/call-to-action`** template whose **only** action is **`VOICE_CALL_REQUEST`**. Put its `HX…` SID in `CALL_PERMISSION_CONTENT_SID`. | The dashboard banner shows the template |
| 6 | ⚠️ **WhatsApp approval** | **Submit the template to WhatsApp for approval** (category `UTILITY`). Use the dashboard's **Submit for WhatsApp approval** button or Content API `POST /v1/Content/{HX}/ApprovalRequests/whatsapp`. Approval can take minutes to a day. | Dashboard banner turns green: **APPROVED** |
| 7 | Dashboard → Order bindings | Add a binding with real WhatsApp numbers for the seller and buyer. Click **Request permission**, and have the buyer tap **Allow** in WhatsApp. | Binding permission shows **granted** |
| 8 | Your phones | From the seller's WhatsApp, call the business number and enter the extension. | Session shows **CONNECTED** and the Webhooks panel shows every callback |
| 9 | Production | Replace the in-memory store and `src/lib/routing.ts` with your database and order lookup. Set `INTERNAL_API_KEY` and `EVENTS_WEBHOOK_URL`, add auth to the dashboard, and deploy behind HTTPS. | See [Production notes](#production-notes) |

> **Why step 6 matters:** buyers can only receive business-initiated WhatsApp calls after granting permission, and the permission request is sent with this template. An unapproved template with extra body text can't be sent at all. A template with no extra text can skip approval, but it can then only be sent inside an open 24-hour customer-service window.

## Do we need `<Conference>`? No.

`<Dial callerId="whatsapp:+BIZ"><WhatsApp>+BUYER</WhatsApp></Dial>` on the seller's live call covers the whole flow:

| Requirement | How it's met without a conference |
|---|---|
| Keep the seller's call up while calling the buyer | The seller is the parent leg. `<Dial>` creates the buyer leg as a child. `answerOnBridge` keeps the seller hearing ringback. |
| Call the buyer **from the same WhatsApp Business number** | `callerId="whatsapp:+BIZ"` on `<Dial>`. The buyer never sees the seller's number, the same masking as a virtual number. |
| Bridge when the buyer answers | Native `<Dial>` bridge. The optional `<WhatsApp url>` whisper plays to the buyer first. |
| Report answered / no-answer / declined / failed / hang-up | `<Dial action>` → `DialCallStatus`, `DialBridged`, `DialCallDuration`. The parent `CallStatus` in the same request tells you **who hung up**. Per-leg progress comes from `<WhatsApp statusCallback>`. |
| Retry if the buyer doesn't answer | The seller leg survives the `<Dial>` ending, so the action handler can just `<Dial>` again (`/api/twilio/retry`). |

Reach for `<Conference>` only if you later need things `<Dial>` can't do: adding a third party (a CS agent or supervisor) mid-call, warm transfer, holding or unholding one party independently, or creating the buyer leg with `POST /Calls` and joining it later. Test any of these against WhatsApp legs before you commit to them.

## Architecture

![Solution architecture](docs/images/architecture.png)

## Call flow

![Call flow: who does what](docs/images/flow.png)

<details><summary>Same flow as a Mermaid sequence diagram</summary>

```mermaid
sequenceDiagram
  autonumber
  participant S as Seller (WhatsApp)
  participant T as Twilio Voice
  participant A as This app (your backend)
  participant B as Buyer (WhatsApp)
  S->>T: calls WhatsApp Business number
  T->>A: POST /api/twilio/voice (CallSid, From=whatsapp:+seller, To=whatsapp:+biz)
  A-->>T: <Gather> plays your prompt
  S->>T: DTMF extension
  T->>A: POST /api/twilio/extension (Digits)
  A->>A: resolve (seller, biz number, extension) → order + buyer
  A-->>T: <Dial callerId=whatsapp:+biz action=dial-complete><WhatsApp>+buyer</WhatsApp></Dial>
  T->>B: WhatsApp call from the business number
  T->>A: buyer status callbacks (ringing / answered / completed)
  B->>T: answers
  T->>A: POST /api/twilio/whisper → <Say> order context to the buyer
  T-->>S: bridged ↔ B
  Note over S,B: conversation
  T->>A: POST /api/twilio/dial-complete (DialCallStatus, DialBridged, duration)
  A->>A: record outcome against the order (+ POST to EVENTS_WEBHOOK_URL)
  T->>A: seller-leg status callback (completed) → call.completed
```

</details>

### Routing modes (`ROUTING_MODE`)

- **`sync`** (default, recommended): the extension webhook does the lookup and answers with `<Dial>` in the same HTTP response. It's the lowest latency and has the fewest moving parts.
- **`external`**: use this when a separate backend decides who to call via API. The extension webhook parks the seller on hold music and emits `extension.collected` to `EVENTS_WEBHOOK_URL`. Your backend then calls:
  ```http
  POST /api/calls/{CallSid}/connect
  Authorization: Bearer $INTERNAL_API_KEY
  { "buyerNumber": "+6592220002", "orderId": "ORD-123" }   // or { "bindingId" } / { "orderId" }
  { "action": "reject", "message": "We couldn't find that order." }   // to end the call
  ```
  That redirects the live call into the `<Dial>` with `calls(sid).update({ twiml })`. If no decision arrives within `MAX_HOLD_LOOPS` hold cycles, the seller hears an apology and the call ends.
- **`async`**: the same hold-and-redirect mechanism, driven by this app's built-in router. It's useful for demoing `external` without a second backend.

## Events reported to your backend

Every step is stored on the call session, shown on the dashboard, and POSTed as JSON to `EVENTS_WEBHOOK_URL`, or to the built-in inbox when it's unset:
`{ type, at, callSid, orderId, data, session }`.

| Event | Meaning |
|---|---|
| `call.incoming` | Seller called in (from, to) |
| `extension.collected` / `extension.invalid` | DTMF received |
| `order.identified` / `order.not_found` | Routing result |
| `buyer.permission_missing` / `permission.requested` / `permission.updated` | WhatsApp call permission lifecycle |
| `buyer.dialing` / `buyer.ringing` / `buyer.answered` / `buyer.leg_completed` | Buyer leg progress |
| **`call.outcome`** | `CONNECTED` · `NO_ANSWER` · `BUSY` (declined) · `FAILED` · `CANCELED` (seller hung up while buyer was ringing) · `ORDER_NOT_FOUND` · `NO_PERMISSION` · `NO_EXTENSION` · `SELLER_HUNG_UP_IN_IVR`, plus `bridged`, `hangupBy`, `talkSeconds` |
| `call.completed` | Seller leg ended: the final record for the order |

## Phone-number masking

Seller and buyer numbers are personal data. With masking on (default, `MASK_PHONE_NUMBERS=true`, or the **Mask phone numbers** switch on the dashboard), numbers are shown as `+65****0001`:

- The **WhatsApp sender (business number) is never masked**. It's your public business identity and the number users call.
- Masking is applied **server-side** in `GET /api/state`, so raw numbers never reach the browser.
- It covers every surface: bindings, call sessions, event timelines, the webhook inspector and console logs.
- The buyer never sees the seller's number, or the reverse. Both only see the WhatsApp Business number, because it's used as `callerId`.
- Payloads sent to **your** `EVENTS_WEBHOOK_URL` keep real numbers so you can record outcomes against orders.

The switch is a runtime, in-memory setting. Restarting the app resets it to the env value.

## Dashboard layout

The dashboard is split into tabs, so the live demo fits on one screen:

| Tab | Contents |
|---|---|
| **Live demo** | **Calls** and **Webhooks** side by side, each scrolling on its own; Webhooks opens on **Received by this app (raw)**. This is the default once setup is done. |
| **Get started** | The live "Start here" checklist. It's the default until setup is done, and the tab badge shows progress (e.g. 4/6). |
| **Setup** | Config status tiles, the webhook setup guide with live verification, and template approval. |
| **Orders** | Order bindings and call permission. |

The active tab is kept in the URL hash (`#live`, `#start`, `#setup`, `#orders`).

## Built-in webhook inspector

The **Webhooks** panel on the dashboard shows three streams:

| Tab | What it shows |
|---|---|
| **Received by this app (raw)** | Every HTTP request that arrived at `/api/twilio/*`, **exactly as received**: method, public URL, all headers (including `X-Twilio-Signature`), the untouched `application/x-www-form-urlencoded` body, decoded parameters, and the exact response (status, content type, TwiML body). The row also shows the signature result and latency. |
| **Event deliveries** | Every normalized event pushed to `EVENTS_WEBHOOK_URL`, with HTTP status, errors and latency. When the variable is unset, events go to the **built-in inbox**. |
| **Built-in inbox** | Payloads received by `POST /api/webhooks/inbox`, a real endpoint you can point anything at. For example, set `EVENTS_WEBHOOK_URL={PUBLIC_BASE_URL}/api/webhooks/inbox` to exercise real HTTP delivery, or use it for Twilio Console debugger webhooks. |

Each stream keeps the last 200 entries in memory. **Clear** empties them, and **Clear calls** empties the Calls list.

Traffic from `npm run simulate` carries an `X-Demo-Simulator: 1` header and is labelled **Simulated** in Calls and Webhooks, so it's never confused with real WhatsApp calls. Simulated calls also don't tick off the "Make the test call" step.

## Endpoints

| Path | Called by | Purpose |
|---|---|---|
| `POST /api/twilio/voice` | Twilio (TwiML App Voice URL) | Inbound WhatsApp call → extension prompt |
| `POST /api/twilio/extension` | Twilio (`<Gather action>`) | Order lookup → `<Dial><WhatsApp>` / hold / reprompt |
| `POST /api/twilio/whisper` | Twilio (`<WhatsApp url>`) | Buyer-only announcement before bridge |
| `POST /api/twilio/dial-complete` | Twilio (`<Dial action>`) | Outcome + retry offer |
| `POST /api/twilio/retry` | Twilio (`<Gather action>`) | Re-dial buyer |
| `POST /api/twilio/hold` | Twilio (`<Redirect>`) | Hold loop with timeout |
| `POST /api/twilio/call-status` | Twilio (status callbacks) | `?leg=buyer` progress, `?leg=seller` final |
| `POST /api/twilio/messaging` | Twilio (sender Messaging webhook) | `VOICE_CALL_REQUEST` accept/reject |
| `POST /api/calls/{sid}/connect` | Your backend | "Who to call" API (external mode) |
| `POST /api/webhooks/inbox` | Anything (default events target) | Built-in webhook receiver |
| `GET/POST /api/template` | Dashboard | Template WhatsApp approval status / submit for approval |
| `POST /api/settings` | Dashboard | Toggle phone-number masking |
| `GET /api/setup[?check=1]` | Dashboard | Webhook URLs to configure; `check=1` verifies them against your Twilio account (read-only) |
| `DELETE /api/sessions`, `DELETE /api/webhooks` | Dashboard | Clear calls / webhook logs |
| `GET/POST /api/bindings`, `PATCH/DELETE /api/bindings/{id}`, `POST /api/bindings/{id}/permission-request` | Dashboard | Demo order bindings |

All `/api/twilio/*` routes validate `X-Twilio-Signature` against `PUBLIC_BASE_URL`.

## Setup

**Prerequisites (Meta/Twilio side)**
1. A WhatsApp sender on Twilio. The WhatsApp Business Account must be **Business-Verified with a messaging limit of at least 2,000/day**, or the Voice configuration can't be saved.
2. Business-initiated (outbound) calling is **not available for business numbers in the US, Canada, Egypt, Nigeria, Türkiye or Vietnam**. Use a sender from a supported country. Buyers can be in any Cloud API country.
3. WhatsApp calls can't be bridged to PSTN numbers. Both seller and buyer must be WhatsApp users.

**Run locally**
```bash
npm install
cp .env.example .env.local     # fill in credentials + sender
ngrok http 3000                # put the https URL in PUBLIC_BASE_URL
npm run dev
```

**Wire up Twilio**
1. Console → Voice → TwiML Apps → create an app:
   - Voice **Request URL**: `https://<PUBLIC_BASE_URL>/api/twilio/voice` (POST)
   - Voice **Status Callback URL**: `https://<PUBLIC_BASE_URL>/api/twilio/call-status?leg=seller`
2. Messaging → Senders → WhatsApp senders → your sender:
   - **Voice Endpoint Configuration → Connect to a TwiML Application** → the app above.
   - Messaging **webhook URL**: `https://<PUBLIC_BASE_URL>/api/twilio/messaging`, which receives call-permission answers.
3. Buyer call permission: create a `twilio/call-to-action` Content template whose **only** action is `VOICE_CALL_REQUEST`, and put its `HX…` SID in `CALL_PERMISSION_CONTENT_SID`. ⚠️ **Submit it for WhatsApp approval and wait for APPROVED** (the dashboard banner shows the live status). Then use **Request permission** on the dashboard. The buyer's answer flips the binding to `granted` or `rejected`.
   Meta limits: at most 1 request per 24 hours and 2 per 7 days. Temporary permission lasts 7 days and allows 5 calls per 24 hours. 4 consecutive missed calls revoke it.
4. Open the dashboard and edit the demo binding (or add one) so the seller and buyer numbers are real WhatsApp numbers. Then call the business number from the seller's WhatsApp and enter the extension.

**Try it without phones**
```bash
npm run dev
npm run simulate -- connected        # also: no-answer | declined | wrong-extension | seller-hangup
# SIMULATE_TARGET=http://localhost:3002 if dev picked another port
```
The simulator replays the exact webhooks Twilio sends and signs them with your `TWILIO_AUTH_TOKEN`. It prints each TwiML response, and the session timeline appears on the dashboard.

## Troubleshooting

**The buyer tapped Allow but no `/api/twilio/messaging` webhook arrived, and the order stays `pending`.**
Your WhatsApp sender probably belongs to a **Messaging Service** (often "Default Conversations Service") that handles inbound messages itself. When a service doesn't defer to the sender, Twilio sends the reply to the service's integration (Conversations, Studio or its own webhook) and **ignores the sender's webhook**. The Setup panel's check flags this as *Points elsewhere*. To fix it, go to Console → Messaging → Services → *that service* → **Integration** and either select **Send a webhook** with `{PUBLIC_BASE_URL}/api/twilio/messaging`, or tick **Defer to sender's webhook**. Either change affects everything else that uses the service.

**A second permission request came back `undelivered` with error 63005.**
WhatsApp allows **1 call-permission request per 24 hours** (2 per 7 days) per buyer. The app now refuses to send another one within 24 hours. A `pending` order is still dialled, because the buyer may have accepted without the reply reaching the app; Meta rejects the call if permission is really missing.

## Production notes

- `src/lib/store.ts` is in-memory. Replace it with Redis or Postgres, because webhooks for one call can hit different instances. Make handlers idempotent: Twilio retries on failure, and status callbacks can arrive out of order (use `SequenceNumber`).
- Replace `src/lib/routing.ts` with your real order lookup. In `sync` mode it must answer within Twilio's 15 s webhook timeout; well under 1 s is the target.
- Add auth to the dashboard and `/api/bindings*`, and set `INTERNAL_API_KEY`.
- Translations live in `src/i18n/messages.ts`. The `zh` dictionary is typed against `en`, so a missing translation fails the build. The IVR prompts spoken to callers are separate: set `PROMPT_TEXT` and `SAY_LANGUAGE`/`SAY_VOICE` (e.g. `cmn-CN` / `Polly.Zhiyu`) for Mandarin prompts.
- Recording: add `record="record-from-answer-dual"` and `recordingStatusCallback` to `<Dial>` in `src/lib/flow.ts` if you need recordings, subject to consent rules.

## References
- [WhatsApp Business Calling with Programmable Voice](https://www.twilio.com/docs/voice/whatsapp-business-calling)
- [TwiML `<WhatsApp>` noun](https://www.twilio.com/docs/voice/twiml/whatsapp)
- [Quick guide to the WhatsApp Business Calling API](https://www.twilio.com/en-us/blog/guide-to-whatsapp-business-calling-voice)
