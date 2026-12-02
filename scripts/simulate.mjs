// Replays the webhooks Twilio would send for a seller -> buyer WhatsApp call so the
// flow can be exercised without real devices. Requests are signed with
// TWILIO_AUTH_TOKEN + PUBLIC_BASE_URL when set, exactly like Twilio does.
//
//   npm run simulate -- [connected|no-answer|declined|wrong-extension|seller-hangup] [--ext 1234]
import twilio from "twilio";

const scenario = process.argv[2] ?? "connected";
const extIdx = process.argv.indexOf("--ext");
const extension = extIdx > -1 ? process.argv[extIdx + 1] : "1234";
const target = process.env.SIMULATE_TARGET ?? "http://localhost:3000";
const publicBase = (process.env.PUBLIC_BASE_URL ?? target).replace(/\/$/, "");
const token = process.env.TWILIO_AUTH_TOKEN;
const business = process.env.WHATSAPP_BUSINESS_NUMBER || "+15005550000";
const seller = process.env.DEMO_SELLER_NUMBER || "+15005550001";

const rand = () => Math.random().toString(16).slice(2).padEnd(32, "0").slice(0, 32);
const CallSid = `CA${rand()}`;
const BuyerSid = `CA${rand()}`;
const base = { AccountSid: `AC${rand()}`, CallSid, From: `whatsapp:${seller}`, To: `whatsapp:${business}`, Direction: "inbound" };

async function post(pathAndQuery, params, label) {
  const absolute = new URL(pathAndQuery, publicBase).toString();
  const path = absolute.slice(publicBase.length);
  // X-Demo-Simulator labels this traffic as "Simulated" on the dashboard.
  const headers = { "Content-Type": "application/x-www-form-urlencoded", "X-Demo-Simulator": "1" };
  if (token) headers["X-Twilio-Signature"] = twilio.getExpectedTwilioSignature(token, absolute, params);
  const res = await fetch(target + path, { method: "POST", headers, body: new URLSearchParams(params) });
  const text = await res.text();
  console.log(`\n── ${label} → POST ${path} [${res.status}]\n${pretty(text)}`);
  if (!res.ok) process.exit(1);
  return text;
}

const pretty = (xml) => xml.replace(/></g, ">\n<");
/** Follow the action URL Twilio would call next. */
const actionOf = (xml, verb) => {
  const m = xml.match(new RegExp(`<${verb}[^>]*action="([^"]+)"`));
  return m ? m[1].replace(/&amp;/g, "&") : null;
};
const whatsAppAttr = (xml, attr) => xml.match(new RegExp(`<WhatsApp[^>]*${attr}="([^"]+)"`))?.[1].replace(/&amp;/g, "&");

console.log(`Scenario: ${scenario}  CallSid=${CallSid}  seller=${seller}  ext=${extension}`);

const greeting = await post("/api/twilio/voice", { ...base, CallStatus: "ringing" }, "1. Seller calls WhatsApp Business number");

if (scenario === "seller-hangup") {
  await post("/api/twilio/call-status?leg=seller", { ...base, CallStatus: "completed", CallDuration: "4" }, "Seller hangs up in IVR");
  process.exit(0);
}

const digits = scenario === "wrong-extension" ? "0000" : extension;
const dialXml = await post(actionOf(greeting, "Gather"), { ...base, CallStatus: "in-progress", Digits: digits }, `2. Seller enters extension ${digits}`);

if (!dialXml.includes("<WhatsApp")) {
  console.log("\n(no <Dial> issued; scenario ends here)");
  if (dialXml.includes("<Hangup")) await post("/api/twilio/call-status?leg=seller", { ...base, CallStatus: "completed", CallDuration: "12" }, "Seller leg completed");
  process.exit(0);
}

const statusUrl = whatsAppAttr(dialXml, "statusCallback");
const child = { ...base, CallSid: BuyerSid, ParentCallSid: CallSid, From: `whatsapp:${business}`, Direction: "outbound-dial" };
await post(statusUrl, { ...child, CallStatus: "initiated", SequenceNumber: "0" }, "3a. Buyer leg initiated");
await post(statusUrl, { ...child, CallStatus: "ringing", SequenceNumber: "1" }, "3b. Buyer ringing");

const dialAction = actionOf(dialXml, "Dial");
if (scenario === "connected") {
  await post(statusUrl, { ...child, CallStatus: "in-progress", SequenceNumber: "2" }, "3c. Buyer answered");
  await post(whatsAppAttr(dialXml, "url"), { ...child, CallStatus: "in-progress" }, "3d. Whisper to buyer before bridge");
  await post(statusUrl, { ...child, CallStatus: "completed", CallDuration: "42", SequenceNumber: "3" }, "3e. Buyer hangs up");
  await post(dialAction, { ...base, CallStatus: "in-progress", DialCallStatus: "completed", DialCallSid: BuyerSid, DialCallDuration: "42", DialBridged: "true" }, "4. <Dial action>: bridged call ended");
} else {
  const status = scenario === "declined" ? "busy" : "no-answer";
  await post(statusUrl, { ...child, CallStatus: status, SequenceNumber: "2" }, `3c. Buyer leg ${status}`);
  await post(dialAction, { ...base, CallStatus: "in-progress", DialCallStatus: status, DialCallSid: BuyerSid, DialBridged: "false" }, `4. <Dial action>: ${status}`);
}
await post("/api/twilio/call-status?leg=seller", { ...base, CallStatus: "completed", CallDuration: "60" }, "5. Seller leg completed");
console.log("\nDone. Open ${target} to see the session timeline.");
