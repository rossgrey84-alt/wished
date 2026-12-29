// /api/save-plan: one call when a family asks for their plan by email.
//   1. Emails them their plan link (Resend). This always goes first.
//   2. If they ticked "reminders", adds them to the Resend contacts list with their trip dates.
//      That list is the only place Wished keeps email addresses.
//   3. Emails Ross an alert with the trip details. The family's address is only in the alert
//      when they ticked reminders; otherwise it isn't kept anywhere.
// Env: RESEND_API_KEY (needs "Full access" in Resend for step 2), LEAD_ALERT_TO (optional,
// defaults to hello@getwished.com, which forwards to Ross). Never errors to the user.
// The privacy page (app/privacy/page.jsx) describes exactly this, so keep the two in step.

const RESEND = 'https://api.resend.com';
const FROM = 'Wished <hello@getwished.com>';
const REPLY_TO = 'hello@getwished.com'; // forwards to Ross's inbox
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTACT_PROPS = ['trip_start', 'trip_end', 'plan_link'];

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (v, n = 80) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);
const isoDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const ukDate = (iso) => {
  if (!iso) return '?';
  try { return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } catch { return iso; }
};

// Only ever link to a Wished plan on this site, so nobody can use the route to send other links.
function safePlanUrl(planUrl, origin) {
  const fallback = 'https://getwished.com/';
  if (typeof planUrl !== 'string' || planUrl.length > 6000) return fallback;
  try {
    const u = new URL(planUrl);
    const ours = u.origin === origin || u.origin === 'https://getwished.com' || u.origin === 'https://www.getwished.com';
    return ours && u.pathname === '/' ? u.toString() : fallback;
  } catch { return fallback; }
}

