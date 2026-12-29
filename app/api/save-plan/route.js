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

function planEmailHtml({ planUrl, style, reminders }) {
  const styleLine = style ? ` Your plan is set up as a <strong>${esc(style)}</strong>.` : '';
  const footer = reminders
    ? "You asked for reminders for this trip, so we'll email you as it gets closer. Every reminder has a link to stop them, or just reply to this email."
    : "This is the only email we'll send you. We don't keep your address on a list.";
  return `
<div style="margin:0;padding:0;background:#f4f1ea;">
  <div style="max-width:480px;margin:0 auto;padding:36px 28px;font-family:Georgia,'Times New Roman',serif;color:#1c1917;">
    <div style="font-size:19px;letter-spacing:4px;color:#1c1917;margin-bottom:28px;">WISHED <span style="color:#9a7b2e;">&#10022;</span></div>
    <h1 style="font-size:24px;line-height:1.25;margin:0 0 14px;font-weight:normal;">Your Wished plan is saved.</h1>
    <p style="font-size:15px;line-height:1.6;color:#57534e;margin:0 0 8px;">We've saved your personalised Walt Disney World plan.${styleLine}</p>
    <p style="font-size:15px;line-height:1.6;color:#57534e;margin:0 0 24px;">Open it any time from the link below. It's yours to keep, tweak and follow.</p>
    <a href="${esc(planUrl)}" style="display:inline-block;background:#1c1917;color:#f4f1ea;text-decoration:none;padding:14px 30px;border-radius:10px;font-family:Helvetica,Arial,sans-serif;font-size:14px;letter-spacing:1px;text-transform:uppercase;">Open my Wished plan</a>
    <p style="font-size:13px;line-height:1.6;color:#a8a29e;margin:28px 0 0;">${footer}</p>
    <p style="font-size:13px;line-height:1.6;color:#a8a29e;margin:20px 0 0;">Wished &middot; <a href="https://getwished.com/privacy" style="color:#a8a29e;">Privacy</a></p>
  </div>
</div>`.trim();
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
<div style="font-family:Helvetica,Arial,sans-serif;color:#1c1917;font-size:14px;">
  <table style="border-collapse:collapse;">${rows.map(([k, v]) => `<tr><td style="padding:4px 16px 4px 0;color:#78716c;">${esc(k)}</td><td style="padding:4px 0;">${esc(v)}</td></tr>`).join('')}</table>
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
