"use client";
import WishLockup from './WishLockup';
import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, ChevronLeft, Calendar, Users, Sparkles, Hotel, Zap, Clock, Gauge, Compass, RotateCcw, Copy, Printer, Check, ChevronDown } from 'lucide-react';
import posthog from 'posthog-js';

// ---- Analytics (PostHog) ----
// Only the named MVP funnel events, fired explicitly through track(). Autocapture, automatic
// pageviews and session recording are all OFF, so we send exactly the events we choose. UTM
// params + a derived source are registered once as super properties, so every event carries
// them. Persistence is localStorage only (no cookies). Statistics only: nobody is identified,
// no email addresses are sent, and plan links are scrubbed from URLs before anything leaves the
// browser. Off on this device if the person turned it off on /privacy, or if their browser
// sends Do Not Track or Global Privacy Control. The privacy page describes exactly this, so
// keep the two in step.
//
// Requires two Vercel env vars: NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN and NEXT_PUBLIC_POSTHOG_HOST.
// With no token set, track() is a silent no-op, safe in dev.
let phReady = false;
const ANALYTICS_KEY = 'wished_analytics'; // 'off' = turned off on /privacy (AnalyticsChoice.jsx uses the same key)
function analyticsAllowed() {
  try {
    if (window.localStorage.getItem(ANALYTICS_KEY) === 'off') return false;
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) return false;
  } catch { /* storage blocked: fall through */ }
  return true;
}
// A shared plan link carries the family's answers inside it. Keep the fact it was a shared
// plan, drop the answers.
function stripPlanParam(v) {
  if (typeof v !== 'string' || v.indexOf('plan=') === -1) return v;
  return v.replace(/([?&])plan=[^&#]*/g, '$1plan=shared');
}
function scrubEvent(ev) {
  try {
    if (!ev) return ev;
    [ev.properties, ev.$set, ev.$set_once, ev.properties && ev.properties.$set, ev.properties && ev.properties.$set_once].forEach(o => {
      if (o && typeof o === 'object') Object.keys(o).forEach(k => { o[k] = stripPlanParam(o[k]); });
    });
  } catch { /* never block an event over scrubbing */ }
  return ev;
}
function initAnalytics() {
  if (phReady || typeof window === 'undefined') return;
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://eu.i.posthog.com';
  if (!token || !analyticsAllowed()) return;
  try {
    posthog.init(token, {
      api_host: host,
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: true,
      disable_session_recording: true,
      persistence: 'localStorage',
      person_profiles: 'identified_only',
      respect_dnt: true,
      capture_exceptions: false,   // only our named events, nothing else
      disable_surveys: true,
      disable_web_experiments: true,
      advanced_disable_flags: true,   // no feature flags: the flags call sends the first URL unscrubbed
      advanced_disable_decide: true,  // older name for the same switch
      before_send: scrubEvent,
    });
    const q = new URLSearchParams(window.location.search);
    const utm = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(k => {
      const v = q.get(k); if (v) utm[k] = v;
    });
    let source = utm.utm_source || 'direct';
    try { if (!utm.utm_source && document.referrer) source = new URL(document.referrer).hostname; } catch {}
    posthog.register({ ...utm, source });
    phReady = true;
  } catch { /* never throw from analytics */ }
}
// ---- Shareable plan links ----
// The whole plan is generated from the answers, so we never need a database: we pack the
// answers (and any pinned days) into the URL itself. A shared link reopens the exact same
// plan on any device — no login, no backend, no cost.
function encodePlan(answers, pinnedDays) {
  try {
    const json = JSON.stringify({ v: 1, a: answers, p: pinnedDays || {} });
    return btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch { return ''; }
}
function decodePlan(token) {
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const data = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (!data || data.v !== 1 || !data.a) return null;
    return { answers: data.a, pinnedDays: data.p || {} };
  } catch { return null; }
}

const STEP_NAMES = {
  1: 'dates', 2: 'party', 3: 'days', 4: 'intensity', 5: 'rhythm',
  6: 'property', 7: 'lightning', 8: 'dining', 9: 'extras', 10: 'rest_days', 11: 'water_park',
};
function track(event, properties = {}) {
  if (typeof window === 'undefined') return; // browser only
  try { if (phReady && analyticsAllowed()) posthog.capture(event, properties); } catch { /* never throw from analytics */ }
}

// ---- The Wished star ----
// The four-point gold star is Wished's brand signal — it always means "Wished's hand in the
// plan": collected (progress), recommended (its picks), or granted (success). Never decoration.
function WishStar({ size = 14, color = '#9a7b2e', className = '', style }) {
  return (
    <svg width={size} height={size} viewBox="-8 -8 16 16" className={className} style={style} aria-hidden="true">
      <path d="M0,-7.6 C1.52,-1.52 1.52,-1.52 5.47,0 C1.52,1.52 1.52,1.52 0,7.6 C-1.52,1.52 -1.52,1.52 -5.47,0 C-1.52,-1.52 -1.52,-1.52 0,-7.6 Z" fill={color} />
    </svg>
  );
}

// A single honest beat before the reveal — not a fake "analysing..." sequence. The plan is
// already computed; this is a moment of occasion, not simulated thinking.
function RevealPause() {
  return (
    <div className="min-h-[46vh] flex flex-col items-center justify-center text-center">
      <style>{`
        @keyframes wishReveal {
          0%   { transform: scale(0.5) rotate(-60deg); opacity: 0; }
          60%  { opacity: 1; }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes wishGlow { 0%,100% { opacity: 0.85; } 50% { opacity: 1; } }
        .wish-reveal-star { animation: wishReveal 1.2s cubic-bezier(0.16,1,0.3,1) forwards; }
        .wish-reveal-label { animation: wishGlow 2s ease-in-out infinite; }
      `}</style>
      <div className="wish-reveal-star mb-7">
        <WishStar size={54} color="#9a7b2e" />
      </div>
      <div className="wish-reveal-label text-sm tracking-[0.35em] uppercase text-stone-500" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
        Building your strategy
      </div>
    </div>
  );
}

// Email capture, shown after the at-a-glance and framed as delivery, not marketing. Everything
// goes to /api/save-plan, which emails the plan, alerts Ross, and only puts the address on the
// reminders list (Resend contacts) if the box is ticked. PostHog gets a count, never the address.
function EmailCapture({ answers, pinnedDays, days }) {
  const [email, setEmail] = useState('');
  const [reminders, setReminders] = useState(false); // unticked: reminders need a clear yes
  const [status, setStatus] = useState('idle'); // idle | sending | done | dismissed
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submit = async () => {
    if (!valid || status === 'sending') return;
    setStatus('sending');
    const clean = email.trim();
    const style = holidayStyle(answers, days).name;
    const parkDays = days.filter(d => isParkName(d.park)).length;
    let planUrl = '';
    try { planUrl = `${window.location.origin}/?plan=${encodePlan(answers, pinnedDays)}`; } catch {}
    try {
      track('email_submitted', { holiday_style: style, park_days: parkDays, pace: answers.intensity, resort_type: answers.property, lightning_lane_preference: answers.lightning, reminders });
    } catch {}
    const p = answers.party || {};
    const partyStr = [
      p.adults ? `${p.adults} adult${p.adults > 1 ? 's' : ''}` : null,
      p.teens ? `${p.teens} teen${p.teens > 1 ? 's' : ''}` : null,
      p.kids ? `${p.kids} child${p.kids > 1 ? 'ren' : ''}` : null,
      p.under3 ? `${p.under3} under 3` : null,
    ].filter(Boolean).join(', ');
    const paceLabel = { all: 'High energy', family: 'Family pace', calm: 'Calm', split: 'Mixed party' }[answers.intensity] || '';
    // One call does it all: the family's plan email, Ross's alert, and the reminders list if ticked.
    try {
      await fetch('/api/save-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: clean, planUrl, style, reminders,
          trip: {
            start: answers.dates?.start || '', end: answers.dates?.end || '', parkDays,
            party: partyStr, pace: paceLabel,
            resort: answers.property === 'on' ? (answers.resort || 'On-property') : 'Off-property',
            lightning: answers.lightning || '',
          },
        }),
      });
    } catch { /* email is best-effort; never block the confirmation */ }

    setStatus('done');
  };

  if (status === 'dismissed') return null;

  if (status === 'done') {
    return (
      <div className="border border-stone-200 bg-stone-50/50 px-6 py-8 mb-12 text-center">
        <div className="flex justify-center mb-3"><WishStar size={18} /></div>
        <div className="text-xl text-stone-900 mb-1" style={{ fontFamily: 'Georgia, serif' }}>Your plan is saved.</div>
        <p className="text-stone-600 max-w-md mx-auto leading-relaxed">{reminders ? "We've emailed you a link to your plan, and we'll send reminders as your trip gets closer." : "We've emailed you a link to your plan."} Your day-by-day plan continues below.</p>
        <button
          onClick={() => { if (typeof document !== 'undefined') { const el = document.getElementById('day-by-day'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}
          className="mt-4 text-sm tracking-wide uppercase hover:opacity-70 transition-opacity"
          style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}
        >
          Continue to day-by-day plan ↓
        </button>
      </div>
    );
  }

  return (
    <div className="border border-stone-200 bg-stone-50/50 px-6 py-8 mb-12">
      <div className="max-w-xl">
        <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>Keep this plan</div>
        <h3 className="text-2xl md:text-3xl text-stone-900 mb-2" style={{ fontFamily: 'Georgia, serif' }}>Email me this plan</h3>
        <p className="text-stone-600 mb-5 leading-relaxed">We'll email you a link to this plan, so you can open it on any device and share it with whoever you're travelling with.</p>
        <label className="mb-4 flex items-start gap-3 cursor-pointer select-none">
          <input type="checkbox" checked={reminders} onChange={e => setReminders(e.target.checked)}
            className="mt-[3px] h-5 w-5 shrink-0 cursor-pointer" style={{ accentColor: '#9a7b2e' }} />
          <span className="text-[15px] text-stone-700 leading-snug">
            Also email me reminders for this trip: when to book dining, Lightning Lane, and final checks before you fly. Unsubscribe any time.
          </span>
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') submit(); }}
            placeholder="you@example.com"
            aria-label="Email address"
            className="flex-1 border border-stone-300 bg-white px-4 py-3 text-stone-900 focus:outline-none focus:border-stone-500"
            style={{ fontFamily: 'Georgia, serif' }}
          />
          <button
            onClick={submit}
            disabled={!valid || status === 'sending'}
            className="px-6 py-3 text-white tracking-wide uppercase text-sm disabled:opacity-40 transition-opacity whitespace-nowrap"
            style={{ fontFamily: 'Helvetica, Arial, sans-serif', backgroundColor: '#1c1917' }}
          >
            {status === 'sending' ? 'Sending…' : 'Send my Wished plan'}
          </button>
        </div>
        <div className="mt-5">
          <button
            onClick={() => { try { track('email_skipped'); } catch {} setStatus('dismissed'); }}
            className="text-sm text-stone-400 hover:text-stone-600 underline underline-offset-2"
            style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
          >
            Continue without saving
          </button>
          <p className="mt-3 text-sm text-stone-500" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
            We only use your email for what you choose here. <a href="/privacy" className="underline underline-offset-2 hover:text-stone-700">Privacy</a>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function DisneyPlanner() {
  const [step, setStep] = useState(0);
  const [revealing, setRevealing] = useState(false);
  const [pinnedDays, setPinnedDays] = useState({});
  const [editingDay, setEditingDay] = useState(null);
  const [answers, setAnswers] = useState({
    dates: { start: '', end: '' },
    party: { adults: 2, teens: 0, kids: 0, under3: 0 },
    days: null,
    customDays: 8,
    experience: null,
    intensity: null,
    rhythm: null,
    property: null,
    resort: '',
    offPropertyTransport: null,
    lightning: null,
    dining: null,
    hopper: null,
    evenings: null,
    arrival: null,
    restDays: null,
    restDayType: null,
    waterParkInterest: null,
    waterParkCount: null,
    waterParkOpen: null,
    freeDays: null, // 'spread' | 'after': where days without park tickets go (only asked when there are some)
  });

  const totalSteps = 11;

  // ---- Analytics: landing view + completion ----
  const planFiredRef = useRef(false);
  useEffect(() => { initAnalytics(); track('homepage_viewed'); }, []); // once per session
  // Reopen a shared plan: if the URL carries ?plan=, decode it and jump straight to the plan.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const token = new URLSearchParams(window.location.search).get('plan');
    if (!token) return;
    const decoded = decodePlan(token);
    if (!decoded) return;
    setAnswers(decoded.answers);
    setPinnedDays(decoded.pinnedDays);
    planFiredRef.current = true; // a reopened link isn't a fresh build — don't double-count it
    setStep(12);
    track('plan_opened_from_link');
  }, []);
  useEffect(() => {
    if (step !== 12 || planFiredRef.current) return;
    planFiredRef.current = true; // count each genuine build once (reset() re-arms it)
    const a = answers;
    let tripDays = null;
    if (a.dates?.start && a.dates?.end) {
      const ms = new Date(a.dates.end) - new Date(a.dates.start);
      if (!Number.isNaN(ms)) tripDays = Math.round(ms / 86400000) + 1;
    } else {
      tripDays = a.days === 'custom' ? a.customDays : a.days;
    }
    const parkDays = a.days === 'custom' ? a.customDays : a.days;
    const props = {
      park_days: tripDays || parkDays || null,
      pace: a.intensity || null,
      resort_type: a.property || null,
      lightning_lane_preference: a.lightning || null,
      trip_days: tripDays,
      party_total: a.party.adults + a.party.teens + a.party.kids + a.party.under3,
      party_adults: a.party.adults, party_teens: a.party.teens, party_kids: a.party.kids, party_under3: a.party.under3,
      intensity: a.intensity, rhythm: a.rhythm,
      property: a.property, lightning: a.lightning, dining: a.dining,
      hopper: a.hopper, evenings: a.evenings,
      rest_days: a.restDays, water_park: a.waterParkInterest,
    };
    track('questionnaire_completed', props);
    track('at_a_glance_viewed', props);
  }, [step]);

  // Default the park-days count from the trip dates the user already entered, so they don't
  // re-enter what we know. We assume the final day is for travelling home (the common case),
  // so default to one less than the calendar span — they can add it back. Only fills when
  // they haven't set it themselves.
  useEffect(() => {
    if (step !== 3) return;
    const { start, end } = answers.dates || {};
    if (!start || !end) return;
    const span = tripSpan(answers);                       // inclusive calendar days
    if (answers.days === null) {
      const parkDays = Math.max(2, Math.min(21, span - 1)); // last day left for travelling home
      setAnswers(prev => ({ ...prev, days: parkDays }));
    } else if (answers.days > span) {
      setAnswers(prev => ({ ...prev, days: span }));      // dates changed: never run past departure
    }
  }, [step]);

  const update = (key, value) => setAnswers({ ...answers, [key]: value });
  const updateNested = (key, subkey, value) =>
    setAnswers({ ...answers, [key]: { ...answers[key], [subkey]: value } });
  const setDateRange = (start, end) =>
    setAnswers(prev => ({ ...prev, dates: { start, end } }));

  const next = () => {
    if (step === 0) { track('build_my_plan_clicked'); track('questionnaire_started'); }
    else if (step >= 1 && step <= totalSteps) track('question_answered', { question_step: step, question_id: STEP_NAMES[step] });
    if (step === totalSteps) {
      setRevealing(true);
      setTimeout(() => setRevealing(false), 1600);
    }
    setStep(s => Math.min(s + 1, totalSteps + 1));
  };
  const back = () => {
    if (step > 0) track('step_back', { from_step: step, from_step_name: STEP_NAMES[step] || null });
    setStep(s => Math.max(s - 1, 0));
  };
  const reset = () => { track('plan_reset'); planFiredRef.current = false; setStep(0); setPinnedDays({}); setEditingDay(null); setAnswers({
    dates: { start: '', end: '' },
    party: { adults: 2, teens: 0, kids: 0, under3: 0 },
    days: null, customDays: 8, experience: null, intensity: null, rhythm: null,
    property: null, resort: '', offPropertyTransport: null,
    lightning: null, dining: null,
    hopper: null, evenings: null,
    arrival: null, restDays: null, restDayType: null,
    waterParkInterest: null, waterParkCount: null, waterParkOpen: null, freeDays: null,
  }); };

  const canAdvance = () => {
    switch(step) {
      case 0: return true;
      case 1: return answers.dates.start && answers.dates.end && answers.arrival !== null;
      case 2: return (answers.party.adults + answers.party.teens + answers.party.kids + answers.party.under3) > 0;
      case 3: return answers.days !== null && (answers.days >= tripSpan(answers) - 1 || !!answers.freeDays);
      case 4: return answers.intensity !== null;
      case 5: return answers.rhythm !== null;
      case 6: return answers.property !== null && (
        (answers.property === 'on' && answers.resort) ||
        (answers.property === 'off' && answers.offPropertyTransport !== null)
      );
      case 7: return answers.lightning !== null;
      case 8: return answers.dining !== null;
      case 9: return answers.hopper !== null && answers.evenings !== null;
      case 10: {
        if (answers.restDays === null) return false;
        if (answers.restDays === 'none') return true;
        return answers.restDayType !== null;
      }
      case 11: {
        const numDays = typeof answers.days === 'number' ? answers.days : 4;
        // Water park step only shown for 5+ day trips — auto-pass if shorter
        if (numDays < 5) return true;
        if (answers.waterParkInterest === null) return false;
        if (answers.waterParkInterest === 'no') return true;
        return answers.waterParkCount !== null && answers.waterParkOpen !== null;
      }
      default: return false;
    }
  };

  return (
    <div id="wished-root" className="min-h-screen w-full" style={{
      background: 'linear-gradient(180deg, #f4f1ea 0%, #ebe5d8 100%)',
      fontFamily: 'Georgia, "Times New Roman", serif',
    }}>
      <div className="max-w-3xl mx-auto px-6 py-12 md:py-20">
        <header className="mb-6 md:mb-16 no-print">
          <div className="flex items-center justify-between mb-2 flex-wrap gap-3">
            <WishLockup height={28} className="h-6 md:h-7 w-auto" />
            {step > 0 && step <= totalSteps ? (
              <div className="text-xs tracking-[0.2em] uppercase text-stone-500" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                {step} / {totalSteps}
              </div>
            ) : (
              <nav className="flex items-center gap-4 md:gap-5 flex-wrap">
                <a href="/guides" style={{ textDecoration: 'none' }}>
                  <span className="text-xs tracking-[0.18em] uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#78716c' }}>Guides</span>
                </a>
                <a href="/about" style={{ textDecoration: 'none' }}>
                  <span className="text-xs tracking-[0.18em] uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#78716c' }}>About</span>
                </a>
                <a href="/contact" style={{ textDecoration: 'none' }}>
                  <span className="text-xs tracking-[0.18em] uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#78716c' }}>Contact</span>
                </a>
              </nav>
            )}
          </div>
          <div className="h-px bg-stone-400/40 w-full"></div>
        </header>

        {step > 0 && step <= totalSteps && (
          <div className="mb-12">
            <div className="text-xs tracking-[0.3em] uppercase mb-4 text-center" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
              Building your plan
            </div>
            <div className="flex items-center justify-between px-0.5">
              {Array.from({ length: totalSteps }).map((_, i) => (
                <WishStar
                  key={i}
                  size={14}
                  color={i < step ? '#9a7b2e' : '#d8d1c2'}
                  className="transition-all duration-500"
                  style={{ transform: i === step - 1 ? 'scale(1.25)' : 'scale(1)' }}
                />
              ))}
            </div>
            {step === 1 && (
              <p className="text-base text-stone-500 text-center mt-5 italic" style={{ fontFamily: 'Georgia, serif' }}>
                A few quick questions, so the plan is genuinely yours. There are no wrong answers.
              </p>
            )}
          </div>
        )}

        <div className="min-h-[400px]">
          {step === 0 && <Intro onStart={next} onStartWith={(pre) => { setAnswers(prev => ({ ...prev, party: { ...prev.party, ...pre.party }, intensity: pre.intensity })); next(); }} />}
          {step === 1 && <DatesStep dates={answers.dates} arrival={answers.arrival} onRange={setDateRange} onArrival={v => update('arrival', v)} />}
          {step === 2 && <PartyStep party={answers.party} onChange={(k,v) => updateNested('party', k, v)} />}
          {step === 3 && <DaysStep value={answers.days} max={tripSpan(answers)} onChange={v => update('days', v)} freeDays={answers.freeDays} onFreeDays={v => update('freeDays', v)} />}
          {step === 4 && <IntensityStep value={answers.intensity} onChange={v => update('intensity', v)} />}
          {step === 5 && <RhythmStep value={answers.rhythm} onChange={v => update('rhythm', v)} />}
          {step === 6 && <PropertyStep property={answers.property} resort={answers.resort} transport={answers.offPropertyTransport} onProperty={v => update('property', v)} onResort={v => update('resort', v)} onTransport={v => update('offPropertyTransport', v)} />}
          {step === 7 && <LightningStep value={answers.lightning} onChange={v => update('lightning', v)} />}
          {step === 8 && <DiningStep value={answers.dining} onChange={v => update('dining', v)} />}
          {step === 9 && <ExtrasStep hopper={answers.hopper} evenings={answers.evenings} onHopper={v => update('hopper', v)} onEvenings={v => update('evenings', v)} />}
          {step === 10 && <RestDaysStep restDays={answers.restDays} restDayType={answers.restDayType} onRestDays={v => update('restDays', v)} onRestDayType={v => update('restDayType', v)} />}
          {step === 11 && <WaterParkStep
            numDays={typeof answers.days === 'number' ? answers.days : 4}
            interest={answers.waterParkInterest}
            count={answers.waterParkCount}
            open={answers.waterParkOpen}
            onInterest={v => update('waterParkInterest', v)}
            onCount={v => update('waterParkCount', v)}
            onOpen={v => update('waterParkOpen', v)}
            onAutoSkip={() => {
              // For short trips, auto-set to 'no' and advance
              if (answers.waterParkInterest === null) update('waterParkInterest', 'no');
            }}
          />}
          {step === 12 && revealing && <RevealPause />}
          {step === 12 && !revealing && <Output answers={answers} onReset={reset} pinnedDays={pinnedDays} setPinnedDays={setPinnedDays} editingDay={editingDay} setEditingDay={setEditingDay} />}
        </div>

        {step > 0 && step <= totalSteps && (
          <div className="mt-16 flex items-center justify-between">
            <button
              onClick={back}
              className="flex items-center gap-2 text-sm tracking-wider uppercase text-stone-600 hover:text-stone-900 transition-colors"
              style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
            >
              <ChevronLeft size={16} /> Back
            </button>
            <button
              onClick={next}
              disabled={!canAdvance()}
              className="flex items-center gap-3 px-8 py-3 text-sm tracking-[0.2em] uppercase transition-all"
              style={{
                fontFamily: 'Helvetica, Arial, sans-serif',
                background: canAdvance() ? '#1c1917' : '#a8a29e',
                color: '#f4f1ea',
                cursor: canAdvance() ? 'pointer' : 'not-allowed',
              }}
            >
              {step === totalSteps ? 'Build my plan' : 'Continue'} <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// The homepage example, built live by the real planner for one trip: two adults, two weeks in
// August, landing in the evening, hire car, early starts. It plays through four families on its
// own (who's coming, which rides), rebuilding from the same engine the full plan uses. Tapping an
// option stops it; hovering or Pause waits after the current family; reduced motion keeps it still.
const TRY_BASE = {
  dates: { start: '2027-08-01', end: '2027-08-15' }, days: 14, customDays: 8, experience: null,
  rhythm: 'rope', property: 'off', resort: '', offPropertyTransport: 'rental', lightning: 'smart',
  dining: 'mix', hopper: 'yes', evenings: 'flex', arrival: 'evening', restDays: 'middle',
  restDayType: 'full', waterParkInterest: 'yes', waterParkCount: 1, waterParkOpen: 'unsure', freeDays: null,
};
const TRY_PARTY = {
  toddler: { adults: 2, teens: 0, kids: 1, under3: 1 },
  kids: { adults: 2, teens: 0, kids: 2, under3: 0 },
  teens: { adults: 2, teens: 2, kids: 0, under3: 0 },
};
const TRY_WHO_LINE = { toddler: 'Two adults, a toddler and a young child', kids: 'Two adults and two children', teens: 'Two adults and two teenagers' };
function tryIntensity(who, rides) {
  if (rides === 'gentle') return 'family';
  return who === 'toddler' ? 'split' : 'all'; // big rides with a toddler means Rider Switch
}
const SHORT_RIDE = {
  'Seven Dwarfs Mine Train': 'Seven Dwarfs', "Tiana's Bayou Adventure": "Tiana's", 'TRON Lightcycle / Run': 'TRON',
  'Big Thunder Mountain': 'Big Thunder', 'Big Thunder Mountain Railroad': 'Big Thunder',
};
const shortRide = (n) => SHORT_RIDE[n] || n;
const andList = (xs) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] || '');

// Four families the card plays through. For each one, pretend taps answer the two questions, then the
// lines of the day that differ fade out and rebuild one by one. Lines that don't change stay put, so
// you can see exactly what each answer does. The first family builds from an empty card.
const TRY_SCENES = [['toddler', 'big'], ['teens', 'big'], ['kids', 'gentle'], ['toddler', 'gentle']];
const TRY_ROWS = ['who', 'morning', 'midday', 'evening', 'why', 'chips'];
const TRY_HOLD_MS = 4200;   // reading time once a family's day is built
const TRY_TAP_MS = 700;     // one pretend tap
const TRY_LINE_MS = 380;    // gap between lines appearing
const TRY_CSS = `
@keyframes wishedRipple { from { transform: scale(0); opacity: 0.8; } to { transform: scale(12); opacity: 0; } }
@keyframes wishedFlash { 0% { background: rgba(201,169,78,0.26); } 100% { background: rgba(201,169,78,0); } }
@keyframes wishedPop { 0% { transform: scale(0.6); opacity: 0; } 70% { transform: scale(1.08); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
.wished-ripple { position: absolute; left: 50%; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 9999px; background: rgba(251,248,241,0.75); pointer-events: none; animation: wishedRipple 0.6s ease-out forwards; }
.wished-flash { animation: wishedFlash 1.8s ease-out both; }
.wished-pop { animation: wishedPop 0.45s ease-out both; }
@media (prefers-reduced-motion: reduce) { .wished-ripple, .wished-flash, .wished-pop { animation: none !important; } }
`;

function buildTryView(who, rides) {
  const intensity = tryIntensity(who, rides);
  const a = { ...TRY_BASE, party: TRY_PARTY[who], intensity };
  const days = generateStubDays(a, {});
  const i = Math.max(0, days.findIndex(d => d.park === 'Magic Kingdom'));
  const day = days[i];
  const rope = getRopeDropTargets('Magic Kingdom', intensity).slice(0, 2);
  const ll = getLLTargets('Magic Kingdom', intensity).filter(t => !rope.includes(t)).slice(0, 2);
  const single = getSinglePassPick('Magic Kingdom', intensity);
  const heights = hasChildren(a) ? rope.map(rideHeightCm).filter(Boolean) : [];
  const limited = [...rope, ...ll].filter(n => rideHeightCm(n));
  const why = [`Magic Kingdom has the most to do, so it gets your first full day while everyone's fresh. You land in the evening, so Day 1 is a gentle few hours at ${days[0].park}.`];
  if (who === 'toddler' && limited.length) why.push(`With a toddler, use Rider Switch on ${shortRide(limited[0])}: one of you rides while the other waits, then you swap without queuing again.`);
  else why.push(`${andList(rope.map(shortRide))} first, before the queues build.`);
  return {
    dayNo: i + 1,
    date: day && day.date ? day.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '',
    who: TRY_WHO_LINE[who],
    morning: { main: `Rope drop ${rope.map(shortRide).join(', then ')}`, sub: 'Leave 75 minutes before opening.', heights },
    midday: { main: `Multi Pass: ${andList(ll.map(shortRide))}`, sub: single && !rope.includes(single) ? `${shortRide(single)} needs a Single Pass if it's a must-do.` : 'Lunch in the park. Booking a table? 11am beats the rush.' },
    evening: { main: 'Happily Ever After fireworks', sub: 'Claim a spot on the hub grass 60 to 90 minutes early.' },
    why,
    chips: days.slice(0, 5).map((d, k) => [String(k + 1), d.park]),
    more: Math.max(0, days.length + 1 - 5), // + the flying-home day
  };
}
const tryRowSig = (v, k) => JSON.stringify(v[k]);
// every family the pills can make, so each line can hold the space of its longest version
const TRY_COMBOS = ['toddler', 'kids', 'teens'].flatMap(w => [['gentle'], ['big']].map(([r]) => [w, r]));

function TryPill({ on, label, onClick, tapKey, pressed }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className="relative overflow-hidden text-[12px] px-3 min-h-[32px] rounded-full"
      style={{ fontFamily: 'Helvetica, Arial, sans-serif', border: `1px solid ${on ? '#9a7b2e' : '#d6cdb8'}`, background: on ? '#9a7b2e' : 'transparent', color: on ? '#fbf8f1' : '#57534e', transform: pressed ? 'scale(0.93)' : 'none', transition: 'background 0.3s, color 0.3s, border-color 0.3s, transform 0.15s' }}>
      {label}
      {tapKey ? <span key={tapKey} className="wished-ripple" aria-hidden="true" /> : null}
    </button>
  );
}

function TryPlanCard({ onAuto, onWho, onRides, onBuild }) {
  const first = TRY_SCENES[0];
  const [sel, setSel] = useState({ who: null, rides: null });     // which options look picked
  const [content, setContent] = useState(() => buildTryView(first[0], first[1]));
  const [shown, setShown] = useState(() => new Set());             // lines currently visible
  const [flash, setFlash] = useState(() => new Set());             // lines that just changed
  const [tap, setTap] = useState(null);                            // { row, v, key, pressed }
  const [playing, setPlaying] = useState(true);
  const [reduced, setReduced] = useState(false);
  const startRef = useRef(null);   // the day title: once it and the questions above it are on screen, start
  const st = useRef({ playing: true, hovering: false, waiting: null, started: false, sel: { who: null, rides: null }, content: null, timers: [] });
  st.current.content = content;
  const ghosts = React.useMemo(() => TRY_COMBOS.map(([w, r]) => buildTryView(w, r)), []);

  const later = (ms, fn) => { st.current.timers.push(setTimeout(fn, ms)); };
  const clearAll = () => { st.current.timers.forEach(clearTimeout); st.current.timers = []; st.current.waiting = null; };
  const pick = (row, v) => { st.current.sel = { ...st.current.sel, [row]: v }; setSel(st.current.sel); };

  const runScene = (n, intro) => {
    st.current.timers = [];
    const [w, r] = TRY_SCENES[n];
    const next = buildTryView(w, r);
    const changed = intro ? TRY_ROWS : TRY_ROWS.filter(k => tryRowSig(st.current.content, k) !== tryRowSig(next, k));
    let t = intro ? 350 : 0;
    const tapOn = (row, v) => {
      later(t, () => setTap({ row, v, key: Date.now(), pressed: true }));
      later(t + 160, () => { setTap(x => (x ? { ...x, pressed: false } : x)); pick(row, v); });
      t += TRY_TAP_MS;
    };
    if (st.current.sel.who !== w) tapOn('who', w);
    if (st.current.sel.rides !== r) tapOn('rides', r);
    if (!intro) {
      later(t, () => setShown(s => { const x = new Set(s); changed.forEach(k => x.delete(k)); return x; }));
      t += 400;
    }
    later(t, () => { setContent(next); st.current.content = next; onAuto(w, r); });
    t += 60;
    changed.forEach((k, i) => later(t + i * TRY_LINE_MS, () => {
      setShown(s => new Set([...s, k]));
      if (!intro) setFlash(f => new Set([...f, k]));
    }));
    t += changed.length * TRY_LINE_MS + TRY_HOLD_MS;
    later(t, () => {
      setFlash(new Set()); setTap(null);
      const go = () => runScene((n + 1) % TRY_SCENES.length, false);
      if (st.current.playing && !st.current.hovering) go(); else st.current.waiting = go;
    });
  };
  const resumeIfWaiting = () => {
    if (st.current.playing && !st.current.hovering && st.current.waiting) { const go = st.current.waiting; st.current.waiting = null; go(); }
  };

  // Reduced motion: show the first family's day, fully built, and stay still.
  // Otherwise start once the questions and the day title are on screen, so phones see it from the beginning.
  useEffect(() => {
    let still = false;
    try { still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { still = false; }
    if (still) {
      setReduced(true); st.current.playing = false; setPlaying(false);
      pick('who', first[0]); pick('rides', first[1]); setShown(new Set(TRY_ROWS));
      return undefined;
    }
    const start = () => { if (st.current.started) return; st.current.started = true; runScene(0, true); };
    let io = null;
    if (typeof IntersectionObserver !== 'undefined' && startRef.current) {
      io = new IntersectionObserver((entries) => { if (entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.99)) { io.disconnect(); start(); } }, { threshold: 1 });
      io.observe(startRef.current);
    } else {
      later(600, start);
    }
    return () => { if (io) io.disconnect(); clearAll(); };
  }, []);

  // A real tap stops the show and shows that family's day straight away.
  const showNow = (w, r) => {
    clearAll(); st.current.started = true; st.current.playing = false; setPlaying(false);
    const next = buildTryView(w, r);
    pick('who', w); pick('rides', r);
    setContent(next); st.current.content = next;
    setShown(new Set(TRY_ROWS)); setFlash(new Set()); setTap(null);
    onAuto(w, r);
  };
  const pickWho = (v) => { showNow(v, st.current.sel.rides || first[1]); onWho(v); };
  const pickRides = (v) => { showNow(st.current.sel.who || first[0], v); onRides(v); };
  const togglePlay = () => {
    const now = !st.current.playing;
    st.current.playing = now; setPlaying(now);
    if (!now) return;
    if (st.current.waiting) { resumeIfWaiting(); return; }
    if (!st.current.timers.length) {
      const idx = TRY_SCENES.findIndex(([w, r]) => w === st.current.sel.who && r === st.current.sel.rides);
      runScene((idx + 1) % TRY_SCENES.length, false);
    }
  };
  const onPointerEnter = (e) => { if (e.pointerType === 'mouse') st.current.hovering = true; };
  const onPointerLeave = (e) => { if (e.pointerType === 'mouse') { st.current.hovering = false; resumeIfWaiting(); } };

  const fade = (k, extra = {}) => ({
    opacity: shown.has(k) ? 1 : 0,
    transform: shown.has(k) ? 'none' : 'translateY(6px)',
    transition: 'opacity 0.4s ease, transform 0.4s ease',
    ...extra,
  });
  const v = content;
  const sans = { fontFamily: 'Helvetica, Arial, sans-serif' };
  const serif = { fontFamily: 'Georgia, serif' };
  const tapFor = (row, val) => (tap && tap.row === row && tap.v === val ? tap : null);
  // The live text sits on top of invisible copies of every family's version, so the line is always
  // as tall as its longest version and the card never jumps.
  const stack = (render) => (
    <div className="grid min-w-0">
      {ghosts.map((g, i) => <div key={i} aria-hidden="true" style={{ gridArea: '1 / 1', visibility: 'hidden' }}>{render(g, true)}</div>)}
      <div style={{ gridArea: '1 / 1' }}>{render(v, false)}</div>
    </div>
  );
  const heights = (h, ghost) => (
    <div className="flex items-center gap-1.5 mt-1 min-h-[20px]">
      {h.length > 0 && <span className="text-[9px] tracking-[0.12em] uppercase text-stone-500" style={sans}>Min height</span>}
      {h.map((cm, i) => (
        <span key={`${cm}-${i}-${shown.has('morning') ? 'on' : 'off'}`} className={`text-[10.5px] px-1.5 rounded ${!ghost && shown.has('morning') ? 'wished-pop' : ''}`}
          style={{ ...sans, border: '1px solid #c9a94e', color: '#7b6224', background: '#fbf6e9', animationDelay: `${180 + i * 140}ms` }}>{cm}cm</span>
      ))}
      {h.length === 0 && <span className="text-[11px] italic text-stone-500" style={serif}>No height limits to plan around.</span>}
    </div>
  );
  const row = (k, label) => (
    <div className={`flex gap-3 py-1.5 px-1 -mx-1 rounded ${flash.has(k) ? 'wished-flash' : ''}`} style={fade(k)}>
      <span className="w-[50px] shrink-0 pt-[4px] text-[9px] tracking-[0.12em] uppercase text-stone-500" style={sans}>{label}</span>
      {stack((x, ghost) => (
        <>
          <div className="text-[13.5px] text-stone-900 leading-snug" style={serif}>{x[k].main}</div>
          <div className="text-[11.5px] text-stone-500 leading-snug mt-0.5" style={serif}>{x[k].sub}</div>
          {k === 'morning' && heights(x.morning.heights, ghost)}
        </>
      ))}
    </div>
  );

  return (
    <div className="rounded-lg max-w-sm mb-3 overflow-hidden" style={{ border: '1px solid #e7ddc8', background: 'linear-gradient(180deg,#fdfaf3 0%,#f6efe0 100%)', boxShadow: '0 14px 36px -16px rgba(28,25,23,0.32)' }}
      onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <style>{TRY_CSS}</style>
      <div className="px-5 pt-4 pb-4" style={{ borderLeft: '4px solid #c9a94e' }}>
        <div className="flex items-baseline justify-between gap-3 mb-3">
          <div className="text-[10px] tracking-[0.18em] uppercase" style={{ ...sans, color: '#7b6224' }}>Watch it plan for each family</div>
          {!reduced && (
            <button type="button" onClick={togglePlay} className="text-[10px] tracking-[0.14em] uppercase text-stone-500 min-h-[28px]" style={sans} aria-label={playing ? 'Pause the example' : 'Play the example'}>
              {playing ? 'Pause' : 'Play'}
            </button>
          )}
        </div>
        <div className="text-[9px] tracking-[0.14em] uppercase text-stone-500 mb-1.5" style={sans}>Who's coming?</div>
        <div className="flex flex-wrap gap-1.5 mb-2.5" role="group" aria-label="Who's coming">
          {[['toddler', 'A toddler'], ['kids', 'Primary-age kids'], ['teens', 'Teenagers']].map(([val, label]) => {
            const tp = tapFor('who', val);
            return <TryPill key={val} on={sel.who === val} label={label} onClick={() => pickWho(val)} tapKey={tp ? tp.key : null} pressed={!!(tp && tp.pressed)} />;
          })}
        </div>
        <div className="text-[9px] tracking-[0.14em] uppercase text-stone-500 mb-1.5" style={sans}>Which rides?</div>
        <div className="flex flex-wrap gap-1.5 mb-4" role="group" aria-label="Which rides">
          {[['gentle', 'Family rides'], ['big', 'The big ones']].map(([val, label]) => {
            const tp = tapFor('rides', val);
            return <TryPill key={val} on={sel.rides === val} label={label} onClick={() => pickRides(val)} tapKey={tp ? tp.key : null} pressed={!!(tp && tp.pressed)} />;
          })}
        </div>
        <div className="pt-3" style={{ borderTop: '1px solid #ece3cf' }} aria-live={playing ? 'off' : 'polite'}>
          <div ref={startRef} className="flex items-baseline justify-between gap-3">
            <span className="text-[17px] text-stone-900" style={serif}>Day {v.dayNo} · Magic Kingdom</span>
            <span className="text-[10px] tracking-[0.12em] uppercase text-stone-500 shrink-0" style={sans}>{v.date}</span>
          </div>
          <div className={`text-[12px] leading-snug text-stone-500 mb-2 rounded ${flash.has('who') ? 'wished-flash' : ''}`} style={fade('who', serif)}>{stack(x => <>{x.who}, two weeks in August</>)}</div>
          {row('morning', 'Morning')}
          {row('midday', 'Midday')}
          {row('evening', 'Evening')}
          <div className={`mt-3 px-3 py-2.5 rounded ${flash.has('why') ? 'wished-flash' : ''}`} style={fade('why', { background: 'rgba(154,123,46,0.07)', borderLeft: '2px solid #c9a94e', transform: shown.has('why') ? 'none' : 'translateY(10px)' })}>
            <div className="flex items-center gap-1.5 mb-1">
              <WishStar size={12} />
              <span className="text-[10px] tracking-[0.16em] uppercase" style={{ ...sans, color: '#7b6224' }}>Why Magic Kingdom today</span>
            </div>
            {stack(x => x.why.map((w, k) => <p key={k} className={`text-[12px] text-stone-700 leading-snug ${k ? 'mt-1.5' : ''}`} style={serif}>{w}</p>))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5" style={fade('chips')}>
            {v.chips.map(([n, pk]) => {
              const tone = dayTone(pk);
              const here = Number(n) === v.dayNo;
              return (
                <span key={n} className="text-[10.5px] px-2 py-0.5 rounded-full whitespace-nowrap" style={{ ...sans, border: `1px solid ${tone.edge}`, background: here ? tone.open : tone.closed, color: tone.ink, fontWeight: here ? 600 : 400 }}>{n} · {dayLabel(pk)}</span>
              );
            })}
            <span className="text-[10.5px] text-stone-500 italic" style={serif}>and {v.more} more days</span>
          </div>
        </div>
        <button type="button" onClick={onBuild} className="mt-4 min-h-[36px] text-[11px] tracking-[0.16em] uppercase" style={{ ...sans, color: '#7b6224' }}>
          Build your own plan →
        </button>
      </div>
    </div>
  );
}

function Intro({ onStart, onStartWith = null }) {
  const [tryWho, setTryWho] = useState(TRY_SCENES[0][0]);
  const [tryRides, setTryRides] = useState(TRY_SCENES[0][1]);
  const [touched, setTouched] = useState(false);
  const startWithPicks = () => {
    track('hero_try_build_clicked', { who: tryWho, rides: tryRides });
    if (onStartWith) onStartWith({ party: TRY_PARTY[tryWho], intensity: tryIntensity(tryWho, tryRides) });
    else onStart();
  };
  const CTA = (
    <>
      <button
        onClick={touched ? startWithPicks : onStart}
        className="w-full sm:w-auto px-10 py-4 text-sm tracking-[0.2em] uppercase transition-transform hover:-translate-y-0.5"
        style={{ fontFamily: 'Helvetica, Arial, sans-serif', background: '#1c1917', color: '#f4f1ea', borderRadius: '12px', boxShadow: '0 3px 0 rgba(109,87,32,0.9), 0 14px 26px -8px rgba(28,25,23,0.42)' }}
      >
        Build my plan, free
      </button>
      <div className="mt-4 text-xs tracking-[0.1em] uppercase text-stone-500" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
        No sign-up to start &middot; Takes minutes
      </div>
    </>
  );

  return (
    <div>
      <div className="mb-20">
        <div className="text-xs tracking-[0.28em] uppercase mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
          Free Walt Disney World planner for UK families
        </div>
        <h1 className="text-[1.6rem] leading-[1.12] md:text-5xl md:leading-[1.08] text-stone-900 mb-3" style={{ fontFamily: 'Georgia, serif' }}>
          Walt Disney World, planned around your family. In minutes.
        </h1>
        <p className="text-sm md:text-lg text-stone-600 max-w-xl leading-relaxed mb-5">
          A day-by-day plan for your dates, your children's ages and your pace. For UK families, from a few nights to three weeks. No spreadsheets, no guesswork.
        </p>

        <div className="mb-8">{CTA}</div>

        <TryPlanCard
          onAuto={(w, r) => { setTryWho(w); setTryRides(r); }}
          onWho={(v) => { setTryWho(v); setTouched(true); track('hero_try_changed', { who: v, rides: tryRides }); }}
          onRides={(v) => { setTryRides(v); setTouched(true); track('hero_try_changed', { who: tryWho, rides: v }); }}
          onBuild={touched ? startWithPicks : () => { track('hero_card_build_clicked'); onStart(); }} />
        <p className="text-xs md:text-[13px] text-stone-500 max-w-sm mb-5 flex items-start gap-2 leading-snug" style={{ fontFamily: 'Georgia, serif' }}>
          <span style={{ color: '#9a7b2e' }}>✦</span>
          <span>Watch the plan change with each family. Yours is built from all your answers: your dates, your hotel, when you land and how you like to do things.</span>
        </p>
      </div>

      <div className="border-t border-stone-300 pt-16 mb-20">
        <div className="text-xs tracking-[0.3em] uppercase mb-8" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>How it works</div>
        <div className="space-y-6 max-w-xl">
          {[['1', 'Tell us about your trip.', 'Your dates, who is coming, your resort and pace.'], ['2', 'Get your Wished strategy.', 'We turn it into a smart, ordered plan \u2014 not a generic schedule.'], ['3', 'Save your day-by-day plan.', 'Yours to keep, tweak and follow.']].map(([n, t, s]) => (
            <div key={n} className="flex gap-4">
              <div className="shrink-0 text-lg" style={{ fontFamily: 'Georgia, serif', color: '#9a7b2e' }}>{n}</div>
              <div>
                <div className="text-stone-900 text-lg" style={{ fontFamily: 'Georgia, serif' }}>{t}</div>
                <div className="text-stone-600 text-sm leading-relaxed">{s}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-stone-300 pt-16 mb-20">
        <p className="text-2xl md:text-3xl text-stone-800 italic leading-snug max-w-2xl mb-6" style={{ fontFamily: 'Georgia, serif' }}>
          The Disney trip you won&rsquo;t second-guess.
        </p>
        <p className="text-stone-700 max-w-2xl leading-relaxed">
          No one-size-fits-all itineraries. No expensive mistakes you only spot too late. No more evenings lost to forums and spreadsheets &mdash; just a plan built around your family, from people who have worked out what actually matters.
        </p>
      </div>

      <div className="border-t border-stone-300 pt-16 mb-20">
        <div className="text-xs tracking-[0.3em] uppercase mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>What you get</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 max-w-xl">
          {['A park order that actually works', 'Built-in rest days', 'Lightning Lane guidance', 'A full day-by-day plan', 'The non-obvious local tips'].map(item => (
            <div key={item} className="flex items-center gap-2 text-stone-700">
              <Check size={14} style={{ color: '#9a7b2e' }} />
              <span style={{ fontFamily: 'Georgia, serif' }}>{item}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-stone-300 pt-16 mb-20">
        <div className="text-xs tracking-[0.3em] uppercase mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>Who this is for</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
          <div>
            <div className="text-sm tracking-[0.2em] uppercase text-stone-900 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 600 }}>The right fit</div>
            <p className="text-stone-700 leading-relaxed">First-timers, or families who have been once and want to do it properly next time. We make the calls that aren&rsquo;t obvious &mdash; which park on which day, when Lightning Lane earns its keep, what to book and what to skip.</p>
          </div>
          <div>
            <div className="text-sm tracking-[0.2em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 600 }}>The wrong fit</div>
            <p className="text-stone-600 leading-relaxed">Annual passholders and regular visitors who already know their way around. You&rsquo;ve got your own rhythm &mdash; this is built for people doing it for the first time.</p>
          </div>
        </div>
      </div>

      <div className="border-t border-stone-300 pt-16 text-center">
        <p className="text-stone-600 mb-6 max-w-md mx-auto italic" style={{ fontFamily: 'Georgia, serif' }}>
          Wish it. We&rsquo;ll plan the rest.
        </p>
        {CTA}
      </div>
    </div>
  );
}

function StepHeader({ icon: Icon, eyebrow, title, sub }) {
  return (
    <div className="mb-10">
      <div className="flex items-center gap-3 mb-4">
        <Icon size={18} strokeWidth={1.5} style={{ color: '#9a7b2e' }} />
        <div className="text-xs tracking-[0.3em] uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
          {eyebrow}
        </div>
      </div>
      <h2 className="text-3xl md:text-4xl text-stone-900 font-normal italic mb-3 leading-tight">
        {title}
      </h2>
      {sub && <p className="text-stone-600 leading-relaxed max-w-lg">{sub}</p>}
    </div>
  );
}

function DatesStep({ dates, arrival, onRange, onArrival }) {
  const arrivalOpts = [
    { v: 'morning', label: 'Morning · before 11am' },
    { v: 'midday', label: 'Midday · 11am-3pm' },
    { v: 'evening', label: 'Late afternoon · after 3pm' },
    { v: 'night', label: 'Evening · after 7pm' },
  ];

  return (
    <div>
      <StepHeader icon={Calendar} eyebrow="Question 1" title="When are you going?" sub="We'll cross-reference crowd levels, special events, and any park early-closures across these dates." />
      <RangeCalendar start={dates.start} end={dates.end} onRangeChange={onRange} />
      <div className="mt-10">
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          What time do you arrive on Day 1?
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {arrivalOpts.map(o => (
            <button
              key={o.v}
              onClick={() => onArrival(o.v)}
              className="text-left p-3 transition-all border"
              style={{
                background: arrival === o.v ? '#1c1917' : '#fafaf9',
                color: arrival === o.v ? '#f4f1ea' : '#1c1917',
                borderColor: arrival === o.v ? '#1c1917' : '#d6d3d1',
                fontFamily: 'Georgia, serif',
                fontSize: '0.9rem',
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function RangeCalendar({ start, end, onRangeChange }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const initialMonth = start ? parseISODate(start) : today;
  const [viewMonth, setViewMonth] = useState(new Date(initialMonth.getFullYear(), initialMonth.getMonth(), 1));

  const startDate = start ? parseISODate(start) : null;
  const endDate = end ? parseISODate(end) : null;
  if (startDate) startDate.setHours(0, 0, 0, 0);
  if (endDate) endDate.setHours(0, 0, 0, 0);

  const fmt = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const handleDayClick = (day) => {
    // Two-click logic: first click sets start (clears end), second click sets end.
    if (!startDate || (startDate && endDate)) {
      onRangeChange(fmt(day), '');
    } else {
      if (day < startDate) {
        // clicked before start — restart the range from here
        onRangeChange(fmt(day), '');
      } else {
        onRangeChange(fmt(startDate), fmt(day));
      }
    }
  };

  const nights = startDate && endDate ? Math.round((endDate - startDate) / 86400000) : null;

  const prevMonth = () => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1));
  const nextMonth = () => setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1));

  const renderMonth = (monthDate) => {
    const year = monthDate.getFullYear();
    const month = monthDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startWeekday = (firstDay.getDay() + 6) % 7; // Mon=0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));

    return (
      <div className="flex-1">
        <div className="text-center text-sm tracking-[0.15em] uppercase text-stone-700 mb-4" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          {monthDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
        </div>
        <div className="grid grid-cols-7 gap-y-1 mb-2">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, idx) => (
            <div key={idx} className="text-center text-xs text-stone-400" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {cells.map((day, idx) => {
            if (!day) return <div key={idx} />;
            day.setHours(0, 0, 0, 0);
            const isPast = day < today;
            const isStart = startDate && day.getTime() === startDate.getTime();
            const isEnd = endDate && day.getTime() === endDate.getTime();
            const inRange = startDate && endDate && day > startDate && day < endDate;
            const isEdge = isStart || isEnd;
            return (
              <div key={idx} className="flex justify-center">
                <button
                  onClick={() => !isPast && handleDayClick(day)}
                  disabled={isPast}
                  className="w-9 h-9 flex items-center justify-center text-sm transition-all"
                  style={{
                    fontFamily: 'Georgia, serif',
                    cursor: isPast ? 'default' : 'pointer',
                    background: isEdge ? '#9a7b2e' : inRange ? '#e8ddc2' : 'transparent',
                    color: isPast ? '#d6d3d1' : isEdge ? '#f4f1ea' : '#1c1917',
                    borderRadius: isEdge ? '4px' : inRange ? '0' : '4px',
                  }}
                >
                  {day.getDate()}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const secondMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1);

  return (
    <div>
      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-4 mb-8 pb-6 border-b border-stone-300">
        <div>
          <div className="text-xs tracking-[0.2em] uppercase text-stone-400 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Arrival</div>
          <div className="text-lg text-stone-900" style={{ fontFamily: 'Georgia, serif' }}>
            {startDate ? startDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </div>
        </div>
        <div>
          <div className="text-xs tracking-[0.2em] uppercase text-stone-400 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Departure</div>
          <div className="text-lg text-stone-900" style={{ fontFamily: 'Georgia, serif' }}>
            {endDate ? endDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </div>
        </div>
        <div>
          <div className="text-xs tracking-[0.2em] uppercase text-stone-400 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Nights</div>
          <div className="text-lg text-stone-900" style={{ fontFamily: 'Georgia, serif' }}>
            {nights !== null ? nights : '—'}
          </div>
        </div>
      </div>

      {/* Calendar nav */}
      <div className="flex items-center justify-between mb-6">
        <button onClick={prevMonth} className="w-9 h-9 flex items-center justify-center border border-stone-300 text-stone-600 hover:bg-stone-900 hover:text-stone-50 transition-colors">
          <ChevronLeft size={16} />
        </button>
        <div className="text-xs tracking-[0.2em] uppercase text-stone-400" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          {!startDate ? 'Pick your arrival date' : !endDate ? 'Now pick your departure' : 'Tap a new arrival date to change'}
        </div>
        <button onClick={nextMonth} className="w-9 h-9 flex items-center justify-center border border-stone-300 text-stone-600 hover:bg-stone-900 hover:text-stone-50 transition-colors">
          <ChevronRight size={16} />
        </button>
      </div>

      {/* Two months side by side on desktop, one on mobile */}
      <div className="flex flex-col md:flex-row gap-8">
        {renderMonth(viewMonth)}
        <div className="hidden md:block">{renderMonth(secondMonth)}</div>
      </div>
    </div>
  );
}

function PartyStep({ party, onChange }) {
  const groups = [
    { key: 'adults', label: 'Adults', sub: '18+' },
    { key: 'teens', label: 'Teens', sub: '13–17' },
    { key: 'kids', label: 'Kids', sub: '3–12' },
    { key: 'under3', label: 'Under 3', sub: 'Free entry' },
  ];
  return (
    <div>
      <StepHeader icon={Users} eyebrow="Question 2" title="Who's travelling with you?" sub="Ages drive ride access, height limits, pace, and Rider Switch if some of you do thrills and others don't." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {groups.map(g => (
          <Counter key={g.key} label={g.label} sub={g.sub} value={party[g.key]} onChange={v => onChange(g.key, v)} />
        ))}
      </div>
    </div>
  );
}

function Counter({ label, sub, value, onChange }) {
  return (
    <div className="border border-stone-300 p-5 bg-stone-50/50">
      <div className="text-sm tracking-wider uppercase text-stone-700 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{label}</div>
      <div className="text-xs text-stone-500 mb-4" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{sub}</div>
      <div className="flex items-center justify-between">
        <button onClick={() => onChange(Math.max(0, value - 1))} className="w-8 h-8 flex items-center justify-center border border-stone-400 text-stone-700 hover:bg-stone-900 hover:text-stone-50 transition-colors">−</button>
        <div className="text-3xl text-stone-900" style={{ fontFamily: 'Georgia, serif' }}>{value}</div>
        <button onClick={() => onChange(value + 1)} className="w-8 h-8 flex items-center justify-center border border-stone-400 text-stone-700 hover:bg-stone-900 hover:text-stone-50 transition-colors">+</button>
      </div>
    </div>
  );
}

function DaysStep({ value, onChange, max = 21, freeDays = null, onFreeDays = () => {} }) {
  const days = typeof value === 'number' ? value : 5;
  const otherDays = Math.max(0, max - 1 - days); // days before the flight without theme park tickets
  return (
    <div>
      <StepHeader icon={Clock} eyebrow="Question 3" title="How many days in the parks?" sub="Not your full trip — just the days you'll have park tickets for." />
      <div className="border border-stone-300 p-6 bg-stone-50/50">
        <div className="text-xs tracking-[0.2em] uppercase text-stone-500 mb-4" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Park days</div>
        <div className="flex items-center gap-5">
          <button onClick={() => onChange(Math.max(2, days - 1))} className="w-12 h-12 flex items-center justify-center border border-stone-400 text-stone-700 text-xl hover:bg-stone-900 hover:text-stone-50 transition-colors">−</button>
          <div className="text-4xl text-stone-900 min-w-[3.5rem] text-center" style={{ fontFamily: 'Georgia, serif' }}>{days}</div>
          <button onClick={() => onChange(Math.min(max, days + 1))} className="w-12 h-12 flex items-center justify-center border border-stone-400 text-stone-700 text-xl hover:bg-stone-900 hover:text-stone-50 transition-colors">+</button>
        </div>
        <p className="text-sm text-stone-500 mt-5 leading-relaxed max-w-md">
          We've set this from your dates and left the last day free for travelling home. Add it back if you'll have park tickets then too.
        </p>
      </div>
      {otherDays > 0 && (
        <div className="mt-8">
          <div className="text-stone-900 text-lg mb-1" style={{ fontFamily: 'Georgia, serif' }}>
            That leaves {otherDays} {otherDays === 1 ? 'day' : 'days'} without theme park tickets. Where do you want {otherDays === 1 ? 'it' : 'them'}?
          </div>
          <p className="text-sm text-stone-500 mb-4">Any rest or water park days you choose later come out of these.</p>
          <div className="space-y-3">
            <SelectCard selected={freeDays === 'spread'} onClick={() => onFreeDays('spread')} title="Spread through the trip" sub="Breathers between park days: the pool, the shops, a day off." />
            <SelectCard selected={freeDays === 'after'} onClick={() => onFreeDays('after')} title="Together at the end" sub="Disney first, then Universal, the coast or the pool." />
          </div>
        </div>
      )}
    </div>
  );
}

function IntensityStep({ value, onChange }) {
  const opts = [
    { v: 'all', label: 'Everything, including the big coasters', sub: 'Tron, Rise, Guardians, Slinky, Tower of Terror — all in.' },
    { v: 'family', label: 'Family rides and gentler thrills', sub: "Think Tiana's Bayou Adventure and Seven Dwarfs, not TRON or Rock 'n' Roller Coaster." },
    { v: 'calm', label: 'Mostly the calm stuff', sub: 'Theming, shows, character meets, dark rides.' },
    { v: 'split', label: "Mixed — some will, some won't", sub: "We'll plan Rider Switch into the day." },
  ];
  return (
    <div>
      <StepHeader icon={Gauge} eyebrow="Question 4" title="How much thrill are you after?" sub="Be honest — this drives which parks get more time and how we sequence the day." />
      <div className="space-y-3">
        {opts.map(o => <SelectCard key={o.v} selected={value === o.v} onClick={() => onChange(o.v)} title={o.label} sub={o.sub} />)}
      </div>
    </div>
  );
}

function RhythmStep({ value, onChange }) {
  const opts = [
    { v: 'rope', label: 'Rope drop to close', sub: 'Long days, maximum park time.' },
    { v: 'split', label: 'Early start, midday break, evening return', sub: 'Pool or nap in the afternoon.' },
    { v: 'late', label: 'Late start, stay till close', sub: 'Sleep in, evening parks.' },
    { v: 'morning', label: 'Mornings only', sub: 'Out by lunch most days.' },
    { v: 'unsure', label: 'Not sure — recommend', sub: "We'll suggest based on your party and dates." },
  ];
  return (
    <div>
      <StepHeader icon={Sparkles} eyebrow="Question 5" title="What does your ideal park day look like?" sub="Long days drain young kids. Late starts waste cool morning hours. There's no right answer — just yours." />
      <div className="space-y-3">
        {opts.map(o => <SelectCard key={o.v} selected={value === o.v} onClick={() => onChange(o.v)} title={o.label} sub={o.sub} />)}
      </div>
    </div>
  );
}

function PropertyStep({ property, resort, transport, onProperty, onResort, onTransport }) {
  const resorts = [
    'Grand Floridian', 'Polynesian', 'Contemporary', 'Wilderness Lodge',
    'BoardWalk', 'Beach/Yacht Club', 'Riviera', 'Caribbean Beach',
    'Coronado Springs', 'Animal Kingdom Lodge', 'Port Orleans',
    'Pop Century', 'All-Star Resorts', 'Art of Animation', 'Other Disney resort',
  ];
  const transportOpts = [
    { v: 'rental', label: 'Rental car', sub: 'Drive to each park. Most flexible. Parking is $35 a day, and one fee covers every Disney park that day.' },
    { v: 'rideshare', label: 'Uber/Lyft', sub: 'No parking hassle, but expect $20-40 each way.' },
    { v: 'mears', label: 'Theme park shuttle', sub: 'A paid shuttle from your hotel area. Cheaper than Uber, but on a fixed schedule.' },
    { v: 'walk', label: 'Hotel shuttle', sub: 'Free at many off-site hotels — but times are fixed, so plan around them.' },
  ];
  return (
    <div>
      <StepHeader icon={Hotel} eyebrow="Question 6" title="Where are you staying?" sub="On-property gets you Early Theme Park Entry and easier transport. Off-property usually wins on space and cost." />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8">
        <SelectCard selected={property === 'on'} onClick={() => onProperty('on')} title="On Disney property" sub="Disney resort, with park transport included." />
        <SelectCard selected={property === 'off'} onClick={() => onProperty('off')} title="Off-property" sub="Hotel, villa, or rental nearby." />
      </div>
      {property === 'on' && (
        <div>
          <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Which resort?</div>
          <select
            value={resort}
            onChange={e => onResort(e.target.value)}
            className="w-full bg-transparent border-b border-stone-400 pb-2 text-lg text-stone-900 focus:outline-none focus:border-stone-900"
            style={{ fontFamily: 'Georgia, serif' }}
          >
            <option value="">Select your resort…</option>
            {resorts.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      )}
      {property === 'off' && (
        <div>
          <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>How are you getting to the parks?</div>
          <div className="space-y-3">
            {transportOpts.map(o => <SelectCard key={o.v} selected={transport === o.v} onClick={() => onTransport(o.v)} title={o.label} sub={o.sub} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function LightningStep({ value, onChange }) {
  const opts = [
    { v: 'always', label: 'Yes, every park day', sub: 'Multi Pass daily, plus Single Pass for the big headliners. Maximum convenience, maximum cost.' },
    { v: 'smart', label: 'Where it earns its keep', sub: "We'll recommend per day — heavy parks and high-crowd days only." },
    { v: 'none', label: 'Avoid it entirely', sub: 'Standby queues only. Rope drop discipline required.' },
    { v: 'unsure', label: 'Recommend', sub: "Based on your dates and party — we'll tell you which days are worth it." },
  ];
  return (
    <div>
      <StepHeader icon={Zap} eyebrow="Question 7" title="How do you feel about skipping the lines?" sub="Disney's paid line-skip system. Multi Pass bundles regular rides; Single Pass buys the top headliners individually (Tron, Rise of the Resistance, Flight of Passage). Most experienced parties pay selectively, not always." />
      <div className="space-y-3">
        {opts.map(o => <SelectCard key={o.v} selected={value === o.v} onClick={() => onChange(o.v)} title={o.label} sub={o.sub} />)}
      </div>
    </div>
  );
}

function DiningStep({ value, onChange }) {
  const opts = [
    { v: 'full', label: 'Sit-down meals most days', sub: "You want the table-service experience." },
    { v: 'mix', label: 'A few standouts, counter-service the rest', sub: 'Two or three really good sit-downs.' },
    { v: 'qs', label: 'Counter-service throughout', sub: 'No reservations, no waiting around.' },
    { v: 'unsure', label: 'Recommend', sub: "We'll suggest based on your party and pace." },
  ];
  return (
    <div>
      <StepHeader icon={Sparkles} eyebrow="Question 8" title="How do you want to eat?" sub="Table-service restaurants open for booking 60 days ahead at 6am Florida time, usually 11am in the UK. Some love that. Plenty don't." />
      <div className="space-y-3">
        {opts.map(o => <SelectCard key={o.v} selected={value === o.v} onClick={() => onChange(o.v)} title={o.label} sub={o.sub} />)}
      </div>
    </div>
  );
}

function ExtrasStep({ hopper, evenings, onHopper, onEvenings }) {
  const hopperOpts = [
    { v: 'yes', label: 'Yes, we\u2019ll hop', sub: 'Park Hopper comes with Magic Tickets. Start at one park, then hop to another once you\u2019ve tapped in.' },
    { v: 'no', label: 'No, one park a day', sub: 'Simpler days, less travelling between parks.' },
    { v: 'unsure', label: 'Recommend', sub: "We'll tell you whether hopping suits your plan." },
  ];
  const eveningsOpts = [
    { v: 'late', label: "We'll stay for fireworks", sub: 'Happily Ever After at MK, Fantasmic at HS.' },
    { v: 'flex', label: 'Sometimes', sub: 'Some nights yes, some nights no.' },
    { v: 'early', label: 'Out by 8pm most nights', sub: 'Kids in bed, or just not built for late nights.' },
  ];
  return (
    <div>
      <StepHeader icon={Compass} eyebrow="Question 9" title="A couple more" sub="Park hopper, and how late the party can stay out." />
      <div className="mb-10">
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Park hopper?</div>
        <div className="space-y-3">
          {hopperOpts.map(o => <SelectCard key={o.v} selected={hopper === o.v} onClick={() => onHopper(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>
      <div>
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Evenings — how late can you stay?</div>
        <div className="space-y-3">
          {eveningsOpts.map(o => <SelectCard key={o.v} selected={evenings === o.v} onClick={() => onEvenings(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>
    </div>
  );
}

function RestDaysStep({ restDays, restDayType, onRestDays, onRestDayType }) {
  const restOpts = [
    { v: 'middle', label: 'Yes, in the middle of the trip', sub: 'Around day 4-5 of a longer trip.' },
    { v: 'spread', label: 'Yes, every 4-5 park days', sub: 'Built-in pauses to keep energy high.' },
    { v: 'flexible', label: 'Yes, recommend timing', sub: "We'll place them based on park sequence." },
    { v: 'none', label: 'No rest days', sub: "Park every day — you'll rest when you get home." },
  ];
  const typeOpts = [
    { v: 'full', label: 'Full rest day', sub: 'Pool, resort, Disney Springs.' },
    { v: 'morning', label: 'Morning rest, evening park', sub: 'Lie in, pool morning, park from 4pm.' },
    { v: 'evening', label: 'Park morning, afternoon off', sub: 'Rope drop, park until 1pm, pool afternoon.' },
    { v: 'waterpark', label: 'Water park day', sub: 'Blizzard Beach or Typhoon Lagoon. Included with Magic Tickets.' },
  ];
  return (
    <div>
      <StepHeader icon={Sparkles} eyebrow="Question 10" title="How do you like to recharge?" sub="On longer trips, planned breaks make the difference between a good trip and a holiday everyone needs to recover from." />
      <div className={restDays && restDays !== 'none' ? 'mb-10' : ''}>
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Do you want rest days built in?</div>
        <div className="space-y-3">
          {restOpts.map(o => <SelectCard key={o.v} selected={restDays === o.v} onClick={() => onRestDays(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>
      {restDays && restDays !== 'none' && (
        <div>
          <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>What kind of rest day?</div>
          <div className="space-y-3">
            {typeOpts.map(o => <SelectCard key={o.v} selected={restDayType === o.v} onClick={() => onRestDayType(o.v)} title={o.label} sub={o.sub} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function WaterParkStep({ numDays, interest, count, open, onInterest, onCount, onOpen }) {
  // For trips under 5 days, water parks aren't realistic — show a skip message
  if (numDays < 5) {
    return (
      <div>
        <StepHeader icon={Sparkles} eyebrow="Question 11" title="Water parks" sub="Your trip's too short to add a water park day — they need a full day, and you'll get more out of the main parks. Skipping this." />
      </div>
    );
  }

  const interestOpts = [
    { v: 'yes', label: 'Yes, a definite yes', sub: "We'll build a water park day into the plan." },
    { v: 'maybe', label: 'Maybe, if it fits', sub: "We'll suggest it but keep it flexible." },
    { v: 'no', label: 'No, skip them', sub: "Stick to the four main parks." },
  ];

  const countOpts = numDays >= 10
    ? [
        { v: 1, label: 'Just one day', sub: 'A single water park visit during the trip.' },
        { v: 2, label: 'Two days', sub: 'Either both parks, or two visits.' },
        { v: 3, label: 'Three days', sub: 'Roughly one water park day per work week — good for a long trip.' },
        { v: 4, label: 'Four days', sub: 'A water park day every few days. You really like them.' },
      ]
    : [
        { v: 1, label: 'Just one day', sub: 'A single water park visit during the trip.' },
        { v: 2, label: 'Two days', sub: 'Either both parks if open, or two visits to the same one.' },
      ];

  const openOpts = [
    { v: 'typhoon', label: 'Typhoon Lagoon', sub: 'The more themed of the two — more relaxed, scenic.' },
    { v: 'blizzard', label: 'Blizzard Beach', sub: 'More slides, more thrill-focused.' },
    { v: 'both', label: 'Both are open', sub: "You've got the full choice." },
    { v: 'unsure', label: "Not sure — we'll flag it for you to check", sub: "Disney's calendar will confirm closer to your trip." },
  ];

  return (
    <div>
      <StepHeader
        icon={Sparkles}
        eyebrow="Question 11"
        title="Water parks?"
        sub="Disney has two — Typhoon Lagoon and Blizzard Beach. Disney closes one at a time for refurbishment, usually in the cooler months. Typhoon Lagoon reopens on 27 January 2027, when Blizzard Beach closes for its turn."
      />
      <div className="mb-10">
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          Are you interested in a water park day?
        </div>
        <div className="space-y-3">
          {interestOpts.map(o => <SelectCard key={o.v} selected={interest === o.v} onClick={() => onInterest(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>

      {(interest === 'yes' || interest === 'maybe') && (
        <>
          <div className="mb-10">
            <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
              How many water park days?
            </div>
            <div className="space-y-3">
              {countOpts.map(o => <SelectCard key={o.v} selected={count === o.v} onClick={() => onCount(o.v)} title={o.label} sub={o.sub} />)}
            </div>
          </div>

          <div>
            <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
              Which is open during your trip?
            </div>
            <div className="space-y-3">
              {openOpts.map(o => <SelectCard key={o.v} selected={open === o.v} onClick={() => onOpen(o.v)} title={o.label} sub={o.sub} />)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function SelectCard({ selected, onClick, title, sub }) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left p-5 transition-all border"
      style={{
        background: selected ? '#1c1917' : '#fafaf9',
        color: selected ? '#f4f1ea' : '#1c1917',
        borderColor: selected ? '#1c1917' : '#d6d3d1',
      }}
    >
      <div className="text-base mb-1" style={{ fontFamily: 'Georgia, serif' }}>{title}</div>
      {sub && <div className="text-sm leading-relaxed" style={{
        fontFamily: 'Helvetica, Arial, sans-serif',
        color: selected ? '#d6d3d1' : '#78716c',
      }}>{sub}</div>}
    </button>
  );
}

// A purpose-built, landscape, single-page artefact — the keepable "master trip board".
// NOT the stacked at-a-glance cards: a compact 7-column grid of the whole trip, built
// from the real engine (daySlots / tripShape / holidayStyle / generateStrategy).
// The printed plan. Page 1 is the at-a-glance summary (the fridge sheet). Then "Before you go"
// (the decisions, watch-outs and tips), then every day in full, about three to a page. Each day
// is one block with morning, afternoon and evening side by side, and blocks never split across
// pages, so a family can print page 1 alone or take a single day's sheet to the park. Plain
// block flow, so it holds up in Safari (which ignores the landscape setting) as well as Chrome.
function PrintablePlan({ answers, days, pinnedDays = {} }) {
  return (
    <div className="one-page-print" style={{ fontFamily: 'Georgia, serif', color: '#1c1917', padding: '0' }}>
      <PrintableOnePagePlan answers={answers} days={days} />
      <PrintBeforeYouGo answers={answers} days={days} />
      <PrintDayByDay answers={answers} days={days} pinnedDays={pinnedDays} />
    </div>
  );
}

const PRINT_SANS = { fontFamily: 'Helvetica, Arial, sans-serif' };
const printFmtDay = (d) => d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const printCrowd = (c) => c == null ? null : (c <= 3 ? ['#65a30d', 'Quieter'] : c <= 5 ? ['#a16207', 'Moderate'] : c <= 7 ? ['#c2410c', 'Busy'] : ['#9a4034', 'Peak']);

function PrintSectionHead({ eyebrow, title }) {
  return (
    <div style={{ borderBottom: '2px solid #1c1917', paddingBottom: '7px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <div>
        <div style={{ ...PRINT_SANS, fontSize: '10px', letterSpacing: '2px', textTransform: 'uppercase', color: '#9a7b2e', marginBottom: '3px' }}>{eyebrow}</div>
        <div style={{ fontSize: '20px', lineHeight: 1.1 }}>{title}</div>
      </div>
      <WishLockup height={16} />
    </div>
  );
}

function PrintBeforeYouGo({ answers, days }) {
  const strategy = generateStrategy(answers, days);
  const warnings = watchOuts(answers, days);
  const tips = generateTips(answers);
  const label = { ...PRINT_SANS, fontSize: '10px', letterSpacing: '1.8px', textTransform: 'uppercase', color: '#9a7b2e', margin: '0 0 6px' };
  const body = { ...PRINT_SANS, fontSize: '11.5px', lineHeight: 1.45, color: '#44403c' };
  return (
    <section className="print-page" style={{ breakBefore: 'page', pageBreakBefore: 'always' }}>
      <PrintSectionHead eyebrow="Before you go" title="The thinking behind your plan" />
      {strategy.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={label}>Wished recommends</div>
          {strategy.map((s, i) => (
            <div key={i} style={{ breakInside: 'avoid', pageBreakInside: 'avoid', marginBottom: '7px' }}>
              <div style={{ fontSize: '13.5px', lineHeight: 1.3 }}><span style={{ color: '#9a7b2e' }}>&#10022;</span> {s.decision}</div>
              {s.why && <div style={{ ...body, marginLeft: '14px' }}>{s.why}</div>}
              {s.buyList && (
                <div style={{ ...body, marginLeft: '14px', marginTop: '2px' }}>
                  <strong style={{ color: '#1c1917', fontWeight: 600 }}>Buy Lightning Lane on:</strong> {s.buyList.join(', ')}.
                  {s.skipList && s.skipList.length > 0 && <> <strong style={{ color: '#1c1917', fontWeight: 600 }}>Skip it on:</strong> {s.skipList.join(', ')}.</>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {warnings.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={label}>Watch out for</div>
          {warnings.map((w, i) => (
            <div key={i} style={{ ...body, breakInside: 'avoid', pageBreakInside: 'avoid', marginBottom: '5px', borderLeft: '2px solid #d8d1c2', paddingLeft: '8px' }}>
              <strong style={{ color: '#1c1917', fontWeight: 600 }}>{w.title}.</strong> {w.body}
            </div>
          ))}
        </div>
      )}
      {tips.length > 0 && (
        <div>
          <div style={label}>The non-obvious stuff</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '18px', rowGap: '6px' }}>
            {tips.map((t, i) => (
              <div key={i} style={{ ...body, fontSize: '11px', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                <strong style={{ color: '#1c1917', fontWeight: 600 }}>{t.title}.</strong> {t.body}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function PrintDayByDay({ answers, days, pinnedDays }) {
  const start = answers.dates && answers.dates.start ? parseISODate(answers.dates.start) : null;
  const end = answers.dates && answers.dates.end ? parseISODate(answers.dates.end) : null;
  const fmt = (d) => d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  const slotLabel = { ...PRINT_SANS, fontSize: '9.5px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#9a7b2e', marginBottom: '2px' };
  const slotText = { ...PRINT_SANS, fontSize: '12px', lineHeight: 1.42, color: '#292524' };
  const block = (key, edge, children) => (
    <div key={key} style={{ breakInside: 'avoid', pageBreakInside: 'avoid', border: '1px solid #e2dccd', borderTop: `4px solid ${edge}`, borderRadius: '3px', padding: '8px 12px 9px', marginBottom: '9px', background: '#fff' }}>
      {children}
    </div>
  );
  const fh = flyHomeDay(answers, days);
  return (
    <section className="print-page" style={{ breakBefore: 'page', pageBreakBefore: 'always' }}>
      <PrintSectionHead eyebrow="Day by day" title={`${fmt(start)} – ${fmt(end)}`} />
      {days.map((d, i) => {
        const r = typeof d.rationale === 'object' && d.rationale ? d.rationale : { headline: d.rationale };
        const tone = dayTone(d.park);
        const crowd = isParkName(d.park) ? printCrowd(d.crowd) : null;
        const tip = generateDayTip(d, i, answers);
        const warning = pinnedDays[i] !== undefined ? checkPinWarning(i, pinnedDays[i], d, answers) : null;
        const slots = [['Morning', r.morning], ['Afternoon', r.afternoon], ['Evening', r.evening]].filter(([, t]) => t);
        return block(i, tone.edge, (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ ...PRINT_SANS, fontSize: '10px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#78716c' }}>Day {i + 1} · {printFmtDay(d.date)}</span>
                <span style={{ fontSize: '17px', fontWeight: 'bold', color: tone.ink }}>{dayLabel(d.park, answers)}</span>
              </div>
              <div style={{ ...PRINT_SANS, display: 'flex', gap: '10px', alignItems: 'center', fontSize: '10px', color: '#57534e', whiteSpace: 'nowrap' }}>
                {crowd && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '7px', height: '7px', borderRadius: '9px', background: crowd[0], display: 'inline-block' }} />{crowd[1]} crowds</span>}
                {d.llmp === true && <span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>&#9889; Lightning Lane</span>}
                {pinnedDays[i] !== undefined && <span>Changed by you</span>}
              </div>
            </div>
            {r.headline && <div style={{ fontSize: '12.5px', fontStyle: 'italic', lineHeight: 1.35, color: '#44403c', margin: '4px 0 7px' }}>{r.headline}</div>}
            {slots.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${slots.length}, 1fr)`, columnGap: '16px' }}>
                {slots.map(([lab, t]) => (
                  <div key={lab}><div style={slotLabel}>{lab}</div><div style={slotText}>{t}</div></div>
                ))}
              </div>
            )}
            {(d.flag || warning || tip) && (
              <div style={{ ...PRINT_SANS, fontSize: '11px', lineHeight: 1.4, color: '#57534e', marginTop: '7px', paddingTop: '6px', borderTop: '1px solid #efe9dc' }}>
                {d.flag && <div style={{ color: '#92400e' }}>&#9873; {d.flag}</div>}
                {warning && <div style={{ color: '#92400e' }}><strong>Watch out:</strong> {warning}</div>}
                {tip && <div><strong style={{ color: '#9a7b2e' }}>Tip:</strong> {tip}</div>}
              </div>
            )}
          </>
        ));
      })}
      {fh && block('fly', dayTone('Travel day').edge, (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ ...PRINT_SANS, fontSize: '10px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#78716c' }}>Day {fh.dayNumber} · {printFmtDay(fh.date)}</span>
            <span style={{ fontSize: '17px', fontWeight: 'bold', color: '#57534e' }}>Flying home</span>
          </div>
          <div style={{ ...PRINT_SANS, fontSize: '12px', lineHeight: 1.42, color: '#292524', marginTop: '5px' }}>{flyHomeText(answers).body}</div>
        </>
      ))}
      <div style={{ ...PRINT_SANS, marginTop: '6px', fontSize: '9px', color: '#a8a29e', textAlign: 'center' }}>
        Your plan online, with the option to change any day: the link you saved, or getwished.com
      </div>
    </section>
  );
}

function PrintableOnePagePlan({ answers, days }) {
  const style = holidayStyle(answers, days).name;
  const chips = tripShape(answers, days);
  const recs = generateStrategy(answers, days).slice(0, 3);
  const start = answers.dates && answers.dates.start ? parseISODate(answers.dates.start) : null;
  const end = answers.dates && answers.dates.end ? parseISODate(answers.dates.end) : null;
  const fmt = (d) => d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  const fmtDay = (d) => d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const crowdColour = (c) => c == null ? null : (c <= 3 ? '#65a30d' : c <= 5 ? '#a16207' : c <= 7 ? '#c2410c' : '#9a4034');
  const crowdWord = (c) => c == null ? null : (c <= 3 ? 'Quieter' : c <= 5 ? 'Moderate' : c <= 7 ? 'Busy' : 'Peak');
  const parkInk = (p) => ({ 'Magic Kingdom': '#4b4b7a', 'EPCOT': '#3a5670', 'Hollywood Studios': '#7a4a57', 'Animal Kingdom': '#4a6342' }[p] || '#8a7a52');

  // Name what each ⚑ means, grouped: "Festival of the Arts is on: Sat 6, Thu 11, Mon 15 Feb".
  const flagged = [];
  days.forEach((d) => {
    if (!d.flag) return;
    const g = flagged.find(x => x.flag === d.flag);
    if (g) g.dates.push(d.date); else flagged.push({ flag: d.flag, dates: [d.date] });
  });
  const shortDay = (d) => d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';

  return (
    <section className="print-page">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #1c1917', paddingBottom: '9px', marginBottom: '12px' }}>
        <div>
          <div style={{ marginBottom: '5px' }}><WishLockup height={20} /></div>
          <div style={{ fontSize: '24px', lineHeight: 1.05 }}>Your Wished Plan</div>
          <div style={{ fontSize: '12.5px', color: '#57534e', marginTop: '4px' }}>{fmt(start)} – {fmt(end)} &nbsp;·&nbsp; {style}</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', maxWidth: '50%', justifyContent: 'flex-end' }}>
          {chips.slice(0, 6).map((c, i) => (
            <span key={i} style={{ fontSize: '9px', fontFamily: 'Helvetica, Arial, sans-serif', textTransform: 'uppercase', letterSpacing: '0.4px', border: '1px solid #d6cdb8', borderRadius: '3px', padding: '4px 8px', color: '#57534e', background: '#faf6ec' }}>
              <span style={{ color: '#9a7b2e' }}>{c.label}:</span> {c.value}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '7px', marginBottom: '13px' }}>
        {days.map((d, i) => {
          const s = daySlots(d, answers, i, days.length);
          const isPark = isParkName(d.park);
          const cc = isPark ? crowdColour(d.crowd) : null;
          return (
            <div key={i} style={{ border: '1px solid #e2dccd', borderTop: `4px solid ${parkInk(d.park)}`, borderRadius: '3px', padding: '9px 10px', background: '#fff', minHeight: '165px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: '13px', fontWeight: 'bold' }}>Day {i + 1}</span>
                <span style={{ fontSize: '8.5px', color: '#a8a29e', fontFamily: 'Helvetica, Arial, sans-serif' }}>{fmtDay(d.date)}</span>
              </div>
              <div style={{ fontSize: '13px', color: parkInk(d.park), fontWeight: 'bold', margin: '5px 0 6px', lineHeight: 1.1 }}>{dayLabel(d.park, answers)}</div>
              <div style={{ fontSize: '10.5px', lineHeight: 1.55, color: '#44403c', fontFamily: 'Helvetica, Arial, sans-serif', flex: 1 }}>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>AM</span> {s.am.label}</div>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>MID</span> {s.mid.label}</div>
                <div><span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>EVE</span> {s.eve.label}</div>
              </div>
              <div style={{ display: 'flex', gap: '7px', alignItems: 'center', marginTop: '6px', fontSize: '9px', fontFamily: 'Helvetica, Arial, sans-serif' }}>
                {s.ll && <span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>&#9889; LL</span>}
                {cc && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#78716c' }}><span style={{ width: '7px', height: '7px', borderRadius: '9px', background: cc, display: 'inline-block' }} />{crowdWord(d.crowd)}</span>}
                {d.flag && <span style={{ color: '#b45309' }}>&#9873;</span>}
              </div>
            </div>
          );
        })}
        {(() => {
          const fh = flyHomeDay(answers, days);
          if (!fh) return null;
          const t = flyHomeText(answers);
          return (
            <div style={{ border: '1px solid #e2dccd', borderTop: '4px solid #a8a29e', borderRadius: '3px', padding: '9px 10px', background: '#fff', minHeight: '165px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: '13px', fontWeight: 'bold' }}>Day {fh.dayNumber}</span>
                <span style={{ fontSize: '8.5px', color: '#78716c', fontFamily: 'Helvetica, Arial, sans-serif' }}>{fmtDay(fh.date)}</span>
              </div>
              <div style={{ fontSize: '13px', color: '#57534e', fontWeight: 'bold', margin: '5px 0 6px', lineHeight: 1.1 }}>Flying home</div>
              <div style={{ fontSize: '10.5px', lineHeight: 1.55, color: '#44403c', fontFamily: 'Helvetica, Arial, sans-serif', flex: 1 }}>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>AM</span> {t.am}</div>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>MID</span> {t.mid}</div>
                <div><span style={{ color: '#9a7b2e', fontWeight: 'bold' }}>EVE</span> {t.eve}</div>
              </div>
            </div>
          );
        })()}
      </div>

      <div style={{ display: 'flex', gap: '20px', borderTop: '1px solid #d6d3d1', paddingTop: '10px' }}>
        <div style={{ flex: 2 }}>
          <div style={{ fontSize: '10.5px', letterSpacing: '2px', textTransform: 'uppercase', color: '#9a7b2e', fontFamily: 'Helvetica, Arial, sans-serif', marginBottom: '5px' }}>Wished recommends</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {recs.map((r, i) => (
              <div key={i} style={{ fontSize: '11px', color: '#292524', lineHeight: 1.35 }}><span style={{ color: '#9a7b2e' }}>&#10022;</span> {r.decision}</div>
            ))}
          </div>
        </div>
        {flagged.length > 0 && (
          <div style={{ flex: 1.4 }}>
            <div style={{ fontSize: '10.5px', letterSpacing: '2px', textTransform: 'uppercase', color: '#9a7b2e', fontFamily: 'Helvetica, Arial, sans-serif', marginBottom: '5px' }}>&#9873; On during your trip</div>
            {flagged.map((g, i) => (
              <div key={i} style={{ fontSize: '11px', color: '#292524', lineHeight: 1.35, marginBottom: '4px' }}>
                {g.flag}: <span style={{ color: '#57534e' }}>{g.dates.map(shortDay).join(', ')}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ flex: 1, fontSize: '8.5px', color: '#78716c', fontFamily: 'Helvetica, Arial, sans-serif', lineHeight: 1.7 }}>
          <div style={{ letterSpacing: '1px', textTransform: 'uppercase', color: '#9a7b2e', marginBottom: '3px' }}>Legend</div>
          AM morning · MID midday · EVE evening<br />
          &#9889; Lightning Lane recommended<br />
          &#9679; crowd level &nbsp; &#9873; watch-out / event
        </div>
      </div>

      <div style={{ marginTop: '10px', fontSize: '8.5px', color: '#a8a29e', fontFamily: 'Helvetica, Arial, sans-serif', textAlign: 'center' }}>
        Built around your family, hotel, dates, arrival day and pace &nbsp;·&nbsp; The thinking behind it and every day in full follow on the next pages &nbsp;·&nbsp; getwished.com
      </div>
    </section>
  );
}

function Output({ answers, onReset, pinnedDays, setPinnedDays, editingDay, setEditingDay }) {
  const days = generateStubDays(answers, pinnedDays);
  const [openDay, setOpenDay] = useState(0);
  const [showWhy, setShowWhy] = useState(false);
  const fullPlanFiredRef = useRef(false);
  const markFullPlanViewed = () => {
    if (fullPlanFiredRef.current) return;
    fullPlanFiredRef.current = true;
    track('full_plan_viewed');
  };

  const toggleDay = (dayIdx) => {
    const opening = openDay !== dayIdx;
    markFullPlanViewed();
    if (opening) track('view_full_day_clicked', { day: dayIdx + 1, park: days[dayIdx]?.park });
    setOpenDay(opening ? dayIdx : null);
  };

  const pinDay = (dayIdx, value) => {
    setPinnedDays({ ...pinnedDays, [dayIdx]: value });
    setEditingDay(null);
  };

  const clearPin = (dayIdx) => {
    const newPins = { ...pinnedDays };
    delete newPins[dayIdx];
    setPinnedDays(newPins);
    setEditingDay(null);
  };

  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    const token = encodePlan(answers, pinnedDays);
    const url = `${window.location.origin}/?plan=${token}`;
    try { await navigator.clipboard.writeText(url); } catch { /* clipboard blocked — address bar still updates below */ }
    try { window.history.replaceState(null, '', `/?plan=${token}`); } catch {}
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
    track('plan_link_copied');
  };
  const printPlan = () => { track('plan_printed'); if (typeof window !== 'undefined') window.print(); };

  return (
    <div>
      <style>{`
        .one-page-print { display: none; }
        @media print {
          @page { size: A4 landscape; margin: 6mm; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          html, body { background: #fff !important; }
          .no-print { display: none !important; }
          .live-plan { display: none !important; }
          /* Break the app's max-width, centring and top padding so the artefact fills the page */
          #wished-root { background: #fff !important; min-height: 0 !important; }
          #wished-root > div { max-width: none !important; width: 100% !important; margin: 0 !important; padding: 0 !important; }
          .one-page-print { display: block !important; width: 100% !important; max-width: none !important; margin: 0 !important; }
        }
      `}</style>
      <PrintablePlan answers={answers} days={days} pinnedDays={pinnedDays} />
      <div className="live-plan">
      <div className="flex items-center gap-2 flex-wrap mb-10 no-print">
        {[
          { key: 'days', label: 'Your days', icon: <ChevronDown size={13} />, onClick: () => { const el = document.getElementById('day-by-day'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, primary: true },
          { key: 'copy', label: copied ? 'Link copied' : 'Copy link', icon: copied ? <Check size={13} /> : <Copy size={13} />, onClick: copyLink },
          { key: 'print', label: 'Print', icon: <Printer size={13} />, onClick: printPlan },
          { key: 'new', label: 'New plan', icon: <RotateCcw size={13} />, onClick: onReset },
        ].map(b => (
          <button
            key={b.key}
            onClick={b.onClick}
            className="flex items-center gap-1.5 px-3 min-h-[36px] text-[11px] tracking-[0.14em] uppercase transition-colors rounded-full"
            style={{ fontFamily: 'Helvetica, Arial, sans-serif', border: `1px solid ${b.primary ? '#c9a94e' : '#d6cdb8'}`, color: b.primary ? '#7b6224' : '#57534e', background: b.primary ? 'rgba(154,123,46,0.08)' : 'transparent' }}
          >
            {b.icon} {b.label}
          </button>
        ))}
      </div>
      <div className="mb-12">
        <div className="text-xs tracking-[0.4em] uppercase mb-4" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
          Your Wished strategy
        </div>
        <h1 className="text-4xl md:text-5xl text-stone-900 font-normal italic leading-tight mb-3">
          {holidayStyle(answers, days).name}
        </h1>
        <p className="text-lg text-stone-600 leading-relaxed max-w-2xl italic mb-5" style={{ fontFamily: 'Georgia, serif' }}>
          {holidayStyle(answers, days).blurb}
        </p>
        {(() => {
          const summary = generateSummary(answers, days);
          if (!summary.length) return null;
          return (
            <>
              <p className="text-lg text-stone-700 leading-relaxed max-w-2xl">{summary[0]}</p>
              {summary.length > 1 && (
                <div className="mt-4">
                  <button
                    onClick={() => setShowWhy(v => !v)}
                    className="text-xs tracking-[0.2em] uppercase hover:opacity-70 transition-opacity"
                    style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}
                  >
                    {showWhy ? '− Why this plan' : '+ Why this plan'}
                  </button>
                  {showWhy && (
                    <div className="mt-3 space-y-4">
                      {summary.slice(1).map((para, i) => (
                        <p key={i} className="text-lg text-stone-700 leading-relaxed max-w-2xl">{para}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </div>

      <div className="mb-16">
        <div className="text-xs tracking-[0.3em] uppercase mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
          Your trip shape
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {tripShape(answers, days).map((c, i) => (
            <div key={i} className="border border-stone-200 bg-stone-50/40 px-4 py-3">
              <div className="text-[10px] tracking-[0.15em] uppercase text-stone-400 mb-1.5" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{c.label}</div>
              <div className="text-stone-900 leading-tight" style={{ fontFamily: 'Georgia, serif' }}>{c.value}</div>
            </div>
          ))}
        </div>
        {parkDayNote(answers, days) && (
          <p className="mt-4 text-sm text-stone-600 leading-relaxed max-w-2xl" style={{ fontFamily: 'Georgia, serif' }}>{parkDayNote(answers, days)}</p>
        )}
      </div>

      {(() => {
        const strategy = generateStrategy(answers, days);
        if (!strategy.length) return null;
        return (
          <div className="mb-16">
            <div className="text-xs tracking-[0.3em] uppercase mb-6 print-head" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
              Wished recommends
            </div>
            <div className="space-y-6">
              {strategy.map((s, i) => (
                <div key={i} className="flex gap-4">
                  <div className="shrink-0 mt-1.5"><WishStar size={16} /></div>
                  <div>
                    <div className="text-xl md:text-2xl text-stone-900 leading-snug" style={{ fontFamily: 'Georgia, serif' }}>{s.decision}</div>
                    <p className="text-stone-600 leading-relaxed mt-1.5 max-w-xl">{s.why}</p>
                    {s.buyList && (
                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5 max-w-xl">
                        <div>
                          <div className="text-[11px] tracking-[0.15em] uppercase text-stone-500 mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Buy Lightning Lane on</div>
                          <ul className="space-y-1">
                            {s.buyList.map((x, j) => <li key={j} className="text-stone-800" style={{ fontFamily: 'Georgia, serif' }}>{x}</li>)}
                          </ul>
                        </div>
                        {s.skipList && s.skipList.length > 0 && (
                          <div>
                            <div className="text-[11px] tracking-[0.15em] uppercase text-stone-500 mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Skip it on</div>
                            <ul className="space-y-1">
                              {s.skipList.map((x, j) => <li key={j} className="text-stone-500" style={{ fontFamily: 'Georgia, serif' }}>{x}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {(() => {
        const teaser = generateTips(answers).slice(0, 3);
        if (!teaser.length) return null;
        return (
          <div className="mb-16 border border-stone-200 bg-stone-50/40 px-6 py-6">
            <div className="text-base text-stone-900 mb-4" style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic' }}>A few things we'd want you to know before you go</div>
            <ul className="space-y-2.5 mb-5">
              {teaser.map((t, i) => (
                <li key={i} className="text-stone-700 leading-snug flex gap-2.5 max-w-2xl">
                  <span className="text-stone-300 shrink-0">—</span>
                  <span>{t.title}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => { if (typeof document !== 'undefined') { const el = document.getElementById('non-obvious-stuff'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}
              className="text-xs tracking-[0.18em] uppercase hover:opacity-70 transition-opacity"
              style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}
            >
              See all Wished tips ↓
            </button>
          </div>
        );
      })()}

      {(() => {
        const warnings = watchOuts(answers, days);
        if (!warnings.length) return null;
        return (
          <div className="mb-16">
            <div className="text-xs tracking-[0.3em] uppercase mb-6" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
              Watch out for
            </div>
            <div className="space-y-4">
              {warnings.map((w, i) => (
                <div key={i} className="border-l-2 pl-4" style={{ borderColor: '#d8d1c2' }}>
                  <div className="text-[11px] tracking-[0.15em] uppercase text-stone-500 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{w.title}</div>
                  <p className="text-stone-700 leading-relaxed max-w-2xl">{w.body}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Your Wished plan — one merged, tight accordion. Each row is the whole day at a glance
          (park, AM/MID/EVE, crowd, markers); tap to open full guidance, one day open at a time.
          The scannable rows replace the old separate at-a-glance grid. */}
      <div id="at-a-glance" />
      <div id="day-by-day" className="plan-summary mb-12">
        <div className="text-xs tracking-[0.4em] uppercase mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
          Your Wished plan
        </div>
        <p className="text-sm text-stone-500 mb-5 max-w-2xl" style={{ fontFamily: 'Georgia, serif' }}>
          Your whole trip, day by day — the scannable version of your plan.
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mb-3 text-[11px] tracking-[0.12em] uppercase text-stone-500" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          <span>Tap any day for the detail</span>
          <span className="inline-flex items-center gap-2">
            Crowds:
            {[['#65a30d', 'Quieter'], ['#a16207', 'Moderate'], ['#c2410c', 'Busy'], ['#9a4034', 'Peak']].map(([c, w]) => (
              <span key={w} className="inline-flex items-center gap-1 normal-case tracking-normal text-[11px]"><span className="inline-block w-2 h-2 rounded-full" style={{ background: c }} />{w}</span>
            ))}
          </span>
        </div>

        <div className="space-y-2">
          {days.map((d, i) => {
            const isPinned = pinnedDays[i] !== undefined;
            const warning = isPinned ? checkPinWarning(i, pinnedDays[i], d, answers) : null;
            const isOpen = openDay === i;
            const priority = generateDayPriority(d, i, days.length, answers);
            const dailyTip = generateDayTip(d, i, answers);
            const s = daySlots(d, answers, i, days.length);
            const rows = [['AM', s.am], ['MID', s.mid], ['EVE', s.eve]];
            const crowdColour = d.crowd == null ? null : (d.crowd <= 3 ? '#65a30d' : d.crowd <= 5 ? '#a16207' : d.crowd <= 7 ? '#c2410c' : '#9a4034');
            const crowdWord = d.crowd == null ? null : (d.crowd <= 3 ? 'Quieter' : d.crowd <= 5 ? 'Moderate' : d.crowd <= 7 ? 'Busy' : 'Peak');
            const tone = dayTone(d.park);
            return (
              <div key={i} id={`day-${i}`} className={`plan-day border ${isOpen ? 'border-stone-300' : 'border-stone-200'} transition-colors`} style={{ borderLeft: `4px solid ${tone.edge}`, background: isOpen ? tone.open : tone.closed }}>
                {/* Always-visible summary row — the whole day at a glance */}
                <button
                  onClick={() => toggleDay(i)}
                  className="w-full text-left p-4 md:p-5 hover:bg-stone-100/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      {/* line 1: day, date, crowd, markers */}
                      <div className="flex items-center gap-2.5 flex-wrap mb-1">
                        <span className="text-xs tracking-[0.2em] uppercase text-stone-500 shrink-0" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                          Day {i + 1}{d.date ? ` · ${d.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
                        </span>
                        {crowdColour && <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: crowdColour }} title={`Crowd forecast: ${crowdWord}`} aria-label={`Crowd forecast: ${crowdWord}`} role="img" />}
                        {d.llmp === true && (
                          <span className="text-[10px] px-1.5 py-0.5 tracking-wider uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif', background: '#f0e9d6', color: '#9a7b2e', border: '1px solid #d9c89a' }}>
                            ⚡ Lightning Lane
                          </span>
                        )}
                        {isPinned && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-stone-200 text-stone-700 tracking-wider uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                            Changed
                          </span>
                        )}
                        {d.flag && (
                          <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 tracking-wider uppercase" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                            ⚑ Event
                          </span>
                        )}
                      </div>
                      {/* line 2: park label */}
                      <div className="text-xl md:text-2xl italic leading-tight mb-2.5" style={{ fontFamily: 'Georgia, serif', color: tone.ink }}>
                        {dayLabel(d.park, answers)}
                      </div>
                      {/* line 3: AM / MID / EVE chips — the scannable substance */}
                      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-1.5">
                        {rows.map(([labelText, slot]) => {
                          const tone = slotTone(slot.kind);
                          return (
                            <span key={labelText} className="inline-flex items-center gap-1.5 min-w-0">
                              <span className="text-[9px] tracking-[0.15em] uppercase text-stone-400 shrink-0" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{labelText}</span>
                              <span className="text-xs px-2 py-0.5" style={{ background: tone.bg, color: tone.fg, fontFamily: 'Georgia, serif' }}>{slot.label}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    {/* open / close affordance — labelled so it's obviously tappable */}
                    <span className="shrink-0 no-print mt-0.5 flex items-center" style={{ color: '#9a7b2e' }}>
                      {isOpen ? (
                        <span className="inline-flex items-center gap-1 text-[10px] tracking-[0.12em] uppercase border rounded-sm px-2 py-1 whitespace-nowrap" style={{ fontFamily: 'Helvetica, Arial, sans-serif', borderColor: '#d9c89a' }}>
                          Close <span className="text-sm leading-none">−</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] tracking-[0.12em] uppercase border rounded-sm px-2 py-1 whitespace-nowrap" style={{ fontFamily: 'Helvetica, Arial, sans-serif', borderColor: '#d9c89a' }}>
                          View day <span className="text-sm leading-none">+</span>
                        </span>
                      )}
                    </span>
                  </div>
                </button>

                {/* Expanded detail — one day open at a time */}
                {isOpen && (
                  <div className="px-4 md:px-5 pb-6">
                    <div className="text-stone-600 leading-snug mb-6 border-t border-stone-200 pt-5" style={{ fontFamily: 'Georgia, serif' }}>
                      <span className="text-xs tracking-[0.15em] uppercase not-italic mr-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>Today</span>
                      {priority}
                    </div>
                    {warning && (
                      <div className="mb-5 p-4 bg-amber-50 border-l-2 border-amber-400 text-sm text-amber-900 leading-relaxed" style={{ fontFamily: 'Georgia, serif' }}>
                        <div className="not-italic mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif', fontSize: '0.65rem', letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 600 }}>Watch out</div>
                        {warning}
                      </div>
                    )}
                    <p className="text-stone-800 leading-relaxed mb-7 italic text-lg" style={{ fontFamily: 'Georgia, serif' }}>{typeof d.rationale === 'object' ? d.rationale.headline : d.rationale}</p>
                    {typeof d.rationale === 'object' && (
                      <div className="space-y-6">
                        {d.rationale.morning && (
                          <div>
                            <div className="text-xs tracking-[0.25em] uppercase text-stone-400 mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Morning</div>
                            <div className="text-stone-700 leading-relaxed">{d.rationale.morning}</div>
                          </div>
                        )}
                        {d.rationale.afternoon && (
                          <div>
                            <div className="text-xs tracking-[0.25em] uppercase text-stone-400 mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Afternoon</div>
                            <div className="text-stone-700 leading-relaxed">{d.rationale.afternoon}</div>
                          </div>
                        )}
                        {d.rationale.evening && (
                          <div>
                            <div className="text-xs tracking-[0.25em] uppercase text-stone-400 mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Evening</div>
                            <div className="text-stone-700 leading-relaxed">{d.rationale.evening}</div>
                          </div>
                        )}
                      </div>
                    )}
                    {d.flag && (
                      <div className="inline-block text-xs tracking-wider uppercase px-3 py-1.5 bg-amber-100 text-amber-900 border border-amber-300 mt-5" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                        ⚑ {d.flag}
                      </div>
                    )}

                    {/* Daily tip */}
                    <div className="mt-7 p-4 bg-stone-100/70" style={{ borderLeft: '2px solid #9a7b2e' }}>
                      <div className="text-xs tracking-[0.2em] uppercase mb-1.5" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>Insider tip{isParkName(d.park) ? ` · ${d.park}` : ''}</div>
                      <div className="text-stone-700 leading-relaxed text-sm" style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic' }}>{dailyTip}</div>
                    </div>

                    {/* Change controls */}
                    {d.park !== 'Free day' && <div className="mt-6 no-print">
                      <div className="flex items-center gap-5">
                        <button
                          onClick={() => setEditingDay(editingDay === i ? null : i)}
                          className="text-xs tracking-wider uppercase text-stone-500 hover:text-stone-900 transition-colors"
                          style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
                        >
                          {editingDay === i ? '× Close' : 'Switch this day →'}
                        </button>
                        <button
                          onClick={() => setOpenDay(null)}
                          className="text-xs tracking-wider uppercase text-stone-400 hover:text-stone-700 transition-colors"
                          style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
                        >
                          − Close day
                        </button>
                      </div>
                      {editingDay === i && (
                        <div className="mt-4 p-5 bg-white border border-stone-300">
                          <div className="text-xs tracking-[0.2em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                            Switch Day {i + 1} to:
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-3">
                            {['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom', 'Rest day', 'Water park'].map(opt => (
                              <button
                                key={opt}
                                onClick={() => pinDay(i, opt)}
                                className="text-left p-2 text-sm border transition-all"
                                style={{
                                  background: d.park === opt ? '#1c1917' : '#fafaf9',
                                  color: d.park === opt ? '#f4f1ea' : '#1c1917',
                                  borderColor: d.park === opt ? '#1c1917' : '#d6d3d1',
                                  fontFamily: 'Georgia, serif',
                                }}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                          {isPinned && (
                            <button
                              onClick={() => clearPin(i)}
                              className="text-xs tracking-wider uppercase text-stone-600 hover:text-stone-900 underline underline-offset-2"
                              style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}
                            >
                              Undo change · let us decide
                            </button>
                          )}
                        </div>
                      )}
                    </div>}
                  </div>
                )}
              </div>
            );
          })}
          {(() => {
            const fh = flyHomeDay(answers, days);
            if (!fh) return null;
            const t = flyHomeText(answers);
            return (
              <div className="plan-day border border-stone-200 p-4 md:p-5" style={{ borderLeft: `4px solid ${dayTone('Travel day').edge}`, background: dayTone('Travel day').closed }}>
                <div className="flex items-center gap-2.5 flex-wrap mb-1">
                  <span className="text-xs tracking-[0.2em] uppercase text-stone-500 shrink-0" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
                    Day {fh.dayNumber} · {fh.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </span>
                </div>
                <div className="text-xl md:text-2xl text-stone-900 italic leading-tight mb-2.5" style={{ fontFamily: 'Georgia, serif' }}>
                  Flying home
                </div>
                <p className="text-sm text-stone-600 leading-relaxed max-w-2xl" style={{ fontFamily: 'Georgia, serif' }}>{t.body}</p>
              </div>
            );
          })()}
        </div>

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-[10px] tracking-wide uppercase text-stone-400" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
          <span>AM morning · MID midday · EVE evening</span>
          <span className="inline-flex items-center gap-1">⚡ Lightning Lane recommended</span>
        </div>
        {answers.lightning !== 'none' && (
          <p className="mt-4 text-sm text-stone-500 leading-relaxed max-w-2xl" style={{ fontFamily: 'Georgia, serif' }}>
            New to Lightning Lane? <span className="text-stone-600">Multi Pass</span> books ride-skips through the day; <span className="text-stone-600">Single Pass</span> is a paid extra for the biggest headliners. <a href="/lightning-lane" className="underline decoration-stone-300 underline-offset-2 hover:text-stone-900" style={{ color: '#9a7b2e' }}>Read the Lightning Lane guide →</a>
          </p>
        )}
      </div>

      {(() => {
        const wp = days._waterParks;
        if (!wp || wp.trimmed <= 0) return null;
        const parkDays = days.filter(d => ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'].includes(d.park)).length;
        return (
          <div className="mb-12 border-l-2 pl-4 max-w-2xl" style={{ borderColor: '#d8d1c2' }}>
            <div className="text-[11px] tracking-[0.15em] uppercase text-stone-500 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>A note on your water park days</div>
            <p className="text-stone-700 leading-relaxed">You asked for {wp.requested} water park {wp.requested === 1 ? 'day' : 'days'}, but on a trip this length that would leave too few days for the four main parks — so we've set {wp.total} and kept {parkDays} theme park {parkDays === 1 ? 'day' : 'days'}. If you'd rather flip that balance, add days to your trip or drop a park day using "Switch this day" below.</p>
          </div>
        );
      })()}

      {(() => {
        const epcotCount = days.filter(d => d.park === 'EPCOT' || (d.rationale && d.rationale.eveningPark === 'EPCOT')).length;
        if (!(epcotCount >= 3 && answers.property === 'on' && isResortSkyliner(answers.resort))) return null;
        return (
          <div className="mb-12 border-l-2 pl-4 max-w-2xl" style={{ borderColor: '#d8d1c2' }}>
            <div className="text-[11px] tracking-[0.15em] uppercase text-stone-500 mb-1" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>Why EPCOT appears often</div>
            <p className="text-stone-700 leading-relaxed">Because you're staying at {answers.resort}, EPCOT is a low-friction evening park via the Skyliner. We're using it for relaxed evenings rather than loading every day with a full park push — it's a feature of where you're staying, not the planner overusing one park.</p>
          </div>
        );
      })()}

      <div className="no-print">
        <EmailCapture answers={answers} pinnedDays={pinnedDays} days={days} />
      </div>

      <div id="non-obvious-stuff" className="border-t border-stone-300 pt-12 mb-12">
        <div className="text-xs tracking-[0.3em] uppercase mb-2" style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e' }}>
          The non-obvious stuff
        </div>
        <p className="text-sm text-stone-600 mb-10 max-w-xl italic" style={{ fontFamily: 'Georgia, serif' }}>
          The small decisions that make a big difference once you're there.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-8">
          {generateTips(answers).map((t, i) => (
            <div key={i}>
              <div className="text-stone-900 mb-1.5 text-base leading-snug" style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic' }}>{t.title}</div>
              <div className="text-sm text-stone-600 leading-relaxed" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>{t.body}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-4 pb-8 no-print">
        <button
          onClick={copyLink}
          className="flex items-center gap-2 text-sm tracking-[0.18em] uppercase px-6 py-3 transition-colors"
          style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e', border: '1px solid #d9c89a', background: '#f9f6ef' }}
        >
          {copied ? <><Check size={14} /> Link copied</> : <><Copy size={14} /> Copy link</>}
        </button>
        <button
          onClick={printPlan}
          className="flex items-center gap-2 text-sm tracking-[0.18em] uppercase px-6 py-3 transition-colors"
          style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e', border: '1px solid #d9c89a', background: '#f9f6ef' }}
        >
          <Printer size={14} /> Print my plan
        </button>
        <button
          onClick={onReset}
          className="flex items-center gap-2 text-sm tracking-[0.18em] uppercase px-6 py-3 transition-colors"
          style={{ fontFamily: 'Helvetica, Arial, sans-serif', color: '#9a7b2e', border: '1px solid #d9c89a', background: '#f9f6ef' }}
        >
          <RotateCcw size={14} /> Start a new plan
        </button>
      </div>
      </div>{/* live-plan */}
    </div>
  );
}

// Warning logic — when a user pin overrides a smart default, tell them what we'd have chosen and why
function checkPinWarning(dayIdx, pinnedPark, day, a) {
  const isArrival = dayIdx === 0;
  const isDeparture = day.date && a.dates.end && dateKey(day.date) === a.dates.end;
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const heavyPark = pinnedPark === 'Magic Kingdom' || pinnedPark === 'Hollywood Studios';
  const dow = day.date ? day.date.getDay() : null;
  const crowd = day.crowd;

  // Arrival day with a heavy park
  if (isArrival && heavyPark && hasYoungKids) {
    return `${pinnedPark} on arrival day with young kids is a tough start — the park demands a full day and energy fades fast on travel days. We'd normally put a lighter park here.`;
  }
  if (isArrival && heavyPark) {
    return `Day 1 at ${pinnedPark} means you're going hard on a travel day. Doable, but you'll get more from it on a non-arrival day.`;
  }

  // High-crowd warning
  if (crowd && crowd >= 8) {
    return `${pinnedPark} on this day looks busy (crowd level ${crowd}/10). Another day in your window would likely be quieter — but if the date is locked for a specific reason like Fantasmic or a dining reservation, this is fine.`;
  }

  // Party-night warning for Magic Kingdom — driven by the real published calendar, not a
  // day-of-week guess. Names the correct event, and falls back to a "not published yet"
  // nudge when the trip is in a party season we don't have dates for.
  if (pinnedPark === 'Magic Kingdom' && day.date) {
    const kind = partyKind(day.date);
    if (kind) {
      const nice = day.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
      const name = kind === 'christmas' ? "Mickey's Very Merry Christmas Party" : "Mickey's Not-So-Scary Halloween Party";
      return `${nice} is a ${name} night — Magic Kingdom closes to day-ticket guests at 6pm and the regular fireworks don't run. Move Magic Kingdom to another evening in your window, or treat this as a half-day and be out by 6.`;
    }
    const pending = pendingPartySeason(day.date);
    if (pending) {
      const season = pending === 'christmas' ? 'Christmas' : 'Halloween';
      return `Your trip falls in ${season} party season, but Disney hasn't published the ${season} Party dates for this year yet (they usually drop a few months out). Some Magic Kingdom evenings may close early to day guests — plan the rest now and check back closer to your trip so we can pin the exact nights.`;
    }
  }

  // Rest day in a weird position
  if (pinnedPark === 'Rest day' && (isArrival || isDeparture)) {
    return `A rest day on ${isArrival ? 'arrival' : 'departure'} day is unusual — these are usually short days anyway, so a planned park day uses them better.`;
  }

  return null;
}

function CrowdDot({ level }) {
  const label = level <= 3 ? 'Quieter' : level <= 5 ? 'Moderate' : level <= 7 ? 'Busy' : 'Peak crowds';
  const colour = level <= 3 ? '#65a30d' : level <= 5 ? '#a16207' : level <= 7 ? '#c2410c' : '#9a4034';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs not-italic" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
      <span className="inline-block w-2 h-2 rounded-full" style={{ background: colour }} />
      <span style={{ color: colour }}>{label}</span>
    </span>
  );
}

const RESORTS = {
  'Grand Floridian': { tier: 'deluxe', transport: { mk: 'monorail-walk', epcot: 'bus-monorail', hs: 'bus', ak: 'bus' }, walkable: ['Magic Kingdom'] },
  'Polynesian': { tier: 'deluxe', transport: { mk: 'monorail-walk', epcot: 'monorail-bus', hs: 'bus', ak: 'bus' }, walkable: ['Magic Kingdom'] },
  'Contemporary': { tier: 'deluxe', transport: { mk: 'walk', epcot: 'bus-monorail', hs: 'bus', ak: 'bus' }, walkable: ['Magic Kingdom'] },
  'Wilderness Lodge': { tier: 'deluxe', transport: { mk: 'boat', epcot: 'bus', hs: 'bus', ak: 'bus' } },
  'BoardWalk': { tier: 'deluxe', transport: { mk: 'bus', epcot: 'walk-skyliner', hs: 'walk-boat-skyliner', ak: 'bus' }, walkable: ['EPCOT', 'Hollywood Studios'] },
  'Beach/Yacht Club': { tier: 'deluxe', transport: { mk: 'bus', epcot: 'walk', hs: 'walk-boat-skyliner', ak: 'bus' }, walkable: ['EPCOT', 'Hollywood Studios'] },
  'Riviera': { tier: 'deluxe-villa', transport: { mk: 'bus', epcot: 'skyliner', hs: 'skyliner', ak: 'bus' }, skyliner: true },
  'Caribbean Beach': { tier: 'moderate', transport: { mk: 'bus', epcot: 'skyliner', hs: 'skyliner', ak: 'bus' }, skyliner: true },
  'Coronado Springs': { tier: 'moderate', transport: { mk: 'bus', epcot: 'bus', hs: 'bus', ak: 'bus' } },
  'Animal Kingdom Lodge': { tier: 'deluxe', transport: { mk: 'bus', epcot: 'bus', hs: 'bus', ak: 'bus' } },
  'Port Orleans': { tier: 'moderate', transport: { mk: 'bus', epcot: 'bus', hs: 'bus', ak: 'bus' } },
  'Pop Century': { tier: 'value', transport: { mk: 'bus', epcot: 'skyliner', hs: 'skyliner', ak: 'bus' }, skyliner: true },
  'All-Star Resorts': { tier: 'value', transport: { mk: 'bus', epcot: 'bus', hs: 'bus', ak: 'bus' } },
  'Art of Animation': { tier: 'value', transport: { mk: 'bus', epcot: 'skyliner', hs: 'skyliner', ak: 'bus' }, skyliner: true },
  'Other Disney resort': { tier: 'unknown', transport: { mk: 'bus', epcot: 'bus', hs: 'bus', ak: 'bus' } },
};

function getResortTransport(resortName, park) {
  const resort = RESORTS[resortName];
  if (!resort) return 'bus';
  const key = park === 'Magic Kingdom' ? 'mk' : park === 'EPCOT' ? 'epcot' : park === 'Hollywood Studios' ? 'hs' : 'ak';
  return resort.transport[key];
}

function isResortWalkable(resortName, park) {
  const resort = RESORTS[resortName];
  return resort?.walkable?.includes(park);
}

function isResortSkyliner(resortName) {
  return RESORTS[resortName]?.skyliner === true;
}

// On a partial arrival (anything after late morning), the arrival day is only a half/evening
// at the park. Magic Kingdom shouldn't be that park for a first-timer — it's the centrepiece
// and deserves a full day, ideally first. If MK has landed on the arrival day, swap it with a
// later full park day (preferring EPCOT, which is ideal for an arrival-evening around World
// Showcase). Respects a user who has deliberately pinned MK to day 0.
function keepMKOffArrivalDay(sequence, a, pinnedDays = {}) {
  const arrival = a.arrival || 'morning';
  if (arrival === 'morning' || arrival === 'night') return; // full-day, or no park at all on arrival
  if (a.experience === 'returning') return;                 // first-timers only
  if (pinnedDays && pinnedDays[0] !== undefined) return;    // user explicitly chose day 0
  if (sequence[0] !== 'Magic Kingdom') return;
  // Prefer EPCOT for an arrival evening (World Showcase is ideal after dark), then Hollywood
  // Studios; Animal Kingdom last since it closes early and makes a weak evening.
  let swapIdx = sequence.findIndex((p, i) => i > 0 && p === 'EPCOT');
  if (swapIdx === -1) swapIdx = sequence.findIndex((p, i) => i > 0 && p === 'Hollywood Studios');
  if (swapIdx === -1) swapIdx = sequence.findIndex((p, i) => i > 0 && p === 'Animal Kingdom');
  if (swapIdx > 0) {
    [sequence[0], sequence[swapIdx]] = [sequence[swapIdx], sequence[0]];
  }
}

// How the trip splits up. P = the park days the family asked for. Rest days, water parks and a
// late-arrival travel day come on top of P, up to the day before the flight (or the flight day
// itself if they asked for a park day then). Whatever's left are free days. When P fills the
// trip, which is the default, this is exactly the old plan: no free days, nothing moves.
function planShape(a) {
  const span = tripSpan(a);
  const P = typeof a.days === 'number' ? a.days : 4;
  const hasDates = !!(a.dates && a.dates.start && a.dates.end);
  const avail = P >= span ? span : span - 1;
  if (!hasDates || P >= span - 1) return { P, L: P, free: 0, avail };
  let L = Math.max(2, P);
  while (L < avail && allocateParks({ ...a, days: L }).filter(isParkName).length < P) L++;
  return { P, L, free: avail - L, avail };
}

// Where the free days sit among the plan days. 'after' keeps them together at the end; 'spread'
// slots them between park days, never between arrival and the first full day, and away from rest
// and water park days where it can. Returns the order as a list of block indices and nulls (free).
function freeDayOrder(a, shape) {
  const { L, free } = shape;
  const blocks = Array.from({ length: L }, (_, i) => i);
  if (!free) return blocks;
  if (a.freeDays !== 'spread' || L < 3) return [...blocks, ...Array(free).fill(null)];
  const alloc = allocateParks({ ...a, days: L });
  const special = (i) => i >= 0 && i < L && (alloc[i] === 'Rest day' || alloc[i] === 'Water park');
  // gap k sits before block k (k = 2..L-1); gap L is after the last block day
  const gaps = [];
  for (let k = 2; k <= L; k++) gaps.push(k);
  const ok = (k) => !special(k - 1) && !special(k);
  const counts = {};
  for (let j = 0; j < free; j++) {
    const target = Math.min(L, Math.max(2, Math.round(((j + 1) * L) / (free + 1))));
    // the least-used gap, preferring ones not next to a rest or water park day, then nearest the target
    const pick = [...gaps].sort((x, y) =>
      ((counts[x] || 0) - (counts[y] || 0)) || ((ok(x) ? 0 : 1) - (ok(y) ? 0 : 1)) || (Math.abs(x - target) - Math.abs(y - target)))[0];
    counts[pick] = (counts[pick] || 0) + 1;
  }
  const order = [];
  for (let k = 0; k < L; k++) {
    for (let c = 0; c < (counts[k] || 0); c++) order.push(null);
    order.push(k);
  }
  for (let c = 0; c < (counts[L] || 0); c++) order.push(null);
  return order;
}

function freeDayEntry(date) {
  return {
    park: 'Free day',
    date,
    crowd: null,
    llmp: null,
    flag: null,
    rationale: {
      headline: "A day without Disney park tickets, so it's yours to fill.",
      morning: "Universal, the coast or a slow morning by the pool. Whatever you'd like, the plan doesn't need this day.",
      afternoon: "Staying local? Disney Springs is free to visit and free to park.",
      evening: "Keep it easy if there's a park day tomorrow.",
    },
  };
}

function generateStubDays(a, pinnedDays = {}) {
  const shape = planShape(a);
  if (!shape.free) {
    const days = generateBlock({ ...a, days: shape.L }, pinnedDays);
    days._shape = { ...shape, parks: days.filter(d => isParkName(d.park)).length, travel: days.filter(d => d.park === 'Travel day').length, rest: days.filter(d => d.park === 'Rest day').length, water: days.filter(d => d.park === 'Water park').length };
    return days;
  }
  const order = freeDayOrder(a, shape);
  const start = parseISODate(a.dates.start);
  const dateAt = (m) => { const d = new Date(start); d.setDate(d.getDate() + m); return d; };
  const blockDates = [];
  const blockPins = {};
  order.forEach((b, m) => {
    if (b === null) return;
    blockDates[b] = dateKey(dateAt(m));
    if (pinnedDays && pinnedDays[m] !== undefined) blockPins[b] = pinnedDays[m];
  });
  const block = generateBlock({ ...a, days: shape.L, _planDates: blockDates }, blockPins);
  const merged = order.map((b, m) => (b === null ? freeDayEntry(dateAt(m)) : block[b]));
  merged._waterParks = block._waterParks || null;
  merged._shape = { ...shape, parks: block.filter(d => isParkName(d.park)).length, travel: block.filter(d => d.park === 'Travel day').length, rest: block.filter(d => d.park === 'Rest day').length, water: block.filter(d => d.park === 'Water park').length };
  return merged;
}

// One line when the plan holds fewer park days than the family asked for, saying why.
function parkDayNote(a, days) {
  const sh = days && days._shape;
  if (!sh || sh.parks >= sh.P) return null;
  const parts = [];
  if (sh.travel) parts.push('a travel day when you land');
  if (sh.rest) parts.push(sh.rest === 1 ? 'a rest day' : `${sh.rest} rest days`);
  if (sh.water) parts.push(sh.water === 1 ? 'a water park day' : `${sh.water} water park days`);
  if (!parts.length) return null;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  if (sh.P >= sh.avail) {
    const before = sh.P >= tripSpan(a) ? 'including your flight home' : 'before your flight';
    return `There are ${sh.avail} days ${before}. With ${list}, that leaves room for ${sh.parks} park days.`;
  }
  return `You asked for ${sh.P} park days. With ${list} before your flight, there's room for ${sh.parks}.`;
}

function generateBlock(a, pinnedDays = {}) {
  const allocation = allocateParks(a, pinnedDays);
  const sequence = sequenceParks(allocation, a, pinnedDays);
  keepMKOffArrivalDay(sequence, a, pinnedDays); // first-timers: MK earns a full day, not a half-day arrival
  const mkBump = allocation._mkBump || { bumped: false };
  const hasTravelDay = allocation.includes('Travel day');
  const visitCounts = {};
  const built = sequence.map((park, i) => {
    const count = (visitCounts[park] || 0) + 1;
    visitCounts[park] = count;
    const isRepeatVisit = count > 1;
    const date = planDate(a, i);
    const crowd = date ? estimateCrowd(date, park) : null;
    const isParkDay = ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'].includes(park);
    // Arrival day = day 0. No Lightning Lane Multi Pass recommendation on arrival day —
    // a partial day (especially an evening-only visit) doesn't justify the cost.
    const isArrivalDay = i === 0;
    const isFlightHomeDay = isDepartureDay(a, i, sequence.length);
    let llmp = null;
    if (isParkDay && !isArrivalDay && !isFlightHomeDay) {
      if (a.lightning === 'always') llmp = true;
      else if (a.lightning === 'none') llmp = false;
      else llmp = shouldBuyLL({ park, crowd: crowd || 5 }, a);
    }
    let flag = detectFlag(park, i, sequence.length, a, date);
    // Surface the MK-bump explanation on the day MK was moved to
    if (mkBump.bumped && mkBump.day === i) {
      flag = mkBump.reason;
    }
    return {
      park,
      date,
      crowd,
      llmp,
      rationale: generateRationale(park, i, sequence.length, a, date, isRepeatVisit, sequence, count),
      flag,
    };
  });
  built._waterParks = allocation._waterParks || null;
  return built;
}

// Parse a 'YYYY-MM-DD' answer as a LOCAL calendar date. new Date('YYYY-MM-DD') is read as
// UTC midnight, which shows the day before anywhere west of the UK (e.g. a UK family's phone
// once it switches to Florida time).
function parseISODate(s) {
  if (!s || typeof s !== 'string') return null;
  const [y, m, d] = s.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

// Trip length in calendar days, arrival to departure inclusive (2-21). 21 when dates are missing.
function tripSpan(a) {
  const s = parseISODate(a && a.dates && a.dates.start);
  const e = parseISODate(a && a.dates && a.dates.end);
  if (!s || !e) return 21;
  return Math.max(2, Math.min(21, Math.round((e - s) / 86400000) + 1));
}

// Is this plan day the day they fly home? Only when its date IS the departure date. With park
// days set to the number of nights (the default), the last plan day is a full day and the flight
// home is the day after, shown separately by flyHomeDay().
function isDepartureDay(a, dayIndex, totalDays) {
  if (totalDays <= 1 || dayIndex !== totalDays - 1) return false;
  const start = a && a.dates && a.dates.start;
  const end = a && a.dates && a.dates.end;
  if (!start || !end) return true; // no dates: keep the old assumption
  const d = planDate(a, dayIndex);
  return !!d && dateKey(d) >= end;
}

// The departure day when it falls after the last plan day, as { date, dayNumber }, else null.
function flyHomeDay(a, days) {
  const start = parseISODate(a && a.dates && a.dates.start);
  const end = parseISODate(a && a.dates && a.dates.end);
  if (!start || !end || !days || !days.length) return null;
  const last = days[days.length - 1].date;
  if (!last || dateKey(end) <= dateKey(last)) return null;
  return { date: end, dayNumber: Math.round((end - start) / 86400000) + 1 };
}

// What to say on the flying-home day, by where they're staying.
function flyHomeText(a) {
  const flights = "Most flights to the UK leave Orlando in the evening, so aim to be at the airport three hours before yours.";
  if (a.property === 'on') {
    return { am: 'Check out', mid: 'Pool or Disney Springs', eve: 'Airport',
      body: `Check out by 11am. Your resort will hold your bags, so keep the day light: the pool, Disney Springs or a last wander round the resort. ${flights}` };
  }
  if (a.offPropertyTransport === 'rental') {
    return { am: 'Check out', mid: 'Disney Springs or the pool', eve: 'Return the car',
      body: `Check out, then keep the day light: the pool, Disney Springs (parking there is free) or a last look around. Leave time to refuel and return the hire car. ${flights}` };
  }
  return { am: 'Check out', mid: 'Disney Springs or the pool', eve: 'Airport',
    body: `Check out, then keep the day light: the pool, Disney Springs or a last look around. ${flights}` };
}

// The date of plan day i. A plan with free days spread through it carries its own list of dates
// (a._planDates); otherwise the days run back to back from arrival.
function planDate(a, i) {
  const list = a && a._planDates;
  if (list && list[i]) return parseISODate(list[i]); // local date: new Date('YYYY-MM-DD') is UTC and lands on the day before west of the UK
  return getDateForDay(a && a.dates && a.dates.start, i);
}

function getDateForDay(startStr, dayIndex) {
  if (!startStr) return null;
  const d = parseISODate(startStr);
  if (!d) return null;
  d.setDate(d.getDate() + dayIndex);
  return d;
}

// ---- Magic Kingdom special-event calendar (HARD-CODED) ----
// On party nights MK closes early to day-ticket guests (~6pm) and the regular fireworks
// don't run. So: a first-timer's MK day must never anchor on one, and we never recommend
// MK fireworks on one.
//   MNSSHP = Mickey's Not-So-Scary Halloween Party (Aug–Oct)
//   MVMCP  = Mickey's Very Merry Christmas Party (Nov–Dec)
//
// ⚠️ ANNUAL REFRESH: these are real published dates for the years in KNOWN_PARTY_YEARS
// only. When Disney publishes a new year's calendar, add the dates AND add the year to
// KNOWN_PARTY_YEARS — otherwise that year falls through to the "not published yet" nudge.
const MNSSHP_2026 = new Set([
  '2026-08-07', '2026-08-11', '2026-08-14', '2026-08-18', '2026-08-21', '2026-08-23', '2026-08-25', '2026-08-28', '2026-08-30',
  '2026-09-01', '2026-09-04', '2026-09-08', '2026-09-11', '2026-09-13', '2026-09-15', '2026-09-18', '2026-09-20', '2026-09-22', '2026-09-24', '2026-09-25', '2026-09-27', '2026-09-29',
  '2026-10-01', '2026-10-02', '2026-10-04', '2026-10-06', '2026-10-08', '2026-10-09', '2026-10-13', '2026-10-15', '2026-10-16', '2026-10-18', '2026-10-22', '2026-10-23', '2026-10-25', '2026-10-27', '2026-10-29', '2026-10-31',
]);
const MVMCP_2026 = new Set([
  '2026-11-08', '2026-11-09', '2026-11-12', '2026-11-13', '2026-11-15', '2026-11-17', '2026-11-19', '2026-11-20', '2026-11-24', '2026-11-25', '2026-11-27', '2026-11-29',
  '2026-12-01', '2026-12-03', '2026-12-04', '2026-12-06', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-13', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-20', '2026-12-22',
]);

// Years for which we have a real, published party calendar. A trip that lands in a party
// SEASON in a year NOT listed here means we don't know the dates yet — show the soft
// "not published" nudge instead of silently implying there's no party.
const KNOWN_PARTY_YEARS = new Set([2026]);

// Local-time YYYY-MM-DD key — matches how estimateCrowd/detectFlag read dates with
// getMonth()/getDate(), and avoids the toISOString() UTC off-by-one.
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ---- EPCOT festivals ----
// Confirmed dates first. Years Disney hasn't announced fall back to the usual window,
// flagged as "usually runs now" so the plan never states an unconfirmed festival as fact.
const EPCOT_FESTIVALS = [
  { name: 'Food & Wine Festival', start: '2026-08-27', end: '2026-11-21' },
  { name: 'Festival of the Arts', start: '2027-01-15', end: '2027-03-01' },
  { name: 'Flower & Garden Festival', start: '2027-03-10', end: '2027-05-31' },
];
// Usual windows as [month, day] pairs (month 1-12), used only for years without confirmed dates.
const EPCOT_FESTIVAL_USUAL = [
  { name: 'Festival of the Arts', from: [1, 15], to: [2, 25] },
  { name: 'Flower & Garden Festival', from: [3, 5], to: [5, 31] },
  { name: 'Food & Wine Festival', from: [8, 28], to: [11, 20] },
  { name: 'Festival of the Holidays', from: [11, 28], to: [12, 30] },
];
function epcotFestival(date) {
  const key = dateKey(date);
  const year = date.getFullYear();
  for (const f of EPCOT_FESTIVALS) if (key >= f.start && key <= f.end) return { name: f.name, confirmed: true };
  const md = (date.getMonth() + 1) * 100 + date.getDate();
  for (const u of EPCOT_FESTIVAL_USUAL) {
    const confirmedThisYear = EPCOT_FESTIVALS.some(f => f.name === u.name && f.start.startsWith(String(year)));
    if (confirmedThisYear) continue;
    if (md >= u.from[0] * 100 + u.from[1] && md <= u.to[0] * 100 + u.to[1]) return { name: u.name, confirmed: false };
  }
  return null;
}

// Confirmed party night → 'halloween' | 'christmas' | null.
function partyKind(date) {
  if (!date) return null;
  const key = dateKey(date);
  if (MNSSHP_2026.has(key)) return 'halloween';
  if (MVMCP_2026.has(key)) return 'christmas';
  return null;
}

function isPartyNight(date) {
  return partyKind(date) !== null;
}

// Date falls in a party SEASON but in a year we have no data for → 'halloween' | 'christmas'
// | null. Drives the "dates not published yet, check back" nudge so we never imply a party
// season is party-free just because the calendar isn't out.
function pendingPartySeason(date) {
  if (!date) return null;
  if (KNOWN_PARTY_YEARS.has(date.getFullYear())) return null; // we have real data
  const m = date.getMonth();
  const d = date.getDate();
  if (m === 7 || m === 8 || m === 9) return 'halloween';      // Aug–Oct
  if (m === 10 || (m === 11 && d <= 23)) return 'christmas';  // Nov–22 Dec
  return null;
}

// Orlando's weather by month, for the few lines of advice that depend on it. Nov to Mar is
// mild by day and chilly after dark, so heat isn't the reason for a midday break. Jun to Sep is
// hot with near-daily afternoon storms. Apr, May and Oct sit in between.
function weatherSeason(date) {
  if (!date) return 'hot';
  const m = date.getMonth();
  if (m >= 10 || m <= 2) return 'cool';
  if (m >= 5 && m <= 8) return 'hot';
  return 'warm';
}

function estimateCrowd(date, park) {
  if (park === 'Rest day' || park === 'Travel day' || park === 'Water park') return null;
  const month = date.getMonth();
  const dom = date.getDate();
  const dow = date.getDay();
  let base = 5;
  if (month === 11 && dom >= 20) base = 10;
  else if (month === 0 && dom <= 3) base = 9;
  else if (month === 2 && dom >= 10 && dom <= 31) base = 8;
  else if (month === 3 && dom <= 15) base = 8;
  else if (month === 5 && dom >= 15) base = 8;
  else if (month === 6) base = 8;
  else if (month === 7 && dom <= 15) base = 7;
  else if (month === 10 && dom >= 18 && dom <= 30) base = 8;
  else if (month === 0 && dom >= 7 && dom <= 31) base = 3;
  else if (month === 1 && dom <= 14) base = 3;
  else if (month === 4 && dom <= 20) base = 4;
  else if (month === 8) base = 4;
  else if (month === 10 && dom <= 14) base = 4;
  const dowAdjust = { 0: 1, 1: 0, 2: -1, 3: -1, 4: -1, 5: 0, 6: 2 }[dow];
  let crowd = base + dowAdjust;
  if (park === 'Magic Kingdom') {
    if (dow === 6 || dow === 0) crowd += 1;
  } else if (park === 'Hollywood Studios') {
    if (dow >= 2 && dow <= 4) crowd += 1;
  } else if (park === 'EPCOT') {
    if ((month === 7 || month === 8 || month === 9 || month === 10) && (dow === 5 || dow === 6)) {
      crowd += 2;
    }
  }
  return Math.max(1, Math.min(10, crowd));
}

function allocateParks(a) {
  const numDays = typeof a.days === 'number' ? a.days : 4;
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const allCoasters = a.intensity === 'all';
  const calmOnly = a.intensity === 'calm';
  const restPref = a.restDays || 'none';
  const arrival = a.arrival || 'morning';
  const wantWaterParks = (a.waterParkInterest === 'yes' || a.waterParkInterest === 'maybe')
    ? (a.waterParkCount || 0)
    : 0;
  const priority = ['Magic Kingdom', 'Hollywood Studios', 'EPCOT', 'Animal Kingdom'];
  if (hasYoungKids) {
    priority.splice(1, 0, priority.splice(priority.indexOf('Animal Kingdom'), 1)[0]);
  }
  if (calmOnly) {
    priority.sort((x, y) => {
      const order = { 'EPCOT': 0, 'Animal Kingdom': 1, 'Magic Kingdom': 2, 'Hollywood Studios': 3 };
      return order[x] - order[y];
    });
  }
  const day1NonPark = arrival === 'night';
  let restDayCount = 0;
  if (restPref === 'middle' && numDays >= 6) restDayCount = 1;
  else if (restPref === 'spread' && numDays >= 5) restDayCount = Math.floor((numDays - 4) / 4) + 1;
  else if (restPref === 'flexible' && numDays >= 7) restDayCount = Math.floor(numDays / 5);

  // Work out WHERE rest days actually land first, then reconcile the count to what really got placed
  // (the spread/flexible spacing can yield fewer slots than the raw count). Downstream day maths and
  // the water-park dedup below are then based on reality, not an intended-but-unplaced number.
  let restDayPositions = [];
  if (restPref === 'middle' && restDayCount === 1) {
    restDayPositions = [Math.floor(numDays * 0.6)];
  } else if (restPref === 'spread') {
    let pos = Math.floor(numDays * 0.5);
    while (pos < numDays - 1) { restDayPositions.push(pos); pos += 5; }
  } else if (restPref === 'flexible') {
    if (restDayCount === 1) {
      restDayPositions = [Math.floor(numDays * 0.6)];
    } else if (restDayCount === 2) {
      restDayPositions = [Math.floor(numDays * 0.45), Math.floor(numDays * 0.8)];
    } else {
      const interval = Math.floor((numDays - 2) / restDayCount);
      for (let i = 1; i <= restDayCount; i++) restDayPositions.push(1 + i * interval);
    }
  }
  restDayCount = restDayPositions.length;

  // Water parks and "water-park rest days" are the same concept asked two ways. A rest day set to
  // "water park" already counts toward the water-park total — don't stack them on top. And never let
  // the combination bury the theme parks: protect a floor of park days, trimming dedicated water
  // parks first (a deliberately-chosen rest day is never trimmed).
  const travelDays = day1NonPark ? 1 : 0;
  const restsAreWaterParks = a.restDayType === 'waterpark' ? restDayCount : 0;
  const parkFloor = Math.min(3, Math.max(0, numDays - restDayCount - travelDays));
  const maxTotalWaterParks = Math.max(restsAreWaterParks, numDays - restDayCount - travelDays - parkFloor);
  const totalWaterParks = Math.min(Math.max(wantWaterParks, restsAreWaterParks), maxTotalWaterParks);
  const waterParkDays = Math.max(0, totalWaterParks - restsAreWaterParks); // dedicated (non-rest) water park days
  const waterParksTrimmed = Math.max(0, wantWaterParks - totalWaterParks); // requested but cut to protect parks
  const parkDayCount = numDays - restDayCount - waterParkDays - travelDays;
  let parkSequence = [];
  if (parkDayCount <= 4) {
    parkSequence = priority.slice(0, parkDayCount);
  } else {
    parkSequence = [...priority];
    const remaining = parkDayCount - 4;
    const cap = Math.ceil(parkDayCount / 4); // e.g. 12 park days: three of each, not four Magic Kingdoms
    const repeatOrder = hasYoungKids
      ? ['Magic Kingdom', 'EPCOT', 'Magic Kingdom', 'Hollywood Studios', 'Animal Kingdom', 'EPCOT']
      : allCoasters
        ? ['Hollywood Studios', 'Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Magic Kingdom', 'Animal Kingdom']
        : ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Magic Kingdom', 'Animal Kingdom', 'EPCOT'];
    const visits = {};
    parkSequence.forEach(pk => { visits[pk] = (visits[pk] || 0) + 1; });
    for (let i = 0, added = 0; added < remaining && i < remaining * repeatOrder.length; i++) {
      const pk = repeatOrder[i % repeatOrder.length];
      if ((visits[pk] || 0) >= cap) continue;
      visits[pk] = (visits[pk] || 0) + 1;
      parkSequence.push(pk);
      added++;
    }
  }
  const allocation = [];
  if (day1NonPark) allocation.push('Travel day');
  // Water park positioning — absolute day indices (0-indexed)
  // First one around day 4, rest spaced through the trip. Never days 1-2, never departure day.
  let waterParkPositions = [];
  if (waterParkDays > 0) {
    const lastDay = numDays - 1; // departure day — avoid
    const minDay = 3; // index 3 = day 4 earliest (day 3 only as fallback on short trips)

    // Find the free slot nearest a target, preferring to keep at least `gap` from existing picks
    const placeNear = (target, gap) => {
      const isValid = (idx) =>
        idx >= minDay && idx < lastDay &&
        !restDayPositions.includes(idx) &&
        !waterParkPositions.includes(idx) &&
        waterParkPositions.every(p => Math.abs(p - idx) >= gap);
      if (isValid(target)) { waterParkPositions.push(target); return true; }
      // search outward from target
      for (let d = 1; d < numDays; d++) {
        if (isValid(target + d)) { waterParkPositions.push(target + d); return true; }
        if (isValid(target - d)) { waterParkPositions.push(target - d); return true; }
      }
      return false;
    };

    // Relaxed fallback: ignore gap, still respect floor and departure
    const placeAnywhere = (target) => {
      const isValid = (idx) =>
        idx >= minDay && idx < lastDay &&
        !restDayPositions.includes(idx) &&
        !waterParkPositions.includes(idx);
      for (let d = 0; d < numDays; d++) {
        if (isValid(target + d)) { waterParkPositions.push(target + d); return true; }
        if (isValid(target - d)) { waterParkPositions.push(target - d); return true; }
      }
      // last resort: allow day 3 (index 2) if truly nothing else, still never days 1-2 or departure
      for (let idx = 2; idx < lastDay; idx++) {
        if (!restDayPositions.includes(idx) && !waterParkPositions.includes(idx)) {
          waterParkPositions.push(idx); return true;
        }
      }
      return false;
    };

    // Ideal targets by count and trip length
    let targets;
    if (waterParkDays === 1) targets = [Math.min(4, numDays <= 7 ? 3 : 4)];
    else if (waterParkDays === 2) targets = [3, numDays <= 10 ? 6 : 7];
    else if (waterParkDays === 3) targets = [3, 6, Math.min(11, lastDay - 2)];
    else targets = [3, 6, 10, 12];

    // For 4+ beyond the base list, spread remaining through the back half
    if (waterParkDays > 4) {
      for (let i = 4; i < waterParkDays; i++) {
        targets.push(Math.min(lastDay - 1, 13 + (i - 4) * 2));
      }
    }

    const minGap = numDays >= 12 ? 3 : 2;
    targets.slice(0, waterParkDays).forEach(t => {
      if (!placeNear(t, minGap)) placeAnywhere(t);
    });
    waterParkPositions.sort((a, b) => a - b);
  }

  let parkIdx = 0;
  const lockedPositions = {}; // dayIdx -> 'Water park' | 'Rest day' (must not be moved by sequencer)
  for (let dayIdx = allocation.length; dayIdx < numDays; dayIdx++) {
    if (restDayPositions.includes(dayIdx)) {
      const type = a.restDayType === 'waterpark' ? 'Water park' : 'Rest day';
      allocation.push(type);
      lockedPositions[dayIdx] = type;
    } else if (waterParkPositions.includes(dayIdx)) {
      allocation.push('Water park');
      lockedPositions[dayIdx] = 'Water park';
    } else {
      allocation.push(parkSequence[parkIdx] || parkSequence[parkSequence.length - 1] || 'Magic Kingdom');
      parkIdx++;
    }
  }
  allocation._locked = lockedPositions;
  allocation._waterParks = { total: totalWaterParks, dedicated: waterParkDays, fromRest: restsAreWaterParks, requested: wantWaterParks, trimmed: waterParksTrimmed };
  return allocation;
}

function sequenceParks(allocation, a, pinnedDays = {}) {
  const numDays = allocation.length;
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const startDate = a.dates.start ? parseISODate(a.dates.start) : null;
  if (startDate && numDays > 1) {
    return crowdOptimisedSequence(allocation, startDate, a, hasYoungKids, pinnedDays);
  }
  return ruleBasedSequence(allocation, a, hasYoungKids);
}

function crowdOptimisedSequence(allocation, startDate, a, hasYoungKids, pinnedDays = {}) {
  const numDays = allocation.length;
  const dates = Array.from({ length: numDays }, (_, i) => planDate(a, i) || (() => { const d = new Date(startDate); d.setDate(d.getDate() + i); return d; })());
  const sensitivity = {
    'Magic Kingdom': 2, 'Hollywood Studios': 2, 'EPCOT': 1.2, 'Animal Kingdom': 1.5,
    'Rest day': 0, 'Travel day': 0, 'Water park': 0,
  };
  const used = new Set();
  const sequence = new Array(numDays).fill(null);

  // Lock special days (water parks, rest days) at the positions allocateParks chose.
  // These are treated like pins — placed first, never moved by scoring or the de-dupe shuffle.
  const locked = allocation._locked || {};
  Object.entries(locked).forEach(([idx, type]) => {
    const i = parseInt(idx);
    if (i < numDays && sequence[i] === null) {
      sequence[i] = type;
      used.add(i);
    }
  });

  // FIRST: lock in all user-pinned days (these override even special days)
  Object.entries(pinnedDays).forEach(([idx, park]) => {
    const i = parseInt(idx);
    if (i < numDays) {
      sequence[i] = park;
      used.add(i);
    }
  });

  // Travel day is always day 0 if it's in allocation and not overridden
  if (allocation.includes('Travel day') && !sequence[0]) {
    sequence[0] = 'Travel day';
    used.add(0);
  }

  // FIRST-TIMER RULE: Magic Kingdom should anchor the first FULL day (never the arrival day).
  // It's the emotional centrepiece — first-timers want the castle first. Strong default,
  // but if MK's crowd on that day is extreme (a holiday spike), bump it and record why.
  const mkBumpInfo = { bumped: false, reason: null, day: null };
  const isFirstTimer = a.experience !== 'returning';
  if (isFirstTimer && allocation.filter(p => p === 'Magic Kingdom').length > 0) {
    // Determine the first FULL day. Day 0 is only a "full day" if they arrive in the morning
    // with no travel day. An evening/midday arrival, or a night-arrival travel day, means
    // the first full day is day 1 (0-indexed) at the earliest.
    const arrival = a.arrival || 'morning';
    const morningArrival = arrival === 'morning';
    const earliestFullDay = morningArrival ? 0 : 1;

    let firstFullDay = -1;
    let firstPartyFallback = -1;
    for (let i = earliestFullDay; i < numDays; i++) {
      if (sequence[i] === 'Travel day') continue;
      if (sequence[i] !== null) continue;
      // Never anchor a first-timer's MK full day on an MNSSHP party night — the park
      // closes early to day guests and the fireworks don't run. Remember it as a last-
      // resort fallback only if every open day turns out to be a party night.
      if (isPartyNight(dates[i])) { if (firstPartyFallback === -1) firstPartyFallback = i; continue; }
      firstFullDay = i;
      break;
    }
    if (firstFullDay === -1) firstFullDay = firstPartyFallback;
    if (firstFullDay >= 0) {
      // First-timer rule: Magic Kingdom ALWAYS anchors the first full day. The castle-first
      // moment is the point of a first trip — it beats crowd optimisation. Party nights are
      // already excluded by the loop above (MK closes to day guests at 6pm on those, so a full
      // first MK day isn't possible); that exclusion is a hard constraint and stays.
      sequence[firstFullDay] = 'Magic Kingdom';
      used.add(firstFullDay);
    }
  }
  allocation._mkBump = mkBumpInfo;

  // Now figure out what still needs to be placed
  // Take original allocation, remove what's already been pinned/locked (matching by count)
  const pinnedCounts = {};
  Object.values(pinnedDays).forEach(p => { pinnedCounts[p] = (pinnedCounts[p] || 0) + 1; });
  if (allocation.includes('Travel day') && sequence[0] === 'Travel day' && !pinnedDays[0]) {
    pinnedCounts['Travel day'] = (pinnedCounts['Travel day'] || 0) + 1;
  }
  // Locked special days are already placed — count them so they aren't re-placed
  Object.values(locked).forEach(type => {
    // only count if that exact slot wasn't overridden by a user pin
    pinnedCounts[type] = (pinnedCounts[type] || 0) + 1;
  });
  // First-timer MK we pre-placed above also needs counting so it isn't placed twice
  if (isFirstTimer) {
    // Count MK slots we set that aren't pins or locks
    let prePlacedMK = 0;
    for (let i = 0; i < numDays; i++) {
      if (sequence[i] === 'Magic Kingdom' && pinnedDays[i] === undefined && locked[i] === undefined) prePlacedMK++;
    }
    if (prePlacedMK > 0) pinnedCounts['Magic Kingdom'] = (pinnedCounts['Magic Kingdom'] || 0) + prePlacedMK;
  }
  // Correct for any locked slot that a user pin overrode
  Object.keys(locked).forEach(idx => {
    const i = parseInt(idx);
    if (pinnedDays[i] !== undefined) {
      const type = locked[idx];
      pinnedCounts[type] = Math.max(0, (pinnedCounts[type] || 0) - 1);
    }
  });

  const remainingAllocation = [];
  const allocCounts = {};
  allocation.forEach(p => { allocCounts[p] = (allocCounts[p] || 0) + 1; });
  Object.entries(allocCounts).forEach(([park, count]) => {
    const alreadyPlaced = pinnedCounts[park] || 0;
    const toPlace = Math.max(0, count - alreadyPlaced);
    for (let i = 0; i < toPlace; i++) remainingAllocation.push(park);
  });

  // Also handle case: user pinned a park that wasn't in original allocation (e.g. extra Magic Kingdom day)
  Object.entries(pinnedCounts).forEach(([park, count]) => {
    const inAlloc = allocCounts[park] || 0;
    if (count > inAlloc) {
      // User added park days beyond what we'd planned — need to drop something else
      // Drop the least-sensitive park from remaining
      const dropCandidates = remainingAllocation
        .map((p, idx) => ({ p, idx, s: sensitivity[p] || 0 }))
        .sort((x, y) => x.s - y.s);
      const excess = count - inAlloc;
      for (let i = 0; i < excess && dropCandidates.length > 0; i++) {
        remainingAllocation.splice(dropCandidates[i].idx, 1);
      }
    }
  });

  const uniqueParks = [...new Set(remainingAllocation)];
  uniqueParks.sort((x, y) => sensitivity[y] - sensitivity[x]);
  for (const park of uniqueParks) {
    const occurrences = remainingAllocation.filter(p => p === park).length;
    const candidates = dates.map((d, i) => ({
      idx: i,
      score: (estimateCrowd(d, park) || 0) * sensitivity[park] + softPenalty(park, i, numDays, a, hasYoungKids) + eventPenalty(park, d),
    }))
    .filter(c => !used.has(c.idx))
    .sort((x, y) => x.score - y.score);
    for (let n = 0; n < occurrences && n < candidates.length; n++) {
      sequence[candidates[n].idx] = park;
      used.add(candidates[n].idx);
    }
  }
  for (let i = 0; i < numDays; i++) {
    if (!sequence[i]) sequence[i] = allocation[i] || 'Magic Kingdom';
  }
  const arrivalNow = a.arrival || 'morning';
  // No water park on arrival day or the first two full days unless the family put it there.
  // When a family switches a day, the water park they moved is placed last and takes whatever
  // slot is left, which is often arrival day. Swap it with a later park day they haven't fixed:
  // EPCOT first, then Hollywood Studios, then Magic Kingdom (never onto arrival day), then
  // Animal Kingdom (only onto arrival day if they land in the morning).
  for (let w = 0; w < Math.min(3, numDays); w++) {
    if (sequence[w] !== 'Water park' || pinnedDays[w] !== undefined) continue;
    const firstMK = sequence.indexOf('Magic Kingdom');
    const canTake = (j) => j >= 3 && pinnedDays[j] === undefined && locked[j] === undefined
      && !(isFirstTimer && j === firstMK)
      && !(w === 0 && sequence[j] === 'Magic Kingdom')
      && !(w === 0 && sequence[j] === 'Animal Kingdom' && arrivalNow !== 'morning');
    // Prefer a day before the last one: the last full day is better kept as a park day.
    let j = -1;
    for (const avoidLast of [true, false]) {
      for (const park of ['EPCOT', 'Hollywood Studios', 'Magic Kingdom', 'Animal Kingdom']) {
        j = sequence.findIndex((p, k) => p === park && canTake(k) && !(avoidLast && k === numDays - 1));
        if (j >= 0) break;
      }
      if (j >= 0) break;
    }
    // Short trips can run out of later days. Arrival day is the worst place for a water park,
    // so as a last resort it goes to the second full day instead.
    if (j < 0 && w === 0 && numDays > 2 && pinnedDays[2] === undefined && locked[2] === undefined
      && ['EPCOT', 'Hollywood Studios'].includes(sequence[2])) j = 2;
    if (j >= 0) [sequence[w], sequence[j]] = [sequence[j], sequence[w]];
  }
  // Animal Kingdom closes first, so it's no use on a midday or evening arrival. The scoring
  // above places one park at a time and can leave it there as the last free slot: swap it
  // with a later EPCOT day (open latest), else Hollywood Studios.
  if (sequence[0] === 'Animal Kingdom' && pinnedDays[0] === undefined && (arrivalNow === 'midday' || arrivalNow === 'evening')) {
    const canSwap = (j) => j > 0 && pinnedDays[j] === undefined && locked[j] === undefined && !(isFirstTimer && sequence[j] === 'Magic Kingdom' && j === sequence.indexOf('Magic Kingdom'));
    let j = sequence.findIndex((p, k) => p === 'EPCOT' && canSwap(k));
    if (j < 0) j = sequence.findIndex((p, k) => p === 'Hollywood Studios' && canSwap(k));
    if (j > 0) [sequence[0], sequence[j]] = [sequence[j], sequence[0]];
  }
  // Break up consecutive same-park days — but ONLY swap real park days, and never
  // move a Water park / Rest day / Travel day, or swap anything into the first two full days.
  const SPECIAL = new Set(['Water park', 'Rest day', 'Travel day']);
  for (let i = 1; i < sequence.length; i++) {
    if (pinnedDays[i] !== undefined || pinnedDays[i - 1] !== undefined) continue;
    if (SPECIAL.has(sequence[i])) continue; // never relocate a special day
    if (sequence[i] === sequence[i - 1]) {
      let swapped = false;
      for (let j = i + 1; j < sequence.length; j++) {
        if (pinnedDays[j] !== undefined) continue;
        if (SPECIAL.has(sequence[j])) continue; // don't pull a special day forward
        if (j <= 1) continue; // never swap into day 1 or 2
        if (sequence[j] !== sequence[i] && (j === sequence.length - 1 || sequence[j + 1] !== sequence[i])) {
          [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
          swapped = true;
          break;
        }
      }
      // Nothing later to swap with (the repeat is at the end of the trip): look earlier instead,
      // keeping the first-timer Magic Kingdom day where it is.
      if (!swapped) {
        const mkAnchor = isFirstTimer ? sequence.indexOf('Magic Kingdom') : -1;
        for (let j = i - 2; j >= 2; j--) {
          if (pinnedDays[j] !== undefined || locked[j] !== undefined) continue;
          if (SPECIAL.has(sequence[j]) || j === mkAnchor) continue;
          if (sequence[j] !== sequence[i] && sequence[j - 1] !== sequence[i] && sequence[j + 1] !== sequence[i]
              && (i === sequence.length - 1 || sequence[i + 1] !== sequence[j])) {
            [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
            break;
          }
        }
      }
    }
  }
  return sequence;
}

function eventPenalty(park, date) {
  if (park !== 'Magic Kingdom') return 0;
  const month = date.getMonth();
  const dow = date.getDay();
  if ((month >= 7 && month <= 9) && [0, 1, 3, 4, 5].includes(dow)) return 4;
  if (month === 10 && [0, 1, 2, 4, 5].includes(dow)) return 4;
  return 0;
}

function softPenalty(park, dayIdx, numDays, a, hasYoungKids) {
  let penalty = 0;
  const isArrival = dayIdx === 0;
  const isDeparture = isDepartureDay(a, dayIdx, numDays);
  if (park === 'Travel day') {
    if (!isArrival) penalty += 100;
    return penalty;
  }
  if (park === 'Rest day' || park === 'Water park') {
    // Never on arrival or departure
    if (isArrival || isDeparture) penalty += 1000;
    // Water parks specifically should not land in the first two full days — you need to settle in
    // and get oriented at a real park first. Steep, escalating penalty for early placement.
    if (park === 'Water park') {
      if (dayIdx <= 1) penalty += 1000;      // day 1-2: effectively banned
      else if (dayIdx === 2) penalty += 40;  // day 3: strongly discouraged but possible on short trips
      else if (dayIdx === 3) penalty += 8;   // day 4: mild — this is the sweet spot, light touch
    } else {
      // Rest day — also shouldn't be too early, but less strict than water parks
      if (dayIdx === 1) penalty += 60;
      else if (dayIdx === 2) penalty += 15;
    }
    return penalty;
  }
  if (isArrival && (park === 'Magic Kingdom' || park === 'Hollywood Studios')) {
    if (a.experience !== 'returning' || hasYoungKids) penalty += 3;
  }
  // Animal Kingdom closes earliest of the four (often 6-7pm), so it's wasted on a partial arrival
  // day (evening/midday) — you'd reach it as it shuts. Push it strongly to a full day instead.
  if (isArrival && park === 'Animal Kingdom') {
    const arrival = a.arrival || 'morning';
    penalty += (arrival === 'evening' || arrival === 'midday') ? 50 : 4;
  }
  if (isDeparture && (park === 'Magic Kingdom' || park === 'Hollywood Studios')) penalty += 2;
  if (park === 'Magic Kingdom' && dayIdx === 1) penalty -= 1.5;
  if (hasYoungKids && park === 'Magic Kingdom' && dayIdx === 1) penalty -= 0.5;
  return penalty;
}

function ruleBasedSequence(allocation, a, hasYoungKids) {
  let sequence = [...allocation];
  if (a.experience !== 'returning' || hasYoungKids) {
    if (sequence[0] === 'Magic Kingdom' || sequence[0] === 'Hollywood Studios') {
      const swapIdx = sequence.findIndex(p => p === 'Animal Kingdom' || p === 'EPCOT');
      if (swapIdx > 0) [sequence[0], sequence[swapIdx]] = [sequence[swapIdx], sequence[0]];
    }
  }
  if (sequence.length > 2 && isDepartureDay(a, sequence.length - 1, sequence.length)) {
    const last = sequence.length - 1;
    if (sequence[last] === 'Hollywood Studios' || sequence[last] === 'Magic Kingdom') {
      const swapIdx = sequence.findIndex((p, i) => i < last && (p === 'Animal Kingdom' || p === 'EPCOT'));
      if (swapIdx >= 0) [sequence[last], sequence[swapIdx]] = [sequence[swapIdx], sequence[last]];
    }
  }
  if (hasYoungKids && sequence.length >= 3) {
    const mkIdx = sequence.indexOf('Magic Kingdom');
    if (mkIdx > 1) {
      const mk = sequence.splice(mkIdx, 1)[0];
      sequence.splice(1, 0, mk);
    }
  }
  for (let i = 1; i < sequence.length; i++) {
    if (sequence[i] === sequence[i - 1]) {
      for (let j = i + 1; j < sequence.length; j++) {
        if (sequence[j] !== sequence[i] && sequence[j] !== sequence[i - 1]) {
          [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
          break;
        }
      }
    }
  }
  return sequence;
}

function generateRationale(park, dayIndex, totalDays, a, date, isRepeatVisit, sequence = [], visitNumber = isRepeatVisit ? 2 : 1) {
  const isArrival = dayIndex === 0;
  const isDeparture = isDepartureDay(a, dayIndex, totalDays);
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const allCoasters = a.intensity === 'all';
  const splitIntensity = a.intensity === 'split';
  const calmOnly = a.intensity === 'calm';
  const onProperty = a.property === 'on';
  const rhythm = resolveRhythm(a);
  const ropeDrop = rhythm === 'rope';
  const splitRhythm = rhythm === 'split';
  const lateStart = rhythm === 'late';
  const earlyEvenings = a.evenings === 'early';
  const lateEvenings = a.evenings === 'late';
  const arrival = a.arrival || 'morning';
  const restDayType = a.restDayType || 'full';
  const crowd = date ? estimateCrowd(date, park) : null;
  const dayName = date ? ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][date.getDay()] : null;
  const thrill = a.intensity;
  const resort = onProperty ? a.resort : null;

  if (park === 'Travel day') {
    return {
      headline: "Arrival day. You're getting in late — no parks tonight.",
      morning: "Travel.",
      afternoon: "Land, get to the resort, check in. If you're early enough, drop bags and explore the resort grounds.",
      evening: onProperty ? "Resort dinner — somewhere relaxed near where you're staying. Early to bed; the real trip starts tomorrow." : "Dinner near your hotel. Early night.",
    };
  }
  const cool = weatherSeason(date) === 'cool';
  if (park === 'Water park') {
    const openPref = a.waterParkOpen;
    let headline;
    if (openPref === 'typhoon') headline = "Typhoon Lagoon day — the one you told us was open. Different rhythm, different rules.";
    else if (openPref === 'blizzard') headline = "Blizzard Beach day — the one you told us was open. Different rhythm, different rules.";
    else if (openPref === 'both') headline = "Water park day. Because you said both are open, take your pick on the day — Typhoon Lagoon for theming, Blizzard Beach for slides.";
    else headline = "Water park day. You weren't sure which is open for your dates, so check Disney's calendar to confirm Typhoon Lagoon or Blizzard Beach before you go.";
    return {
      headline,
      morning: "Arrive around opening — slides queue up faster than rides do, so the early-morning advantage is real. Wear swimwear under your clothes.",
      afternoon: cool
        ? "The water is heated, but the air can feel cool at this time of year, so pack something warm for when you get out. If the forecast looks cold, swap this day with another. Want a park evening as well? Leave by around 4pm. Cabana hire (~$300+) is the splurge that makes this a different experience."
        : "Stay through the heat — the water keeps everyone cool and queues are shortest mid-afternoon. If you want a park evening as well, leave the water park by around 4pm. Cabana hire (~$300+) is the splurge that makes this a different experience.",
      evening: "Most families are done after a water park — out by 4-5pm for a quieter night. But if energy's holding up, you've left in time to hop to a park for the evening: dinner and a nighttime show is very doable.",
    };
  }
  if (park === 'Rest day') {
    if (restDayType === 'morning') {
      return {
        headline: "Rest day — morning off, evening park visit.",
        morning: "Sleep in. Pool morning.",
        afternoon: "Late lunch at the resort. Get ready for an evening park trip.",
        evening: "Evening at MK or HS — fireworks viewing, a few rides on the way out.",
      };
    }
    if (restDayType === 'evening') {
      return {
        headline: "Half-day park — morning only, then rest.",
        morning: "Rope drop a park near your resort. Out by 1pm.",
        afternoon: "Pool afternoon.",
        evening: hasYoungKids ? "Early dinner at the resort." : "Resort dinner or a quiet off-property meal.",
      };
    }
    return {
      headline: "Rest day. The smartest day of the trip.",
      morning: "Sleep in. Pool morning. The kids will thank you and the next park day will go better.",
      afternoon: "Disney Springs if you want to be out — free entry, decent food. Otherwise stay at the resort.",
      evening: hasYoungKids ? "Early dinner, early night. Reset for the next park day." : "Resort restaurant or off-property for something different.",
    };
  }

  const useLLToday = a.lightning === 'always' ? true : a.lightning === 'none' ? false : shouldBuyLL({ park, crowd: crowd || 5 }, a);
  const isDay1ShortVisit = isArrival && (arrival === 'midday' || arrival === 'evening');

  // For split-day rhythm: pick a different park for the evening return (everyone doing splits has a hopper).
  // Prefer a park that pairs well for an evening — fireworks/showcase parks, and not the same as the morning.
  let splitEveningPark = null;
  if (splitRhythm && !isArrival && !isDeparture && ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'].includes(park)) {
    const eveningCandidates = ['EPCOT', 'Magic Kingdom', 'Hollywood Studios']; // good evening parks, AK closes early
    splitEveningPark = eveningCandidates.find(c => c !== park) || null;
  }

  const headline = buildHeadline({ park, dayName, crowd, isArrival, isDeparture, hasYoungKids, allCoasters, calmOnly, splitIntensity, isRepeatVisit, isDay1ShortVisit, arrival, visitNumber });
  const morning = buildMorning({ park, useLLToday, isArrival, ropeDrop, lateStart, onProperty, thrill, arrival, isDay1ShortVisit, resort, offPropertyTransport: a.offPropertyTransport, isRepeatVisit, visitNumber, showHeights: hasChildren(a), under3: (a.party.under3 || 0) > 0 });
  const afternoon = buildAfternoon({ park, splitRhythm, splitEveningPark, isDeparture, useLLToday, arrival, isDay1ShortVisit, isRepeatVisit, visitNumber, thrill, cool });
  const partyNight = park === 'Magic Kingdom' ? partyKind(date) : null; // 'halloween' | 'christmas' | null
  const evening = buildEvening({ park, splitEveningPark, isArrival, isDeparture, lateEvenings, earlyEvenings, hasYoungKids, ropeDrop, isDay1ShortVisit, isRepeatVisit, arrival, hopper: effectiveHopper(a), resort, partyNight, thrill, visitNumber });

  return { headline, morning, afternoon, evening, eveningPark: splitEveningPark };
}

const VISIT_ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
const visitOrdinal = (n) => VISIT_ORDINAL[n - 1] || `Visit ${n}:`;

function buildHeadline({ park, dayName, crowd, isArrival, isDeparture, hasYoungKids, allCoasters, calmOnly, splitIntensity, isRepeatVisit, isDay1ShortVisit, arrival, visitNumber = 1 }) {
  if (isDay1ShortVisit) {
    if (arrival === 'evening') return `Arrival day. You're getting in late afternoon — ${park} is the right shout for a relaxed evening visit.`;
    return `Arrival day. You're getting in midday — half-day at ${park}, taking it easy.`;
  }
  if (isArrival) {
    if (park === 'Animal Kingdom') return "An easy first day. Animal Kingdom closes earlier than the others, and a half-day here is the gentlest landing.";
    if (park === 'EPCOT') return "EPCOT works as an arrival day in a way the others don't — World Showcase doesn't demand the early start, you can leave whenever you've had enough.";
    return "Arrival day. We've kept it light — get your bearings, plan the real day tomorrow.";
  }
  if (isDeparture) return "Last day. Out by mid-afternoon to make the flight, so we've put a park here that doesn't punish a half-day.";

  const crowdLead = crowd !== null && dayName ? (
    crowd <= 3 ? `${dayName} is the quietest day in your window for ${park} — that's why it lands here. ` :
    crowd <= 5 ? `${dayName} is the best ${park} day we have. ` :
    crowd >= 8 ? `${dayName} won't be quiet, but it's the best slot for ${park} given the rest of your week. ` : ''
  ) : '';

  if (isRepeatVisit && visitNumber >= 4) return crowdLead + `${visitOrdinal(visitNumber)} ${park} day. You know the park well by now, so this one is yours to shape.`;
  if (isRepeatVisit && visitNumber === 3) {
    if (park === 'Magic Kingdom') return crowdLead + "Third Magic Kingdom day. No list to get through now: this one is for favourites and the things you spotted on the way past.";
    if (park === 'EPCOT') return crowdLead + "Third EPCOT day. Treat it as a slow one: food, the pavilion films, and the lagoon in the evening.";
    if (park === 'Hollywood Studios') return crowdLead + "Third Hollywood Studios day. This is your re-ride day: you know which ones were worth it.";
    return crowdLead + `Third ${park} day. Go slowly and see the parts you've walked past.`;
  }
  if (isRepeatVisit) {
    if (park === 'Magic Kingdom') return crowdLead + "Second Magic Kingdom day — and there's still plenty to do. We've routed this one differently to the first.";
    if (park === 'EPCOT') return crowdLead + "Second EPCOT day. The first wasn't enough — this one's for everything you didn't get to.";
    if (park === 'Hollywood Studios') return crowdLead + "Second Hollywood Studios day — usually because the first was too short to do Galaxy's Edge properly.";
    return crowdLead + `Second ${park} day. Whatever you missed last time, this is your shot.`;
  }
  if (park === 'Magic Kingdom') {
    if (hasYoungKids) return crowdLead + "Magic Kingdom is the deepest park you'll visit. Front-load it while everyone's fresh.";
    if (allCoasters) return crowdLead + "The headliner day. Tron, Space Mountain, Big Thunder, Seven Dwarfs — all worth queueing for.";
    return crowdLead + "The iconic day. The castle, the parade, the fireworks.";
  }
  if (park === 'EPCOT') return crowdLead + "EPCOT rewards a longer, slower day. The big rides at the front of the park in the morning, then drift into World Showcase.";
  if (park === 'Hollywood Studios') {
    if (splitIntensity) return crowdLead + "The most ride-dense park in the resort, and the one Rider Switch was made for.";
    if (calmOnly) return crowdLead + "Galaxy's Edge, Toy Story Land, and Mickey & Minnie's Runaway Railway carry it for a calmer party.";
    return crowdLead + "Hollywood Studios is the most ride-dense park in the resort and the most punishing if you don't plan.";
  }
  if (park === 'Animal Kingdom') return crowdLead + "Animal Kingdom closes earlier and feels different — it's a park designed to be wandered.";
  return crowdLead;
}

function buildMorning({ park, useLLToday, isArrival, ropeDrop, lateStart, onProperty, thrill, arrival, isDay1ShortVisit, resort, offPropertyTransport, isRepeatVisit, visitNumber = 1, showHeights = false, under3 = false }) {
  const h = (name) => withHeight(name, showHeights);
  if (isDay1ShortVisit) {
    if (arrival === 'evening') return "Travel and check in. Get to the resort, drop bags, eat early.";
    if (arrival === 'midday') return "Travel. Land, get to the resort, drop bags as fast as you can.";
  }
  if (isArrival) return "Get to the park around lunch. Don't try to do too much.";
  if (isRepeatVisit) {
    const llTargets = getLLTargets(park, thrill);
    const single = getSinglePassPick(park, thrill);
    const llLine = useLLToday && llTargets.length
      ? ` Save Multi Pass for ${llTargets.slice(0, 2).map(h).join(' and ')}.${single ? ` ${h(single)} needs a Single Pass if it's a must-do.` : ''}${riderSwitchLine([...llTargets.slice(0, 2), single].filter(Boolean), thrill, under3)}`
      : '';
    if (visitNumber >= 4) return `${visitOrdinal(visitNumber)} visit to ${park}, so no plan needed: favourites first, then wherever the day takes you.${llLine}`;
    if (visitNumber === 3) {
      if (park === 'Magic Kingdom') return `Start in the land you liked most and work outwards from there.${llLine}`;
      if (park === 'EPCOT') return `Start with the ride you'd most like another go on, then take the pavilions slowly.${llLine}`;
      if (park === 'Hollywood Studios') return `Start with your favourite from the last two visits, then fill the gaps.${llLine}`;
      return `A slow morning: the safari again, and anything you walked past last time.${llLine}`;
    }
    if (park === 'Magic Kingdom') return `You've had your first Magic Kingdom day, so ease into this one: re-ride your favourites and pick up anything that got away last time.${llLine}`;
    if (park === 'EPCOT') return `You've had a first go at EPCOT, so this morning is for the rides and pavilions you skipped, and the festival booths before they get busy.${llLine}`;
    if (park === 'Hollywood Studios') return `You've seen the park once, so go back for anything that got away last time, then re-ride your favourites.${llLine}`;
    return `Second time here — you know the layout now, so head for whatever you ran out of time for. A calmer start than the first visit.${llLine}`;
  }
  const ropeDropTargets = getRopeDropTargets(park, thrill);
  const allLLTargets = getLLTargets(park, thrill);
  const llTargets = allLLTargets.filter(t => !ropeDropTargets.includes(t)); // rope-drop mornings: don't pay for a ride you'll walk onto
  const singlePick = getSinglePassPick(park, thrill);
  if (lateStart) return `Late start today — arrive around 11am. Skip rope drop and use Multi Pass for ${allLLTargets.slice(0,2).map(h).join(' and ') || 'the headliners'}.${riderSwitchLine(allLLTargets.slice(0, 2), thrill, under3)}`;
  let transportLine = '';
  if (resort && onProperty) {
    const transport = getResortTransport(resort, park);
    const walkable = isResortWalkable(resort, park);
    if (walkable) transportLine = `You can walk to ${park} from ${resort} — leave by 7:45am to beat the bus crowd.`;
    else if (transport === 'monorail-walk' || transport === 'monorail-bus') transportLine = `Monorail to ${park} from ${resort} — first monorail runs around 7am.`;
    else if (transport === 'skyliner') transportLine = `Skyliner from ${resort} starts running at 7:30am — be in line at 7:15am.`;
    else if (transport === 'boat') transportLine = `Boat from ${resort} to ${park} — first boat runs around 7:15am.`;
    else transportLine = `Bus to ${park} from ${resort} — be at the bus stop by 7am.`;
  } else if (!onProperty && offPropertyTransport) {
    if (offPropertyTransport === 'rental') transportLine = `Drive to ${park} — leave 75 minutes before park opening.`;
    else if (offPropertyTransport === 'rideshare') transportLine = `Book the Uber 45 minutes before park opening.`;
    else if (offPropertyTransport === 'mears') transportLine = `Check your shuttle's first pickup and take the one that gets you to ${park} before opening.`;
    else if (offPropertyTransport === 'walk') transportLine = `Hotel shuttle to ${park} — check the schedule and leave early; shuttle times are fixed.`;
  }
  let prose = transportLine ? `${transportLine} ` : `Be at the gate ${onProperty ? '30' : '45'} minutes before opening. `;
  prose += `${onProperty ? 'Use Early Theme Park Entry. ' : ''}Rope drop targets: ${ropeDropTargets.map(h).join(', then ')}.`;
  const named = [...ropeDropTargets];
  if (useLLToday && llTargets.length) {
    prose += ` Multi Pass priority: ${llTargets.slice(0,2).map(h).join(' and ')}.`;
    named.push(...llTargets.slice(0, 2));
    if (singlePick && !ropeDropTargets.some(t => singlePick.startsWith(t.split(' ')[0]))) { prose += ` ${h(singlePick)} needs a Single Pass if it's a must-do.`; named.push(singlePick); }
  }
  else if (!useLLToday) prose += ` Without Multi Pass the first 90 minutes are everything.`;
  prose += riderSwitchLine(named, thrill, under3);
  return prose;
}

function buildAfternoon({ park, splitRhythm, splitEveningPark, isDeparture, useLLToday, arrival, isDay1ShortVisit, isRepeatVisit, visitNumber = 1, thrill, cool = false }) {
  const gentle = thrill === 'family' || thrill === 'calm';
  if (isDay1ShortVisit) {
    if (arrival === 'evening') return "Resort check-in. Maybe pool for an hour if there's time.";
    if (arrival === 'midday') return `Get to ${park} by 3pm. Head straight for one or two headliners on standby — don't bother with Multi Pass for a half-day.`;
  }
  if (isDeparture) return "Hit the things you missed, then go.";
  if (splitRhythm) {
    if (cool) {
      return splitEveningPark
        ? `Back to the resort from about 1pm for lunch and a proper rest, so everyone has the legs for tonight. You'll head out again this evening, but to ${splitEveningPark} rather than back here.`
        : "Break from 1 to 4pm. Midday is when the park is busiest, so it's the best time to be away.";
    }
    return splitEveningPark
      ? `Back to the resort from about 1pm — pool, lunch, a proper break through the hottest hours. You'll head out again this evening, but to ${splitEveningPark} rather than back here.`
      : "Pool break from 1 to 4pm. Park is at its hottest and busiest now.";
  }
  if (isRepeatVisit && visitNumber >= 4) return "Keep the afternoon loose: re-rides, a long lunch, or an early finish.";
  if (isRepeatVisit && visitNumber === 3) {
    if (park === 'Magic Kingdom') return "A slower afternoon: a show, a long lunch, and the shops on Main Street before the evening crowds.";
    if (park === 'EPCOT') return "Pick a World Showcase country you haven't eaten in yet and have a long lunch there.";
    if (park === 'Hollywood Studios') return "Take it slower this afternoon: Galaxy's Edge for food and a wander, then Toy Story Land as the day cools.";
    if (park === 'Animal Kingdom') return "Animal Kingdom is the easiest park to leave early. Head back for the pool, or stay for the trails you haven't done.";
  }
  if (isRepeatVisit) {
    if (park === 'Magic Kingdom') return "Afternoon is for the corners you skipped: the People Mover, Pirates and Jungle Cruise, and a slower wander through the lands you rushed first time.";
    if (park === 'EPCOT') return "Work the World Showcase pavilions you didn't reach last time — and on this visit, actually sit down to eat in one.";
    if (park === 'Hollywood Studios') return "Re-ride your favourites as the afternoon lines settle, and catch a show you missed — Indiana Jones or the Frozen sing-along.";
    if (park === 'Animal Kingdom') return "A slower afternoon: the animal trails you didn't reach, at the park's own unhurried pace.";
  }
  if (park === 'Magic Kingdom') return useLLToday ? "Use the rest of your Multi Pass slots mid-afternoon. If you're booking a sit-down lunch, 11am beats the midday rush." : "Hit the lower-demand rides: Haunted Mansion, Pirates, the People Mover. If you're booking a sit-down lunch, 11am beats the midday rush.";
  if (park === 'EPCOT') return "Afternoon is World Showcase time. Walk it counter-clockwise from Mexico.";
  if (park === 'Hollywood Studios') {
    if (gentle) return useLLToday ? "Galaxy's Edge in the afternoon. Use remaining Multi Pass slots on Toy Story Mania or Alien Swirling Saucers." : "Galaxy's Edge in the afternoon. It's as much a place to walk round as a set of rides, so it suits the hottest hours.";
    return useLLToday ? "Galaxy's Edge in the afternoon. Use remaining Multi Pass slots on Tower of Terror or Rock 'n' Roller Coaster." : "Galaxy's Edge in the afternoon. Tower of Terror queues actually drop after lunch.";
  }
  if (park === 'Animal Kingdom') return "Animal trails in the afternoon — Maharajah Jungle Trek and Gorilla Falls.";
  return "";
}

function buildEvening({ park, splitEveningPark, isArrival, isDeparture, lateEvenings, earlyEvenings, hasYoungKids, ropeDrop, isDay1ShortVisit, isRepeatVisit, arrival, hopper, resort, partyNight, thrill, visitNumber = 1 }) {
  const gentle = thrill === 'family' || thrill === 'calm';
  if (isDay1ShortVisit) {
    if (arrival === 'evening') return `Evening at ${park}. Pick one or two headliners on standby — or a single Lightning Lane Single Pass if there's one ride you can't miss. Not worth Multi Pass for a few hours.`;
    if (arrival === 'midday') return "Stay through to closing if you can.";
  }
  if (isArrival) return "Dinner at the resort or somewhere off-park. Early to bed.";
  if (isDeparture) return "";
  // Split-day rhythm: head out to a different park for the evening
  if (splitEveningPark) {
    const mkRides = thrill === 'calm' ? "Peter Pan's Flight, Haunted Mansion and Pirates of the Caribbean"
      : thrill === 'family' ? "Big Thunder, Seven Dwarfs and Peter Pan's Flight"
      : "Seven Dwarfs, Space Mountain and Big Thunder";
    const reason = {
      'EPCOT': gentle
        ? "Ride Frozen Ever After or Remy's Ratatouille, then dinner around World Showcase and the nighttime show to finish."
        : "Ride Test Track or Frozen Ever After on the way in, then dinner around World Showcase and the nighttime show to finish.",
      'Magic Kingdom': `Cooler and lit up at night — ride ${mkRides} as queues drop, then the Happily Ever After fireworks to close.`,
      'Hollywood Studios': gentle
        ? "Galaxy's Edge lit up after dark — ride Rise of the Resistance or Mickey & Minnie's Runaway Railway in the final hour, and Fantasmic if it's running."
        : "Galaxy's Edge lit up after dark — ride Rise of the Resistance or Tower of Terror in the final hour, and Fantasmic if it's running.",
    }[splitEveningPark] || "A fresh park for the evening.";
    return `Hop to ${splitEveningPark} from around 5pm. ${reason} Evening queues fall fast in the last two hours, so this is prime ride time — the Park Hopper add-on on your tickets lets you hop over once you've tapped into your first park.`;
  }
  if (isRepeatVisit && hopper === 'yes' && visitNumber !== 3) {
    const hopTarget = pickEveningHopTarget(park, resort);
    if (hopTarget) return `Park hopper move: from 5pm, hop to ${hopTarget} for the evening — ${getEveningHopReason(hopTarget)}.`;
  }
  if (earlyEvenings) {
    if (park === 'Animal Kingdom') return "Park closes earlier here anyway — you're out by 7 or 8.";
    return "You're heading out before the closing show. Focus on rides you want to repeat — queues drop in the final 30 minutes.";
  }
  if (park === 'Magic Kingdom') {
    if (partyNight) {
      const name = partyNight === 'christmas' ? 'Christmas Party' : 'Halloween Party';
      return `Tonight is a ${name} night — the park closes to day-ticket guests at 6pm and the regular fireworks don't run. Be out by 6, or you'll need a separate party ticket. Save the fireworks for another evening.`;
    }
    return lateEvenings || ropeDrop ? "Stay for Happily Ever After fireworks — book a viewing spot 60-90 minutes early on the hub grass." : "Watch fireworks if you can.";
  }
  if (park === 'Hollywood Studios') return lateEvenings ? "Fantasmic at 8pm or 9pm — get there 45 minutes early." : gentle ? "Ride Rise of the Resistance or Mickey & Minnie's Runaway Railway in the last hour." : "Ride Rise of the Resistance or Tower of Terror in the last hour.";
  if (park === 'EPCOT') return lateEvenings ? "Eat your way around World Showcase. Stay for the lagoon show." : "World Showcase is the dinner.";
  if (park === 'Animal Kingdom') return "Park closes early — by the time you'd think about evenings here, you're done.";
  return "";
}

function pickEveningHopTarget(currentPark, resort) {
  if (resort && isResortSkyliner(resort)) {
    if (currentPark !== 'EPCOT') return 'EPCOT';
    return 'Hollywood Studios';
  }
  if (resort && (resort === 'BoardWalk' || resort === 'Beach/Yacht Club')) {
    if (currentPark !== 'EPCOT') return 'EPCOT';
    return 'Hollywood Studios';
  }
  if (resort && (resort === 'Contemporary' || resort === 'Polynesian' || resort === 'Grand Floridian')) {
    if (currentPark !== 'Magic Kingdom') return 'Magic Kingdom';
  }
  if (currentPark !== 'EPCOT') return 'EPCOT';
  return 'Magic Kingdom';
}

function getEveningHopReason(park) {
  const reasons = {
    'EPCOT': 'World Showcase, food, lagoon show at 9pm',
    'Magic Kingdom': 'fireworks and the iconic evening atmosphere',
    'Hollywood Studios': "Fantasmic and Galaxy's Edge after dark",
  };
  return reasons[park] || '';
}

// Each headliner tagged by intensity tier: 1 gentle (dark rides, boats, shows),
// 2 family (family coasters, splash, trackless), 3 thrill (big/intense coasters, drops).
// This is what lets Q4 drive ride targeting — no separate hand-pick question needed.
const RIDE_TIER = {
  sevendwarfs: 2, tron: 3, tiana: 2, peterpan: 1, spacemountain: 3, bigthunder: 2,
  guardians: 3, remy: 1, frozen: 1, testtrack: 3, slinky: 2, rise: 2, mmrr: 1,
  tot: 3, fop: 3, navi: 1, everest: 3, safari: 1,
};

// Minimum heights from Disney's official list (checked December 2026), matched against ride
// names wherever the plan mentions them.
const RIDE_HEIGHTS = [
  { re: /Barnstormer/, name: 'The Barnstormer', cm: 89 },
  { re: /Big Thunder/, name: 'Big Thunder Mountain', cm: 97 },
  { re: /Seven Dwarfs/, name: 'Seven Dwarfs Mine Train', cm: 97 },
  { re: /Space Mountain/, name: 'Space Mountain', cm: 112 },
  { re: /Tiana/, name: "Tiana's Bayou Adventure", cm: 102 },
  { re: /TRON|Tron/, name: 'TRON Lightcycle / Run', cm: 122 },
  { re: /Guardians/, name: 'Guardians of the Galaxy', cm: 107 },
  { re: /Mission: SPACE/, name: 'Mission: SPACE', cm: 102 },
  { re: /Soarin/, name: "Soarin'", cm: 102 },
  { re: /Test Track/, name: 'Test Track', cm: 102 },
  { re: /Smugglers Run/, name: 'Smugglers Run', cm: 97 },
  { re: /Alien Swirling Saucers/, name: 'Alien Swirling Saucers', cm: 81 },
  { re: /Rock 'n' Roller/, name: "Rock 'n' Roller Coaster", cm: 122 },
  { re: /Slinky/, name: 'Slinky Dog Dash', cm: 97 },
  { re: /Star Tours/, name: 'Star Tours', cm: 102 },
  { re: /Rise of the Resistance/, name: 'Rise of the Resistance', cm: 102 },
  { re: /Tower of Terror/, name: 'Tower of Terror', cm: 102 },
  { re: /Flight of Passage/, name: 'Flight of Passage', cm: 112 },
  { re: /Everest/, name: 'Expedition Everest', cm: 112 },
  { re: /Kali/, name: 'Kali River Rapids', cm: 97 },
];
function rideHeightCm(name) {
  const r = RIDE_HEIGHTS.find(h => h.re.test(name || ''));
  return r ? r.cm : null;
}
function hasChildren(a) {
  const p = (a && a.party) || {};
  return (p.kids || 0) > 0 || (p.under3 || 0) > 0;
}
// "Seven Dwarfs Mine Train (97cm)" when the party has children, otherwise just the name.
function withHeight(name, show) {
  const cm = show ? rideHeightCm(name) : null;
  return cm ? `${name} (${cm}cm)` : name;
}
// One line for a day that names rides with a height limit, for a mixed-thrill party or one
// with an under-3. Empty when it doesn't apply.
function riderSwitchLine(names, thrill, under3) {
  if (thrill !== 'split' && !under3) return '';
  const limited = [...new Set(names.filter(n => rideHeightCm(n)))].slice(0, 2);
  if (!limited.length) return '';
  return ` Use Rider Switch on ${limited.join(' and ')}: one group rides while the other waits, then swaps without queuing again.`;
}

// Filter a park's ordered target list to the tiers that match the party's thrill appetite (Q4),
// preserving headliner priority within the filter.
function filterByThrill(list, intensity) {
  if (intensity === 'all') {
    return [...list].sort((a, b) => (RIDE_TIER[b.id] || 2) - (RIDE_TIER[a.id] || 2)); // biggest first
  }
  if (intensity === 'family') return list.filter(t => (RIDE_TIER[t.id] || 2) <= 2); // no big coasters
  if (intensity === 'calm') {
    return list.filter(t => (RIDE_TIER[t.id] || 2) <= 2)
               .sort((a, b) => (RIDE_TIER[a.id] || 2) - (RIDE_TIER[b.id] || 2)); // gentlest first
  }
  return list; // 'split' or unset: keep the default headliner priority, plan covers everything
}

function getRopeDropTargets(park, intensity) {
  const allTargets = {
    'Magic Kingdom': [
      { id: 'sevendwarfs', name: 'Seven Dwarfs Mine Train' },
      { id: 'tron', name: 'TRON Lightcycle / Run' },
      { id: 'tiana', name: "Tiana's Bayou Adventure" },
      { id: 'peterpan', name: "Peter Pan's Flight" },
      { id: 'spacemountain', name: 'Space Mountain' },
    ],
    'EPCOT': [
      { id: 'guardians', name: 'Guardians of the Galaxy' },
      { id: 'remy', name: "Remy's Ratatouille" },
      { id: 'frozen', name: 'Frozen Ever After' },
      { id: 'testtrack', name: 'Test Track' },
    ],
    'Hollywood Studios': [
      { id: 'slinky', name: 'Slinky Dog Dash' },
      { id: 'rise', name: 'Rise of the Resistance' },
      { id: 'mmrr', name: "Mickey & Minnie's Runaway Railway" },
    ],
    'Animal Kingdom': [
      { id: 'fop', name: 'Flight of Passage' },
      { id: 'navi', name: "Na'vi River Journey" },
      { id: 'everest', name: 'Expedition Everest' },
    ],
  };
  const base = allTargets[park] || [];
  const filtered = filterByThrill(base, intensity);
  const src = filtered.length ? filtered : base;
  return src.slice(0, 2).map(t => t.name);
}

const LL_PRIORITIES = {
    'Magic Kingdom': [
      { id: 'sevendwarfs', name: 'Seven Dwarfs Mine Train', single: true },
      { id: 'tron', name: 'TRON Lightcycle / Run', single: true },
      { id: 'tiana', name: "Tiana's Bayou Adventure" },
      { id: 'peterpan', name: "Peter Pan's Flight" },
      { id: 'bigthunder', name: 'Big Thunder Mountain' },
      { id: 'spacemountain', name: 'Space Mountain' },
    ],
    'EPCOT': [
      { id: 'guardians', name: 'Guardians of the Galaxy', single: true },
      { id: 'testtrack', name: 'Test Track' },
      { id: 'frozen', name: 'Frozen Ever After' },
      { id: 'remy', name: "Remy's Ratatouille" },
    ],
    'Hollywood Studios': [
      { id: 'rise', name: 'Rise of the Resistance', single: true },
      { id: 'slinky', name: 'Slinky Dog Dash' },
      { id: 'tot', name: 'Tower of Terror' },
      { id: 'mmrr', name: "Mickey & Minnie's Runaway Railway" },
    ],
    'Animal Kingdom': [
      { id: 'fop', name: 'Flight of Passage', single: true },
      { id: 'navi', name: "Na'vi River Journey" },
      { id: 'safari', name: 'Kilimanjaro Safaris' },
      { id: 'everest', name: 'Expedition Everest' },
    ],
};

function getLLTargets(park, intensity) {
  const base = (LL_PRIORITIES[park] || []).filter(p => !p.single);
  const filtered = filterByThrill(base, intensity);
  const src = filtered.length ? filtered : base;
  return src.slice(0, 3).map(p => p.name);
}

// The one Single Pass ride worth flagging for this park and thrill level, or null.
// Single Pass is bought separately, ride by ride; it is never a Multi Pass selection.
function getSinglePassPick(park, intensity) {
  const singles = (LL_PRIORITIES[park] || []).filter(p => p.single);
  const filtered = filterByThrill(singles, intensity);
  return filtered.length ? filtered[0].name : null;
}

function detectFlag(park, dayIndex, totalDays, a, date) {
  if (!date) return null;
  const month = date.getMonth();
  const dow = date.getDay();
  if (park === 'Magic Kingdom') {
    const kind = partyKind(date);
    if (kind === 'christmas') return "Christmas Party night — MK closes early to day guests, no regular fireworks";
    if (kind === 'halloween') return "Halloween Party night — MK closes early to day guests, no regular fireworks";
    const pending = pendingPartySeason(date);
    if (pending === 'christmas') return "Christmas Party season — exact dates not published yet, check back";
    if (pending === 'halloween') return "Halloween Party season — exact dates not published yet, check back";
  }
  if (park === 'EPCOT') {
    const fest = epcotFestival(date);
    if (fest) return fest.confirmed ? `${fest.name} is on` : `${fest.name} usually runs now — check this year's dates`;
  }
  return null;
}

function generateHeadline(a) {
  const adults = a.party.adults;
  const teens = a.party.teens;
  const kids = a.party.kids;
  const under3 = a.party.under3;
  const total = adults + teens + kids + under3;
  const numDays = typeof a.days === 'number' ? a.days : 4;
  let party;
  if (total === 1) party = 'a solo trip';
  else if (total === 2 && adults === 2) party = 'two adults';
  else if (kids > 0 && adults > 0) {
    if (kids === 1 && adults === 2) party = 'a family of three';
    else if (kids === 2 && adults === 2) party = 'a family of four';
    else if (kids === 3 && adults === 2) party = 'a family of five';
    else party = `a family of ${total}`;
  } else if (teens > 0 && adults > 0) party = `a party of ${total} with teenagers`;
  else party = `a party of ${total}`;
  return `A ${numDays}-day plan for ${party}.`;
}

// The reveal. Surfaces the decisions the engine actually made as plain strategy statements,
// each with a real why. Every line here is derived from the generated plan or the answers —
// never invented. If a reason isn't genuinely the engine's reason, it doesn't get said.
// Property-driven rhythm. Research is clear: one park per day is the right default; the two-park
// morning/evening split only works on-property with a Park Hopper (fast transit makes the midday
// return cheap). So "unsure" resolves from property + hopper, and a split without a hopper — which
// is impossible — falls back to one park.
// Shared hopper recommendation — used by BOTH the action checklist and the rhythm engine,
// so a "Recommend" answer that comes back "worth it" actually builds split days, and one that
// comes back "skip" builds single-park. The verdict and the itinerary can't disagree.
function shouldRecommendHopper(a) {
  const onProperty = a.property === 'on';
  const numDays = typeof a.days === 'number' ? a.days : 4;
  return numDays <= 4 || a.evenings === 'late' || onProperty;
}

// Resolve the "Recommend" (unsure) option into a concrete yes/no for all engine logic.
function effectiveHopper(a) {
  if (a.hopper !== 'unsure') return a.hopper;
  return shouldRecommendHopper(a) ? 'yes' : 'no';
}

function resolveRhythm(a) {
  const hop = effectiveHopper(a);
  let r = a.rhythm;
  if (r === 'unsure' || !r) {
    r = (a.property === 'on' && hop === 'yes') ? 'split' : 'rope';
  }
  if (r === 'split' && hop === 'no') r = 'rope';
  return r;
}

function isParkName(p) {
  return p === 'Magic Kingdom' || p === 'EPCOT' || p === 'Hollywood Studios' || p === 'Animal Kingdom';
}

// Muted, functional colour-coding for the at-a-glance grid — enough to scan, restrained enough
// to stay on-brand.
// Each park's colour on the day cards: a solid left edge, a faint wash, and the park name in the
// park's ink. Same family of muted tones as the slot chips and the printed plan.
function dayTone(park) {
  const t = {
    'Magic Kingdom':     { edge: '#7c7cb4', ink: '#3f3f6e', closed: '#f6f5fb', open: '#efeef8' },
    'EPCOT':             { edge: '#6d93b3', ink: '#2f4b63', closed: '#f4f8fb', open: '#ebf2f7' },
    'Hollywood Studios': { edge: '#b47d8c', ink: '#6e3f4c', closed: '#fbf5f7', open: '#f7edf0' },
    'Animal Kingdom':    { edge: '#7f9f73', ink: '#405a38', closed: '#f5f9f3', open: '#edf4ea' },
    'Water park':        { edge: '#6aa6a0', ink: '#2f5c57', closed: '#f3f9f8', open: '#e9f4f3' },
    'Rest day':          { edge: '#c9a94e', ink: '#6b5420', closed: '#fbf8f0', open: '#f6f0e1' },
    'Free day':          { edge: '#b9ad94', ink: '#57534e', closed: '#faf8f3', open: '#f4f0e7' },
  }[park];
  return t || { edge: '#bdb5a6', ink: '#44403c', closed: 'rgba(250,250,249,0.6)', open: 'rgba(245,245,244,0.8)' };
}

function slotTone(kind) {
  switch (kind) {
    case 'Magic Kingdom':     return { bg: '#ece9f5', fg: '#4b4b7a' };
    case 'EPCOT':             return { bg: '#e6eef4', fg: '#3a5670' };
    case 'Hollywood Studios': return { bg: '#f4e9ec', fg: '#7a4a57' };
    case 'Animal Kingdom':    return { bg: '#e9f0e6', fg: '#4a6342' };
    case 'water':             return { bg: '#e6f0ef', fg: '#3a6660' };
    case 'springs':           return { bg: '#f3ede2', fg: '#7a5e2e' };
    default:                  return { bg: '#f0ede6', fg: '#78716c' };
  }
}

// Turns a generated day into three short slots (morning / midday / evening) for the grid. Derived
// from the same data the day cards use — the evening hop park comes straight from the rationale, so
// the grid and the detailed cards never disagree.
function daySlots(day, a, idx, total) {
  const p = day.park;
  const onProperty = a.property === 'on';
  const rhythm = resolveRhythm(a);
  const isArrival = idx === 0;
  const isDeparture = isDepartureDay(a, idx, total);
  const evePark = (day.rationale && day.rationale.eveningPark) || null;
  const ll = day.llmp === true;

  if (p === 'Travel day') {
    return { am: { label: 'Travel', kind: 'travel' }, mid: { label: 'Arrive & check in', kind: 'travel' }, eve: { label: onProperty ? 'Resort dinner' : 'Settle in', kind: 'free' }, ll: false, note: null };
  }
  if (p === 'Free day') {
    return { am: { label: 'Your day', kind: 'free' }, mid: { label: 'Pool or out', kind: 'free' }, eve: { label: 'Easy evening', kind: 'free' }, ll: false, note: null };
  }
  if (p === 'Rest day') {
    const t = a.restDayType;
    if (t === 'morning') return { am: { label: 'Slow morning', kind: 'rest' }, mid: { label: 'Pool / resort', kind: 'rest' }, eve: { label: 'Evening park', kind: 'free' }, ll: false, note: null };
    if (t === 'evening') return { am: { label: 'Morning park', kind: 'free' }, mid: { label: 'Out by 1pm', kind: 'free' }, eve: { label: 'Pool / resort', kind: 'rest' }, ll: false, note: null };
    return { am: { label: 'Rest', kind: 'rest' }, mid: { label: 'Disney Springs', kind: 'springs' }, eve: { label: 'Easy evening', kind: 'free' }, ll: false, note: null };
  }
  if (p === 'Water park') {
    return { am: { label: 'Water park', kind: 'water' }, mid: { label: 'Water park', kind: 'water' }, eve: { label: 'Free evening', kind: 'free' }, ll: false, note: null };
  }

  const party = (p === 'Magic Kingdom') ? partyKind(day.date) : null;
  const note = party === 'halloween' ? 'Halloween party — out by 6pm'
            : party === 'christmas' ? 'Christmas party — out by 6pm'
            : null;

  let am, mid, eve;
  if (isArrival && (a.arrival === 'evening' || a.arrival === 'midday')) {
    am = { label: 'Arrive & check in', kind: 'travel' };
    mid = { label: onProperty ? 'Settle / pool' : 'Settle in', kind: 'free' };
    eve = { label: p, kind: p };
  } else if (isDeparture) {
    am = { label: p, kind: p };
    mid = { label: 'Out by mid-afternoon', kind: 'free' };
    eve = { label: 'Fly home', kind: 'travel' };
  } else if (rhythm === 'split' && evePark && !isDeparture) {
    am = { label: p, kind: p };
    mid = { label: onProperty ? 'Resort break' : 'Lunch & slow hours', kind: 'rest' };
    eve = { label: evePark, kind: evePark };
  } else if (rhythm === 'late') {
    am = { label: 'Slow start', kind: 'free' };
    mid = { label: p, kind: p };
    eve = { label: p, kind: p };
  } else if (rhythm === 'morning') {
    am = { label: p, kind: p };
    mid = { label: 'Out by early afternoon', kind: p };
    eve = { label: 'Free evening', kind: 'free' };
  } else {
    am = { label: p, kind: p };
    mid = { label: onProperty ? 'Resort break' : 'Lunch in park', kind: onProperty ? 'rest' : p };
    eve = { label: p, kind: p };
  }
  return { am, mid, eve, ll, note };
}

// Holiday Style archetype — a memorable identity for the plan, derived from the real answer mix
// (thrill, pace, downtime, party). Never a random label; every branch keys off actual inputs.
// Display label for a day's title. The internal park value stays 'Rest day' so the engine and
// sequencing are untouched — we only change what the user sees, so a morning-rest-plus-evening-park
// day is never mislabelled as a full rest day.
// Scannable reference for a Lightning Lane day — "Day 2 (Magic Kingdom, 17 Jul)". On long trips,
// repeated weekday names ("Monday… Monday…") are ambiguous; day number + park + date isn't.
function llDayRef(d, days) {
  const idx = days ? days.indexOf(d) : -1;
  const num = idx >= 0 ? `Day ${idx + 1}` : '';
  const date = d.date ? d.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  const detail = [d.park, date].filter(Boolean).join(', ');
  return num ? `${num} (${detail})` : detail;
}

function dayLabel(park, a) {
  if (park === 'Free day') return 'Free Day';
  if (park === 'Rest day') {
    const t = (a && a.restDayType) || 'full';
    if (t === 'morning') return 'Recovery Day';                // rest morning, optional evening park
    if (t === 'evening') return 'Morning Park, Afternoon Off'; // park morning, rest afternoon
    return 'Rest Day';                                         // full rest
  }
  return park;
}

function holidayStyle(a, days) {
  const p = a.party || {};
  const under3 = (p.under3 || 0) > 0;
  const youngKids = under3 || (p.kids || 0) > 0;
  const thrill = a.intensity;
  const rhythm = resolveRhythm(a);
  const noRest = a.restDays === 'none';
  const parkDays = days.filter(d => isParkName(d.park)).length;

  if (thrill === 'all' && rhythm === 'rope' && noRest && (a.lightning === 'always' || a.lightning === 'smart')) {
    return { name: 'Big Day Strategist', blurb: 'You came to do it all, and you have the stamina for it. This plan keeps the days long and the headliners front-loaded.' };
  }
  if (thrill === 'all') {
    return { name: 'Ride-Focused Planner', blurb: 'The headliners come first; everything else is built around protecting your shot at them.' };
  }
  if (thrill === 'calm' && (rhythm === 'morning' || rhythm === 'late' || !noRest)) {
    return { name: 'Slow Magic Seeker', blurb: "You're here for the atmosphere, not the queue times. This plan protects the calm and skips the scramble." };
  }
  if (youngKids && (thrill === 'family' || thrill === 'calm' || thrill === 'split') && !noRest) {
    return { name: 'Easygoing Family', blurb: rhythm === 'rope'
      ? 'Built around little legs: early starts while everyone is fresh, then proper downtime so no one melts down by day three.'
      : 'Built around little legs and slower mornings, with proper downtime so no one melts down by day three.' };
  }
  if ((thrill === 'all' || thrill === 'family') && noRest && parkDays >= 5) {
    return { name: 'Full-Throttle Explorer', blurb: 'No rest days and plenty of park time — this plan keeps the pace up while landing the big days in the right order.' };
  }
  return { name: 'Balanced Explorer', blurb: 'A bit of everything — thrills, downtime, and room to breathe. This plan balances the must-dos with the energy to enjoy them.' };
}

// Watch Outs — short, titled advisory blocks. Each fires only when the user's real inputs and the
// generated plan warrant it. The Lightning Lane note only appears for "every day", so it never
// contradicts the trip-shape card or the recommendation.
function watchOuts(a, days) {
  const out = [];
  const p = a.party || {};
  const under3 = (p.under3 || 0) > 0;
  const youngKids = under3 || (p.kids || 0) > 0;
  const rhythm = resolveRhythm(a);
  const parkDays = days.filter(d => isParkName(d.park)).length;

  // Height checks: with children in the party, list every ride the plan names that has a
  // minimum height, grouped by height, plus how Rider Switch works.
  if (youngKids) {
    const named = new Map();
    days.forEach((d, i) => {
      const r = typeof d.rationale === 'object' && d.rationale ? d.rationale : { headline: d.rationale };
      const text = [r.headline, r.morning, r.afternoon, r.evening, generateDayTip(d, i, a)].filter(Boolean).join(' ');
      RIDE_HEIGHTS.forEach(h => { if (h.re.test(text)) named.set(h.name, h.cm); });
    });
    if (named.size) {
      const byCm = {};
      named.forEach((cm, name) => { (byCm[cm] = byCm[cm] || []).push(name); });
      const groups = Object.keys(byCm).map(Number).sort((x, y) => x - y)
        .map(cm => `${cm}cm for ${byCm[cm].join(', ').replace(/, ([^,]*)$/, ' and $1')}`);
      out.push({ title: 'Height checks', body: `Disney measures children at the ride entrance, and the limits are strict. In your plan: ${groups.join('; ')}. If a child is too small, or someone would rather not ride, ask the Cast Member at the entrance for Rider Switch: one adult rides while another waits with the child, then up to two of the waiting group ride without queuing again. Using Lightning Lane? Book it for everyone who'll ride.` });
    }
  }

  if (a.lightning === 'always') {
    out.push({ title: 'Lightning Lane', body: "You've opted for it every park day. It's the right call on your busiest days; on the quieter ones, standby lines may be short enough to skip." });
  }
  if (a.dining === 'full') {
    out.push({ title: 'Table-service timing', body: "Sit-down meals most days is lovely — just keep them off your busiest park days, so a long lunch doesn't eat into your ride time." });
  }
  if (a.arrival === 'evening' || a.arrival === 'midday') {
    out.push({ title: 'Arrival day', body: "Keep it light. The plan saves the full days for once you've landed and settled — don't force a big park day on top of travel." });
  }
  if (a.property === 'off' && rhythm === 'split') {
    out.push({ title: 'Park hopping', body: "Mid-day returns are tough off-property — the transit eats the day. Staying in one park usually beats hopping." });
  }
  if (parkDays >= 7 && a.restDays === 'none') {
    out.push({ title: 'Pacing', body: "Plenty of park time here — the real risk is overpacking it. With no rest day, the back half can drag; even a half pool morning resets everyone." });
  } else if (a.restDays === 'none' && youngKids && parkDays >= 5) {
    out.push({ title: 'Energy', body: "Young kids and no rest day on a longer trip — the second half is where energy unravels. A half-day off usually saves it." });
  }
  return out.slice(0, 3);
}

// Trip Shape — the plan's profile at a glance, straight from the answers and the built plan.
function tripShape(a, days) {
  const parkDays = days.filter(d => isParkName(d.park)).length;
  const cards = [];
  cards.push({ label: 'Park days', value: String(parkDays) });
  const freeCount = days.filter(d => d.park === 'Free day').length;
  if (freeCount) cards.push({ label: 'Free days', value: a.freeDays === 'spread' ? `${freeCount}, spread out` : `${freeCount}, at the end` });
  cards.push({ label: 'Pace', value: a.intensity === 'all' ? 'High energy' : a.intensity === 'calm' ? 'Relaxed' : 'Balanced' });
  cards.push({ label: 'Lightning Lane', value: a.lightning === 'always' ? 'Every park day' : a.lightning === 'none' ? 'Not buying' : a.lightning === 'smart' ? 'Where it counts' : "We'll advise" });
  cards.push({ label: 'Dining', value: a.dining === 'full' ? 'Sit-down most days' : a.dining === 'qs' ? 'Quick-service' : a.dining === 'mix' ? 'A few standouts' : "We'll advise" });
  cards.push({ label: 'Downtime', value: a.restDays === 'none' ? 'No rest days' : a.restDays === 'middle' ? 'A mid-trip rest' : a.restDays === 'spread' ? 'Built-in breaks' : "We'll place them" });
  cards.push({ label: 'Where you stay', value: a.property === 'on' ? (a.resort || 'On-property') : 'Off-property' });
  cards.push({ label: 'Ride focus', value: a.intensity === 'all' ? 'All the headliners' : a.intensity === 'family' ? 'Family rides' : a.intensity === 'calm' ? 'Calm rides & shows' : 'A mix' });
  return cards;
}

function generateStrategy(a, days) {
  const PARKS = ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'];
  const isPark = (p) => PARKS.includes(p);
  const wd = (d) => (d && d.date) ? d.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : null;
  const numDays = days.length;
  const parkDays = days.filter(d => isPark(d.park));
  if (!parkDays.length) return [];
  const firstPark = days.find(d => isPark(d.park));
  const firstParkIdx = days.findIndex(d => isPark(d.park));
  const mkDay = days.find(d => d.park === 'Magic Kingdom');
  const llDays = days.filter(d => d.llmp === true);
  const restDay = days.find(d => d.park === 'Rest day');
  const peakDay = parkDays.reduce((m, d) => (d.crowd || 0) > (m.crowd || 0) ? d : m, parkDays[0]);
  const out = [];

  // 1. Opening move
  if (firstPark) {
    let why;
    if (firstPark.park === 'EPCOT' && mkDay && mkDay !== firstPark) {
      why = "It's a low-pressure opener — World Showcase is at its best in the evening — so you ease in here and save the heavier ride days for once you're settled and ready to go harder.";
    } else if (firstParkIdx === 0 && (a.arrival === 'evening' || a.arrival === 'midday')) {
      why = "It eases you in on a partial arrival day, without spending your highest-energy hours on the biggest park.";
    } else if (firstPark.park === 'Magic Kingdom') {
      why = "It's the park first-timers want most, so it goes first while everyone's fresh.";
    } else if ((firstPark.crowd || 0) <= Math.min(...parkDays.map(d => d.crowd || 0))) {
      why = "It's one of the quietest days in your trip, so you start on a calmer day rather than a busy one.";
    }
    if (why) out.push({ decision: `Start at ${firstPark.park}.`, why });
  }

  // 2. Magic Kingdom placement (only when MK isn't already the opener)
  if (mkDay && mkDay !== firstPark && wd(mkDay)) {
    const firstFullIdx = a.arrival === 'morning' ? 0 : 1;
    const mkIdx = days.indexOf(mkDay);
    const firstFull = days[firstFullIdx];
    const sortedCrowds = parkDays.map(d => d.crowd || 0).sort((x, y) => x - y);
    const median = sortedCrowds[Math.floor(sortedCrowds.length / 2)];
    if (mkIdx === firstFullIdx) {
      out.push({
        decision: `Magic Kingdom on ${wd(mkDay)}, your first full day.`,
        why: "It's the park first-timers want most, so it goes on your first full day while everyone's fresh, not on a tired arrival day.",
      });
    } else if (firstFull && firstFull.date && partyKind(firstFull.date)) {
      out.push({
        decision: `Magic Kingdom moves to ${wd(mkDay)}.`,
        why: `${wd(firstFull)} is a ${partyKind(firstFull.date) === 'christmas' ? 'Christmas' : 'Halloween'} Party night, when Magic Kingdom closes to day guests at 6pm.`,
      });
    } else if ((mkDay.crowd || 0) <= median) {
      out.push({
        decision: `Save Magic Kingdom for ${wd(mkDay)}.`,
        why: "It's the most ground you'll cover in a day, so it sits on a lower-crowd day. You don't want the park and the queues working against you at once.",
      });
    }
  }

  // 3. Lightning Lane — phrased by what the engine actually recommends
  if (a.lightning === 'none') {
    out.push({
      decision: "Skip Lightning Lane — lean on rope drop instead.",
      why: "You'd rather not pay for it, so the plan front-loads the headliners into the first hour, when the queues are shortest anyway.",
    });
  } else if (llDays.length === 0) {
    out.push({
      decision: "Don't buy Lightning Lane this trip.",
      why: "Your week is quiet enough that an early start covers the big rides — keep the money.",
    });
  } else if (a.lightning === 'always') {
    const heavy = llDays.filter(d => (d.crowd || 0) >= 6);
    const focus = heavy.length ? heavy : llDays;
    const parks = [...new Set(focus.map(d => d.park))].join(' and ');
    out.push({
      decision: "You're buying Lightning Lane daily — spend it where it counts.",
      why: `It earns its keep most on ${parks}; on the quieter days you'd be fine without it.`,
    });
  } else {
    const buyList = llDays.map(d => `Day ${days.indexOf(d) + 1} · ${d.park}`);
    const skipDays = parkDays.filter(d => !llDays.includes(d)); // park days only: rest and water park days never needed it
    const skipList = skipDays.map(d => `Day ${days.indexOf(d) + 1} · ${d.park}`);
    const most = llDays.length >= Math.ceil(parkDays.length * 0.7);
    out.push({
      decision: most ? "Buy Lightning Lane on most park days, not all." : "Buy Lightning Lane only on the days that earn it.",
      why: most
        ? "Your dates are busy, so it pays for itself on most days. Skip it on the shorter or quieter days listed."
        : "It's worth it on your busiest days. On the others, an early start gets you the same rides for free.",
      buyList,
      skipList,
    });
  }

  // 4. Rest day
  if (restDay && wd(restDay)) {
    out.push({
      decision: `Take ${wd(restDay)} as a resort day.`,
      why: `On a ${numDays}-day trip, one planned breather is the difference between finishing strong and limping to the end.`,
    });
  }

  // 5. Toughest day (never the arrival or departure day, and no early-start advice for late starters)
  const gateDays = parkDays.filter(d => { const i = days.indexOf(d); return i > 0 && !isDepartureDay(a, i, days.length); });
  const gatePeak = gateDays.length ? gateDays.reduce((m, d) => (d.crowd || 0) > (m.crowd || 0) ? d : m, gateDays[0]) : null;
  if (resolveRhythm(a) !== 'late' && gatePeak && (gatePeak.crowd || 0) >= 7 && gatePeak !== firstPark && wd(gatePeak)) {
    const peakDay = gatePeak;
    out.push({
      decision: `Be at the gate before opening on ${wd(peakDay)}.`,
      why: `${peakDay.park} is your busiest forecast. The first hour there is worth three in the afternoon.`,
    });
  }

  return out.slice(0, 5);
}

function generateSummary(a, days) {
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const numDays = typeof a.days === 'number' ? a.days : 4;
  const noLightning = a.lightning === 'none';
  const onProperty = a.property === 'on';
  const allCoasters = a.intensity === 'all';
  const splitIntensity = a.intensity === 'split';
  const crowdLevels = (days || []).map(d => d.crowd).filter(c => c !== null && c !== undefined);
  const avgCrowd = crowdLevels.length ? crowdLevels.reduce((a,b) => a+b, 0) / crowdLevels.length : null;
  const peakDay = days && days.length ? days.reduce((max, d) => (d.crowd || 0) > (max.crowd || 0) ? d : max, days[0]) : null;
  let lead;
  if (avgCrowd === null) lead = `A ${numDays}-day plan built around your party.`;
  else if (avgCrowd <= 4) lead = `Your dates fall in a quieter week — that changes the maths. Lightning Lane matters less, rope drop matters less, and you can afford to be lazy in the afternoons.`;
  else if (avgCrowd >= 7) lead = resolveRhythm(a) === 'late'
    ? `Your dates fall in a busier week, so strategy matters more than usual. With late starts, the plan leans on Lightning Lane and the quieter last hours of each day.`
    : `Your dates fall in a busier week, so strategy matters more than usual. Every recommendation below assumes you're committed to early starts.`;
  else lead = `Your week is a moderate-crowd window — the kind where good planning genuinely separates a great trip from a mediocre one.`;
  let structure;
  if (hasYoungKids && numDays >= 4) structure = `We've front-loaded Magic Kingdom while energy is highest, paired the bigger parks with quieter days, and kept the early and late days light.`;
  else if (allCoasters) structure = `Hollywood Studios and Magic Kingdom carry the trip — sequenced onto the lowest-crowd days, with EPCOT and Animal Kingdom absorbing weekend hits.`;
  else if (splitIntensity) structure = `The plan assumes Rider Switch will be a regular feature on the thrill-heavy days.`;
  else structure = `Each park is matched to its quietest day in your window.`;
  let brace = '';
  const isGateDay = (d) => { const i = days.indexOf(d); return i > 0 && !isDepartureDay(a, i, days.length) && !['Rest day', 'Water park', 'Travel day'].includes(d.park); };
  if (peakDay && peakDay.crowd >= 8 && isGateDay(peakDay) && resolveRhythm(a) !== 'late') {
    const peakDate = peakDay.date ? peakDay.date.toLocaleDateString('en-GB', { weekday: 'long' }) : null;
    brace = `Your toughest day is ${peakDate ? peakDate + ' at ' : ''}${peakDay.park} — be at the gate before opening.`;
  } else if (noLightning && (allCoasters || splitIntensity)) brace = `You're skipping the Lightning Lane upcharge — but it makes rope drop non-negotiable on the headliner days.`;
  else if (onProperty) brace = `Your on-property stay gives you Early Theme Park Entry — use it every day you're not deliberately taking it slow.`;

  // Honest burnout reassurance — only for ambitious plans that genuinely keep downtime. If they
  // chose all-out with no rest at all, we don't claim to protect them; the watch-out flags it instead.
  let reassurance = '';
  if (allCoasters && a.restDays !== 'none') {
    reassurance = `It's an ambitious plan, but it still protects a proper rest day, so no one burns out halfway through.`;
  } else if (allCoasters && onProperty) {
    reassurance = `It's an ambitious plan, but the midday resort breaks are built in, so it doesn't run everyone into the ground by mid-week.`;
  }

  return [lead, [structure, brace].filter(Boolean).join(' '), reassurance].filter(Boolean);
}

function generateActions(a, days) {
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const onProperty = a.property === 'on';
  const numDays = typeof a.days === 'number' ? a.days : 4;
  const actions = [];
  actions.push({ category: 'Tickets', what: 'Buy park tickets via Undercover Tourist', when: 'Anytime — saves 3-5% versus Disney direct' });
  if (a.hopper === 'yes') actions.push({ category: 'Tickets', what: 'Add Park Hopper to your tickets', when: 'Adds ~$80/person — hop between parks any time once you\u2019ve entered your first' });
  else if (a.hopper === 'unsure') {
    const recommendHopper = shouldRecommendHopper(a);
    actions.push({
      category: 'Tickets',
      what: recommendHopper ? 'Recommend Park Hopper — worth ~$80/person' : 'Skip Park Hopper',
      when: recommendHopper ? 'Worth it for evening flexibility' : 'Stick with single-park tickets',
    });
  }
  if (a.dining === 'full' || a.dining === 'mix' || a.dining === 'unsure') {
    actions.push({ category: 'Dining', what: 'Book sit-down restaurants 60 days out at 7am ET', when: 'The most popular tables go in the first minute' });
    if (hasYoungKids) actions.push({ category: 'Dining', what: "Skip Chef Mickey's — overpriced, mediocre, kids see Mickey for 90 seconds", when: 'Better character meals exist' });
    actions.push({ category: 'Dining', what: "Skip the full Disney Dining Plan unless you're doing 2+ character meals — it rarely saves money otherwise", when: 'Do the maths on your actual meals before committing' });
  }
  if (a.dining === 'qs') {
    actions.push({ category: 'Dining', what: 'If your package includes the Quick Service Dining Plan, these counter-service spots are where to spend the credits', when: 'Mobile Order from the app works with the plan — order while you walk' });
  }
  if (a.lightning === 'always') {
    actions.push({ category: 'Lightning Lane', what: 'Multi Pass selections every park day', when: onProperty ? '7 days before arrival, 7am ET' : '3 days before each park day' });
  } else if (a.lightning === 'smart' || a.lightning === 'unsure') {
    const llDays = days ? days.filter(d => shouldBuyLL(d, a)) : [];
    const parkDays = days ? days.filter(d => ['Magic Kingdom','EPCOT','Hollywood Studios','Animal Kingdom'].includes(d.park)) : [];
    if (llDays.length > 0) {
      const dayLabels = llDays.map(d => llDayRef(d, days));
      actions.push({ category: 'Lightning Lane', what: `Multi Pass on these days: ${dayLabels.join(', ')}`, when: onProperty ? '7 days before arrival, 7am ET' : '3 days before each, 7am ET' });
      if (llDays.length < parkDays.length) {
        actions.push({ category: 'Lightning Lane', what: 'Skip Multi Pass on the other park days — standby is fine there', when: 'Save the money for Single Pass on a headliner or for dining' });
      }
      actions.push({ category: 'Lightning Lane', what: 'Buy Single Pass à la carte for the top headliners (Tron, Rise of the Resistance, Flight of Passage, Seven Dwarfs) on the days you visit those parks', when: 'Morning of — 7am for resort guests, park open for off-property' });
    } else {
      actions.push({ category: 'Lightning Lane', what: parkDays.length > 0 ? "You're in a quiet enough window that standby works — skip Multi Pass and save the money" : 'Add your dates to get a per-day Multi Pass recommendation', when: parkDays.length > 0 ? 'Rope drop discipline does the job at these crowd levels' : 'Crowd levels drive this call' });
    }
  }
  const waterParkDays = days ? days.filter(d => d.park === 'Water park').length : 0;
  if (waterParkDays > 0) {
    if (a.waterParkOpen === 'unsure') {
      actions.push({
        category: 'Water Park',
        what: "Check Disney's calendar — confirm whether Typhoon Lagoon or Blizzard Beach is open during your dates",
        when: 'Usually only one is open at a time — refurbishment schedules rotate',
      });
    }
    actions.push({
      category: 'Water Park',
      what: waterParkDays > 1
        ? 'Add Water Park & Sports option to your ticket — cheaper than separate tickets for two water park days'
        : 'Buy a single water park ticket separately (~$70/person) — or bundle if buying a multi-day Disney pass',
      when: 'Buy with main park tickets via Undercover Tourist for the discount',
    });
  }
  if (onProperty) actions.push({ category: 'Resort', what: 'Confirm Early Theme Park Entry is enabled', when: 'Should be automatic — worth a 30-second check' });
  actions.push({ category: 'App', what: 'Set up My Disney Experience and link tickets', when: "As soon as everything's booked" });
  return actions;
}

function generateDayPriority(d, dayIndex, totalDays, a) {
  const park = d.park;
  const crowd = d.crowd;
  const isArrival = dayIndex === 0;
  const isDeparture = isDepartureDay(a, dayIndex, totalDays);
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const hasTeens = a.party.teens > 0;
  const rhythmNow = resolveRhythm(a);
  const ropeDrop = rhythmNow === 'rope';
  const lateStart = rhythmNow === 'late';

  if (park === 'Travel day') return "Settle in. The trip starts properly tomorrow — rest tonight.";
  if (park === 'Free day') return "No Disney park today. Use it however suits you, or not at all.";
  if (park === 'Rest day') return "Protect energy. This day is what stops the trip falling apart later — don't be tempted to sneak in a park.";
  if (park === 'Water park') return "Switch off. Different pace, no rush — this is the day that recharges everyone for the back half.";

  if (isArrival) return "Ease in. Don't try to win the trip on day one — get your bearings and save the energy.";
  if (isDeparture) return "Loose ends. Hit the one or two things you missed, then go out on a high.";

  // Late-start days: never tell someone who's chosen a lie-in to rope drop
  if (lateStart) {
    if (park === 'EPCOT') return "Ease in late. Arrive around 11, take the front-of-park rides on Multi Pass, then let World Showcase carry the evening.";
    if (park === 'Hollywood Studios') return "Multi Pass is your morning. Skip the rope-drop scrum — book the headliners and ride them through the afternoon.";
    if (park === 'Animal Kingdom') return "Come in mid-morning and stay late. Pandora after dark is the reason to do this park on a slow-start day.";
    if (park === 'Magic Kingdom') return "Arrive late, stay for fireworks. Let Multi Pass clear the headliners while the early crowd burns itself out.";
    return "Late start today. Skip rope drop, lean on Multi Pass for the big rides, and stay till close when the queues fall away.";
  }

  // Energy-management priorities mid-trip
  if (hasTeens && dayIndex >= 4 && dayIndex <= 6 && ropeDrop) {
    return "Watch the energy. This is where teens crash if every day's been rope-to-close. Consider a slower start.";
  }
  if ((park === 'Hollywood Studios' || park === 'Magic Kingdom') && crowd && crowd >= 7) {
    return "Get the first 90 minutes right. On a day this busy, what you do before 10am decides the whole day.";
  }
  if (park === 'Hollywood Studios') {
    return "Win the morning. This is the hardest park to do well — rope drop discipline matters most here.";
  }
  if (park === 'Magic Kingdom' && hasYoungKids) {
    return "Front-load the magic. Hit the headliners while everyone's fresh; the afternoon is for slowing down.";
  }
  if (park === 'EPCOT') {
    return "Pace it. EPCOT is a marathon, not a sprint — rides in the morning, eat and wander the afternoon.";
  }
  if (park === 'Animal Kingdom') {
    return "Go early, leave early. The animals and the headliners are both best in the morning here.";
  }
  return "Rope drop the rides you care about, then let the day breathe.";
}

function generateDayTip(d, dayIndex, a) {
  const park = d.park;
  if (park === 'Travel day') return "Set up My Disney Experience tonight and link your tickets — don't do it in the queue tomorrow.";
  if (park === 'Free day') return "Universal and Epic Universe need their own tickets. Your Disney Magic Ticket doesn't cover them.";
  if (park === 'Rest day') return "Disney Springs is free to enter and a good low-effort outing if the resort feels too quiet.";

  const lateStart = resolveRhythm(a) === 'late';
  const gentle = a.intensity === 'family' || a.intensity === 'calm';
  if (park === 'Water park') return lateStart
    ? "Roll in mid-morning and stay through the afternoon — the opening rush thins out and you'll walk onto the slides everyone queued for at open."
    : "Get there at opening — slides back up faster than rides, so the early advantage is bigger than you'd think.";

  if (lateStart) {
    const lateTips = {
      'Magic Kingdom': "Book Peter Pan's Flight on Multi Pass. Seven Dwarfs isn't on Multi Pass, so buy its Single Pass or ride it in the last hour before close, when standby thins right out.",
      'EPCOT': "Book Multi Pass for the front-of-park headliners before you arrive, then walk World Showcase counter-clockwise as it cools off in the evening.",
      'Hollywood Studios': "Slinky Dog Dash is the toughest Multi Pass here — grab it the second your booking window opens, since you're skipping the rope-drop shot at it.",
      'Animal Kingdom': gentle
        ? "Book Na'vi River Journey on Multi Pass. If the park is open after dark, stay for Pandora, when the plants glow."
        : "Flight of Passage rarely has a short standby line, and it isn't on Multi Pass. Buy its Single Pass if it's a must-do, then see Pandora again after dark if the park is open late.",
    };
    return lateTips[park] || "Refresh the app for Lightning Lane drops through the afternoon — cancellations appear constantly, and they're your best friend on a late day.";
  }

  const tips = {
    'Magic Kingdom': "Peter Pan's Flight builds the longest queue for the least ride — do it at rope drop or via Multi Pass, never standby midday.",
    'EPCOT': "Walk World Showcase counter-clockwise from Mexico — you'll stay ahead of the crowd flowing the obvious way.",
    'Hollywood Studios': "Slinky Dog Dash is the hardest Multi Pass to get here — book it the moment your window opens, before anything else.",
    'Animal Kingdom': gentle
      ? "Na'vi River Journey builds a long queue for a short boat ride. Do it first thing or on Multi Pass."
      : "Flight of Passage builds one of the longest waits in all of Disney World — rope drop it or buy the Single Pass, full stop.",
  };
  return tips[park] || "Refresh the app for Lightning Lane drops — cancellations appear constantly through the day.";
}

function generateTips(a) {
  const tips = [];
  const lateStart = resolveRhythm(a) === 'late';

  // The genuine insider tier — specific, researched, the stuff that changes a trip.
  tips.push({ title: 'First Magic Kingdom fireworks? Stand in front of the castle', body: "The projections on the castle are half the show, and you only see them from the front. Claim a spot on the hub grass 60 to 90 minutes early. Seen it before? The seating by Gaston's Tavern behind the castle is calmer, with the fireworks but not the projections." });

  if (lateStart) {
    tips.push({ title: 'The last two hours are your second rope drop', body: "You've chosen late starts — and the back half of the day rewards it. From about 5pm the morning crowd fades and families with young kids head out, so headliner waits often fall as fast as they do at opening. You get the rope-drop advantage without the alarm clock." });
    tips.push({ title: 'Multi Pass is your morning', body: "Skipping rope drop means giving up the free head start, so make Lightning Lane do that job instead. Book Multi Pass the instant your window opens (7am for the first slot), stack the biggest headliners into your late-morning arrival, then keep modifying upward as better times appear." });
    tips.push({ title: 'Now lunch works for you, not against you', body: "The usual rule is never eat between 12 and 2 — but that's for rope-droppers protecting prime morning ride hours. On a late-start day the middle of the day is exactly when to take a proper sit-down: book 12.30-1.30, when you'd only be fighting peak crowds on the rides anyway." });
    tips.push({ title: 'Stay for the night show, then ride', body: "Fireworks and evening spectaculars pull huge crowds off the rides — the 20-30 minutes during and right after are some of the shortest standby waits all day. Don't leave when the show ends; that's your window, and it's the natural payoff of staying till close." });
  } else {
    if (a.property === 'off') {
      tips.push({ title: 'Off-site? Rope drop Frontierland, not Fantasyland', body: "Early Entry resort guests flood Fantasyland and Tomorrowland first. If you don't have Early Entry, head the opposite way to Frontierland or Adventureland at opening — Big Thunder and Tiana's Bayou Adventure will be near walk-ons while everyone else queues for Seven Dwarfs." });
    } else {
      tips.push({ title: 'Use your Early Theme Park Entry every morning', body: "Staying on-property gets you into the parks 30 minutes before day guests — that half hour clears more headliners than any Lightning Lane. Be at the gate for it on your big days; skipping it wastes the single biggest perk of staying on-site." });
    }
    tips.push({ title: 'Bundle your rope drop rides by location', body: `The first 60-90 minutes are worth more than any other part of the day — headliner waits run 50-70% shorter than midday. Don't crisscross the park: do Seven Dwarfs then Winnie the Pooh (both Fantasyland), or ${a.intensity === 'family' || a.intensity === 'calm' ? 'Buzz Lightyear then the People Mover' : 'Space Mountain then Buzz'} (both Tomorrowland). You can clear 4-6 major rides before most people finish their first.` });
    tips.push({ title: 'Use the Tangled bathrooms shortcut', body: "There's a hidden walkway by the Tangled-themed restrooms between Fantasyland and Liberty Square that locals use to cut across the park fast at rope drop. It's the quickest pivot if your first-choice ride is down when you arrive — and something always is." });
    tips.push({ title: 'Arrive 45-60 minutes before posted opening', body: "If you show up at the official opening time, you're already late — the rope-drop advantage is gone. Magic Kingdom is worst for this because you park at the TTC and still have a monorail or ferry to go. Build in the extra hop." });
    tips.push({ title: "Never book a sit-down lunch between 12 and 2", body: "A midday table eats the exact 90 minutes when rope-drop momentum and Lightning Lane matter most. Book meals for 11am or after 4pm — prime ride hours stay free and the restaurants are quieter anyway." });
  }

  tips.push({ title: 'Keep modifying your Lightning Lane to a better ride', body: "Once you've booked a Multi Pass slot you can keep changing it. Book the easiest available ride just to start the clock, then modify it upward as better times appear. Refresh through the day. That's how people pick up Peter Pan's Flight or Slinky Dog Dash in the afternoon. (Seven Dwarfs, TRON, Guardians, Rise of the Resistance and Flight of Passage aren't in Multi Pass: they're Single Pass only.)" });
  tips.push({ title: 'Your on-ride photos are already in the app', body: "On-ride and character photos sync to My Disney Experience automatically. Memory Maker comes with adult Magic Tickets, so they're free to download. Without it, you can view them in the app but pay to download. Always check there before buying prints at a kiosk." });
  const season = weatherSeason(a.dates && a.dates.start ? parseISODate(a.dates.start) : null);
  if (season === 'cool') tips.push({ title: 'Pack a layer for the evenings', body: "Days from November to March are usually mild, but evenings and early mornings can feel chilly, especially from December to February. A light jumper or fleece for the fireworks saves buying one in the park." });
  else if (season === 'warm') tips.push({ title: 'Rain is your friend, not your enemy', body: "Showers here are usually short. A cheap poncho from home turns a downpour into a quiet, fast hour while the crowds take cover." });
  else tips.push({ title: 'Rain is your friend, not your enemy', body: "Summer storms are daily and brief — they pass in 30 minutes and the crowds flee. A cheap poncho from home turns a downpour into the quietest, fastest hour of your day." });

  return tips;
}

function shouldBuyLL(day, a) {
  const crowd = day.crowd || 5;
  const allCoasters = a.intensity === 'all';
  const splitIntensity = a.intensity === 'split';
  // Hollywood Studios — hardest park to do without it; worth it from moderate crowds up
  if (day.park === 'Hollywood Studios' && crowd >= 5) return true;
  // Magic Kingdom — worth it once busy, or earlier for thrill-focused parties
  if (day.park === 'Magic Kingdom' && crowd >= 5) return true;
  // EPCOT and Animal Kingdom — less ride-dependent, but still worth it on genuinely busy days
  if ((day.park === 'EPCOT' || day.park === 'Animal Kingdom') && crowd >= 7) return true;
  return false;
}