async function resend(key, path, method, body, retry = true) {
  try {
    const r = await fetch(RESEND + path, {
      method,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 && retry) { // rate limit: wait a second, try once more
      await new Promise((res) => setTimeout(res, 1100));
      return resend(key, path, method, body, false);
    }
    let data = null;
    try { data = await r.json(); } catch { data = null; }
    return { ok: r.ok, status: r.status, data };
  } catch (err) {
    return { ok: false, status: 0, data: { message: String(err) } };
  }
}

// Add (or re-subscribe) a family on the reminders list. If the trip properties don't exist in
// Resend yet, create them and try again; as a last resort, save the address on its own.
async function addToReminders(key, email, properties) {
  const create = () => resend(key, '/contacts', 'POST', { email, unsubscribed: false, properties });
  const update = () => resend(key, `/contacts/${encodeURIComponent(email)}`, 'PATCH', { unsubscribed: false, properties });
  let r = await create();
  if (r.ok) return r;
  r = await update();
  if (r.ok) return r;
  for (const k of CONTACT_PROPS) await resend(key, '/contact-properties', 'POST', { key: k, type: 'string' });
  r = await create();
  if (r.ok) return r;
  r = await update();
  if (r.ok) return r;
  r = await resend(key, '/contacts', 'POST', { email, unsubscribed: false });
  if (!r.ok) console.error('save-plan: could not add to reminders list', r.status, r.data && (r.data.name || r.data.message));
  return r;
}

// The plan email, in the site's look: ivory, plum and gold, Fraunces headings, Manrope text.
// Mail apps that support web fonts (Apple Mail, iPhone) load them from getwished.com/fonts;
// Gmail and Outlook fall back to Georgia and Helvetica. Tables and inline styles so it holds
// together in every inbox.
const FONT_URL = 'https://getwished.com/fonts';
const SERIF = "'Fraunces Wished', Georgia, 'Times New Roman', serif";
const SANS = "'Manrope Wished', 'Helvetica Neue', Helvetica, Arial, sans-serif";

function planEmailHtml({ planUrl, style, reminders }) {
  const styleLine = style ? ` It's set up as a <strong style="color:#29233d;font-weight:700;">${esc(style)}</strong>.` : '';
  const footer = reminders
    ? "You asked for reminders for this trip, so we'll email you as it gets closer. Every reminder has a link to stop them, or just reply to this email."
    : "This is the only email we'll send you. We don't keep your address on a list.";
  const url = esc(planUrl);
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Your Wished plan is saved</title>
<style>
@font-face { font-family: 'Fraunces Wished'; font-style: normal; font-weight: 100 900; src: url('${FONT_URL}/fraunces.woff2') format('woff2'); }
@font-face { font-family: 'Fraunces Wished'; font-style: italic; font-weight: 100 900; src: url('${FONT_URL}/fraunces-italic.woff2') format('woff2'); }
@font-face { font-family: 'Manrope Wished'; font-style: normal; font-weight: 200 800; src: url('${FONT_URL}/manrope.woff2') format('woff2'); }
body { margin: 0; padding: 0; background: #f4f0e8; }
a { color: #88632a; }
@media (max-width: 520px) { .w-card { padding: 28px 22px !important; } .w-h1 { font-size: 26px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:#f4f0e8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f4f0e8;">Your Walt Disney World plan, saved and ready whenever you are.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f0e8;">
  <tr><td align="center" style="padding:32px 14px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
      <tr><td style="padding:0 6px 20px;">
        <span style="font-family:${SERIF};font-style:italic;font-weight:600;font-size:28px;letter-spacing:-1px;color:#8a642b;">Wished</span><span style="font-family:Georgia,serif;font-size:15px;color:#a57736;vertical-align:top;position:relative;top:-2px;">&#10022;</span>
      </td></tr>
      <tr><td class="w-card" style="background:#fffdf8;border:1px solid #e7ddce;border-radius:18px;padding:34px 32px;">
        <div style="font-family:${SANS};font-size:11px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;color:#88632a;margin:0 0 12px;">Your plan is ready</div>
        <h1 class="w-h1" style="font-family:${SERIF};font-size:30px;line-height:1.15;font-weight:600;letter-spacing:-0.5px;color:#29233d;margin:0 0 16px;">Your Wished plan is saved.</h1>
        <p style="font-family:${SANS};font-size:15px;line-height:1.65;color:#635d70;margin:0 0 10px;">We've saved your personalised Walt Disney World plan.${styleLine}</p>
        <p style="font-family:${SANS};font-size:15px;line-height:1.65;color:#635d70;margin:0 0 26px;">Open it any time from the link below. It's yours to keep, tweak and follow.</p>
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="background:#302845;border-radius:12px;box-shadow:0 4px 0 #c99e6a;">
            <a href="${url}" style="display:inline-block;padding:15px 26px;font-family:${SANS};font-size:15px;font-weight:800;color:#fff8e8;text-decoration:none;border-radius:12px;">Open my Wished plan <span style="color:#f0d6a4;">&#10022;</span></a>
          </td>
        </tr></table>
        <div style="margin:30px 0 0;padding:14px 16px;background:#f7f0df;border:1px solid #eee0c6;border-radius:10px;font-family:${SANS};font-size:13px;line-height:1.6;color:#5d4c31;">${footer}</div>
      </td></tr>
      <tr><td style="padding:22px 6px 0;font-family:${SANS};font-size:12px;line-height:1.6;color:#746b80;">
        Wished is an independent planner, made in the UK. It is not affiliated with Disney.<br>
        <a href="https://getwished.com/" style="color:#746b80;">getwished.com</a> &middot; <a href="https://getwished.com/privacy" style="color:#746b80;">Privacy</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function alertHtml({ email, reminders, trip, style, planUrl }) {
  const rows = [
    ['Reminders', reminders ? 'Yes, on the reminders list' : 'No'],
    ['Email', reminders ? email : 'Not kept (no reminders)'],
    ['Trip', `${ukDate(trip.start)} to ${ukDate(trip.end)}`],
    ['Park days', trip.parkDays || '?'],
    ['Party', trip.party || '?'],
    ['Pace', trip.pace || '?'],
    ['Hotel', trip.resort || '?'],
    ['Lightning Lane', trip.lightning || '?'],
    ['Plan style', style || '?'],
  ];
  return `
<div style="font-family:Helvetica,Arial,sans-serif;color:#29233d;font-size:14px;">
  <table style="border-collapse:collapse;">${rows.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#746b80;">${esc(k)}</td><td style="padding:4px 0;">${esc(v)}</td></tr>`).join('')}</table>
  <p style="margin:16px 0 0;"><a href="${esc(planUrl)}">Open their plan</a></p>
</div>`.trim();
}

export async function POST(req) {
  try {
    const body = await req.json();
    const email = clip(body && body.email, 254).trim();
    if (!EMAIL_RE.test(email)) {
      return Response.json({ ok: false, reason: 'invalid_email' }, { status: 400 });
    }

    const key = process.env.RESEND_API_KEY;
    if (!key) return Response.json({ ok: false, reason: 'not_configured' }, { status: 200 });

    let origin = 'https://getwished.com';
    try { origin = new URL(req.url).origin; } catch { /* keep default */ }
    const planUrl = safePlanUrl(body.planUrl, origin);
    const style = clip(body.style, 60);
    const reminders = body.reminders === true;
    const t = body.trip && typeof body.trip === 'object' ? body.trip : {};
    const trip = {
      start: isoDate(t.start), end: isoDate(t.end), parkDays: clip(t.parkDays, 4),
      party: clip(t.party), pace: clip(t.pace), resort: clip(t.resort), lightning: clip(t.lightning, 20),
    };

    // 1. The family's plan email, before anything else.
    const sent = await resend(key, '/emails', 'POST', {
      from: FROM, to: [email], reply_to: REPLY_TO,
      subject: 'Your Wished plan is saved',
      html: planEmailHtml({ planUrl, style, reminders }),
    });
    if (!sent.ok) console.error('save-plan: plan email failed', sent.status, sent.data && (sent.data.name || sent.data.message));

    // 2. The reminders list, only with a yes.
    if (reminders) {
      await addToReminders(key, email, { trip_start: trip.start, trip_end: trip.end, plan_link: planUrl.slice(0, 2000) });
    }

    // 3. Ross's alert.
    const alert = await resend(key, '/emails', 'POST', {
      from: FROM,
      to: [process.env.LEAD_ALERT_TO || 'hello@getwished.com'],
      ...(reminders ? { reply_to: email } : {}),
      subject: `New Wished sign-up · ${style || 'plan'} · ${trip.parkDays || '?'} park days${reminders ? ' · reminders' : ''}`,
      html: alertHtml({ email, reminders, trip, style, planUrl }),
    });
    if (!alert.ok) console.error('save-plan: alert failed', alert.status, alert.data && (alert.data.name || alert.data.message));

    return Response.json({ ok: sent.ok }, { status: 200 });
  } catch (err) {
    // Never surface an error to the user over a confirmation email.
    return Response.json({ ok: false, reason: 'error' }, { status: 200 });
  }
}
