"use client";
import WishLockup from './WishLockup';
import { CLOSURES, CLOSURES_CHECKED, WATER_PARK_CLOSURES, WATER_PARK_HORIZON_DAYS } from './closures';
import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, ChevronLeft, Calendar, Users, Sparkles, Hotel, Zap, Clock, Gauge, Compass, RotateCcw, Copy, Printer, Check, ChevronDown, Heart, ArrowLeftRight, Sunrise, Sun, Moon, Pause, Play, X } from 'lucide-react';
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
// `base` is the plan's day-by-day park list before any switches, so a saved plan reopens exactly
// as it was even if the planner's defaults change later.
function encodePlan(answers, pinnedDays, base) {
  try {
    const json = JSON.stringify({ v: 1, a: answers, p: pinnedDays || {}, ...(Array.isArray(base) ? { b: base } : {}) });
    return btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch { return ''; }
}
function decodePlan(token) {
  try {
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const data = JSON.parse(decodeURIComponent(escape(atob(b64))));
    if (!data || data.v !== 1 || !data.a) return null;
    // 'Recommend' for Lightning Lane was merged into 'Only where it's worth it', which it always matched.
    const answers = data.a.lightning === 'unsure' ? { ...data.a, lightning: 'smart' } : data.a;
    return { answers, pinnedDays: data.p || {}, base: Array.isArray(data.b) ? data.b : null };
  } catch { return null; }
}

const STEP_NAMES = {
  1: 'dates', 2: 'party', 3: 'days', 4: 'intensity', 5: 'rhythm',
  6: 'property', 7: 'lightning', 8: 'extras', 9: 'rest_days', 10: 'water_park',
};
function track(event, properties = {}) {
  if (typeof window === 'undefined') return; // browser only
  try { if (phReady && analyticsAllowed()) posthog.capture(event, properties); } catch { /* never throw from analytics */ }
}

// ---- The Wished star ----
// The four-point gold star is Wished's brand signal — it always means "Wished's hand in the
// plan": collected (progress), recommended (its picks), or granted (success). Never decoration.
function WishStar({ size = 14, color = '#90652d', className = '', style }) {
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
        <WishStar size={54} color="#90652d" />
      </div>
      <div className="wish-reveal-label text-sm tracking-[0.35em] uppercase text-stone-500" style={{ fontFamily: 'var(--font-wished)' }}>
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
    try { planUrl = `${window.location.origin}/?plan=${encodePlan(answers, pinnedDays, days._base)}`; } catch {}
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
        <div className="text-xl text-stone-900 mb-1" style={{ fontFamily: 'var(--font-wished)' }}>Your plan is saved.</div>
        <p className="text-stone-600 max-w-md mx-auto leading-relaxed">{reminders ? "We've emailed you a link to your plan, and we'll send reminders as your trip gets closer." : "We've emailed you a link to your plan."} </p>
        <button
          onClick={() => { if (typeof document !== 'undefined') { const el = document.getElementById('day-by-day'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }}
          className="mt-4 text-sm tracking-wide uppercase hover:opacity-70 transition-opacity"
          style={{ fontFamily: 'var(--font-wished)', color: '#90652d' }}
        >
          Back to your days ↑
        </button>
      </div>
    );
  }

  return (
    <div className="border border-stone-200 bg-stone-50/50 px-6 py-8 mb-12">
      <div className="max-w-xl">
        <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ fontFamily: 'var(--font-wished)', color: '#90652d' }}>Keep this plan</div>
        <h3 className="text-2xl md:text-3xl text-stone-900 font-semibold tracking-tight mb-2" style={{ fontFamily: 'var(--font-display)' }}>Email me this plan</h3>
        <p className="text-stone-600 mb-5 leading-relaxed">We'll email you a link to this plan, so you can open it on any device and share it with whoever you're travelling with.</p>
        <label className="mb-4 flex items-start gap-3 cursor-pointer select-none">
          <input type="checkbox" checked={reminders} onChange={e => setReminders(e.target.checked)}
            className="mt-[3px] h-5 w-5 shrink-0 cursor-pointer" style={{ accentColor: '#90652d' }} />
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
            style={{ fontFamily: 'var(--font-wished)' }}
          />
          <button
            onClick={submit}
            disabled={!valid || status === 'sending'}
            className="px-6 py-3 text-white tracking-wide uppercase text-sm disabled:opacity-40 transition-opacity whitespace-nowrap"
            style={{ fontFamily: 'var(--font-wished)', backgroundColor: '#29233d' }}
          >
            {status === 'sending' ? 'Sending…' : 'Send my Wished plan'}
          </button>
        </div>
        <div className="mt-5">
          <button
            onClick={() => { try { track('email_skipped'); } catch {} setStatus('dismissed'); }}
            className="text-sm text-stone-400 hover:text-stone-600 underline underline-offset-2"
            style={{ fontFamily: 'var(--font-wished)' }}
          >
            Continue without saving
          </button>
          <p className="mt-3 text-sm text-stone-500" style={{ fontFamily: 'var(--font-wished)' }}>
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
  const [pinHistory, setPinHistory] = useState([]); // earlier switch states, for "Undo last change"
  const [planBase, setPlanBase] = useState(null);   // the day-by-day plan a saved link was built on
  const [editingDay, setEditingDay] = useState(null);
  const changePins = (next) => { setPinHistory(h => [...h.slice(-19), pinnedDays]); setPinnedDays(next); };
  const undoPins = () => {
    if (!pinHistory.length) return;
    setPinnedDays(pinHistory[pinHistory.length - 1]);
    setPinHistory(pinHistory.slice(0, -1));
  };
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
    freeDays: null, // older saved plans only: 'after' kept spare days together at the end
    outside: [], // plans outside Disney: { id, days, when: 'auto'|'start'|'middle'|'end'|'date', date }
  });

  const totalSteps = 10;

  // ---- Analytics: landing view + completion ----
  const planFiredRef = useRef(false);
  // Each step opens at the top of the page, so a button lower down never drops you mid-question.
  const stepSeenRef = useRef(false);
  useEffect(() => {
    if (!stepSeenRef.current) { stepSeenRef.current = true; return; }
    window.scrollTo(0, 0);
  }, [step]);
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
    setPlanBase(decoded.base);
    planFiredRef.current = true; // a reopened link isn't a fresh build — don't double-count it
    setStep(totalSteps + 1);
    let own = false;
    try { own = sessionStorage.getItem('wished_plan') === token; } catch {}
    if (!own) track('plan_opened_from_link'); // a refresh of your own plan isn't a shared link
  }, []);
  // Keep the address bar on the plan as it stands, switches included, so a refresh or a copied
  // address always reopens exactly what's on screen.
  useEffect(() => {
    if (step !== totalSteps + 1 || revealing || typeof window === 'undefined') return;
    try {
      const token = encodePlan(answers, pinnedDays, generateStubDays(answers, pinnedDays, planBase)._base);
      try { sessionStorage.setItem('wished_plan', token); } catch {}
      window.history.replaceState(null, '', `/?plan=${token}`);
    } catch {}
  }, [step, revealing, answers, pinnedDays, planBase]);
  useEffect(() => {
    if (step !== totalSteps + 1 || planFiredRef.current) return;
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
      // Full days only: not the day you fly home, and not a late landing day (that gets an
      // optional park evening on top).
      const parkDays = Math.max(2, Math.min(21, fullTripDays(answers) || span - 1));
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
  const reset = () => { track('plan_reset'); planFiredRef.current = false; setStep(0); setPinnedDays({}); setPinHistory([]); setPlanBase(null); setEditingDay(null);
    try { window.history.replaceState(null, '', '/'); } catch {}
    setAnswers({
    dates: { start: '', end: '' },
    party: { adults: 2, teens: 0, kids: 0, under3: 0 },
    days: null, customDays: 8, experience: null, intensity: null, rhythm: null,
    property: null, resort: '', offPropertyTransport: null,
    lightning: null, dining: null,
    hopper: null, evenings: null,
    arrival: null, restDays: null, restDayType: null,
    waterParkInterest: null, waterParkCount: null, waterParkOpen: null, freeDays: null, outside: [],
  }); };

  const canAdvance = () => {
    switch(step) {
      case 0: return true;
      case 1: return answers.dates.start && answers.dates.end && answers.arrival !== null;
      case 2: return (answers.party.adults + answers.party.teens + answers.party.kids + answers.party.under3) > 0;
      case 3: return answers.days !== null && outsideCheck(answers).ok;
      case 4: return answers.intensity !== null;
      case 5: return answers.rhythm !== null;
      case 6: return answers.property !== null && (
        (answers.property === 'on' && answers.resort) ||
        (answers.property === 'off' && answers.offPropertyTransport !== null)
      );
      case 7: return answers.lightning !== null;
      case 8: return answers.hopper !== null && answers.evenings !== null;
      case 9: {
        if (answers.restDays === null) return false;
        if (answers.restDays === 'none') return true;
        return answers.restDayType !== null;
      }
      case 10: {
        const numDays = typeof answers.days === 'number' ? answers.days : 4;
        // Water park step only shown for 5+ day trips — auto-pass if shorter
        if (numDays < 5) return true;
        if (answers.waterParkInterest === null) return false;
        if (answers.waterParkInterest === 'no') return true;
        return answers.waterParkCount !== null;
      }
      default: return false;
    }
  };

  return (
    <div id="wished-root" className={`min-h-screen w-full ${step === 0 ? 'px-2.5 py-2.5 md:px-6 md:py-6' : ''}`} style={{
      background: step === 0 ? '#f4f0e8' : 'radial-gradient(760px 460px at 92% 0%, rgba(241,231,243,0.95) 0%, rgba(241,231,243,0) 72%), linear-gradient(180deg, #faf7ef 0px, #f4f0e8 900px, #f4f0e8 100%)',
      fontFamily: 'var(--font-wished)',
    }}>
      <div className={step === 0
        ? 'max-w-[1160px] mx-auto rounded-2xl md:rounded-3xl px-4 pt-5 pb-6 sm:px-6 md:px-11 md:pt-7 md:pb-11'
        : 'max-w-3xl mx-auto px-6 py-12 md:py-20'}
        style={step === 0 ? { border: '1px solid #e7ddce', background: 'radial-gradient(ellipse at 84% 9%, #f1e7f3 0%, transparent 42%), radial-gradient(ellipse at 4% 40%, #fff3d5 0%, transparent 35%), #faf7ef' } : undefined}>
        <header className={`${step === 0 ? 'mb-6 md:mb-7' : 'mb-6 md:mb-16'} no-print`}>
          <div className={`flex items-center justify-between flex-wrap gap-2 ${step === 0 ? 'pb-3 md:pb-4' : 'mb-2'}`}>
            <a href="/" style={{ textDecoration: 'none' }} aria-label="Wished homepage"><WishLockup height={27} /></a>
            {step > 0 && step <= totalSteps ? (
              <div className="text-[13px] font-bold text-stone-500">
                {step} / {totalSteps}
              </div>
            ) : step === 0 ? (
              <nav aria-label="Main navigation" className="flex items-center gap-3 min-[360px]:gap-4 sm:gap-7">
                {[['/guides', 'Guides'], ['/about', 'About'], ['/contact', 'Contact']].map(([href, label]) => (
                  <a key={href} href={href} className="min-h-[44px] flex items-center text-[12px] min-[360px]:text-[13px] sm:text-[14px] font-bold hover:underline underline-offset-4" style={{ color: '#51475e', textDecoration: 'none' }}>{label}</a>
                ))}
              </nav>
            ) : (
              <nav aria-label="Main navigation" className="flex items-center gap-3 min-[360px]:gap-4 sm:gap-7">
                {[['/guides', 'Guides'], ['/about', 'About'], ['/contact', 'Contact']].map(([href, label]) => (
                  <a key={href} href={href} className="min-h-[44px] flex items-center text-[12px] min-[360px]:text-[13px] sm:text-[14px] font-bold hover:underline underline-offset-4" style={{ color: '#51475e', textDecoration: 'none' }}>{label}</a>
                ))}
              </nav>
            )}
          </div>
          <div className="h-px w-full" style={{ background: '#e1d8c8' }}></div>
        </header>

        {step > 0 && step <= totalSteps && (
          <div className="mb-12">
            <div className="text-xs tracking-[0.3em] uppercase mb-4 text-center" style={{ fontFamily: 'var(--font-wished)', color: '#90652d' }}>
              Building your plan
            </div>
            <div className="flex items-center justify-between px-0.5">
              {Array.from({ length: totalSteps }).map((_, i) => (
                <WishStar
                  key={i}
                  size={14}
                  color={i < step ? '#90652d' : '#d8d1c2'}
                  className="transition-all duration-500"
                  style={{ transform: i === step - 1 ? 'scale(1.25)' : 'scale(1)' }}
                />
              ))}
            </div>
            {step === 1 && (
              <p className="text-base text-stone-500 text-center mt-5 italic" style={{ fontFamily: 'var(--font-wished)' }}>
                A few quick questions, so the plan is genuinely yours. There are no wrong answers.
              </p>
            )}
          </div>
        )}

        <div className="min-h-[400px]">
          {step === 0 && <Intro onStart={next} onStartWith={(pre) => { setAnswers(prev => ({ ...prev, party: { ...prev.party, ...pre.party }, intensity: pre.intensity })); next(); }} />}
          {step === 1 && <DatesStep dates={answers.dates} arrival={answers.arrival} onRange={setDateRange} onArrival={v => update('arrival', v)} />}
          {step === 2 && <PartyStep party={answers.party} onChange={(k,v) => updateNested('party', k, v)} />}
          {step === 3 && <DaysStep answers={answers} value={answers.days} max={tripSpan(answers)} onChange={v => update('days', v)} onOutside={v => update('outside', v)} />}
          {step === 4 && <IntensityStep value={answers.intensity} onChange={v => update('intensity', v)} />}
          {step === 5 && <RhythmStep value={answers.rhythm} onChange={v => update('rhythm', v)} />}
          {step === 6 && <PropertyStep property={answers.property} resort={answers.resort} transport={answers.offPropertyTransport} onProperty={v => update('property', v)} onResort={v => update('resort', v)} onTransport={v => update('offPropertyTransport', v)} />}
          {step === 7 && <LightningStep value={answers.lightning} onChange={v => update('lightning', v)} />}
          {step === 8 && <ExtrasStep hopper={answers.hopper} evenings={answers.evenings} onHopper={v => update('hopper', v)} onEvenings={v => update('evenings', v)} />}
          {step === 9 && <RestDaysStep restDays={answers.restDays} restDayType={answers.restDayType} onRestDays={v => update('restDays', v)} onRestDayType={v => update('restDayType', v)} />}
          {step === 10 && <WaterParkStep
            numDays={typeof answers.days === 'number' ? answers.days : 4}
            interest={answers.waterParkInterest}
            count={answers.waterParkCount}
            onInterest={v => update('waterParkInterest', v)}
            onCount={v => update('waterParkCount', v)}
            onAutoSkip={() => {
              // For short trips, auto-set to 'no' and advance
              if (answers.waterParkInterest === null) update('waterParkInterest', 'no');
            }}
          />}
          {step === totalSteps + 1 && revealing && <RevealPause />}
          {step === totalSteps + 1 && !revealing && <Output answers={answers} onReset={reset} pinnedDays={pinnedDays} onPins={changePins} onUndo={undoPins} canUndo={pinHistory.length > 0} base={planBase} editingDay={editingDay} setEditingDay={setEditingDay} />}
        </div>

        {step > 0 && step <= totalSteps && (
          <div className="mt-16 flex items-center justify-between">
            <button
              onClick={back}
              className="flex items-center gap-1.5 min-h-[44px] text-[14px] font-bold text-stone-600 hover:text-stone-900 transition-colors"
            >
              <ChevronLeft size={16} /> Back
            </button>
            <button
              onClick={next}
              disabled={!canAdvance()}
              className="flex items-center gap-2 min-h-[48px] px-6 rounded-xl text-[15px] font-extrabold transition-all"
              style={{
                background: canAdvance() ? '#302845' : '#cfc6d3',
                color: canAdvance() ? '#fff8e8' : '#fbf7ee',
                boxShadow: canAdvance() ? '0 4px 0 #c99e6a, 0 8px 14px rgba(52,38,64,0.12)' : 'none',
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
// August, landing in the evening, hire car. One question, three families. The day shown is the
// planner's real Day 2 for that family, so it changes the way a real plan would. Labelled as an
// example: a family's own dates, hotel and pace shape their plan.
const TRY_BASE = {
  dates: { start: '2027-08-01', end: '2027-08-15' }, days: 14, customDays: 8, experience: null,
  rhythm: 'rope', property: 'off', resort: '', offPropertyTransport: 'rental', lightning: 'smart',
  dining: 'mix', hopper: 'yes', evenings: 'flex', arrival: 'evening', restDays: 'middle',
  restDayType: 'full', waterParkInterest: 'yes', waterParkCount: 1, waterParkOpen: 'unsure', freeDays: null,
};
// party and intensity carry into the real planner if the family taps one and then builds a plan
const TRY_FAMILIES = {
  little: { label: 'Little ones', status: 'A little slower, a lot more magical', party: { adults: 2, teens: 0, kids: 1, under3: 1 }, intensity: 'family', rhythm: 'split', who: '2 adults, a toddler and a young child' },
  teens: { label: 'Teenagers', status: 'Big thrills, bigger memories', party: { adults: 2, teens: 2, kids: 0, under3: 0 }, intensity: 'all', rhythm: 'rope', who: '2 adults and 2 teenagers' },
  mixed: { label: 'Mixed ages', status: 'A bit of magic for everyone', party: { adults: 2, teens: 1, kids: 0, under3: 1 }, intensity: 'split', rhythm: 'rope', who: '2 adults, a teenager and a toddler' },
};
const TRY_ORDER = ['little', 'teens', 'mixed'];
const TRY_ICONS = { little: Heart, teens: Zap, mixed: Users };
const TRY_ROTATE_MS = 5000;
const SHORT_RIDE = {
  'Seven Dwarfs Mine Train': 'Seven Dwarfs', "Tiana's Bayou Adventure": "Tiana's", 'TRON Lightcycle / Run': 'TRON',
  'Big Thunder Mountain': 'Big Thunder', 'Big Thunder Mountain Railroad': 'Big Thunder',
};
const shortRide = (n) => SHORT_RIDE[n] || n;
const andList = (xs) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] || '');

// Every line comes from the planner's own decisions for that day (day.plan), so the example
// can't say anything a real plan for these answers wouldn't.
function buildTryView(fam) {
  const f = TRY_FAMILIES[fam];
  const a = { ...TRY_BASE, party: f.party, intensity: f.intensity, rhythm: f.rhythm };
  const days = generateStubDays(a, {});
  const i = Math.max(0, days.findIndex(d => d.park === 'Magic Kingdom'));
  const day = days[i];
  const plan = day.plan;
  const rope = plan.rope ? [...plan.rope.early, ...plan.rope.open].slice(0, 2) : [];
  const ll = plan.ll ? getLLTargets('Magic Kingdom', f.intensity).filter(t => !rope.includes(t)).slice(0, 2) : [];
  const heights = hasChildren(a) ? rope.map(rideHeightCm).filter(Boolean) : [];
  const switchLine = riderSwitchLine(rope, plan);
  const limited = rope.filter(n => rideHeightCm(n));
  const brk = plan.midday === 'hotel' || plan.midday === 'resort';
  const where = plan.midday === 'resort' ? 'the resort' : 'the hotel';
  let why;
  if (brk) why = `Back to ${where} after lunch, so little legs still have the evening.`;
  else if (switchLine && limited.length) why = `Rider Switch on ${andList(limited.map(shortRide))}: one of you rides, then you swap without queuing again.`;
  else why = `${andList(rope.map(shortRide))} first, before the queues build.`;
  const eve = plan.evening;
  return {
    fam,
    dayNo: i + 1,
    date: day && day.date ? day.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '',
    who: f.who,
    morning: { main: `Rope drop ${rope.map(shortRide).join(', then ')}`, sub: heights.length ? `Min height ${heights.map(h => `${h}cm`).join(' · ')}` : 'No height limits to plan around' },
    afternoon: brk
      ? { main: `Back to ${where} from 1pm`, sub: 'Lunch, the pool and a proper rest' }
      : ll.length
        ? { main: `Multi Pass: ${andList(ll.map(shortRide))}`, sub: 'Booking lunch? 11am beats the rush' }
        : { main: andList(openRides(['Haunted Mansion', 'Pirates of the Caribbean', 'the People Mover'], day.date).map(shortRide)), sub: 'Booking lunch? 11am beats the rush' },
    evening: eve && eve !== 'Magic Kingdom'
      ? { main: `${eve} from 5pm`, sub: eve === 'EPCOT' ? "Frozen Ever After or Remy's, then the nighttime show" : 'Rides as the queues drop, then the nighttime show' }
      : { main: 'Happily Ever After fireworks', sub: 'Claim a spot on the hub grass 60 to 90 minutes early' },
    why,
    glance: days.slice(0, 4).map((d, k) => ({ n: k + 1, park: k === 0 ? `Arrive · ${dayLabel(d.park)}` : dayLabel(d.park), here: k === i })),
    more: Math.max(0, days.length + 1 - 4),
  };
}

// Homepage colours (the v2 design): warm ivory, gold, deep plum, a little lavender.
const HP = { ink: '#29233d', plum: '#302845', plumBtn: '#342b4b', body: '#635d70', gold: '#90652d', goldText: '#88632a', star: '#b88937', line: '#e3dccd' };

const HOME_CSS = `
.hp-head { position: absolute; left: 0; top: 0; opacity: 0; pointer-events: none; offset-anchor: center; offset-rotate: 0deg; offset-distance: 0%;
  animation-name: hpHead; animation-timing-function: linear; animation-fill-mode: both; filter: drop-shadow(0 0 4px rgba(244,205,120,0.95)) drop-shadow(0 0 9px rgba(226,178,84,0.55)); }
.hp-head svg, .hp-glint svg, .hp-pop svg { display: block; }
@keyframes hpHead {
  0% { offset-distance: 0%; opacity: 0; transform: scale(0.5) rotate(0deg); }
  10% { opacity: 1; transform: scale(1) rotate(25deg); }
  86% { opacity: 1; }
  100% { offset-distance: 100%; opacity: 0; transform: scale(0.8) rotate(150deg); }
}
@supports not (offset-path: path('M 0 0 L 1 1')) { .hp-head { display: none; } }
.hp-streak { animation-name: hpStreak; animation-timing-function: linear; animation-fill-mode: both; }
@keyframes hpStreak { from { stroke-dashoffset: var(--from); } to { stroke-dashoffset: -103; } }
.hp-glint, .hp-pop { position: absolute; opacity: 0; transform: translate(-50%,-50%) scale(0); pointer-events: none; }
.hp-glint { animation: hpGlint 1s ease-out both; }
@keyframes hpGlint {
  0% { opacity: 0; transform: translate(-50%,-50%) scale(0.3) rotate(0deg); }
  14% { opacity: 1; transform: translate(-50%,-50%) scale(1.1) rotate(20deg); }
  100% { opacity: 0; transform: translate(-50%, calc(-50% + 10px)) scale(0.4) rotate(70deg); }
}
.hp-pop { animation: hpPop 1.05s ease-out both; filter: drop-shadow(0 0 5px rgba(240,196,104,0.8)); }
@keyframes hpPop {
  0% { opacity: 0; transform: translate(-50%,-50%) scale(0.2) rotate(0deg); }
  25% { opacity: 1; transform: translate(-50%,-50%) scale(1.25) rotate(25deg); }
  100% { opacity: 0; transform: translate(-50%,-50%) scale(0.6) rotate(60deg); }
}
@keyframes hpLand { 0% { transform: scale(1) rotate(0deg); } 40% { transform: scale(1.35) rotate(18deg); } 100% { transform: scale(1) rotate(0deg); } }
.hp-land { animation: hpLand 0.7s ease-out both; }
@keyframes hpDust { 0% { opacity: 0; transform: translate(0,2px) scale(0.6); } 30% { opacity: 1; transform: translate(2px,-5px) scale(1.3); } 100% { opacity: 0.55; transform: translate(0,0) scale(1); } }
.hp-dust { animation: hpDust 1.1s ease-out both; }
@keyframes hpGlimmer { 0% { opacity: 0; } 24% { opacity: 0.9; } 100% { opacity: 0; } }
.hp-glimmer { animation: hpGlimmer 1.15s ease-out both; }
@keyframes hpIn { from { opacity: 0.55; transform: translateY(3px); } to { opacity: 1; transform: none; } }
.hp-in { animation: hpIn 0.35s cubic-bezier(.2,.75,.3,1) both; }
@media (prefers-reduced-motion: reduce) {
  .hp-head, .hp-streak-svg, .hp-glint, .hp-pop, .hp-dust { display: none !important; }
  .hp-land, .hp-glimmer, .hp-in { animation: none !important; }
}
`;

// A wand stroke: a bright star travels along a curve drawing a short gold streak, and glitter
// drifts down behind it, so the eye follows one movement rather than scattered stars.
// Coordinates are px inside the positioned parent.
function WandStroke({ p0, p1, p2, duration = 700, delay = 0, step = 20, head = 16, glitter = [5, 9], endStar = 0 }) {
  const at = (t) => { const u = 1 - t; return { x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y }; };
  const N = 64, samples = [];
  let len = 0, prev = p0;
  for (let i = 0; i <= N; i++) {
    const pt = at(i / N);
    if (i) len += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    samples.push({ ...pt, s: len });
    prev = pt;
  }
  // Glitter at even spacing along the curve, timed to the moment the star passes it.
  const count = Math.max(5, Math.round(len / step));
  const glints = [];
  for (let k = 1, j = 0; k < count; k++) {
    const target = (len * k) / count;
    while (j < N - 1 && samples[j + 1].s < target) j++;
    const a = samples[j], b = samples[j + 1];
    const f = (target - a.s) / ((b.s - a.s) || 1);
    const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1, nudge = k % 2 ? 2.5 : -2.5;
    glints.push({ x: a.x + dx * f - (dy / m) * nudge, y: a.y + dy * f + (dx / m) * nudge, delay: delay + (duration * k) / count, size: glitter[0] + ((k % 3) / 2) * (glitter[1] - glitter[0]) });
  }
  const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} Q ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  const golds = ['#d9b552', '#c49a3e', '#e6c46c'];
  return (
    <>
      <svg className="hp-streak-svg absolute" width="1" height="1" style={{ left: 0, top: 0, overflow: 'visible' }} aria-hidden="true">
        {[[34, 7, 0.2, '#d9a940'], [20, 2.8, 0.6, '#b98a32'], [9, 1.8, 1, '#e6bd5c']].map(([L, w, o, c], i) => (
          <path key={i} d={d} pathLength="100" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" opacity={o} className="hp-streak"
            style={{ strokeDasharray: `${L} 300`, strokeDashoffset: L + 3, '--from': L + 3, animationDuration: `${Math.round((duration * (103 + L)) / 100)}ms`, animationDelay: `${delay}ms` }} />
        ))}
      </svg>
      {glints.map((g, i) => (
        <span key={i} className="hp-glint" style={{ left: g.x, top: g.y, animationDelay: `${Math.round(g.delay)}ms` }}>
          <WishStar size={Math.round(g.size)} color={golds[i % 3]} />
        </span>
      ))}
      <span className="hp-head" style={{ offsetPath: `path('${d}')`, animationDuration: `${duration}ms`, animationDelay: `${delay}ms` }}>
        <WishStar size={head} color="#d9ab45" />
      </span>
      {endStar > 0 && (
        <span className="hp-pop" style={{ left: p2.x, top: p2.y, animationDelay: `${delay + duration - 60}ms` }}>
          <WishStar size={endStar} color="#c4983c" />
        </span>
      )}
    </>
  );
}

const MAGIC_DELAY = 600, MAGIC_MS = 640;

// "magic." in the headline, with a wand stroke that arcs over the word and lands on the star
// cluster. It draws once on load and again each time the example card changes family.
function MagicWord({ wave }) {
  const ref = useRef(null);
  const [geo, setGeo] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight, em = parseFloat(getComputedStyle(el).fontSize) || 60;
    // End on the big star of the cluster (its box sits at right -0.62em, top -0.42em).
    const end = { x: w + 0.62 * em - 0.9 * em + 0.22 * em + 15, y: -0.42 * em + 0.1 * em + 15 };
    setGeo({ key: wave, p0: { x: w * 0.02, y: h * 0.9 }, p1: { x: w * 0.5, y: -h * 0.85 }, p2: end });
  }, [wave]);
  const landAt = MAGIC_DELAY + MAGIC_MS - 40;
  return (
    <em ref={ref} className="relative inline-block not-italic" style={{ fontStyle: 'italic', fontWeight: 500, color: HP.gold, whiteSpace: 'nowrap' }}>
      magic.
      <span aria-hidden="true" className="absolute pointer-events-none" style={{ inset: 0, overflow: 'visible' }}>
        {geo && (
          <span key={`w-${geo.key}`} className="absolute" style={{ left: 0, top: 0, width: '100%', height: '100%' }}>
            <WandStroke p0={geo.p0} p1={geo.p1} p2={geo.p2} duration={MAGIC_MS} delay={MAGIC_DELAY} step={16} head={19} glitter={[4, 9]} />
          </span>
        )}
        <span className="absolute" style={{ right: '-0.62em', top: '-0.42em', width: '0.9em', height: '0.9em' }}>
          <span key={`l-${wave}`} className="absolute hp-land" style={{ left: '0.22em', top: '0.1em', animationDelay: `${landAt}ms`, filter: 'drop-shadow(0 0 5px rgba(228,186,105,0.65))' }}>
            <WishStar size={30} color={HP.star} />
          </span>
          <span key={`s-${wave}`} className="absolute hp-land" style={{ left: '0', top: '0', animationDelay: `${landAt + 100}ms` }}>
            <WishStar size={14} color="#c99d4d" />
          </span>
          <span key={`t-${wave}`} className="absolute hp-land" style={{ left: '0.62em', top: '0.6em', animationDelay: `${landAt + 180}ms` }}>
            <WishStar size={12} color={HP.star} />
          </span>
          {[[0.12, 0.62, 3], [0.08, 0.4, 3], [0.82, 0.28, 4], [0.95, 0.5, 3]].map(([l, t, d], i) => (
            <i key={`d-${wave}-${i}`} className="absolute hp-dust rounded-full" style={{ left: `${l}em`, top: `${t}em`, width: d, height: d, background: '#c39140', boxShadow: '0 0 6px #e1b95e', animationDelay: `${landAt + 50 + i * 80}ms` }} />
          ))}
        </span>
      </span>
    </em>
  );
}

// Card stroke: from the family just chosen, across the plan, to the "Why Wished chose this" box.
function trailGeometry(card, from, to) {
  const c = card.getBoundingClientRect(), b = from.getBoundingClientRect(), e = to.getBoundingClientRect();
  const p0 = { x: b.left + b.width / 2 - c.left, y: b.bottom - c.top - 4 };
  const p2 = { x: e.left + 15 - c.left, y: e.top + 15 - c.top };
  const p1 = { x: p0.x < c.width * 0.5 ? c.width * 0.95 : c.width * 0.05, y: (p0.y + p2.y) / 2 };
  return { p0, p1, p2 };
}

function TryPlanCard({ onAuto, onPick, onBuild }) {
  const [fam, setFam] = useState(TRY_ORDER[0]);
  const [changeKey, setChangeKey] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [trail, setTrail] = useState(null);
  const view = React.useMemo(() => buildTryView(fam), [fam]);
  const ghosts = React.useMemo(() => TRY_ORDER.map(buildTryView), []);
  const st = useRef({ playing: true, visible: false, reduced: false, fam: TRY_ORDER[0], timer: null });
  const cardRef = useRef(null);
  const btnRefs = useRef({});
  const reasonRef = useRef(null);

  // Live text sits on top of invisible copies of all three families' text, so each line keeps
  // the height of its longest version and the page never jumps as the example changes.
  const stack = (render) => (
    <div className="grid min-w-0">
      {ghosts.map((g, n) => <div key={n} aria-hidden="true" style={{ gridArea: '1 / 1', visibility: 'hidden' }}>{render(g)}</div>)}
      <div style={{ gridArea: '1 / 1' }}>{render(view)}</div>
    </div>
  );

  const show = (next, animate) => {
    st.current.fam = next;
    setFam(next);
    if (animate && !st.current.reduced) setChangeKey(k => k + 1);
  };

  // One timer at a time. Runs only while playing, on screen and with the tab visible.
  const schedule = () => {
    const s = st.current;
    if (s.timer) { clearTimeout(s.timer); s.timer = null; }
    if (!s.playing || !s.visible || (typeof document !== 'undefined' && document.hidden)) return;
    s.timer = setTimeout(() => {
      s.timer = null;
      const next = TRY_ORDER[(TRY_ORDER.indexOf(s.fam) + 1) % TRY_ORDER.length];
      show(next, true);
      onAuto(next);
      schedule();
    }, TRY_ROTATE_MS);
  };
  const setPlay = (v) => { st.current.playing = v; setPlaying(v); schedule(); };

  useEffect(() => {
    let reduced = false;
    try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { reduced = false; }
    st.current.reduced = reduced;
    if (reduced) { st.current.playing = false; setPlaying(false); }
    let io = null;
    if (typeof IntersectionObserver !== 'undefined' && cardRef.current) {
      io = new IntersectionObserver((es) => { st.current.visible = es.some(e => e.isIntersecting); schedule(); }, { threshold: 0.4 });
      io.observe(cardRef.current);
    } else { st.current.visible = true; schedule(); }
    const onVis = () => schedule();
    document.addEventListener('visibilitychange', onVis);
    return () => { if (st.current.timer) clearTimeout(st.current.timer); if (io) io.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  React.useLayoutEffect(() => {
    if (!changeKey || !cardRef.current || !btnRefs.current[fam] || !reasonRef.current) return;
    setTrail({ key: changeKey, ...trailGeometry(cardRef.current, btnRefs.current[fam], reasonRef.current) });
  }, [changeKey]);

  const pick = (k) => { const changed = k !== st.current.fam; setPlay(false); show(k, changed); onPick(k); };
  const anim = changeKey > 0 ? 'hp-in' : '';
  const SLOT = {
    morning: { name: 'Morning', Icon: Sunrise, bg: '#f8edd6', fg: '#9b7132' },
    afternoon: { name: 'Afternoon', Icon: Sun, bg: '#f1e9f5', fg: '#755a91' },
    evening: { name: 'Evening', Icon: Moon, bg: '#eae8f5', fg: '#625a99' },
  };

  return (
    <section ref={cardRef} aria-label="Example of a Wished holiday plan" className="relative overflow-hidden rounded-[18px]"
      style={{ background: '#fffefa', border: '1px solid #e4dcd0', boxShadow: '0 12px 30px rgba(65,50,75,0.10), 0 1px 2px rgba(96,78,64,0.12)' }}>
      {trail && (
        <span key={trail.key} aria-hidden="true" className="absolute pointer-events-none" style={{ inset: 0, zIndex: 5 }}>
          <WandStroke p0={trail.p0} p1={trail.p1} p2={trail.p2} duration={720} step={22} head={22} glitter={[5, 10]} endStar={22} />
        </span>
      )}
      <div className="px-4 pt-4 pb-3 md:px-[18px] md:pt-[19px]" style={{ background: '#fdfbf6', borderBottom: '1px solid #e8e0d4' }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[21px] md:text-[25px] font-semibold leading-tight tracking-[-0.02em]" style={{ fontFamily: 'var(--font-display)', color: HP.ink }}>Watch your plan take shape</h2>
          <span className="text-[10px] md:text-[11px] font-extrabold tracking-[0.08em] uppercase whitespace-nowrap" style={{ color: '#725b87' }}>Example plan</span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-2.5 mb-2">
          <p className="text-[13px] font-bold" style={{ color: '#615c70' }}>Who are you taking to Disney World?</p>
          {!st.current.reduced && (
            <button type="button" onClick={() => setPlay(!playing)} aria-label={playing ? 'Pause the example' : 'Play the example'}
              className="flex items-center gap-1 rounded-lg px-2 min-h-[32px] text-[11px] font-bold shrink-0" style={{ color: '#8a7f96' }}>
              {playing ? <Pause size={12} strokeWidth={2.5} aria-hidden="true" /> : <Play size={12} strokeWidth={2.5} aria-hidden="true" />}
              {playing ? 'Pause' : 'Play'}
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Example family">
          {TRY_ORDER.map(k => {
            const Icon = TRY_ICONS[k];
            const on = fam === k;
            return (
              <button key={k} ref={el => { btnRefs.current[k] = el; }} type="button" onClick={() => pick(k)} aria-pressed={on}
                className="flex items-center justify-center gap-1.5 min-h-[46px] px-1 rounded-[9px] text-[12px] sm:text-[13px] font-extrabold leading-tight text-center"
                style={{ background: on ? HP.plumBtn : '#fffefa', border: `1px solid ${on ? HP.plumBtn : '#dcd5e1'}`, color: on ? '#fff9ef' : '#5b536d', boxShadow: on ? '0 2px 8px rgba(52,43,75,0.13)' : 'none', transition: 'background 0.25s, color 0.25s, border-color 0.25s' }}>
                <Icon size={15} strokeWidth={2.2} aria-hidden="true" className="hidden min-[420px]:block shrink-0" />{TRY_FAMILIES[k].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative px-4 pt-3.5 pb-4 md:px-[18px] md:pt-4 md:pb-[18px]" aria-live={playing ? 'off' : 'polite'}>
        <span key={`g-${changeKey}`} aria-hidden="true" className={`absolute pointer-events-none ${changeKey ? 'hp-glimmer' : ''}`}
          style={{ inset: 0, opacity: 0, borderRadius: '0 0 17px 17px', boxShadow: 'inset 0 0 0 2px #d5ae69, inset 0 0 26px rgba(229,189,104,0.25)' }} />
        <div className="flex items-center gap-1.5 text-[12px] font-extrabold" style={{ color: '#82622e' }}>
          <span key={`s-${changeKey}`} className={changeKey ? 'hp-land' : ''} style={{ display: 'inline-flex' }} aria-hidden="true"><WishStar size={15} color={HP.star} /></span>
          {stack(v => <span>{TRY_FAMILIES[v.fam].status}</span>)}
        </div>
        <div className="flex items-start justify-between gap-2.5 mt-1.5 mb-2">
          <div className="min-w-0">
            <h3 className="text-[24px] md:text-[28px] font-semibold leading-tight tracking-[-0.03em]" style={{ fontFamily: 'var(--font-display)', color: '#2e2644' }}>Magic Kingdom</h3>
            <div className="text-[12.5px] md:text-[13px] font-semibold mt-0.5" style={{ color: '#716a7e' }}>{stack(v => v.who)}</div>
          </div>
          <div className="shrink-0 text-right">
            <span className="inline-block text-[10px] font-extrabold uppercase tracking-[0.06em] rounded-md px-2 py-1" style={{ color: '#897f8c', border: '1px solid #e4dbe8' }}>Day {view.dayNo}</span>
            <div className="text-[11px] font-semibold mt-1" style={{ color: '#9a8fa0' }}>{view.date}</div>
          </div>
        </div>
        {['morning', 'afternoon', 'evening'].map((k, i) => {
          const { name, Icon, bg, fg } = SLOT[k];
          return (
            <div key={`${k}-${changeKey}`} className={`grid grid-cols-[34px_minmax(0,1fr)] gap-2.5 py-2 ${anim}`}
              style={{ borderTop: '1px solid #eee9e2', borderBottom: k === 'evening' ? '1px solid #eee9e2' : 'none', animationDelay: `${i * 65}ms` }}>
              <span className="w-8 h-8 rounded-[10px] flex items-center justify-center" style={{ background: bg, color: fg }} aria-hidden="true"><Icon size={17} strokeWidth={2} /></span>
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] mb-0.5" style={{ color: '#807687' }}>{name}</div>
                {stack(v => (
                  <>
                    <div className="text-[15px] font-extrabold leading-snug" style={{ color: '#302843' }}>{v[k].main}</div>
                    <div className="text-[13px] leading-snug mt-0.5" style={{ color: '#6f657a' }}>{v[k].sub}</div>
                  </>
                ))}
              </div>
            </div>
          );
        })}
        <div key={`r-${changeKey}`} ref={reasonRef} className={`grid grid-cols-[16px_minmax(0,1fr)] gap-2 mt-2.5 px-3 py-2 rounded-[10px] text-[13px] leading-normal ${anim}`}
          style={{ background: '#f7f0df', border: '1px solid #eee0c6', color: '#5d4c31', animationDelay: '150ms' }}>
          <span className="pt-0.5" aria-hidden="true"><WishStar size={14} color="#a7792d" /></span>
          {stack(v => <div><strong className="font-extrabold" style={{ color: '#735421' }}>Why Wished chose this:</strong> {v.why}</div>)}
        </div>
        <div className="flex items-center justify-between mt-3 mb-1.5 text-[13px] font-extrabold" style={{ color: '#5c526d' }}>
          Your holiday at a glance <small className="text-[11px] font-semibold" style={{ color: '#82798a' }}>Two-week example</small>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {view.glance.map(g => (
            <div key={g.n} className="rounded-[7px] min-h-[50px] px-0.5 py-1 flex flex-col items-center justify-center text-center text-[11px] sm:text-[12px] font-bold leading-tight"
              style={{ background: g.here ? '#382d4e' : '#f6f2f8', border: `1px solid ${g.here ? '#382d4e' : '#e9e2ee'}`, color: g.here ? '#fff8ee' : '#655a72' }}>
              <b className="block text-[10px] font-extrabold mb-1" style={{ color: g.here ? '#e6c99b' : '#897c94' }}>DAY {g.n}</b>
              {g.park}
            </div>
          ))}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-[11px] leading-snug" style={{ color: '#827787' }}>Example trip: two weeks in August, landing late afternoon. Your own dates, hotel and pace shape your plan.</p>
          <button type="button" onClick={onBuild} className="text-[12px] font-extrabold min-h-[36px]" style={{ color: '#7b5a28' }}>Build yours →</button>
        </div>
      </div>
    </section>
  );
}

function Intro({ onStart, onStartWith = null }) {
  const [tryFam, setTryFam] = useState(TRY_ORDER[0]);
  const [touched, setTouched] = useState(false);
  const [wave, setWave] = useState(0);
  const startWithPicks = () => {
    track('hero_try_build_clicked', { family: tryFam });
    const f = TRY_FAMILIES[tryFam];
    if (onStartWith) onStartWith({ party: f.party, intensity: f.intensity });
    else onStart();
  };
  const go = touched ? startWithPicks : onStart;
  const kicker = 'text-[11px] md:text-[12px] font-extrabold uppercase tracking-[0.12em]';
  const h2 = 'text-[28px] md:text-[40px] font-semibold leading-[1.12] tracking-[-0.02em]';
  const CTA = ({ light = false }) => (
    <button onClick={go} className="inline-flex items-center justify-center gap-2 min-h-[50px] px-6 rounded-xl text-[15px] font-extrabold transition-transform hover:-translate-y-0.5"
      style={light
        ? { background: '#f0d6a4', color: HP.plum, border: '1px solid #e0bd79', boxShadow: '0 4px 0 #bd9152' }
        : { background: HP.plum, color: '#fff8e8', border: `1px solid ${HP.plum}`, boxShadow: '0 5px 0 #c99e6a, 0 9px 16px rgba(52,38,64,0.12)' }}>
      Build my free plan <WishStar size={13} color={light ? HP.plum : '#f0d6a4'} />
    </button>
  );

  return (
    <div>
      <style dangerouslySetInnerHTML={{ __html: HOME_CSS }} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-12 lg:items-center">
        <div className="min-w-0">
          <div className={`${kicker} mb-4`} style={{ color: HP.goldText }}>Free planner for UK families</div>
          <h1 className="font-semibold text-[44px] leading-[1.02] tracking-[-0.04em] sm:text-[56px] lg:text-[64px] xl:text-[72px]" style={{ fontFamily: 'var(--font-display)', color: HP.ink }}>
            <span className="block text-[0.6em] font-medium leading-[1.07] tracking-[-0.02em] mb-2.5" style={{ color: '#53445d' }}>Walt Disney World.</span>
            More <MagicWord wave={wave} /><br />Less planning.
          </h1>
          <p className="mt-5 text-[15px] md:text-[17px] leading-[1.7] max-w-[430px]" style={{ color: HP.body }}>
            From little legs to big thrill seekers, Wished builds a day-by-day Walt Disney World plan around your family. Make memories, not spreadsheets.
          </p>
          <div className="mt-6"><CTA /></div>
          <p className="mt-3.5 text-[12px] font-semibold" style={{ color: '#746d7b' }}>Free to start. No account needed.</p>
        </div>
        <div className="min-w-0">
          <TryPlanCard
            onAuto={(v) => { setTryFam(v); setWave(w => w + 1); }}
            onPick={(v) => { setTryFam(v); setTouched(true); setWave(w => w + 1); track('hero_try_changed', { family: v }); }}
            onBuild={touched ? startWithPicks : () => { track('hero_card_build_clicked'); onStart(); }} />
        </div>
      </div>

      <section className="mt-16 pt-9" style={{ borderTop: '1px solid #e6ded2' }} aria-labelledby="hp-how">
        <div className="text-center max-w-[720px] mx-auto mb-6">
          <p className={`${kicker} mb-2`} style={{ color: HP.goldText }}>How it works</p>
          <h2 id="hp-how" className={h2} style={{ fontFamily: 'var(--font-display)', color: HP.ink }}>Three steps to a little more magic.</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 sm:gap-3.5">
          {[['1', 'Tell us about your trip.', "Your dates, who's coming, your resort and pace."], ['2', 'Get your Wished strategy.', 'We turn it into a smart, ordered plan, not a generic schedule.'], ['3', 'Save your day-by-day plan.', 'Yours to keep, tweak and follow.']].map(([n, t, d]) => (
            <article key={n} className="rounded-[14px] p-5" style={{ background: '#fffdfa', border: '1px solid #e7ddd0' }}>
              <span aria-hidden="true" className="flex items-center justify-center w-[42px] h-[42px] rounded-[14px] mb-3.5 text-[22px] font-semibold" style={{ fontFamily: 'var(--font-display)', background: '#f5ebd8', color: '#956727' }}>{n}</span>
              <h3 className="text-[20px] font-semibold leading-snug mb-2" style={{ fontFamily: 'var(--font-display)', color: HP.plum }}>{t}</h3>
              <p className="text-[15px] leading-relaxed" style={{ color: '#645c6d' }}>{d}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-16" aria-labelledby="hp-fit">
        <div className="text-center max-w-[720px] mx-auto mb-6">
          <p className={`${kicker} mb-2`} style={{ color: HP.goldText }}>Who this is for</p>
          <h2 id="hp-fit" className={h2} style={{ fontFamily: 'var(--font-display)', color: HP.ink }}>Is Wished right for your family?</h2>
        </div>
        <article className="max-w-[720px] mx-auto rounded-[15px] p-6" style={{ background: '#fffdfa', border: '1px solid #e7ddd0' }}>
          <p className="text-[15px] font-extrabold mb-3 flex items-center gap-2" style={{ color: HP.plum }}><span aria-hidden="true" style={{ color: '#aa7730' }}><Check size={18} strokeWidth={2.6} /></span> The right fit</p>
          <p className="text-[15px] leading-relaxed" style={{ color: '#645c6d' }}>First-timers, or families who have been once and want to do it properly next time. We make the calls that aren&rsquo;t obvious: which park on which day, when Lightning Lane earns its keep, what to book and what to skip.</p>
        </article>
      </section>

      <section className="mt-16 text-center rounded-[18px] px-5 pt-8 pb-7" aria-labelledby="hp-close"
        style={{ background: 'radial-gradient(ellipse at 75% 15%, #5a466b, transparent 55%), #302845', color: '#fff9ed' }}>
        <span aria-hidden="true" className="inline-block mb-2"><WishStar size={28} color="#e0bd79" /></span>
        <h2 id="hp-close" className={h2} style={{ fontFamily: 'var(--font-display)', color: '#fff9ed' }}>Wish it. We&rsquo;ll plan the rest.</h2>
        <div className="mt-5"><CTA light /></div>
        <p className="mt-3.5 text-[13px]" style={{ color: '#eee2e8' }}>Free to start. No account needed. Takes minutes.</p>
      </section>
    </div>
  );
}
function StepHeader({ icon: Icon, eyebrow, title, sub }) {
  return (
    <div className="mb-10">
      <div className="flex items-center gap-3 mb-4">
        <Icon size={18} strokeWidth={1.5} style={{ color: '#90652d' }} />
        <div className="text-xs tracking-[0.3em] uppercase" style={{ fontFamily: 'var(--font-wished)', color: '#90652d' }}>
          {eyebrow}
        </div>
      </div>
      <h2 className="text-3xl md:text-4xl text-stone-900 font-semibold tracking-tight mb-3 leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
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
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>
          What time do you arrive on Day 1?
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {arrivalOpts.map(o => (
            <button
              key={o.v}
              onClick={() => onArrival(o.v)}
              className="text-left p-3 transition-all border"
              style={{
                background: arrival === o.v ? '#29233d' : '#fffdf8',
                color: arrival === o.v ? '#fbf7ee' : '#29233d',
                borderColor: arrival === o.v ? '#29233d' : '#ddd4c6',
                fontFamily: 'var(--font-wished)',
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
        <div className="text-center text-sm tracking-[0.15em] uppercase text-stone-700 mb-4" style={{ fontFamily: 'var(--font-wished)' }}>
          {monthDate.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
        </div>
        <div className="grid grid-cols-7 gap-y-1 mb-2">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, idx) => (
            <div key={idx} className="text-center text-xs text-stone-400" style={{ fontFamily: 'var(--font-wished)' }}>{d}</div>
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
                    fontFamily: 'var(--font-wished)',
                    cursor: isPast ? 'default' : 'pointer',
                    background: isEdge ? '#90652d' : inRange ? '#e8ddc2' : 'transparent',
                    color: isPast ? '#ddd4c6' : isEdge ? '#fbf7ee' : '#29233d',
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
          <div className="text-xs tracking-[0.2em] uppercase text-stone-400 mb-1" style={{ fontFamily: 'var(--font-wished)' }}>Arrival</div>
          <div className="text-lg text-stone-900" style={{ fontFamily: 'var(--font-wished)' }}>
            {startDate ? startDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </div>
        </div>
        <div>
          <div className="text-xs tracking-[0.2em] uppercase text-stone-400 mb-1" style={{ fontFamily: 'var(--font-wished)' }}>Departure</div>
          <div className="text-lg text-stone-900" style={{ fontFamily: 'var(--font-wished)' }}>
            {endDate ? endDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
          </div>
        </div>
        <div>
          <div className="text-xs tracking-[0.2em] uppercase text-stone-400 mb-1" style={{ fontFamily: 'var(--font-wished)' }}>Nights</div>
          <div className="text-lg text-stone-900" style={{ fontFamily: 'var(--font-wished)' }}>
            {nights !== null ? nights : '—'}
          </div>
        </div>
      </div>

      {/* Calendar nav */}
      <div className="flex items-center justify-between mb-6">
        <button onClick={prevMonth} className="w-9 h-9 rounded-lg flex items-center justify-center border border-stone-300 text-stone-600 hover:bg-stone-900 hover:text-stone-50 transition-colors">
          <ChevronLeft size={16} />
        </button>
        <div className="text-xs tracking-[0.2em] uppercase text-stone-400" style={{ fontFamily: 'var(--font-wished)' }}>
          {!startDate ? 'Pick your arrival date' : !endDate ? 'Now pick your departure' : 'Tap a new arrival date to change'}
        </div>
        <button onClick={nextMonth} className="w-9 h-9 rounded-lg flex items-center justify-center border border-stone-300 text-stone-600 hover:bg-stone-900 hover:text-stone-50 transition-colors">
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
      <div className="text-sm tracking-wider uppercase text-stone-700 mb-1" style={{ fontFamily: 'var(--font-wished)' }}>{label}</div>
      <div className="text-xs text-stone-500 mb-4" style={{ fontFamily: 'var(--font-wished)' }}>{sub}</div>
      <div className="flex items-center justify-between">
        <button onClick={() => onChange(Math.max(0, value - 1))} className="w-8 h-8 rounded-lg flex items-center justify-center border border-stone-400 text-stone-700 hover:bg-stone-900 hover:text-stone-50 transition-colors">−</button>
        <div className="text-3xl text-stone-900" style={{ fontFamily: 'var(--font-wished)' }}>{value}</div>
        <button onClick={() => onChange(value + 1)} className="w-8 h-8 rounded-lg flex items-center justify-center border border-stone-400 text-stone-700 hover:bg-stone-900 hover:text-stone-50 transition-colors">+</button>
      </div>
    </div>
  );
}

// Whether the outside plans fit: Disney days plus outside days within the full days, and every
// set date inside the trip and clear of the others.
function outsideCheck(a) {
  const items = outsideItems(a);
  if (!items.length) return { ok: true, over: 0, clashes: [], missing: [], full: fullTripDays(a), used: 0 };
  const full = fullTripDays(a);
  const used = (typeof a.days === 'number' ? a.days : 0) + outsideDayCount(a);
  const missing = items.filter(o => o.when === 'date' && !o.date).map(o => o.id);
  const layout = outsideLayout(a);
  const clashes = layout ? layout.issues.filter(id => !missing.includes(id)) : [];
  const over = Math.max(0, used - full);
  return { ok: !over && !clashes.length && !missing.length, over, clashes, missing, full, used };
}

function DaysStep({ answers, value, onChange, onOutside, max = 21 }) {
  const days = typeof value === 'number' ? value : 5;
  const late = LATE_ARRIVALS.includes(answers.arrival);
  const full = fullTripDays(answers);
  const outside = Array.isArray(answers.outside) ? answers.outside : [];
  const check = outsideCheck(answers);
  const start = parseISODate(answers.dates && answers.dates.start);
  const iso = (m) => { const d = new Date(start); d.setDate(d.getDate() + m); return dateKey(d); };
  const firstDate = start ? iso(1) : '';
  const lastDate = start ? iso(tripSpan(answers) - 2) : '';
  const nice = (k) => parseISODate(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const setItem = (id, patch) => onOutside(outside.map(o => (o.id === id ? { ...o, ...patch } : o)));
  const toggle = (id) => {
    if (outside.some(o => o.id === id)) { onOutside(outside.filter(o => o.id !== id)); return; }
    track('outside_plan_added', { plan: id });
    onOutside([...outside, { id, days: OUTSIDE_BY_ID[id].start, when: 'auto', date: '' }]);
  };
  const selectCls = 'w-full bg-white border border-stone-300 rounded-lg px-3 min-h-[44px] text-[15px] text-stone-900 focus:outline-none focus:border-stone-900';
  return (
    <div>
      <StepHeader icon={Clock} eyebrow="Question 3" title="How many Disney park days?" sub="Full days in the four Disney theme parks. Not your whole trip." />
      <div className="border border-stone-300 p-6 bg-stone-50/50">
        <div className="text-xs tracking-[0.2em] uppercase text-stone-500 mb-4" style={{ fontFamily: 'var(--font-wished)' }}>Disney park days</div>
        <div className="flex items-center gap-5">
          <button onClick={() => onChange(Math.max(2, days - 1))} aria-label="One fewer park day" className="w-12 h-12 rounded-lg flex items-center justify-center border border-stone-400 text-stone-700 text-xl hover:bg-stone-900 hover:text-stone-50 transition-colors">−</button>
          <div className="text-4xl text-stone-900 min-w-[3.5rem] text-center" style={{ fontFamily: 'var(--font-wished)' }} aria-live="polite">{days}</div>
          <button onClick={() => onChange(Math.min(max, days + 1))} aria-label="One more park day" className="w-12 h-12 rounded-lg flex items-center justify-center border border-stone-400 text-stone-700 text-xl hover:bg-stone-900 hover:text-stone-50 transition-colors">+</button>
        </div>
        <p className="text-sm text-stone-500 mt-5 leading-relaxed max-w-md">
          {full ? `You have ${full} full days in Orlando, not counting ${late ? 'the day you land or ' : ''}the day you fly home.` : "We've left the last day free for travelling home."}
          {late && answers.arrival !== 'night' ? ' Landing in the afternoon or evening gets an optional park visit on top.' : ''}
        </p>
      </div>

      <div className="mt-8">
        <div className="text-stone-900 text-lg mb-1" style={{ fontFamily: 'var(--font-wished)' }}>Anything else planned?</div>
        <p className="text-sm text-stone-500 mb-4">Universal, the coast, a cruise? Add it and we'll plan your Disney days around it. Skip this if it's just Disney.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Plans outside Disney">
          {OUTSIDE_PLANS.map(o => {
            const on = outside.some(x => x.id === o.id);
            return (
              <button key={o.id} type="button" onClick={() => toggle(o.id)} aria-pressed={on}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full text-[14px] font-semibold transition-colors"
                style={{ background: on ? '#302845' : '#fffdf8', color: on ? '#fff8ee' : '#29233d', border: `1px solid ${on ? '#302845' : '#d9cfbf'}` }}>
                {on && <Check size={14} aria-hidden="true" />}{o.name}
              </button>
            );
          })}
        </div>

        {outside.length > 0 && (
          <div className="mt-5 space-y-3">
            {outside.map(o => {
              const def = OUTSIDE_BY_ID[o.id];
              if (!def) return null;
              const clash = check.clashes.includes(o.id);
              const missing = check.missing.includes(o.id);
              return (
                <div key={o.id} className="rounded-xl p-4" style={{ background: '#fffdf8', border: '1px solid #e1d8c8' }}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="font-bold text-[15px]" style={{ color: '#29233d' }}>{def.name}</div>
                    <button type="button" onClick={() => toggle(o.id)} aria-label={`Remove ${def.name}`} className="w-9 h-9 rounded-full inline-flex items-center justify-center text-stone-500 hover:text-stone-900"><X size={16} /></button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="text-[13px] font-semibold text-stone-600">How many days?
                      <select className={`${selectCls} mt-1`} value={o.days} onChange={e => setItem(o.id, { days: Number(e.target.value) })}>
                        {Array.from({ length: def.max }, (_, k) => k + 1).map(n => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'}</option>)}
                      </select>
                    </label>
                    <label className="text-[13px] font-semibold text-stone-600">When?
                      <select className={`${selectCls} mt-1`} value={o.when} onChange={e => setItem(o.id, { when: e.target.value })}>
                        <option value="auto">Wished picks</option>
                        <option value="start">At the start</option>
                        <option value="middle">In the middle</option>
                        <option value="end">At the end</option>
                        <option value="date">On a set date</option>
                      </select>
                    </label>
                    {o.when === 'date' && (
                      <label className="col-span-2 text-[13px] font-semibold text-stone-600">{o.days > 1 ? 'First day' : 'Date'}
                        <input type="date" className={`${selectCls} mt-1`} value={o.date || ''} min={firstDate} max={lastDate}
                          onChange={e => setItem(o.id, { date: e.target.value })} aria-describedby={`${o.id}-date-note`} />
                      </label>
                    )}
                  </div>
                  <p id={`${o.id}-date-note`} className="text-[13px] mt-2" style={{ color: clash || missing ? '#8a3b1c' : '#6b6474' }} aria-live="polite">
                    {missing ? 'Pick a date.'
                      : clash ? `That doesn't fit: pick a date between ${nice(firstDate)} and ${nice(lastDate)} that doesn't clash with your other plans.`
                      : o.when === 'date' ? (o.days > 1 ? `${o.days} days in a row from this date.` : 'Kept on this date.')
                      : o.when === 'auto' ? "We'll pick dates that suit your Disney days." : ''}
                  </p>
                </div>
              );
            })}
            <div className="rounded-xl px-4 py-3 text-[14px] leading-relaxed" role="status"
              style={check.over ? { background: '#fbf2dc', border: '1px solid #dac6a5', color: '#5d4c31' } : { background: '#f4eff7', border: '1px solid #ddd3e6', color: '#463a59' }}>
              <strong>{days} Disney + {outsideDayCount(answers)} other {outsideDayCount(answers) === 1 ? 'day' : 'days'}</strong> of your {check.full} full days.{' '}
              {check.over
                ? <>That's {check.over} more than your trip has. Lower your Disney days or your other plans.{days - check.over >= 2 && (
                    <button type="button" onClick={() => onChange(days - check.over)} className="block mt-2 font-bold underline underline-offset-2 min-h-[40px]" style={{ color: '#704b1c' }}>Make it {days - check.over} Disney days</button>
                  )}</>
                : check.full - check.used > 0 ? `${check.full - check.used} left for rest and water park days.` : 'No days left for rest or water park days.'}
            </div>
          </div>
        )}
      </div>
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
          <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>Which resort?</div>
          <select
            value={resort}
            onChange={e => onResort(e.target.value)}
            className="w-full bg-transparent border-b border-stone-400 pb-2 text-lg text-stone-900 focus:outline-none focus:border-stone-900"
            style={{ fontFamily: 'var(--font-wished)' }}
          >
            <option value="">Select your resort…</option>
            {resorts.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      )}
      {property === 'off' && (
        <div>
          <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>How are you getting to the parks?</div>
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
    { v: 'smart', label: "Only where it's worth it", sub: "Our recommendation. We'll pick the days where it saves the most queuing." },
    { v: 'always', label: 'Yes, every park day', sub: 'Multi Pass daily, plus Single Pass for the big headliners. Maximum convenience, maximum cost.' },
    { v: 'none', label: 'Avoid it entirely', sub: "Standby queues only. We'll time your days to keep the waits down." },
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
      <StepHeader icon={Compass} eyebrow="Question 8" title="A couple more" sub="Park hopper, and how late the party can stay out." />
      <div className="mb-10">
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>Park hopper?</div>
        <div className="space-y-3">
          {hopperOpts.map(o => <SelectCard key={o.v} selected={hopper === o.v} onClick={() => onHopper(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>
      <div>
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>Evenings — how late can you stay?</div>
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
      <StepHeader icon={Sparkles} eyebrow="Question 9" title="How do you like to recharge?" sub="On longer trips, planned breaks make the difference between a good trip and a holiday everyone needs to recover from." />
      <div className={restDays && restDays !== 'none' ? 'mb-10' : ''}>
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>Do you want rest days built in?</div>
        <div className="space-y-3">
          {restOpts.map(o => <SelectCard key={o.v} selected={restDays === o.v} onClick={() => onRestDays(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>
      {restDays && restDays !== 'none' && (
        <div>
          <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>What kind of rest day?</div>
          <div className="space-y-3">
            {typeOpts.map(o => <SelectCard key={o.v} selected={restDayType === o.v} onClick={() => onRestDayType(o.v)} title={o.label} sub={o.sub} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function WaterParkStep({ numDays, interest, count, onInterest, onCount }) {
  // For trips under 5 days, water parks aren't realistic — show a skip message
  if (numDays < 5) {
    return (
      <div>
        <StepHeader icon={Sparkles} eyebrow="Question 10" title="Water parks" sub="Your trip's too short to add a water park day — they need a full day, and you'll get more out of the main parks. Skipping this." />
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


  return (
    <div>
      <StepHeader
        icon={Sparkles}
        eyebrow="Question 10"
        title="Water parks?"
        sub="Disney has two, Typhoon Lagoon and Blizzard Beach, and usually closes one for refurbishment in the cooler months. We'll check which is open on your dates and put it in your plan."
      />
      <div className="mb-10">
        <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>
          Are you interested in a water park day?
        </div>
        <div className="space-y-3">
          {interestOpts.map(o => <SelectCard key={o.v} selected={interest === o.v} onClick={() => onInterest(o.v)} title={o.label} sub={o.sub} />)}
        </div>
      </div>

      {(interest === 'yes' || interest === 'maybe') && (
        <>
          <div className="mb-10">
            <div className="text-xs tracking-[0.3em] uppercase text-stone-500 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>
              How many water park days?
            </div>
            <div className="space-y-3">
              {countOpts.map(o => <SelectCard key={o.v} selected={count === o.v} onClick={() => onCount(o.v)} title={o.label} sub={o.sub} />)}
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
      aria-pressed={selected}
      className="w-full text-left p-5 rounded-xl transition-all border"
      style={{
        background: selected ? '#302845' : '#fffdf8',
        color: selected ? '#fff8ee' : '#29233d',
        borderColor: selected ? '#302845' : '#e1d8c8',
        boxShadow: selected ? '0 4px 14px rgba(52,43,75,0.14)' : '0 1px 2px rgba(96,78,64,0.06)',
      }}
    >
      <div className="text-base font-bold mb-1">{title}</div>
      {sub && <div className="text-sm leading-relaxed" style={{
        color: selected ? '#e6dcea' : '#6f657a',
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
    <div className="one-page-print" style={{ fontFamily: 'var(--font-wished)', color: '#29233d', padding: '0' }}>
      <PrintableOnePagePlan answers={answers} days={days} />
      <PrintBeforeYouGo answers={answers} days={days} />
      <PrintDayByDay answers={answers} days={days} pinnedDays={pinnedDays} />
    </div>
  );
}

const PRINT_SANS = { fontFamily: 'var(--font-wished)' };
const printFmtDay = (d) => d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
const printCrowd = (c) => c == null ? null : (c <= 3 ? ['#65a30d', 'Quieter'] : c <= 5 ? ['#a16207', 'Moderate'] : c <= 7 ? ['#c2410c', 'Busy'] : ['#9a4034', 'Peak']);

function PrintSectionHead({ eyebrow, title }) {
  return (
    <div style={{ borderBottom: '2px solid #29233d', paddingBottom: '7px', marginBottom: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
      <div>
        <div style={{ ...PRINT_SANS, fontSize: '10px', letterSpacing: '2px', textTransform: 'uppercase', color: '#90652d', marginBottom: '3px' }}>{eyebrow}</div>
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
  const label = { ...PRINT_SANS, fontSize: '10px', letterSpacing: '1.8px', textTransform: 'uppercase', color: '#90652d', margin: '0 0 6px' };
  const body = { ...PRINT_SANS, fontSize: '11.5px', lineHeight: 1.45, color: '#51475e' };
  return (
    <section className="print-page" style={{ breakBefore: 'page', pageBreakBefore: 'always' }}>
      <PrintSectionHead eyebrow="Before you go" title="The thinking behind your plan" />
      {strategy.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={label}>Wished recommends</div>
          {strategy.map((s, i) => (
            <div key={i} style={{ breakInside: 'avoid', pageBreakInside: 'avoid', marginBottom: '7px' }}>
              <div style={{ fontSize: '13.5px', lineHeight: 1.3 }}><span style={{ color: '#90652d' }}>&#10022;</span> {s.decision}</div>
              {s.why && <div style={{ ...body, marginLeft: '14px' }}>{s.why}</div>}
              {s.buyList && (
                <div style={{ ...body, marginLeft: '14px', marginTop: '2px' }}>
                  <strong style={{ color: '#29233d', fontWeight: 600 }}>Buy Multi Pass on:</strong> {s.buyList.join(', ')}.
                  {s.skipList && s.skipList.length > 0 && <> <strong style={{ color: '#29233d', fontWeight: 600 }}>Skip it on:</strong> {s.skipList.join(', ')}.</>}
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
              <strong style={{ color: '#29233d', fontWeight: 600 }}>{w.title}.</strong> {w.body}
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
                <strong style={{ color: '#29233d', fontWeight: 600 }}>{t.title}.</strong> {t.body}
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
  const slotLabel = { ...PRINT_SANS, fontSize: '9.5px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#90652d', marginBottom: '2px' };
  const slotText = { ...PRINT_SANS, fontSize: '12px', lineHeight: 1.42, color: '#3a3150' };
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
        const change = (days._changes || []).find(c => c.day === i);
        const warning = change && change.chosen ? checkPinWarning(i, d.park, d, answers, days, change) : null;
        const slots = [['Morning', r.morning], ['Afternoon', r.afternoon], ['Evening', r.evening]].filter(([, t]) => t);
        return block(i, tone.edge, (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ ...PRINT_SANS, fontSize: '10px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#746b80' }}>Day {i + 1} · {printFmtDay(d.date)}</span>
                <span style={{ fontSize: '17px', fontWeight: 'bold', color: tone.ink }}>{dayTitle(d, answers)}</span>
              </div>
              <div style={{ ...PRINT_SANS, display: 'flex', gap: '10px', alignItems: 'center', fontSize: '10px', color: '#635d70', whiteSpace: 'nowrap' }}>
                {crowd && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}><span style={{ width: '7px', height: '7px', borderRadius: '9px', background: crowd[0], display: 'inline-block' }} />{crowd[1]} crowds</span>}
                {d.llmp === true && <span style={{ color: '#90652d', fontWeight: 'bold' }}>&#9889; Lightning Lane</span>}
                {change && <span>{change.chosen ? 'Changed by you' : 'Moved to make room'}</span>}
              </div>
            </div>
            {r.headline && <div style={{ fontSize: '12.5px', fontStyle: 'italic', lineHeight: 1.35, color: '#51475e', margin: '4px 0 7px' }}>{r.headline}</div>}
            {r.note && <div style={{ ...PRINT_SANS, fontSize: '11px', lineHeight: 1.4, color: '#51475e', margin: '0 0 6px' }}>{r.note}</div>}
            {d.plan && d.plan.closures && d.plan.closures.length > 0 && <div style={{ ...PRINT_SANS, fontSize: '10.5px', color: '#5d4c31', margin: '0 0 6px' }}><strong>Closed today:</strong> {d.plan.closures.map(c => closureLine(c)).join('. ')}.</div>}
            {d.plan && d.plan.lastChance && d.plan.lastChance.length > 0 && <div style={{ ...PRINT_SANS, fontSize: '10.5px', color: '#5d4c31', margin: '0 0 6px' }}><strong>Last chance:</strong> {d.plan.lastChance.map(c => lastChanceLine(c)).join(' ')}</div>}
            {d.plan && d.plan.reopened && d.plan.reopened.length > 0 && <div style={{ ...PRINT_SANS, fontSize: '10.5px', color: '#5d4c31', margin: '0 0 6px' }}><strong>Open again:</strong> {d.plan.reopened.map(c => reopenedLine(c)).join(' ')}</div>}
            {slots.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(${slots.length}, 1fr)`, columnGap: '16px' }}>
                {slots.map(([lab, t]) => (
                  <div key={lab}><div style={slotLabel}>{lab}</div><div style={slotText}>{t}</div></div>
                ))}
              </div>
            )}
            {(d.flag || warning || tip) && (
              <div style={{ ...PRINT_SANS, fontSize: '11px', lineHeight: 1.4, color: '#635d70', marginTop: '7px', paddingTop: '6px', borderTop: '1px solid #efe9dc' }}>
                {d.flag && <div style={{ color: '#92400e' }}>&#9873; {d.flag}</div>}
                {warning && <div style={{ color: '#92400e' }}><strong>Watch out:</strong> {warning}</div>}
                {tip && <div><strong style={{ color: '#90652d' }}>Tip:</strong> {tip}</div>}
              </div>
            )}
          </>
        ));
      })}
      {fh && block('fly', dayTone('Travel day').edge, (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <span style={{ ...PRINT_SANS, fontSize: '10px', letterSpacing: '1.5px', textTransform: 'uppercase', color: '#746b80' }}>Day {fh.dayNumber} · {printFmtDay(fh.date)}</span>
            <span style={{ fontSize: '17px', fontWeight: 'bold', color: '#635d70' }}>Flying home</span>
          </div>
          <div style={{ ...PRINT_SANS, fontSize: '12px', lineHeight: 1.42, color: '#3a3150', marginTop: '5px' }}>{flyHomeText(answers).body}</div>
        </>
      ))}
      <div style={{ ...PRINT_SANS, marginTop: '6px', fontSize: '9px', color: '#a99fae', textAlign: 'center' }}>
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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #29233d', paddingBottom: '9px', marginBottom: '12px' }}>
        <div>
          <div style={{ marginBottom: '5px' }}><WishLockup height={20} /></div>
          <div style={{ fontSize: '24px', lineHeight: 1.05 }}>Your Wished Plan</div>
          <div style={{ fontSize: '12.5px', color: '#635d70', marginTop: '4px' }}>{fmt(start)} – {fmt(end)} &nbsp;·&nbsp; {style}</div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', maxWidth: '50%', justifyContent: 'flex-end' }}>
          {chips.slice(0, 6).map((c, i) => (
            <span key={i} style={{ fontSize: '9px', fontFamily: 'var(--font-wished)', textTransform: 'uppercase', letterSpacing: '0.4px', border: '1px solid #d6cdb8', borderRadius: '3px', padding: '4px 8px', color: '#635d70', background: '#faf6ec' }}>
              <span style={{ color: '#90652d' }}>{c.label}:</span> {c.value}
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
                <span style={{ fontSize: '8.5px', color: '#a99fae', fontFamily: 'var(--font-wished)' }}>{fmtDay(d.date)}</span>
              </div>
              <div style={{ fontSize: '13px', color: parkInk(d.park), fontWeight: 'bold', margin: '5px 0 6px', lineHeight: 1.1 }}>{dayTitle(d, answers)}</div>
              <div style={{ fontSize: '10.5px', lineHeight: 1.55, color: '#51475e', fontFamily: 'var(--font-wished)', flex: 1 }}>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#90652d', fontWeight: 'bold' }}>AM</span> {s.am.label}</div>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#90652d', fontWeight: 'bold' }}>MID</span> {s.mid.label}</div>
                <div><span style={{ color: '#90652d', fontWeight: 'bold' }}>EVE</span> {s.eve.label}</div>
              </div>
              <div style={{ display: 'flex', gap: '7px', alignItems: 'center', marginTop: '6px', fontSize: '9px', fontFamily: 'var(--font-wished)' }}>
                {s.ll && <span style={{ color: '#90652d', fontWeight: 'bold' }}>&#9889; LL</span>}
                {cc && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#746b80' }}><span style={{ width: '7px', height: '7px', borderRadius: '9px', background: cc, display: 'inline-block' }} />{crowdWord(d.crowd)}</span>}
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
            <div style={{ border: '1px solid #e2dccd', borderTop: '4px solid #a99fae', borderRadius: '3px', padding: '9px 10px', background: '#fff', minHeight: '165px', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: '13px', fontWeight: 'bold' }}>Day {fh.dayNumber}</span>
                <span style={{ fontSize: '8.5px', color: '#746b80', fontFamily: 'var(--font-wished)' }}>{fmtDay(fh.date)}</span>
              </div>
              <div style={{ fontSize: '13px', color: '#635d70', fontWeight: 'bold', margin: '5px 0 6px', lineHeight: 1.1 }}>Flying home</div>
              <div style={{ fontSize: '10.5px', lineHeight: 1.55, color: '#51475e', fontFamily: 'var(--font-wished)', flex: 1 }}>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#90652d', fontWeight: 'bold' }}>AM</span> {t.am}</div>
                <div style={{ marginBottom: '2px' }}><span style={{ color: '#90652d', fontWeight: 'bold' }}>MID</span> {t.mid}</div>
                <div><span style={{ color: '#90652d', fontWeight: 'bold' }}>EVE</span> {t.eve}</div>
              </div>
            </div>
          );
        })()}
      </div>

      <div style={{ display: 'flex', gap: '20px', borderTop: '1px solid #ddd4c6', paddingTop: '10px' }}>
        <div style={{ flex: 2 }}>
          <div style={{ fontSize: '10.5px', letterSpacing: '2px', textTransform: 'uppercase', color: '#90652d', fontFamily: 'var(--font-wished)', marginBottom: '5px' }}>Wished recommends</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {recs.map((r, i) => (
              <div key={i} style={{ fontSize: '11px', color: '#3a3150', lineHeight: 1.35 }}><span style={{ color: '#90652d' }}>&#10022;</span> {r.decision}</div>
            ))}
          </div>
        </div>
        {flagged.length > 0 && (
          <div style={{ flex: 1.4 }}>
            <div style={{ fontSize: '10.5px', letterSpacing: '2px', textTransform: 'uppercase', color: '#90652d', fontFamily: 'var(--font-wished)', marginBottom: '5px' }}>&#9873; On during your trip</div>
            {flagged.map((g, i) => (
              <div key={i} style={{ fontSize: '11px', color: '#3a3150', lineHeight: 1.35, marginBottom: '4px' }}>
                {g.flag}: <span style={{ color: '#635d70' }}>{g.dates.map(shortDay).join(', ')}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ flex: 1, fontSize: '8.5px', color: '#746b80', fontFamily: 'var(--font-wished)', lineHeight: 1.7 }}>
          <div style={{ letterSpacing: '1px', textTransform: 'uppercase', color: '#90652d', marginBottom: '3px' }}>Legend</div>
          AM morning · MID midday · EVE evening<br />
          &#9889; Lightning Lane recommended<br />
          &#9679; crowd level &nbsp; &#9873; watch-out / event
        </div>
      </div>

      <div style={{ marginTop: '10px', fontSize: '8.5px', color: '#a99fae', fontFamily: 'var(--font-wished)', textAlign: 'center' }}>
        Built around your family, hotel, dates, arrival day and pace &nbsp;·&nbsp; The thinking behind it and every day in full follow on the next pages &nbsp;·&nbsp; getwished.com
      </div>
    </section>
  );
}

function Output({ answers, onReset, pinnedDays, onPins, onUndo, canUndo, base, editingDay, setEditingDay }) {
  const days = generateStubDays(answers, pinnedDays, base);
  const changes = days._changes || [];
  const [pending, setPending] = useState(null); // a switch that moves another day, waiting for a yes
  const [notice, setNotice] = useState(null);
  const shortDate = (d) => (d && d.date ? d.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
  const dayRef = (j, list = days) => `Day ${j + 1}${shortDate(list[j]) ? ` (${shortDate(list[j])})` : ''}`;
  const countWord = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);
  const effect = (before, after) => {
    const tally = (list) => list.reduce((m, d) => { if (d.park !== 'Free day' && d.park !== 'Travel day' && d.park !== 'Outside') m[d.park] = (m[d.park] || 0) + 1; return m; }, {});
    const b = tally(before), x = tally(after);
    return [...new Set([...Object.keys(b), ...Object.keys(x)])].filter(k => (b[k] || 0) !== (x[k] || 0))
      .map(k => `${countWord(x[k] || 0)} ${k === 'Rest day' ? 'rest' : k === 'Water park' ? 'water park' : dayLabel(k, answers)} ${(x[k] || 0) === 1 ? 'day' : 'days'}`);
  };
  const listText = (xs) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] || '');
  const commit = (pins, message) => { onPins(pins); setPending(null); setEditingDay(null); setNotice(message); };
  // The watch-out a switched day would carry in a given version of the plan.
  const warnFor = (list, j) => {
    const c = (list._changes || []).find(x => x.day === j);
    return c && c.chosen ? checkPinWarning(j, list[j].park, list[j], answers, list, c) : null;
  };
  // Switching a day shows what else would change before anything moves.
  const requestSwitch = (i, opt) => {
    if (days[i].park === opt) { setEditingDay(null); return; }
    track('day_switch_selected', { day: i + 1, from: days[i].park, to: opt });
    const swapPins = { ...pinnedDays, [i]: opt };
    const swapDays = generateStubDays(answers, swapPins, base);
    const moved = swapDays.map((d, j) => j).filter(j => j !== i && swapDays[j].park !== days[j].park);
    if (!moved.length) {
      const eff = effect(days, swapDays);
      commit(swapPins, `${dayRef(i)} is now ${dayLabel(opt, answers)}.${eff.length ? ` Your plan now has ${listText(eff)}.` : ''}`);
      return;
    }
    const onlyPins = { ...pinnedDays, [i]: { p: opt, x: 1 } };
    const onlyDays = generateStubDays(answers, onlyPins, base);
    const wishedFirstMK = answers.experience !== 'returning' && days._base ? days._base.findIndex((p, k) => k > 0 && p === 'Magic Kingdom') : -1;
    // What the swap would do to the moved day too: a first-timer's Magic Kingdom day leaving the
    // first full day, or a park landing next to the same park (when no other day could swap).
    const bunched = moved.find(j => THEME_PARKS.includes(swapDays[j].park) && [j - 1, j + 1].some(k => swapDays[k] && swapDays[k].park === swapDays[j].park));
    const swapNote = [
      wishedFirstMK > 0 && moved.includes(wishedFirstMK) && days[wishedFirstMK].park === 'Magic Kingdom'
        ? "That moves Magic Kingdom off your first full day. First-timers usually want it first, while everyone's fresh." : null,
      bunched !== undefined ? (() => { const k = swapDays[bunched - 1] && swapDays[bunched - 1].park === swapDays[bunched].park ? bunched - 1 : bunched; return `That puts ${swapDays[bunched].park} on two days running (Day ${k + 1} and Day ${k + 2}).`; })() : null,
      warnFor(swapDays, i),
    ].filter(Boolean).slice(0, 2).join(' ') || null;
    setPending({ i, opt, swapPins, onlyPins, moved: moved.map(j => ({ j, to: swapDays[j].park })), onlyEffect: effect(days, onlyDays), swapNote, onlyNote: warnFor(onlyDays, i) });
  };
  const [openDay, setOpenDay] = useState(0);
  const [showWhy, setShowWhy] = useState(false);
  // Plan sections: the itinerary first, strategy and tips a tap away. Each tab is a browser history
  // step, so the back button goes back a section before it leaves the plan.
  const TABS = ['itinerary', 'strategy', 'tips'];
  const [tab, setTab] = useState('itinerary');
  useEffect(() => {
    const fromHash = () => { const h = (window.location.hash || '').slice(1); setTab(TABS.includes(h) ? h : 'itinerary'); };
    fromHash();
    window.addEventListener('popstate', fromHash);
    return () => window.removeEventListener('popstate', fromHash);
  }, []);
  const toPanels = () => {
    const el = document.getElementById('plan-panels');
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  };
  const goTab = (t) => {
    if (t === tab) { toPanels(); return; }
    setTab(t);
    try { window.history.pushState({ wishedTab: t }, '', `${window.location.pathname}${window.location.search}#${t}`); } catch {}
    track('plan_tab_viewed', { tab: t });
    requestAnimationFrame(toPanels);
  };
  const showDay = (i) => {
    if (i == null || i < 0) return;
    setOpenDay(i);
    if (tab !== 'itinerary') goTab('itinerary');
    setTimeout(() => { const el = document.getElementById(`day-${i}`); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80);
  };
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

  const clearPin = (dayIdx) => {
    const newPins = { ...pinnedDays };
    delete newPins[dayIdx];
    commit(newPins, `${dayRef(dayIdx)} is back to Wished's choice, along with any day it moved.`);
  };

  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    const token = encodePlan(answers, pinnedDays, days._base);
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
        @media (max-width: 767px) { body { padding-bottom: calc(66px + env(safe-area-inset-bottom)); } }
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
          body { padding-bottom: 0 !important; }
        }
      `}</style>
      <PrintablePlan answers={answers} days={days} pinnedDays={pinnedDays} />
      <div className="live-plan">
      {(() => {
        const style = holidayStyle(answers, days);
        const count = (name) => days.filter(d => d.park === name).length;
        const optionalArrival = days[0] && days[0].plan && days[0].plan.optional && isParkName(days[0].park);
        const stats = [
          [days.filter(d => isParkName(d.park) && !(d.plan && d.plan.optional)).length, optionalArrival ? 'full park day' : 'park day', optionalArrival ? 'full park days' : 'park days'],
          [optionalArrival ? 1 : 0, answers.arrival === 'evening' ? 'optional arrival evening' : 'optional arrival afternoon', ''],
          [count('Water park'), 'water park day', 'water park days'],
          [count('Rest day'), 'rest day', 'rest days'],
          [count('Outside'), 'day outside Disney', 'days outside Disney'],
          [count('Free day'), 'day of your own', 'days of your own'],
        ].filter(([n]) => n > 0);
        const span = tripSpan(answers);
        const adjust = parkDayNote(answers, days);
        const sh = days._shape || {};
        return (
          <>
            <section aria-labelledby="trip-heading" className="rounded-[20px] px-5 py-4 md:px-8 md:py-7 mb-3" style={{ background: '#fffdf8', border: '1px solid #e4dccd', boxShadow: '0 8px 28px rgba(66,48,75,0.05)' }}>
              <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase mb-1.5" style={{ color: '#90652d', letterSpacing: '0.08em' }}><WishStar size={12} /> Your Wished plan</p>
              <h1 id="trip-heading" className="text-[29px] md:text-5xl leading-[1.05] tracking-tight mb-1.5" style={{ fontFamily: 'var(--font-display)', color: '#29233d' }}>Your Walt Disney World holiday</h1>
              <p className="text-[14.5px] text-stone-600">{formatTripRange(answers.dates.start, answers.dates.end)}{span ? ` \u00b7 ${span} days in Orlando` : ''}</p>
              <p className="text-[14.5px] text-stone-600 mb-3">
                {stats.map(([n, one, many], k) => (
                  <span key={one}>{k ? ' \u00b7 ' : ''}<strong className="font-bold" style={{ color: '#302845' }}>{n}</strong> {n === 1 ? one : many}</span>
                ))}
              </p>
              <div className="flex items-start gap-2.5 pt-3" style={{ borderTop: '1px solid #e9e1d4' }}>
                <span className="mt-[3px] shrink-0"><WishStar size={14} /></span>
                <p className="text-[13.5px] md:text-[14.5px] leading-snug text-stone-600"><strong className="text-stone-900">{style.name}.</strong> {style.blurb}</p>
              </div>
            </section>
            <div className="flex flex-wrap items-center gap-2 mb-3 no-print">
              {[
                { key: 'copy', label: copied ? 'Link copied' : 'Copy link', icon: copied ? <Check size={14} /> : <Copy size={14} />, onClick: copyLink },
                { key: 'print', label: 'Print', icon: <Printer size={14} />, onClick: printPlan },
                { key: 'new', label: 'New plan', icon: <RotateCcw size={14} />, onClick: onReset },
              ].map(b => (
                <button key={b.key} onClick={b.onClick} className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full text-[14px] font-semibold transition-colors hover:bg-[#f8efe0]" style={{ border: '1px solid #e4dccd', background: '#fff', color: '#29233d' }}>
                  {b.icon} {b.label}
                </button>
              ))}
            </div>
            {adjust && (
              <div className="mb-4 rounded-xl px-4 py-2.5 text-[14px] leading-relaxed" style={{ background: '#fbf2dc', border: '1px solid #dac6a5', color: '#5d4c31' }}>
                <strong>One adjustment:</strong> {sh.parks != null && sh.P ? `${sh.parks} of your ${sh.P} park days fit.` : 'Not every park day fits.'}{' '}
                <button onClick={() => setShowWhy(v => !v)} aria-expanded={showWhy} className="font-bold underline underline-offset-2 min-h-[32px]" style={{ color: '#704b1c' }}>{showWhy ? 'Hide' : 'Why?'}</button>
                {showWhy && <span className="block mt-1">{adjust} To swap a rest or water park day for a park, open that day and tap Switch this day.</span>}
              </div>
            )}
          </>
        );
      })()}

      <div id="plan-panels" className="scroll-mt-2" />
      <nav aria-label="Plan sections" className="hidden md:block sticky top-0 z-20 no-print mb-6 pt-2 pb-2" style={{ background: 'rgba(250,247,239,0.96)', borderBottom: '1px solid #e4dccd' }}>
        <div role="tablist" className="flex gap-1.5">
          {[['itinerary', 'Itinerary', <Calendar key="i" size={16} />], ['strategy', 'Strategy', <Sparkles key="s" size={16} />], ['tips', 'Tips', <Compass key="t" size={16} />]].map(([id, label, icon]) => (
            <button key={id} role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => goTab(id)}
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl text-[15px] font-semibold transition-colors"
              style={{ background: tab === id ? '#ece4f0' : 'transparent', color: tab === id ? '#302845' : '#686174' }}>
              {icon} {label}
            </button>
          ))}
        </div>
      </nav>

      <div id="panel-itinerary" role="tabpanel" hidden={tab !== 'itinerary'}>
      {/* Your Wished plan — one merged, tight accordion. Each row is the whole day at a glance
          (park, AM/MID/EVE, crowd, markers); tap to open full guidance, one day open at a time.
          The scannable rows replace the old separate at-a-glance grid. */}
      <div id="at-a-glance" />
      <div id="day-by-day" className="plan-summary mb-12">
        <div className="flex items-baseline justify-between gap-3 mb-2.5">
          <h2 className="text-[24px] md:text-[32px] leading-tight" style={{ fontFamily: 'var(--font-display)', color: '#29233d' }}>Your days</h2>
          <p className="text-[13px] text-stone-500 text-right">Tap a day to open or switch it</p>
        </div>

        {(changes.length > 0 || notice) && (
          <div className="mb-4 rounded-xl px-4 py-3.5 no-print" style={{ background: '#fbf6ea', border: '1px solid #e7d6b3' }} aria-live="polite">
            {notice && <p className="text-[15px] font-bold text-stone-900 mb-1.5">{notice}</p>}
            {changes.length > 0 && (
              <>
                <div className="text-[13px] font-bold text-stone-600 mb-1">Your changes to Wished's plan</div>
                <ul className="text-[14px] text-stone-700 space-y-0.5 mb-2.5">
                  {changes.map(c => (
                    <li key={c.day}>{dayRef(c.day)}: {dayLabel(c.from, answers)} → <strong className="font-bold text-stone-900">{dayLabel(c.to, answers)}</strong> <span className="text-stone-500">{c.chosen ? '(your change)' : '(moved to make room)'}</span></li>
                  ))}
                </ul>
              </>
            )}
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {canUndo && <button onClick={() => { onUndo(); setNotice('Last change undone.'); setPending(null); }} className="text-[14px] font-bold min-h-[36px] underline underline-offset-2" style={{ color: '#7b5a28' }}>Undo last change</button>}
              {changes.length > 0 && <button onClick={() => commit({}, "Back to Wished's plan.")} className="text-[14px] font-bold min-h-[36px] underline underline-offset-2 text-stone-600">Back to Wished's plan</button>}
            </div>
          </div>
        )}
        <div className="space-y-2">
          {days.map((d, i) => {
            const change = changes.find(c => c.day === i);
            const isPinned = pinnedDays[i] !== undefined;
            const warning = change && change.chosen ? checkPinWarning(i, d.park, d, answers, days, change) : null;
            const isOpen = openDay === i;
            const priority = generateDayPriority(d, i, days.length, answers);
            const dailyTip = generateDayTip(d, i, answers);
            const s = daySlots(d, answers, i, days.length);
            const rows = [['AM', s.am], ['MID', s.mid], ['EVE', s.eve]];
            const crowdColour = d.crowd == null ? null : (d.crowd <= 3 ? '#65a30d' : d.crowd <= 5 ? '#a16207' : d.crowd <= 7 ? '#c2410c' : '#9a4034');
            const crowdWord = d.crowd == null ? null : (d.crowd <= 3 ? 'Quieter' : d.crowd <= 5 ? 'Moderate' : d.crowd <= 7 ? 'Busy' : 'Peak');
            const crowdPill = d.crowd == null ? null : (d.crowd <= 3 ? ['#ecf3df', '#3f6212'] : d.crowd <= 5 ? ['#f6ecd3', '#7a4b0c'] : d.crowd <= 7 ? ['#f9e3d6', '#93391b'] : ['#f6dcd9', '#8f2f2a']);
            const tone = dayTone(d.park);
            return (
              <div key={i} id={`day-${i}`} className={`plan-day scroll-mt-3 md:scroll-mt-20 border ${isOpen ? 'border-stone-300' : 'border-stone-200'} transition-colors`} style={{ borderLeft: `4px solid ${tone.edge}`, background: isOpen ? tone.open : tone.closed }}>
                {/* Always-visible summary row — the whole day at a glance */}
                <button
                  onClick={() => toggleDay(i)}
                  aria-expanded={isOpen}
                  aria-label={`Day ${i + 1}${d.date ? `, ${d.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}, ${dayTitle(d, answers)}${crowdWord ? `, ${crowdWord.toLowerCase()} crowd forecast` : ''}${d.llmp === true ? ', Lightning Lane recommended' : ''}`}
                  className="w-full text-left px-4 py-3.5 md:px-5 md:py-4 hover:bg-stone-100/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      {/* line 1: day, date, crowd and markers, all in words */}
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <span className="text-[13px] font-semibold text-stone-500 shrink-0">
                          Day {i + 1}{d.date ? ` \u00b7 ${d.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}
                        </span>
                        {d.plan && d.plan.optional && <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none" style={{ background: '#ece4f0', color: '#4a3d63' }}>Optional</span>}
                        {crowdPill && !(d.plan && d.plan.optional) && <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none" style={{ background: crowdPill[0], color: crowdPill[1] }} title={d.crowdNote ? `Crowd forecast: ${crowdWord} (${d.crowdNote})` : `Crowd forecast: ${crowdWord}`}>{crowdWord}</span>}
                        {d.llmp === true && (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none" style={{ background: '#f0e9d6', color: '#7b5a28' }}>⚡ Lightning Lane</span>
                        )}
                        {change && (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none bg-stone-200 text-stone-700">{change.chosen ? 'Changed' : 'Moved'}</span>
                        )}
                        {d.flag && (
                          <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-none bg-amber-100 text-amber-900">⚑ Event</span>
                        )}
                      </div>
                      {/* line 2: park */}
                      <div className="text-[19px] md:text-2xl font-bold leading-tight" style={{ fontFamily: 'var(--font-wished)', color: tone.ink }}>
                        {dayTitle(d, answers)}
                      </div>
                      {/* line 3: what kind of day it is */}
                      <p className="text-[13.5px] text-stone-600 leading-snug mt-0.5">{dayFocus(d, i, days.length, answers)}</p>
                    </div>
                    {/* open / close affordance */}
                    <span aria-hidden="true" className="shrink-0 no-print inline-flex items-center justify-center w-8 h-8 rounded-full transition-transform" style={{ color: '#90652d', border: '1px solid #e2d5b8', transform: isOpen ? 'rotate(180deg)' : 'none' }}>
                      <ChevronDown size={16} />
                    </span>
                  </div>
                </button>

                {/* Expanded detail — one day open at a time */}
                {isOpen && (
                  <div className="px-4 md:px-5 pb-6">
                    {d.park !== 'Free day' && d.park !== 'Outside' && (
                      <div className="no-print -mt-1 mb-5">
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                          <button
                            onClick={() => { setPending(null); setEditingDay(editingDay === i ? null : i); }}
                            aria-expanded={editingDay === i}
                            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-full text-[14px] font-bold transition-colors"
                            style={{ border: '1px solid #c9a94e', color: '#7b5a28', background: editingDay === i ? 'rgba(144,101,45,0.12)' : 'rgba(144,101,45,0.05)' }}
                          >
                            <ArrowLeftRight size={15} aria-hidden="true" /> {editingDay === i ? 'Keep this day' : 'Switch this day'}
                          </button>
                          {isPinned && editingDay !== i && (
                            <button onClick={() => clearPin(i)} className="text-[14px] font-bold min-h-[40px] underline underline-offset-2 text-stone-600 hover:text-stone-900">
                              Undo this change
                            </button>
                          )}
                        </div>
                        {editingDay === i && (
                          <div className="mt-3 rounded-2xl p-4 md:p-5" style={{ background: '#fffdfa', border: '1px solid #e7ddd0' }}>
                            <p className="text-[15px] font-bold mb-3" style={{ color: '#29233d' }}>Switch {dayRef(i)} to</p>
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                              {['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom', 'Rest day', 'Water park'].map(opt => {
                                const current = d.park === opt;
                                return (
                                  <button
                                    key={opt}
                                    onClick={() => requestSwitch(i, opt)}
                                    aria-pressed={current}
                                    className="text-left min-h-[48px] px-3.5 py-2.5 rounded-xl text-[15px] font-semibold leading-snug border transition-colors"
                                    style={{
                                      background: current ? '#302845' : (pending && pending.i === i && pending.opt === opt ? '#f5ebd8' : '#fffdf8'),
                                      color: current ? '#fff8ee' : '#29233d',
                                      borderColor: current ? '#302845' : (pending && pending.i === i && pending.opt === opt ? '#c9a94e' : '#ddd4c6'),
                                    }}
                                  >
                                    {opt}
                                    {current && <span className="block text-[12px] font-medium" style={{ color: '#d9cfe6' }}>Today's plan</span>}
                                  </button>
                                );
                              })}
                            </div>
                            {pending && pending.i === i && (
                              <div className="mt-3 p-4 rounded-xl" style={{ background: '#fbf6ea', border: '1px solid #e7d6b3' }} role="group" aria-label="Confirm this change">
                                <p className="text-[15px] font-bold text-stone-900 mb-1">Switching {dayRef(i)} to {dayLabel(pending.opt, answers)} also changes {pending.moved.length > 1 ? 'other days' : 'another day'}.</p>
                                <p className="text-[14px] text-stone-700 leading-relaxed mb-1">
                                  {pending.moved.map(m => `${dayRef(m.j)} would become ${dayLabel(m.to, answers)}`).join('; ')}, so your plan keeps the same parks. Nothing else moves.
                                </p>
                                {pending.swapNote && <p className="text-[14px] leading-relaxed mb-1" style={{ color: '#7a4b12' }}>{pending.swapNote}</p>}
                                <div className="flex flex-wrap gap-2 mt-3 mb-2">
                                  <button onClick={() => commit(pending.swapPins, `${dayRef(i)} is now ${dayLabel(pending.opt, answers)}, and ${pending.moved.map(m => `${dayRef(m.j)} is now ${dayLabel(m.to, answers)}`).join(', ')}.`)}
                                    className="min-h-[44px] px-4 rounded-lg text-[14px] font-bold" style={{ background: '#302845', color: '#fff8ee' }}>Switch both days</button>
                                  <button onClick={() => commit(pending.onlyPins, `${dayRef(i)} is now ${dayLabel(pending.opt, answers)}.${pending.onlyEffect.length ? ` Your plan now has ${listText(pending.onlyEffect)}.` : ''}`)}
                                    className="min-h-[44px] px-4 rounded-lg text-[14px] font-bold border" style={{ borderColor: '#cdbf9f', color: '#29233d', background: '#fffdf8' }}>Only change {`Day ${i + 1}`}</button>
                                  <button onClick={() => setPending(null)} className="min-h-[44px] px-3 text-[14px] font-bold text-stone-500">Cancel</button>
                                </div>
                                {pending.onlyEffect.length > 0 && <p className="text-[13px] text-stone-600 leading-relaxed">Only changing Day {i + 1} leaves your plan with {listText(pending.onlyEffect)}.</p>}
                                {pending.onlyNote && pending.onlyNote !== pending.swapNote && <p className="text-[13px] text-stone-600 leading-relaxed mt-1">If you only change Day {i + 1}: {pending.onlyNote}</p>}
                              </div>
                            )}
                            {isPinned && (
                              <button onClick={() => clearPin(i)} className="mt-3 text-[14px] font-bold min-h-[40px] underline underline-offset-2 text-stone-600 hover:text-stone-900">
                                Undo this change and let Wished decide
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="text-stone-600 leading-snug mb-6 border-t border-stone-200 pt-5" style={{ fontFamily: 'var(--font-wished)' }}>
                      <span className="text-xs tracking-[0.15em] uppercase not-italic mr-2" style={{ fontFamily: 'var(--font-wished)', color: '#90652d' }}>Day strategy</span>
                      {priority}
                    </div>
                    {d.plan && d.plan.closures && d.plan.closures.length > 0 && (
                      <div className="mb-5 px-4 py-3 rounded-lg text-sm leading-relaxed" style={{ background: '#fbf3e4', border: '1px solid #ead8b5', color: '#5d4c31' }}>
                        <span className="font-bold">Closed today:</span> {d.plan.closures.map(c => closureLine(c)).join('. ')}. The plan above already works around {d.plan.closures.length > 1 ? 'these' : 'this'}.
                      </div>
                    )}
                    {d.plan && d.plan.lastChance && d.plan.lastChance.length > 0 && (
                      <div className="mb-5 px-4 py-3 rounded-lg text-sm leading-relaxed" style={{ background: '#f7f1e2', border: '1px solid #e2cf9f', color: '#5d4c31' }}>
                        <span className="font-bold">Last chance:</span> {d.plan.lastChance.map(c => lastChanceLine(c)).join(' ')}
                      </div>
                    )}
                    {d.plan && d.plan.reopened && d.plan.reopened.length > 0 && (
                      <p className="mb-5 text-sm text-stone-600 leading-relaxed"><span className="font-bold text-stone-700">Open again:</span> {d.plan.reopened.map(c => reopenedLine(c)).join(' ')}</p>
                    )}
                    {d.crowdNote && crowdWord && (
                      <p className="mb-5 text-sm text-stone-600 leading-relaxed"><span className="font-bold text-stone-700">{crowdWord} crowds:</span> {d.crowdNote}.</p>
                    )}
                    {warning && (
                      <div className="mb-5 p-4 bg-amber-50 border-l-2 border-amber-400 text-sm text-amber-900 leading-relaxed" style={{ fontFamily: 'var(--font-wished)' }}>
                        <div className="not-italic mb-1" style={{ fontFamily: 'var(--font-wished)', fontSize: '0.65rem', letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 600 }}>Watch out</div>
                        {warning}
                      </div>
                    )}
                    <p className="text-stone-800 leading-relaxed mb-7 italic text-lg" style={{ fontFamily: 'var(--font-wished)' }}>{typeof d.rationale === 'object' ? d.rationale.headline : d.rationale}</p>
                    {typeof d.rationale === 'object' && (
                      <div className="space-y-6">
                        {d.rationale.note && <p className="text-stone-700 leading-relaxed">{d.rationale.note}</p>}
                        {d.rationale.morning && (
                          <div>
                            <div className="text-xs tracking-[0.25em] uppercase text-stone-400 mb-2" style={{ fontFamily: 'var(--font-wished)' }}>Morning</div>
                            <div className="text-stone-700 leading-relaxed">{d.rationale.morning}</div>
                          </div>
                        )}
                        {d.rationale.afternoon && (
                          <div>
                            <div className="text-xs tracking-[0.25em] uppercase text-stone-400 mb-2" style={{ fontFamily: 'var(--font-wished)' }}>Afternoon</div>
                            <div className="text-stone-700 leading-relaxed">{d.rationale.afternoon}</div>
                          </div>
                        )}
                        {d.rationale.evening && (
                          <div>
                            <div className="text-xs tracking-[0.25em] uppercase text-stone-400 mb-2" style={{ fontFamily: 'var(--font-wished)' }}>Evening</div>
                            <div className="text-stone-700 leading-relaxed">{d.rationale.evening}</div>
                          </div>
                        )}
                      </div>
                    )}
                    {d.flag && (
                      <div className="inline-block text-xs tracking-wider uppercase px-3 py-1.5 bg-amber-100 text-amber-900 border border-amber-300 mt-5" style={{ fontFamily: 'var(--font-wished)' }}>
                        ⚑ {d.flag}
                      </div>
                    )}

                    {/* Daily tip */}
                    {dailyTip && <div className="mt-7 p-4 bg-stone-100/70" style={{ borderLeft: '2px solid #90652d' }}>
                      <div className="text-xs tracking-[0.2em] uppercase mb-1.5" style={{ fontFamily: 'var(--font-wished)', color: '#90652d' }}>Insider tip{isParkName(d.park) ? ` · ${d.park}` : ''}</div>
                      <div className="text-stone-700 leading-relaxed text-sm" style={{ fontFamily: 'var(--font-wished)', fontStyle: 'italic' }}>{dailyTip}</div>
                    </div>}

                    {d.park !== 'Free day' && (
                      <button onClick={() => { setOpenDay(null); setEditingDay(null); setPending(null); }} className="mt-6 no-print text-[14px] font-bold min-h-[40px] underline underline-offset-2 text-stone-500 hover:text-stone-900">
                        Close Day {i + 1}
                      </button>
                    )}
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
                  <span className="text-xs tracking-[0.2em] uppercase text-stone-500 shrink-0" style={{ fontFamily: 'var(--font-wished)' }}>
                    Day {fh.dayNumber} · {fh.date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}
                  </span>
                </div>
                <div className="text-xl md:text-2xl text-stone-900 font-bold leading-tight mb-2.5" style={{ fontFamily: 'var(--font-wished)' }}>
                  Flying home
                </div>
                <p className="text-sm text-stone-600 leading-relaxed max-w-2xl" style={{ fontFamily: 'var(--font-wished)' }}>{t.body}</p>
              </div>
            );
          })()}
        </div>

        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-[10px] tracking-wide uppercase text-stone-400" style={{ fontFamily: 'var(--font-wished)' }}>
          <span>AM morning · MID midday · EVE evening</span>
          <span className="inline-flex items-center gap-1">⚡ Lightning Lane recommended</span>
        </div>
        {answers.lightning !== 'none' && (
          <p className="mt-4 text-sm text-stone-500 leading-relaxed max-w-2xl" style={{ fontFamily: 'var(--font-wished)' }}>
            New to Lightning Lane? <span className="text-stone-600">Multi Pass</span> books ride-skips through the day. <span className="text-stone-600">Single Pass</span> is a separate, optional purchase for a few of the biggest headliners. Neither is needed to ride: every ride has a standby queue. <a href="/lightning-lane" className="underline decoration-stone-300 underline-offset-2 hover:text-stone-900" style={{ color: '#90652d' }}>Read the Lightning Lane guide →</a>
          </p>
        )}
      </div>

      <div className="no-print">
        <EmailCapture answers={answers} pinnedDays={pinnedDays} days={days} />
      </div>
      </div>{/* panel-itinerary */}

      <div id="panel-strategy" role="tabpanel" hidden={tab !== 'strategy'} className="mb-12">
        <h2 className="text-[26px] md:text-[32px] leading-tight mb-1" style={{ fontFamily: 'var(--font-display)', color: '#29233d' }}>Why this plan works</h2>
        <p className="text-[14px] text-stone-600 mb-6">Your answers, turned into decisions.</p>
        {(() => {
          const summary = generateSummary(answers, days);
          if (!summary.length) return null;
          return (
            <div className="mb-8 max-w-2xl space-y-3">
              {summary.map((para, i) => <p key={i} className="text-[16px] text-stone-700 leading-relaxed">{para}</p>)}
            </div>
          );
        })()}
        {(() => {
          const strategy = generateStrategy(answers, days);
          if (!strategy.length) return null;
          return (
            <div className="grid gap-3 md:grid-cols-2 mb-8">
              {strategy.map((s, i) => (
                <article key={i} className="rounded-2xl p-4 md:p-5" style={{ background: '#fffdf8', border: '1px solid #e4dccd' }}>
                  <div className="flex gap-3">
                    <div className="shrink-0 mt-1"><WishStar size={15} /></div>
                    <div className="min-w-0">
                      <h3 className="text-[18px] md:text-[20px] text-stone-900 leading-snug" style={{ fontFamily: 'var(--font-wished)' }}>{s.decision}</h3>
                      <p className="text-[14.5px] text-stone-600 leading-relaxed mt-1.5">{s.why}</p>
                      {s.buyList && (
                        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                          <div>
                            <div className="text-[13px] font-bold text-stone-500 mb-1">Buy Multi Pass on</div>
                            <ul className="space-y-0.5">
                              {s.buyList.map((x, j) => <li key={j} className="text-[14.5px] text-stone-800">{x}</li>)}
                            </ul>
                          </div>
                          {s.skipList && s.skipList.length > 0 && (
                            <div>
                              <div className="text-[13px] font-bold text-stone-500 mb-1">Skip it on</div>
                              <ul className="space-y-0.5">
                                {s.skipList.map((x, j) => <li key={j} className="text-[14.5px] text-stone-500">{x}</li>)}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      {s.day != null && s.day >= 0 && days[s.day] && (
                        <button onClick={() => showDay(s.day)} className="mt-2 text-[14px] font-bold min-h-[38px] underline underline-offset-2 no-print" style={{ color: '#7b5a28' }}>View Day {s.day + 1}</button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          );
        })()}
        <div className="rounded-2xl p-4 md:p-5 mb-6" style={{ background: '#fffdf8', border: '1px solid #e4dccd' }}>
          <h3 className="text-[18px] text-stone-900 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>Your trip shape</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {tripShape(answers, days).map((c, i) => (
              <div key={i} className="rounded-xl px-3 py-2.5" style={{ background: '#f5f0e8' }}>
                <div className="text-[12px] font-semibold text-stone-500 mb-0.5">{c.label}</div>
                <div className="text-[14.5px] text-stone-900 leading-tight">{c.value}</div>
              </div>
            ))}
          </div>
          {parkDayNote(answers, days) && <p className="mt-3 text-[14px] text-stone-600 leading-relaxed">{parkDayNote(answers, days)}</p>}
        </div>
        {(() => {
          const wp = days._waterParks;
          if (!wp || wp.trimmed <= 0) return null;
          const parkDays = days.filter(d => ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'].includes(d.park)).length;
          return (
            <div className="mb-6 border-l-2 pl-4 max-w-2xl" style={{ borderColor: '#d8d1c2' }}>
              <h3 className="text-[15px] font-bold text-stone-700 mb-1">A note on your water park days</h3>
              <p className="text-[15px] text-stone-700 leading-relaxed">You asked for {wp.requested} water park {wp.requested === 1 ? 'day' : 'days'}, but on a trip this length that would leave too few days for the four main parks, so we've set {wp.total} and kept {parkDays} theme park {parkDays === 1 ? 'day' : 'days'}. If you'd rather flip that balance, add days to your trip, or open a park day in your itinerary and tap Switch this day.</p>
            </div>
          );
        })()}
        {(() => {
          const epcotCount = days.filter(d => d.rationale && d.rationale.eveningPark === 'EPCOT').length;
          if (!(epcotCount >= 3 && answers.property === 'on' && isResortSkyliner(answers.resort))) return null;
          const skyOut = days.find(d => d.date && transportClosed('Skyliner', d.date));
          return (
            <div className="mb-6 border-l-2 pl-4 max-w-2xl" style={{ borderColor: '#d8d1c2' }}>
              <h3 className="text-[15px] font-bold text-stone-700 mb-1">Why EPCOT appears often</h3>
              <p className="text-[15px] text-stone-700 leading-relaxed">Because you're staying at {answers.resort}, EPCOT is a low-friction evening park via the Skyliner. We're using it for relaxed evenings rather than loading every day with a full park push. It's a feature of where you're staying, not the planner overusing one park.{skyOut ? ` The Skyliner is closed for maintenance for part of your stay, so on those days the plan uses Disney's free buses instead.` : ''}</p>
            </div>
          );
        })()}
      </div>

      <div id="panel-tips" role="tabpanel" hidden={tab !== 'tips'} className="mb-12">
        <h2 className="text-[26px] md:text-[32px] leading-tight mb-1" style={{ fontFamily: 'var(--font-display)', color: '#29233d' }}>Good to know</h2>
        <p className="text-[14px] text-stone-600 mb-6">What matters for your trip first, then the small things that make a big difference once you're there.</p>
        {(() => {
          const warnings = watchOuts(answers, days);
          if (!warnings.length) return null;
          return (
            <div className="mb-8">
              <h3 className="text-[18px] text-stone-900 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>For your dates</h3>
              <div className="grid gap-3 md:grid-cols-2">
                {warnings.map((w, i) => (
                  <article key={i} className="rounded-2xl p-4" style={{ background: '#fcf4e1', border: '1px solid #e0d0ae' }}>
                    <h4 className="text-[15px] font-bold mb-1" style={{ color: '#6b4a1c' }}>{w.title}</h4>
                    <p className="text-[14.5px] leading-relaxed" style={{ color: '#5d4c31' }}>{w.body}</p>
                  </article>
                ))}
              </div>
            </div>
          );
        })()}
        <div id="non-obvious-stuff">
          <h3 className="text-[18px] text-stone-900 mb-3" style={{ fontFamily: 'var(--font-wished)' }}>The non-obvious stuff</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {generateTips(answers).map((t, i) => (
              <article key={i} className="rounded-2xl p-4" style={{ background: '#fffdf8', border: '1px solid #e4dccd' }}>
                <h4 className="text-[15.5px] font-bold text-stone-900 mb-1 leading-snug">{t.title}</h4>
                <p className="text-[14.5px] text-stone-600 leading-relaxed">{t.body}</p>
              </article>
            ))}
          </div>
        </div>
        <p className="mt-6 text-[13px] text-stone-500 leading-relaxed max-w-2xl">{CROWD_BASIS} Wished is independent and not affiliated with Disney. Park hours, rides and rules change, so check the My Disney Experience app for anything you're relying on.</p>
      </div>

      {/* Mobile: the plan sections sit in a bar at the bottom of the screen */}
      <nav aria-label="Plan sections" className="md:hidden fixed inset-x-0 bottom-0 z-30 no-print" style={{ background: '#fffcf6', borderTop: '1px solid #e2d7c7', boxShadow: '0 -4px 24px rgba(48,38,61,0.06)', paddingBottom: 'calc(6px + env(safe-area-inset-bottom))' }}>
        <div role="tablist" className="flex gap-1 px-2 pt-1.5">
          {[['itinerary', 'Itinerary', <Calendar key="i" size={20} />], ['strategy', 'Strategy', <Sparkles key="s" size={20} />], ['tips', 'Tips', <Compass key="t" size={20} />]].map(([id, label, icon]) => (
            <button key={id} role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} onClick={() => goTab(id)}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[54px] rounded-xl text-[12px] font-semibold"
              style={{ background: tab === id ? '#ece4f0' : 'transparent', color: tab === id ? '#302845' : '#686174' }}>
              {icon}{label}
            </button>
          ))}
        </div>
      </nav>
      </div>{/* live-plan */}
    </div>
  );
}

// Warning logic — when a user pin overrides a smart default, tell them what we'd have chosen and why
function checkPinWarning(dayIdx, pinnedPark, day, a, days = null, change = null) {
  const isArrival = dayIdx === 0;
  const isDeparture = day.date && a.dates.end && dateKey(day.date) === a.dates.end;
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const heavyPark = pinnedPark === 'Magic Kingdom' || pinnedPark === 'Hollywood Studios';
  const crowd = day.crowd;
  const out = [];

  // Arrival day with a heavy park
  if (isArrival && heavyPark && hasYoungKids) {
    out.push(`${pinnedPark} on arrival day with young kids is a tough start. The park needs a full day and energy fades fast on a travel day. We'd normally put a lighter park here.`);
  } else if (isArrival && heavyPark) {
    out.push(`Day 1 at ${pinnedPark} means going hard on a travel day. Doable, but you'll get more from it on a full day.`);
  }

  // Rest day in a weird position
  if (pinnedPark === 'Rest day' && (isArrival || isDeparture)) {
    out.push(`A rest day on ${isArrival ? 'arrival' : 'departure'} day is unusual. These are short days anyway, so a planned park day uses them better.`);
  }

  // Party nights for Magic Kingdom, from the real published calendar. Falls back to a
  // "not published yet" nudge when the trip is in a party season we don't have dates for.
  if (pinnedPark === 'Magic Kingdom' && day.date) {
    const kind = partyKind(day.date);
    if (kind) {
      const nice = day.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
      const name = kind === 'christmas' ? "Mickey's Very Merry Christmas Party" : "Mickey's Not-So-Scary Halloween Party";
      out.push(`${nice} is a ${name} night. Magic Kingdom closes to day-ticket guests at 6pm and the regular fireworks don't run. Move Magic Kingdom to another day, or treat this as a half-day and be out by 6.`);
    }
  }

  // The planner keeps water parks out of the first two full days.
  if (pinnedPark === 'Water park' && dayIdx >= 1 && dayIdx <= 2) {
    out.push("We'd normally keep water parks out of your first two full days. That's when everyone has the most energy for the big parks, and a pool day works better as a break later on.");
  }

  // A first-timer's Magic Kingdom day, moved off the first full day.
  if (a.experience !== 'returning' && change && change.from === 'Magic Kingdom' && pinnedPark !== 'Magic Kingdom' && days && days._base) {
    const wishedFirst = days._base.findIndex((p, k) => k > 0 && p === 'Magic Kingdom');
    if (dayIdx === wishedFirst) {
      const nowFirst = days.findIndex((d, k) => k > 0 && d.park === 'Magic Kingdom');
      out.push(nowFirst > dayIdx
        ? `First-timers usually want Magic Kingdom on their first full day, while everyone's fresh. It's now on Day ${nowFirst + 1}.`
        : "This leaves your trip without a Magic Kingdom day.");
    }
  }

  // The same park on two days running
  if (days && THEME_PARKS.includes(pinnedPark)) {
    const next = days[dayIdx + 1] && days[dayIdx + 1].park === pinnedPark;
    const prev = days[dayIdx - 1] && days[dayIdx - 1].park === pinnedPark;
    if (next || prev) out.push(`That puts ${pinnedPark} on two days running (Day ${prev ? dayIdx : dayIdx + 1} and Day ${prev ? dayIdx + 1 : dayIdx + 2}). Most families get more from a different park in between.`);
  }

  // High crowds
  if (crowd && crowd >= 8) {
    out.push(`${pinnedPark} looks busy on this day (crowd level ${crowd}/10). Another day in your trip would likely be quieter. If you picked this date for a reason, like a dining booking, that's fine.`);
  }

  if (pinnedPark === 'Magic Kingdom' && day.date && !partyKind(day.date)) {
    const pending = pendingPartySeason(day.date);
    if (pending) {
      const season = pending === 'christmas' ? 'Christmas' : 'Halloween';
      out.push(`Your trip falls in ${season} party season, but Disney hasn't published the ${season} Party dates for this year yet. Some Magic Kingdom evenings may close early to day guests, so check back closer to your trip.`);
    }
  }

  return out.length ? out.slice(0, 2).join(' ') : null;
}

function CrowdDot({ level }) {
  const label = level <= 3 ? 'Quieter' : level <= 5 ? 'Moderate' : level <= 7 ? 'Busy' : 'Peak crowds';
  const colour = level <= 3 ? '#65a30d' : level <= 5 ? '#a16207' : level <= 7 ? '#c2410c' : '#9a4034';
  return (
    <span className="inline-flex items-center gap-1.5 text-xs not-italic" style={{ fontFamily: 'var(--font-wished)' }}>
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
  if (arrival === 'night') return; // no park at all on arrival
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

// Plans outside Disney a family can add in Question 3. Each is a whole day, or a run of days,
// that the Disney plan works around. Wished doesn't plan inside them.
const OUTSIDE_PLANS = [
  { id: 'universal', name: 'Universal Orlando', short: 'Universal', max: 5, start: 2, note: "Universal tickets aren't part of your Disney Magic Ticket." },
  { id: 'cove', name: 'Discovery Cove', short: 'Discovery Cove', max: 2, start: 1, note: 'Discovery Cove is booked for a set date, separately from Disney.' },
  { id: 'seaworld', name: 'SeaWorld', short: 'SeaWorld', max: 3, start: 1, note: "SeaWorld tickets aren't part of your Disney Magic Ticket." },
  { id: 'coast', name: 'The coast', short: 'The coast', max: 7, start: 1, note: 'Allow for the drive there and back.' },
  { id: 'shopping', name: 'Shopping and exploring', short: 'Shopping', max: 3, start: 1, note: null },
  { id: 'cruise', name: 'A cruise', short: 'Cruise', max: 14, start: 4, note: null },
  { id: 'other', name: 'Other plans', short: 'Other plans', max: 14, start: 1, note: null },
];
const OUTSIDE_BY_ID = Object.fromEntries(OUTSIDE_PLANS.map(o => [o.id, o]));
const LATE_ARRIVALS = ['midday', 'evening', 'night'];

// Full days in Orlando: never the day you fly home, and not the day you land unless it's a
// morning landing. Park days are counted out of these; an arrival evening is a bonus on top.
function fullTripDays(a) {
  if (!(a && a.dates && a.dates.start && a.dates.end)) return 0;
  return Math.max(0, tripSpan(a) - 1 - (LATE_ARRIVALS.includes(a.arrival) ? 1 : 0));
}
function outsideItems(a) {
  return (a && Array.isArray(a.outside) ? a.outside : []).filter(o => o && OUTSIDE_BY_ID[o.id] && o.days > 0);
}
function outsideDayCount(a) { return outsideItems(a).reduce((n, o) => n + o.days, 0); }

// Where each outside plan sits, as positions in the plan (0 is the day you land; the flight home
// isn't in the plan). Never on the day you land. Set dates go first, then the start, the end and
// the middle; "let Wished decide" goes last and takes the busiest Disney dates it can, away from
// the first two full days, so the Disney days get the quieter dates.
function outsideLayout(a) {
  const items = outsideItems(a);
  if (!items.length || !(a.dates && a.dates.start && a.dates.end)) return null;
  const avail = tripSpan(a) - 1;
  const first = 1;
  const last = avail - 1;
  const fullStart = LATE_ARRIVALS.includes(a.arrival) ? 1 : 0;
  const start = parseISODate(a.dates.start);
  const dateAt = (m) => { const d = new Date(start); d.setDate(d.getDate() + m); return d; };
  const busy = (m) => { const d = dateAt(m); return THEME_PARKS.reduce((t, pk) => t + (crowdInfo(d, pk).level || 0), 0) / THEME_PARKS.length; };
  const blockBusy = (s0, n) => { let t = 0; for (let k = 0; k < n; k++) t += busy(s0 + k); return t / n; };
  let tripAvg = 0;
  for (let m = first; m <= last; m++) tripAvg += busy(m);
  tripAvg = last >= first ? tripAvg / (last - first + 1) : 0;
  const mid = (first + last) / 2;
  const taken = new Map();
  const issues = [];
  const fits = (s0, n) => s0 >= first && s0 + n - 1 <= last && Array.from({ length: n }, (_, k) => !taken.has(s0 + k)).every(Boolean);
  const rank = { date: 0, start: 1, end: 2, middle: 3, auto: 4 };
  const ordered = items.map((o, idx) => ({ ...o, idx }))
    .sort((x, y) => ((rank[x.when] ?? 4) - (rank[y.when] ?? 4)) || (x.idx - y.idx));
  for (const o of ordered) {
    const n = Math.max(1, Math.round(o.days));
    const starts = [];
    for (let s0 = first; s0 <= last - n + 1; s0++) if (fits(s0, n)) starts.push(s0);
    let s0 = null;
    let how = rank[o.when] !== undefined ? o.when : 'auto';
    if (how === 'date') {
      const want = o.date ? Math.round((parseISODate(o.date) - start) / 86400000) : null;
      if (want !== null && fits(want, n)) s0 = want;
      else { issues.push(o.id); how = 'auto'; }
    }
    if (s0 === null && starts.length) {
      const nearMid = (x, y) => Math.abs(x + (n - 1) / 2 - mid) - Math.abs(y + (n - 1) / 2 - mid);
      if (how === 'start') s0 = starts[0];
      else if (how === 'end') s0 = starts[starts.length - 1];
      else if (how === 'middle') s0 = [...starts].sort(nearMid)[0];
      else {
        const pool = starts.filter(x => x >= fullStart + 2);
        s0 = [...(pool.length ? pool : starts)].sort((x, y) => (blockBusy(y, n) - blockBusy(x, n)) || nearMid(x, y))[0];
      }
    }
    if (s0 === null) { issues.push(o.id); continue; }
    const busier = how === 'auto' && blockBusy(s0, n) > tripAvg + 0.25;
    for (let k = 0; k < n; k++) taken.set(s0 + k, { id: o.id, k: k + 1, n, how, busier, from: s0 });
  }
  return { avail, taken, issues };
}

// One plan day for an outside plan. No Disney forecast, Lightning Lane or park advice.
function outsideEntry(info, date) {
  const def = OUTSIDE_BY_ID[info.id];
  const why = info.how === 'date' ? 'On the date you chose.'
    : info.how === 'start' ? 'At the start of your trip, as you asked.'
    : info.how === 'end' ? 'At the end of your trip, as you asked.'
    : info.how === 'middle' ? 'In the middle of your trip, as you asked.'
    : info.busier ? "Wished put this on one of the busier Disney dates in your trip, so your Disney days get the quieter ones."
    : 'Wished placed this where it fits best around your Disney days.';
  return {
    park: 'Outside',
    date,
    crowd: null,
    llmp: null,
    flag: null,
    outside: { ...info, name: def.name, short: def.short },
    rationale: {
      headline: info.k === 1 ? why : `Day ${info.k} of your ${info.n} ${def.short} days.`,
      morning: null, afternoon: null, evening: null,
    },
  };
}

// How the trip splits up. P = the park days the family asked for. Rest days, water parks and a
// late-arrival travel day come on top of P, up to the day before the flight (or the flight day
// itself if they asked for a park day then). Whatever's left are free days. When P fills the
// trip, which is the default, this is exactly the old plan: no free days, nothing moves.
function planShape(a) {
  const span = tripSpan(a);
  const P = typeof a.days === 'number' ? a.days : 4;
  const hasDates = !!(a.dates && a.dates.start && a.dates.end);
  const layout = hasDates ? outsideLayout(a) : null;
  if (layout && layout.taken.size) {
    // Outside plans hold their days; Disney, rest and water park days share the rest.
    const R = layout.avail - layout.taken.size;
    // With an outside plan straight after a late landing, the day you land is just travel.
    const arrivalTravel = (a.arrival === 'midday' || a.arrival === 'evening') && layout.taken.has(1)
      ? OUTSIDE_BY_ID[layout.taken.get(1).id].name : null;
    const aa = arrivalTravel ? { ...a, _arrivalTravel: arrivalTravel } : a;
    let L = Math.max(1, Math.min(Math.max(2, P), R));
    while (L < R && fullParkCount(aa, L) < P) L++;
    return { P, L, free: R - L, avail: layout.avail, layout, arrivalTravel };
  }
  const avail = P >= span ? span : span - 1;
  if (!hasDates || P >= span - 1) return { P, L: P, free: 0, avail };
  let L = Math.max(2, P);
  while (L < avail && fullParkCount(a, L) < P) L++;
  return { P, L, free: avail - L, avail };
}
// Park days that are full days: an optional arrival evening is a bonus, not one of them.
function fullParkCount(a, L) {
  const late = a.arrival === 'midday' || a.arrival === 'evening';
  return allocateParks({ ...a, days: L }).filter((p, i) => isParkName(p) && !(i === 0 && late)).length;
}

// Where the free days sit among the plan days. 'after' keeps them together at the end; 'spread'
// slots them between park days, never between arrival and the first full day, and away from rest
// and water park days where it can. Returns the order as a list of block indices and nulls (free).
function freeDayOrder(a, shape) {
  const { L, free } = shape;
  const blocks = Array.from({ length: L }, (_, i) => i);
  if (!free) return blocks;
  if (a.freeDays === 'after' || L < 3) return [...blocks, ...Array(free).fill(null)];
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

// A plan for the answers, with any days the family has switched. `base` is the day-by-day park
// list a saved or shared plan was built on: passing it back keeps that plan exactly as it was,
// even after the planner's defaults change.
function generateStubDays(a, pinnedDays = {}, base = null) {
  const shape = planShape(a);
  const summary = (list, outside = 0) => ({ ...shape, layout: undefined, parks: list.filter(d => isParkName(d.park) && !(d.plan && d.plan.optional)).length, travel: list.filter(d => d.park === 'Travel day').length, rest: list.filter(d => d.park === 'Rest day').length, water: list.filter(d => d.park === 'Water park').length, outside });
  if (!shape.free && !shape.layout) {
    const ok = Array.isArray(base) && base.length === shape.L && base.every(isPlanDayName);
    const days = generateBlock({ ...a, days: shape.L }, pinnedDays, ok ? base : null);
    days._shape = summary(days);
    return markClosureWindows(days);
  }
  const ba = shape.arrivalTravel ? { ...a, _arrivalTravel: shape.arrivalTravel } : a;
  const order = freeDayOrder(ba, shape);
  const taken = shape.layout ? shape.layout.taken : new Map();
  const total = order.length + taken.size;
  const open = [];
  for (let m = 0; m < total; m++) if (!taken.has(m)) open.push(m);
  const start = parseISODate(a.dates.start);
  const dateAt = (m) => { const d = new Date(start); d.setDate(d.getDate() + m); return d; };
  const blockDates = [];
  const blockPins = {};
  const toMerged = [];
  let blockBase = [];
  order.forEach((b, j) => {
    if (b === null) return;
    const m = open[j];
    toMerged[b] = m;
    blockDates[b] = dateKey(dateAt(m));
    if (pinnedDays && pinnedDays[m] !== undefined) blockPins[b] = pinnedDays[m];
    if (Array.isArray(base)) blockBase[b] = base[m];
  });
  const baseOk = Array.isArray(base) && base.length === total
    && taken.size === base.filter(p => p === 'Outside').length
    && [...taken.keys()].every(m => base[m] === 'Outside')
    && order.every((b, j) => (b === null ? base[open[j]] === 'Free day' : isPlanDayName(base[open[j]])));
  const block = generateBlock({ ...ba, days: shape.L, _planDates: blockDates }, blockPins, baseOk ? blockBase : null);
  const merged = [];
  const mergedBase = [];
  let j = 0;
  for (let m = 0; m < total; m++) {
    if (taken.has(m)) { merged.push(outsideEntry(taken.get(m), dateAt(m))); mergedBase.push('Outside'); continue; }
    const b = order[j++];
    merged.push(b === null ? freeDayEntry(dateAt(m)) : block[b]);
    mergedBase.push(b === null ? 'Free day' : block._base[b]);
  }
  merged._waterParks = block._waterParks || null;
  merged._shape = summary(block, taken.size);
  merged._base = mergedBase;
  merged._changes = block._changes.map(c => ({ ...c, day: toMerged[c.day] }));
  merged._outsideIssues = shape.layout ? shape.layout.issues : [];
  return markClosureWindows(merged);
}

const PLAN_DAY_NAMES = ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom', 'Water park', 'Rest day', 'Travel day'];
function isPlanDayName(p) { return PLAN_DAY_NAMES.includes(p); }

// A switched day is stored as the park name (move it, and swap the park it replaces onto the
// day that park came from) or as { p, x: 1 } (change only this day).
function pinPark(v) { return v && typeof v === 'object' ? v.p : v; }

// Can this kind of day sit on plan day j? Used when a switch moves a day to make room.
function canHoldDay(park, j, n, a) {
  if (park === 'Travel day') return j === 0;
  if (park === 'Water park') return j >= 3 && !isDepartureDay(a, j, n);
  if (park === 'Rest day') return j >= 2 && !isDepartureDay(a, j, n);
  if (j === 0 && park === 'Magic Kingdom' && a.experience !== 'returning') return false;
  if (j === 0 && park === 'Animal Kingdom' && (a.arrival || 'morning') !== 'morning') return false;
  return true;
}

// How bunched up the parks are: the same park on two days running costs most, two days apart a little.
function bunching(seq) {
  const last = {};
  let cost = 0;
  seq.forEach((park, k) => {
    if (!THEME_PARKS.includes(park)) return;
    if (last[park] !== undefined) { const gap = k - last[park]; if (gap === 1) cost += 100; else if (gap === 2) cost += 10; }
    last[park] = k;
  });
  return cost;
}

// Apply the family's switches to the plan with as little change as possible. Switching day i to
// a park that's elsewhere in the plan swaps the two days, so the trip keeps the same parks;
// nothing else moves. Of the days it could swap with, it takes the one that keeps the parks
// spread out, then the nearest, and it only takes a first-timer's first Magic Kingdom day if
// there's no other. If that park isn't in the plan, or the swap would break a rule (a water park
// on arrival day), only day i changes. Returns every day that differs from the base plan,
// marked as chosen (switched by the family) or moved (to make room).
function applySwitches(base, pins, a) {
  const seq = [...base];
  const n = seq.length;
  const idxs = Object.keys(pins || {}).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < n).sort((x, y) => x - y);
  const fixed = new Set(idxs);
  for (const i of idxs) {
    const want = pinPark(pins[i]);
    if (!isPlanDayName(want) || seq[i] === want) continue;
    const old = seq[i];
    let j = -1;
    if (!(pins[i] && typeof pins[i] === 'object' && pins[i].x)) {
      const firstMK = a.experience !== 'returning' ? seq.findIndex((park, k) => k > 0 && park === 'Magic Kingdom') : -1;
      let best = Infinity;
      seq.forEach((park, k) => {
        if (k === i || fixed.has(k) || park !== want || !canHoldDay(old, k, n, a)) return;
        const trial = [...seq];
        trial[i] = want;
        trial[k] = old;
        const score = (k === firstMK && i > k ? 1e6 : 0) + bunching(trial) * 100 + Math.abs(k - i);
        if (score < best) { best = score; j = k; }
      });
    }
    seq[i] = want;
    if (j >= 0) seq[j] = old;
  }
  const changes = [];
  seq.forEach((park, k) => { if (park !== base[k]) changes.push({ day: k, from: base[k], to: park, chosen: fixed.has(k) }); });
  return { sequence: seq, changes };
}

// One line when the plan holds fewer park days than the family asked for, saying why.
function parkDayNote(a, days) {
  const sh = days && days._shape;
  if (!sh || sh.parks >= sh.P) return null;
  const full = fullTripDays(a) || sh.avail;
  const parts = [];
  if (sh.outside) parts.push(sh.outside === 1 ? 'a day outside Disney' : `${sh.outside} days outside Disney`);
  if (sh.rest) parts.push(sh.rest === 1 ? 'a rest day' : `${sh.rest} rest days`);
  if (sh.water) parts.push(sh.water === 1 ? 'a water park day' : `${sh.water} water park days`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  if (!parts.length) return `Your trip has ${full} full days, so there's room for ${sh.parks} full park days.`;
  return `Your trip has ${full} full days. With ${list}, there's room for ${sh.parks} Disney park days.`;
}

function generateBlock(a, pinnedDays = {}, baseOverride = null) {
  const allocation = allocateParks(a);
  let base;
  if (baseOverride) base = [...baseOverride];
  else {
    base = sequenceParks(allocation, a, {});
    keepMKOffArrivalDay(base, a, {}); // first-timers: MK earns a full day, not a half-day arrival
  }
  const { sequence, changes } = applySwitches(base, pinnedDays, a);
  sequence._eveningBase = base; // evenings rotate on the planner's own days, so a switch only re-picks the days it changes
  const mkBump = allocation._mkBump || { bumped: false };
  const fullVisits = {}; // visits on full days: arrival and flying-home days don't count
  const firstVisitNo = {}; // the day number of each park's first full visit
  // Every full park day's crowd forecast, so each day's "why this day" can be checked against
  // the family's other days at the same park.
  const fullDayLevels = sequence.map((park, i) => {
    const date = planDate(a, i);
    const arrivalPartial = i === 0 && (a.arrival === 'midday' || a.arrival === 'evening');
    const lastDay = date && a.dates && a.dates.end && dateKey(date) === a.dates.end;
    return isParkName(park) && date && !arrivalPartial && !lastDay ? { i, park, level: crowdInfo(date, park).level, day: tripDayNo(a, date, i) } : null;
  }).filter(Boolean);
  const built = sequence.map((park, i) => {
    // Which visit this is, counting full days only: an evening on arrival day doesn't make the
    // first proper day at that park a repeat.
    const count = (fullVisits[park] || 0) + 1;
    const date = planDate(a, i);
    const info = date ? crowdInfo(date, park) : { level: null, note: null };
    const isParkDay = isParkName(park);
    // No Lightning Lane on arrival day or on the day you fly home: a partial day doesn't justify it.
    const isArrivalDay = i === 0;
    const isFlightHomeDay = isDepartureDay(a, i, sequence.length);
    let llmp = null;
    let llMinutes = null;
    if (isParkDay && !isArrivalDay && !isFlightHomeDay) {
      fullVisits[park] = (fullVisits[park] || 0) + 1;
      if (fullVisits[park] === 1) firstVisitNo[park] = tripDayNo(a, date, i);
      if (a.lightning === 'always') llmp = true;
      else if (a.lightning === 'none') llmp = false;
      else {
        // Buy it on the days it should save each person at least LL_BUY_MINUTES of queuing.
        const pre = dayPlan(park, i, sequence.length, a, date, null, count, sequence);
        llMinutes = llMinutesSaved(pre, date);
        llmp = llMinutes >= LL_BUY_MINUTES;
      }
    }
    let flag = detectFlag(park, i, sequence.length, a, date);
    if (mkBump.bumped && mkBump.day === i) flag = mkBump.reason;
    const plan = dayPlan(park, i, sequence.length, a, date, llmp, count, sequence);
    plan.crowd = info.level;
    if (changes.some(c => c.day === i && c.chosen)) plan.chosen = true;
    else if (changes.some(c => c.day === i)) plan.moved = true;
    plan.sameParkDays = fullDayLevels.filter(x => x.park === park && x.i !== i);
    plan.llMinutes = llMinutes;
    plan.firstVisitNo = firstVisitNo[park] || null;
    return {
      park,
      date,
      crowd: info.level,
      crowdNote: info.note,
      llmp,
      llMinutes,
      plan,
      rationale: generateRationale(plan, a, date),
      flag,
    };
  });
  built._waterParks = allocation._waterParks || null;
  built._base = base;
  built._changes = changes;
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

// ---- Crowd calendar ----
// Built from rules, so it works for any year: US public holidays, school breaks, Easter, the
// summer holidays, Christmas, and UK October half term. Each date gets a level from 1 (quiet)
// to 10 (peak) and, when it's busy for a reason, a plain-English note the plan can show.
function nthWeekday(year, month, weekday, n) {
  const first = new Date(year, month, 1);
  return new Date(year, month, 1 + ((weekday - first.getDay() + 7) % 7) + (n - 1) * 7);
}
function lastWeekday(year, month, weekday) {
  const last = new Date(year, month + 1, 0);
  return new Date(year, month, last.getDate() - ((last.getDay() - weekday + 7) % 7));
}
function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(year, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
function shiftDate(d, n) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; }

// The usual level for each part of the year, outside named holidays. Calibrated to recorded
// average posted waits across the four parks (Thrill Data): March and the Christmas weeks are
// the busiest, late August and September the quietest, and summer is now only moderate.
// Weekdays matter much less than the season (about a minute either way), so they barely move it.
const SEASON = [
  // [month 0-11, from day, to day, level, note for quieter spells]
  [0, 4, 18, 4.5, null],
  [0, 19, 31, 3.5, 'Late January is one of the quieter spells of the year'],
  [1, 1, 29, 5, null],
  [2, 1, 6, 6, null],
  [2, 7, 31, 6.5, null],
  [3, 1, 19, 6.5, null],
  [3, 20, 30, 5, null],
  [4, 1, 31, 4.5, null],
  [5, 1, 10, 5.5, null],
  [5, 11, 30, 4.5, null],
  [6, 1, 31, 4.5, null],
  [7, 1, 9, 4, null],
  [7, 10, 31, 2.5, "US schools are back, so late August is one of the quietest times of year"],
  [8, 1, 30, 2, 'September is usually the quietest month of the year'],
  [9, 1, 31, 4.5, null],
  [10, 1, 30, 4.5, null],
  [11, 1, 17, 5.5, null],
  [11, 18, 31, 9, null],
];
function seasonBase(date) {
  const m = date.getMonth(), d = date.getDate();
  const row = SEASON.find(([mm, from, to]) => mm === m && d >= from && d <= to);
  return row ? { level: row[3], note: row[4] } : { level: 5, note: null };
}

// Busy periods for a year, from rules (so every year works): US public holidays, school breaks,
// Easter, Marathon Weekend, Thanksgiving, Christmas, UK October half term.
const CROWD_PERIODS = {};
function crowdPeriods(year) {
  if (CROWD_PERIODS[year]) return CROWD_PERIODS[year];
  const P = [];
  const add = (from, to, level, note) => P.push({ from: dateKey(from), to: dateKey(to), level, note });
  add(new Date(year, 0, 1), new Date(year, 0, 3), 9, 'New Year holidays');
  const marathonSun = nthWeekday(year, 0, 0, 2);
  add(shiftDate(marathonSun, -4), marathonSun, 7, 'runDisney Marathon Weekend, which brings thousands of runners and their families');
  const mlk = nthWeekday(year, 0, 1, 3);
  add(shiftDate(mlk, -2), mlk, 7, 'Martin Luther King Jr. Day weekend, a US public holiday');
  const pres = nthWeekday(year, 1, 1, 3);
  add(shiftDate(pres, -2), shiftDate(pres, 6), 8, "Presidents' Day week, when many US schools take a winter break (and close to UK February half term)");
  add(new Date(year, 2, 7), new Date(year, 3, 19), 7, 'US spring break season');
  const easter = easterSunday(year);
  add(shiftDate(easter, -8), shiftDate(easter, 1), 9, 'Easter week');
  const memorial = lastWeekday(year, 4, 1);
  add(shiftDate(memorial, -2), memorial, 7, 'Memorial Day weekend, a US public holiday');
  add(new Date(year, 5, 1), new Date(year, 5, 10), 5.5, 'the start of US summer holidays');
  add(new Date(year, 6, 3), new Date(year, 6, 5), 8, 'Fourth of July, a US public holiday');
  const labor = nthWeekday(year, 8, 1, 1);
  add(shiftDate(labor, -2), labor, 5, 'Labor Day weekend, a US public holiday');
  const columbus = nthWeekday(year, 9, 1, 2);
  add(shiftDate(columbus, -3), columbus, 6.5, "Columbus Day / Indigenous Peoples' Day weekend, a US holiday");
  const ukHalfTerm = lastWeekday(year, 9, 1);
  add(shiftDate(ukHalfTerm, -2), shiftDate(ukHalfTerm, 6), 5.5, 'UK October half term');
  const jersey = nthWeekday(year, 10, 4, 1);
  add(shiftDate(jersey, -5), shiftDate(jersey, 3), 6, '"Jersey Week", when New Jersey schools close');
  add(new Date(year, 10, 11), new Date(year, 10, 11), 6, 'Veterans Day, a US public holiday');
  const thanks = nthWeekday(year, 10, 4, 4);
  add(shiftDate(thanks, -5), shiftDate(thanks, 3), 9, 'Thanksgiving week, a US holiday');
  add(new Date(year, 11, 18), new Date(year, 11, 25), 9, 'the run-up to Christmas');
  add(new Date(year, 11, 26), new Date(year, 11, 31), 10, 'the week between Christmas and New Year, the busiest of the year');
  CROWD_PERIODS[year] = P;
  return P;
}

// What every crowd forecast is based on, shown with the plan.
const CROWD_BASIS = "Crowd forecasts come from recorded average wait times at each park in recent years (Thrill Data), adjusted for US public holidays, school breaks, runDisney weekends, festivals and party nights. They show how busy a day is likely to be compared with the rest of the year, not exact waits.";

// { level, note } for a park on a date. The note names the holiday, event or season behind it.
function crowdInfo(date, park) {
  if (!date || !isParkName(park)) return { level: null, note: null };
  const key = dateKey(date);
  const dow = date.getDay();
  const hit = crowdPeriods(date.getFullYear()).filter(p => key >= p.from && key <= p.to)
    .sort((x, y) => y.level - x.level)[0];
  const base = seasonBase(date);
  let level = Math.max(base.level, hit ? hit.level : 0);
  let note = hit && hit.level >= base.level ? hit.note : base.note;
  level += ({ 0: 0, 1: 0, 2: 0, 3: -0.3, 4: -0.3, 5: 0, 6: 0.5 })[dow];
  if (park === 'Magic Kingdom' && dow === 1) level += 0.5;   // Mondays run busiest at Magic Kingdom
  if (park === 'Magic Kingdom' && dow === 5) level -= 0.5;   // Fridays quietest
  if (park === 'EPCOT' && (dow === 5 || dow === 6) && epcotFestival(date)) level += 0.5;
  // Party nights and early closings: Magic Kingdom shuts to day guests early, so days are lighter.
  if (park === 'Magic Kingdom' && (isPartyNight(date) || earlyCloseOn(park, date))) {
    level -= 1;
    if (!hit) note = isPartyNight(date) ? 'a party night: the park closes to day guests at 6pm, which keeps day crowds lighter' : `the park closes early today (${earlyCloseOn(park, date).time}), which keeps crowds lighter`;
  }
  const final = Math.max(1, Math.min(10, Math.round(level)));
  // A quiet-season reason only makes sense on a day forecast as quieter.
  if (note && note === base.note && final > 3) note = null;
  return { level: final, note };
}

// ---- Closures (app/closures.js) ----
// The day number a family sees for this date (Day 1 = arrival), whatever free days sit between.
function tripDayNo(a, date, i) {
  if (!date || !a || !a.dates || !a.dates.start) return i + 1;
  return Math.round((parseISODate(dateKey(date)) - parseISODate(a.dates.start)) / 864e5) + 1;
}
function closureLine(c, withDates = false) {
  const fmt = (k) => parseISODate(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const when = !withDates ? '' : c.from === c.to ? `On ${fmt(c.from)}, ` : c.to ? `From ${fmt(c.from)} to ${fmt(c.to)}, ` : `From ${fmt(c.from)}, `;
  const subject = c.kind === 'early-close' ? c.park : c.kind === 'transport' ? `the ${c.name}` : `${c.name} (${c.park})`;
  const verb = c.kind === 'early-close' ? '' : 'is ';
  const text = `${subject} ${verb}${c.note}`;
  return when ? when + text : text.charAt(0).toUpperCase() + text.slice(1);
}
function closuresOn(date) {
  if (!date) return [];
  const key = dateKey(date);
  return CLOSURES.filter(c => key >= c.from && (c.to ? key <= c.to : (!c.expected || key <= c.expected)));
}
// Long closures with no confirmed reopening date, on a date after Disney's own expected window:
// the ride may well be open again, so the plan neither sends people to it nor rules it out.
function closuresUncertainOn(date) {
  if (!date) return [];
  const key = dateKey(date);
  return CLOSURES.filter(c => c.kind === 'ride' && !c.to && c.expected && key > c.expected);
}
const fmtLong = (k) => parseISODate(k).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
function closureUntil(c) {
  if (c.to) { const r = parseISODate(c.to); r.setDate(r.getDate() + 1); return `until ${r.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`; }
  return c.expectedText ? `until ${c.expectedText}` : 'with no reopening date yet';
}
function lastChanceLine(c) {
  return `${c.name} closes from ${fmtLong(c.from)} ${closureUntil(c)}, and today is your last ${c.park} day before then. Ride it today if it's on your list.`;
}
function reopenedLine(c) {
  return `${c.name} is open again today. It was closed for ${c.note.replace(/^closed for /, '')} earlier in your trip.`;
}
// Rides that close part-way through the trip, or reopen part-way through it. The last day in
// that park before a closure gets a last-chance note; the first day back after a reopening gets
// an open-again note, but only if the family was in that park while it was shut.
function markClosureWindows(days) {
  const dated = days.filter(d => d && d.date);
  if (!dated.length) return days;
  const first = dateKey(dated[0].date);
  const last = dateKey(dated[dated.length - 1].date);
  const inPark = (d, park) => d && d.date && d.plan && isParkName(d.park) && (d.park === park || d.plan.evening === park);
  days.forEach(d => { if (d && d.plan) { d.plan.lastChance = []; d.plan.reopened = []; } });
  CLOSURES.filter(c => c.kind === 'ride').forEach(c => {
    if (c.from > first && c.from <= last) {
      const before = days.filter(d => inPark(d, c.park) && dateKey(d.date) < c.from);
      if (before.length) before[before.length - 1].plan.lastChance.push(c);
    }
    if (c.to && c.to >= first && c.to < last) {
      const during = days.some(d => inPark(d, c.park) && dateKey(d.date) >= c.from && dateKey(d.date) <= c.to);
      const after = days.find(d => inPark(d, c.park) && dateKey(d.date) > c.to);
      if (during && after) after.plan.reopened.push(c);
    }
  });
  return days;
}
function isRideClosed(name, date) { return closuresOn(date).some(c => c.kind === 'ride' && c.name === name); }
// Which water parks are open on a date, from Disney's announced schedule. `confirmed` is false
// when the date is past what Disney has published, so the plan says so instead of guessing.
function waterParkStatus(date) {
  const k = dateKey(date);
  const closed = WATER_PARK_CLOSURES.filter(c => k >= c.from && (c.to === null || k <= c.to));
  const open = ['Typhoon Lagoon', 'Blizzard Beach'].filter(pk => !closed.some(c => c.park === pk));
  const horizon = parseISODate(CLOSURES_CHECKED); horizon.setDate(horizon.getDate() + WATER_PARK_HORIZON_DAYS);
  return { open, closed, confirmed: date <= horizon };
}

function earlyCloseOn(park, date) { return closuresOn(date).find(c => c.kind === 'early-close' && c.park === park) || null; }
function transportClosed(name, date) { return closuresOn(date).find(c => c.kind === 'transport' && c.name === name) || null; }
// Ride names the plan can use on a date: anything closed is left out.
function openRides(names, date) { return names.filter(n => n && !isRideClosed(n, date)); }

function estimateCrowd(date, park) {
  return crowdInfo(date, park).level;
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
  const day1NonPark = arrival === 'night' || !!a._arrivalTravel;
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
  // Landing at midday or in the evening, arrival day is a take-it-or-leave-it bonus: EPCOT, open
  // latest, if anyone has the energy. It sits outside the park rotation, so the full days still
  // get every park, and it never uses up a family's visit to a park.
  const optionalArrival = (arrival === 'midday' || arrival === 'evening') && parkDayCount >= 2;
  const rotation = optionalArrival ? parkDayCount - 1 : parkDayCount;
  let parkSequence = [];
  if (rotation <= 4) {
    parkSequence = priority.slice(0, rotation);
    // A first-timer always gets Magic Kingdom, even at the calmest pace on a short trip, unless
    // the only park day is arrival day (Magic Kingdom never goes on arrival day).
    if (a.experience !== 'returning' && rotation >= 1 && !parkSequence.includes('Magic Kingdom')
      && (rotation >= 2 || day1NonPark || optionalArrival)) {
      parkSequence[parkSequence.length - 1] = 'Magic Kingdom';
    }
  } else {
    parkSequence = [...priority];
    const remaining = rotation - 4;
    // Repeats go round the parks evenly: each extra day goes to the park with the fewest visits so
    // far, ties broken by what suits this family. On a trip of up to two weeks Magic Kingdom stops
    // at three days, so a 14-day trip is three or four of each park, not four Magic Kingdoms.
    const cap = Math.ceil(rotation / 4);
    const mkCap = numDays <= 14 ? Math.min(3, cap) : cap;
    const repeatOrder = hasYoungKids
      ? ['Magic Kingdom', 'EPCOT', 'Animal Kingdom', 'Hollywood Studios']
      : allCoasters
        ? ['Hollywood Studios', 'Magic Kingdom', 'EPCOT', 'Animal Kingdom']
        : calmOnly
          ? ['EPCOT', 'Magic Kingdom', 'Animal Kingdom', 'Hollywood Studios']
          : ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'];
    const visits = {};
    parkSequence.forEach(pk => { visits[pk] = (visits[pk] || 0) + 1; });
    for (let added = 0; added < remaining; added++) {
      const capOf = (pk) => pk === 'Magic Kingdom' ? mkCap : cap;
      const open = repeatOrder.filter(pk => (visits[pk] || 0) < capOf(pk));
      const pool = open.length ? open : repeatOrder;
      const fewest = Math.min(...pool.map(pk => visits[pk] || 0));
      const pk = pool.find(x => (visits[x] || 0) === fewest);
      visits[pk] = (visits[pk] || 0) + 1;
      parkSequence.push(pk);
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
    if (optionalArrival && dayIdx === 0) {
      allocation.push('EPCOT');
      lockedPositions[0] = 'EPCOT';
    } else if (restDayPositions.includes(dayIdx)) {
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
  let mkAnchorIdx = -1;
  if (isFirstTimer && allocation.filter(p => p === 'Magic Kingdom').length > 0) {
    // Determine the first FULL day. Day 0 is only a "full day" if they arrive in the morning
    // with no travel day. An evening/midday arrival, or a night-arrival travel day, means
    // the first full day is day 1 (0-indexed) at the earliest.
    // Magic Kingdom is never the arrival day for a first-timer, even after a morning landing:
    // the first full day is the day after arrival.
    const earliestFullDay = 1;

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
      mkAnchorIdx = firstFullDay;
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
  // The scoring above places one park at a time on its quietest days, which can bunch a park's
  // visits together (Magic Kingdom on days 2, 4, 6 and 8 with the other parks pushed to week two).
  // Rebalance by swapping park days to trade a little crowd score for a better spread.
  const fixed = new Set([...Object.keys(pinnedDays), ...Object.keys(locked)].map(Number));
  if (mkAnchorIdx >= 0) fixed.add(mkAnchorIdx);
  if (sequence[0] === 'Travel day') fixed.add(0);
  spreadParkVisits(sequence, dates, a, hasYoungKids, fixed, sensitivity);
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

// How good a park order is, lower is better: the crowd score the placement above uses, plus a cost
// for visiting the same park again too soon and for repeating a park before every park has had its
// first visit. Arrival day is a partial day, so a visit then doesn't count towards either.
const THEME_PARKS = ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'];
function sequenceCost(seq, dates, a, hasYoungKids, sensitivity, dayScore = null) {
  const n = seq.length;
  let cost = 0;
  for (let i = 0; i < n; i++) {
    const park = seq[i];
    if (!THEME_PARKS.includes(park)) continue;
    cost += dayScore ? dayScore[i][park] : (estimateCrowd(dates[i], park) || 0) * (sensitivity[park] || 0) + softPenalty(park, i, n, a, hasYoungKids) + eventPenalty(park, dates[i]);
  }
  const visits = {};
  for (let i = 1; i < n; i++) if (THEME_PARKS.includes(seq[i])) (visits[seq[i]] = visits[seq[i]] || []).push(i);
  for (const park of Object.keys(visits)) {
    const v = visits[park];
    const target = Math.min(4, (n - 1) / v.length);
    for (let k = 1; k < v.length; k++) {
      const gap = v[k] - v[k - 1];
      if (gap === 1) cost += 25;
      cost += 4 * Math.max(0, target - gap) ** 2;
    }
  }
  const seen = new Set(); let repeats = 0;
  for (let i = 1; i < n; i++) {
    const park = seq[i];
    if (!THEME_PARKS.includes(park)) continue;
    if (seen.has(park)) repeats++;
    else { cost += 10 * repeats; seen.add(park); }
  }
  return cost;
}

// Swap movable park days while it lowers the cost. Pinned, locked (water park, rest day), travel
// and first Magic Kingdom days stay put. Deterministic: same answers, same plan.
function spreadParkVisits(seq, dates, a, hasYoungKids, fixed, sensitivity) {
  const movable = [];
  for (let i = 0; i < seq.length; i++) if (!fixed.has(i) && THEME_PARKS.includes(seq[i])) movable.push(i);
  // Each park's score on each day doesn't change while we swap, so work it out once.
  const dayScore = seq.map((_, i) => Object.fromEntries(THEME_PARKS.map(park => [park,
    (estimateCrowd(dates[i], park) || 0) * (sensitivity[park] || 0) + softPenalty(park, i, seq.length, a, hasYoungKids) + eventPenalty(park, dates[i])])));
  let cost = sequenceCost(seq, dates, a, hasYoungKids, sensitivity, dayScore);
  for (let pass = 0; pass < 60; pass++) {
    let best = null;
    for (let x = 0; x < movable.length; x++) {
      for (let y = x + 1; y < movable.length; y++) {
        const i = movable[x], j = movable[y];
        if (seq[i] === seq[j]) continue;
        [seq[i], seq[j]] = [seq[j], seq[i]];
        const c = sequenceCost(seq, dates, a, hasYoungKids, sensitivity, dayScore);
        [seq[i], seq[j]] = [seq[j], seq[i]];
        if (c < cost - 0.01 && (!best || c < best.c)) best = { i, j, c };
      }
    }
    if (!best) break;
    [seq[best.i], seq[best.j]] = [seq[best.j], seq[best.i]];
    cost = best.c;
  }
  return seq;
}

// Magic Kingdom closes to day guests at 6pm on a party night, so keep extra MK days off them.
function eventPenalty(park, date) {
  if (park !== 'Magic Kingdom' || !date) return 0;
  return isPartyNight(date) || earlyCloseOn(park, date) ? 6 : 0;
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
  // Magic Kingdom is never a first-timer's arrival day, so no Magic Kingdom day is scored onto it
  // (a later safety swap would otherwise have to move it, which can bunch Magic Kingdom days up).
  if (isArrival && park === 'Magic Kingdom' && a.experience !== 'returning') penalty += 1000;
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

// ---- One set of decisions per day ----
// dayPlan() makes every decision for a day once: when you start, whether you use Early Entry,
// where the midday break is, where the evening is and how late it runs, whether Lightning Lane
// is in play, which rides to rope drop. Everything the family reads (the day's text, the
// at-a-glance row, the "Today" line, the tip, the homepage example) is written from this, so
// no part of the plan can decide differently from another.
function dayPlan(park, i, n, a, date, llmp, visitNumber, sequence = []) {
  const arrival = a.arrival || 'morning';
  const onProperty = a.property === 'on';
  const rhythm = resolveRhythm(a);
  const hopper = effectiveHopper(a) === 'yes';
  const p = a.party || {};
  const plan = {
    park, isArrival: i === 0, isDeparture: isDepartureDay(a, i, n), arrival, onProperty, rhythm, hopper,
    ll: llmp === true, singlePassOk: a.lightning !== 'none' && llmp === true,
    visitNumber, repeat: visitNumber > 1, intensity: a.intensity,
    earlyEvenings: a.evenings === 'early', lateEvenings: a.evenings === 'late',
    party: { adults: p.adults || 0, teens: p.teens || 0, kids: p.kids || 0, under3: p.under3 || 0 },
    resort: onProperty ? a.resort : null, transport: onProperty ? null : a.offPropertyTransport,
    start: null, earlyEntry: false, midday: null, evening: null, until: null, partyNight: null, rope: null,
    date, closures: [], closesEarly: null,
  };
  if (!isParkName(park)) return plan;
  plan.partyNight = park === 'Magic Kingdom' ? partyKind(date) : null;
  plan.closesEarly = earlyCloseOn(park, date);
  const shortArrival = plan.isArrival && (arrival === 'midday' || arrival === 'evening');
  if (shortArrival) {
    plan.optional = true;                                  // take it or leave it: nothing depends on it
    plan.start = arrival;                                  // 'midday' | 'evening' arrival visit
    plan.evening = arrival === 'evening' || !plan.earlyEvenings ? park : null;
  } else if (plan.isArrival) {
    plan.start = 'lunch';                                  // landed in the morning: in by lunch
  } else if (plan.isDeparture) {
    plan.start = rhythm === 'late' ? 'late' : 'checkout';  // flight home later today
  } else {
    plan.start = rhythm === 'late' ? 'late' : 'early';
  }
  plan.earlyEntry = onProperty && (plan.start === 'early' || plan.start === 'checkout');
  if (!plan.isArrival && !plan.isDeparture) {
    if (rhythm === 'split') {
      plan.midday = onProperty ? 'resort' : a.offPropertyTransport === 'rental' ? 'hotel' : 'park';
      if (hopper) plan.evening = hopEvening(park, i, a, date, sequence);
      else plan.evening = park === 'Animal Kingdom' ? null : park; // no hopper: back to the same park
    } else if (rhythm === 'morning') {
      plan.midday = 'leave';
      plan.evening = null;
    } else {
      plan.evening = park;
      if (plan.repeat && hopper && visitNumber !== 3) plan.evening = hopEvening(park, i, a, date, sequence) || park;
    }
  }
  // A park that closes early today has no evening: hop elsewhere if you can, otherwise the evening is free.
  if (plan.evening && earlyCloseOn(plan.evening, date)) {
    plan.evening = plan.evening !== park && hopper ? ['EPCOT', 'Hollywood Studios', 'Magic Kingdom'].find(c => c !== park && !earlyCloseOn(c, date)) || null : null;
  }
  if (plan.evening) {
    plan.until = plan.earlyEvenings ? '8pm'
      : plan.evening === 'Magic Kingdom' && partyKind(date) ? '6pm'
      : plan.evening === 'Animal Kingdom' ? 'ak-close' : 'close';
  }
  if ((plan.start === 'early' || plan.start === 'checkout') && !plan.repeat) {
    plan.rope = ropeDropPlan(park, a.intensity, plan.earlyEntry, date);
  }
  // What's closed that touches this day: rides in today's parks, the Skyliner if it's how you'd
  // travel, and early closings.
  const parksToday = [park, plan.evening].filter(Boolean);
  plan.closures = closuresOn(date).filter(c =>
    (c.kind === 'ride' && parksToday.includes(c.park)) ||
    (c.kind === 'early-close' && c.park === park) ||
    (c.kind === 'transport' && c.name === 'Skyliner' && onProperty && isResortSkyliner(a.resort) && parksToday.some(pk => /skyliner/.test(getResortTransport(a.resort, pk) || ''))));
  return plan;
}

// Rope-drop candidates per park, and whether each runs during Early Theme Park Entry (resort
// guests get in 30 minutes before opening). From Disney's Early Entry list, checked 2026:
// at Magic Kingdom only Fantasyland and Tomorrowland open early, and TRON isn't included.
const ROPE_DROP = {
  'Magic Kingdom': [
    { id: 'sevendwarfs', name: 'Seven Dwarfs Mine Train', ee: true, land: 'Fantasyland' },
    { id: 'tron', name: 'TRON Lightcycle / Run', ee: false, land: 'Tomorrowland' },
    { id: 'tiana', name: "Tiana's Bayou Adventure", ee: false, land: 'Frontierland' },
    { id: 'peterpan', name: "Peter Pan's Flight", ee: true, land: 'Fantasyland' },
    { id: 'spacemountain', name: 'Space Mountain', ee: true, land: 'Tomorrowland' },
    { id: 'bigthunder', name: 'Big Thunder Mountain', ee: false, land: 'Frontierland' },
    { id: 'pirates', name: 'Pirates of the Caribbean', ee: false, land: 'Adventureland' },
  ],
  'EPCOT': [
    { id: 'guardians', name: 'Guardians of the Galaxy', ee: true },
    { id: 'remy', name: "Remy's Ratatouille", ee: true },
    { id: 'frozen', name: 'Frozen Ever After', ee: true },
    { id: 'testtrack', name: 'Test Track', ee: true },
  ],
  'Hollywood Studios': [
    { id: 'slinky', name: 'Slinky Dog Dash', ee: true },
    { id: 'rise', name: 'Rise of the Resistance', ee: true },
    { id: 'mmrr', name: "Mickey & Minnie's Runaway Railway", ee: true },
  ],
  'Animal Kingdom': [
    { id: 'fop', name: 'Flight of Passage', ee: true },
    { id: 'navi', name: "Na'vi River Journey", ee: true },
    { id: 'everest', name: 'Expedition Everest', ee: true },
    { id: 'safari', name: 'Kilimanjaro Safaris', ee: false },
  ],
};

// { early: rides for the Early Entry half hour, open: rides for the regular opening, earlyEntry }
function ropeDropPlan(park, intensity, earlyEntry, date = null) {
  const base = (ROPE_DROP[park] || []).filter(r => !isRideClosed(r.name, date));
  const list = filterByThrill(base, intensity);
  const src = list.length ? list : base;
  if (earlyEntry) {
    return { early: src.filter(r => r.ee).slice(0, 2).map(r => r.name), open: src.filter(r => !r.ee).slice(0, 1).map(r => r.name), earlyEntry: true };
  }
  // Without Early Entry, resort guests are already queuing in the Early Entry lands when the
  // gates open, so start with headliners that only open at the regular time, away from those
  // lands, and keep the second ride in the same part of the park.
  const eeLands = new Set(src.filter(r => r.ee && r.land).map(r => r.land));
  const order = [...src.filter(r => !r.ee && !eeLands.has(r.land)), ...src.filter(r => !r.ee && eeLands.has(r.land)), ...src.filter(r => r.ee)];
  if (!order.length) return { early: [], open: [], earlyEntry: false };
  const first = order[0];
  const rest = order.slice(1);
  const second = rest.find(r => first.land && r.land === first.land) || rest[0];
  return { early: [], open: [first, second].filter(Boolean).map(r => r.name), earlyEntry: false };
}

// How to reach the park for an early start, relative to opening (times change by park and season).
function transportLine(plan) {
  const park = plan.park;
  const before = plan.earlyEntry ? 'Early Entry' : 'opening';
  if (plan.onProperty && plan.resort) {
    if (isResortWalkable(plan.resort, park)) return `You can walk to ${park} from ${plan.resort}: leave about 20 minutes before ${before}.`;
    const t = getResortTransport(plan.resort, park);
    if (t === 'monorail-walk' || t === 'monorail-bus') return `Monorail to ${park} from ${plan.resort}: it starts running about an hour before ${before}, so take one of the first.`;
    if ((t === 'skyliner' || t === 'walk-skyliner') && transportClosed('Skyliner', plan.date)) return `The Skyliner is closed for maintenance today, so take Disney's free bus from ${plan.resort} to ${park}: buses start about an hour before ${before}, so take one of the first.`;
    if (t === 'skyliner' || t === 'walk-skyliner') return `Skyliner from ${plan.resort}: it starts about an hour before ${before}, so join the line early.`;
    if (t === 'boat') return `Boat from ${plan.resort} to ${park}: the first boats run about an hour before ${before}.`;
    return `Bus to ${park} from ${plan.resort}: buses start about an hour before ${before}, so take one of the first.`;
  }
  if (plan.onProperty) return `Resort buses start about an hour before ${before}, so take one of the first.`;
  const mk = park === 'Magic Kingdom';
  if (plan.transport === 'rental') return mk ? 'Drive to Magic Kingdom: leave 90 minutes before opening, because you park at the Ticket and Transportation Center and take the monorail or ferry from there.' : `Drive to ${park}: leave 60 to 75 minutes before opening.`;
  if (plan.transport === 'rideshare') return `Book the Uber or Lyft ${mk ? 'an hour' : '45 minutes'} before opening.`;
  if (plan.transport === 'mears') return `Check your shuttle's first pickup and take the one that gets you to ${park} before opening.`;
  if (plan.transport === 'walk') return `Hotel shuttle to ${park}: check the schedule and take the earliest one; shuttle times are fixed.`;
  return '';
}

// The one decision about how to start each day. Every part of the plan (the day's headline,
// morning, tip, the strategy and the summary) reads this, so they can't disagree.
//   arrival / departure: partial days. late: the family chose late starts, so no early advice.
//   push: first full visit, early start, with a rope-drop plan.
//   revisit: a repeat visit, no rush. revisit-busy: a repeat visit on a busy day, so go early
//   only if a ride is still on the list.
function dayPace(plan) {
  if (!plan || !isParkName(plan.park)) return null;
  if (plan.isArrival) return 'arrival';
  if (plan.isDeparture) return 'departure';
  if (plan.start === 'late') return 'late';
  if (!plan.repeat) return 'push';
  return (plan.crowd || 0) >= 7 ? 'revisit-busy' : 'revisit';
}
const BUSY_REVISIT_LEAD = "Today's forecast is busy. If a ride is still on your list, be there for opening and do it first; if not, come in after the morning rush. ";

function generateRationale(plan, a, date) {
  const park = plan.park;
  const hasYoungKids = plan.party.kids > 0 || plan.party.under3 > 0;
  const onProperty = plan.onProperty;
  if (park === 'Travel day') {
    const next = typeof a._arrivalTravel === 'string' ? a._arrivalTravel : null;
    return {
      headline: next ? `Arrival day. No park tonight: settle in, ready for ${next} tomorrow.` : "Arrival day. You're getting in late, so no parks tonight.",
      morning: "Travel.",
      afternoon: onProperty ? "Land, get to the resort, check in. If you're early enough, drop bags and explore the resort grounds." : "Land, collect the car or your transfer, and check in at your hotel.",
      evening: onProperty ? `Dinner somewhere relaxed at the resort. Early to bed: ${next ? `${next} is tomorrow` : 'the real trip starts tomorrow'}.` : "Dinner near your hotel. Early night.",
    };
  }
  const cool = weatherSeason(date) === 'cool';
  if (park === 'Water park') {
    // Which park, from Disney's announced schedule, not from the family.
    const wp = date ? waterParkStatus(date) : { open: [], closed: [], confirmed: false };
    const fmt = (k) => parseISODate(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    let headline;
    if (wp.confirmed && wp.open.length === 1) {
      const shut = wp.closed[0];
      const reopens = shut.to ? (() => { const r = parseISODate(shut.to); r.setDate(r.getDate() + 1); return fmt(dateKey(r)); })() : null;
      headline = `${wp.open[0]} day. It's the water park open on your dates: ${shut.park} is closed for refurbishment${reopens ? ` and reopens on ${reopens}` : ', and Disney hasn\'t announced when it reopens'}.`;
    } else if (wp.confirmed && wp.open.length === 2) {
      headline = "Water park day. Both are open, so take your pick: Typhoon Lagoon for the wave pool and theming, Blizzard Beach for the slides.";
    } else if (wp.confirmed && !wp.open.length) {
      headline = "Water park day, but Disney's schedule has both water parks closed on this date. Swap it for a rest day or a park.";
    } else {
      headline = `Water park day. Disney hasn't published its water park schedule for your dates yet${wp.open.length ? `; as things stand, ${wp.open.join(' and ')} ${wp.open.length > 1 ? 'are' : 'is'} open` : ''}. Check closer to the time.`;
    }
    const late = plan.rhythm === 'late';
    return {
      headline,
      morning: late
        ? "Roll in mid-morning: the opening rush has thinned by then. Wear swimwear under your clothes."
        : "Arrive around opening — slides queue up faster than rides do, so the early-morning advantage is real. Wear swimwear under your clothes.",
      afternoon: cool
        ? "The water is heated, but the air can feel cool at this time of year, so pack something warm for when you get out. Disney closes its water parks on cold days, sometimes at short notice: if that happens, open this day and switch it to a rest day or a park. Cabana hire (~$300+) is the splurge that makes this a different experience."
        : "Stay through the heat — the water keeps everyone cool and queues are shortest mid-afternoon. Cabana hire (~$300+) is the splurge that makes this a different experience.",
      evening: plan.earlyEvenings || plan.rhythm === 'morning' || a.hopper !== 'yes'
        ? "Most families are done after a water park. Head back for a quiet dinner and an early night."
        : "Most families are done after a water park, out by 4 or 5pm for a quieter night. If energy's holding up, your Park Hopper lets you head to a park for the evening.",
    };
  }
  if (park === 'Rest day') {
    const t = a.restDayType || 'full';
    if (t === 'morning') {
      return {
        headline: "Rest day — morning off, evening park visit.",
        morning: "Sleep in. Pool morning.",
        afternoon: `Late lunch at the ${plan.onProperty ? 'resort' : 'hotel'}. Get ready for an evening park trip.`,
        evening: plan.earlyEvenings
          ? "A few hours at Magic Kingdom or Hollywood Studios from late afternoon, out by 8pm: a couple of rides and dinner."
          : "Evening at Magic Kingdom or Hollywood Studios — fireworks viewing, a few rides on the way out.",
      };
    }
    if (t === 'evening') {
      return {
        headline: "Half-day park — morning only, then rest.",
        morning: plan.rhythm === 'late' ? `The park nearest your ${plan.onProperty ? 'resort' : 'hotel'} from late morning. Out by 2pm.` : `Rope drop the park nearest your ${plan.onProperty ? 'resort' : 'hotel'}. Out by 1pm.`,
        afternoon: "Pool afternoon.",
        evening: plan.onProperty ? (hasYoungKids ? "Early dinner at the resort." : "Resort dinner or a quiet meal out.") : (hasYoungKids ? "Early dinner near your hotel." : "A quiet dinner near your hotel."),
      };
    }
    return {
      headline: "Rest day. The smartest day of the trip.",
      morning: `Sleep in. Pool morning. ${(plan.party.kids || 0) + (plan.party.under3 || 0) + (plan.party.teens || 0) > 0 ? 'Everyone will thank you, and' : 'You will thank yourselves, and'} the next park day will go better.`,
      afternoon: `Disney Springs if you want to be out: free entry, decent food. Otherwise stay at the ${plan.onProperty ? 'resort' : 'hotel'}.`,
      evening: hasYoungKids ? "Early dinner, early night. Reset for the next park day." : plan.onProperty ? "Resort restaurant, or somewhere off-property for something different." : "Dinner somewhere relaxed near your hotel.",
    };
  }
  const crowd = date ? estimateCrowd(date, park) : null;
  const dayName = date ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][date.getDay()] : null;
  return {
    headline: buildHeadline(plan, crowd, dayName),
    morning: buildMorning(plan),
    afternoon: buildAfternoon(plan, cool),
    evening: buildEvening(plan),
    eveningPark: plan.evening && plan.evening !== park ? plan.evening : null,
  };
}

const VISIT_ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];
const visitOrdinal = (n) => VISIT_ORDINAL[n - 1] || `Visit ${n}:`;

function buildHeadline(plan, crowd, dayName) {
  const { park, visitNumber } = plan;
  const hasYoungKids = plan.party.kids > 0 || plan.party.under3 > 0;
  const children = hasYoungKids;
  const busyNow = (plan.crowd != null ? plan.crowd : crowd) >= 7;
  if (plan.start === 'evening') return busyNow
    ? `Arrival day, and tonight is optional. ${park} is forecast busy tonight, so if you go, keep it to a wander and dinner. If not, settle in: nothing in the plan depends on it.`
    : `Arrival day, and tonight is optional. If anyone still has the energy, ${park} is easy to dip into for an evening. If not, settle in: nothing in the plan depends on it.`;
  if (plan.start === 'midday') return busyNow
    ? `Arrival day, and the afternoon is optional. ${park} is forecast busy today, so if you go, keep it to a few easy hours. If not, settle in: nothing in the plan depends on it.`
    : `Arrival day, and the afternoon is optional. ${park} is there if you're up for a few easy hours. If not, settle in: nothing in the plan depends on it.`;
  if (plan.isArrival) {
    if (park === 'Animal Kingdom') return "An easy first day. Animal Kingdom closes earlier than the others, and a half-day here is the gentlest landing.";
    if (park === 'EPCOT') return "EPCOT works as an arrival day in a way the others don't — World Showcase doesn't demand the early start, you can leave whenever you've had enough.";
    return "Arrival day. We've kept it light — get your bearings, plan the real day tomorrow.";
  }
  if (plan.isDeparture) return plan.chosen ? "Last day. You're out by mid-afternoon to make the flight, so treat it as a half-day." : "Last day. Out by mid-afternoon to make the flight, so we've put a park here that doesn't punish a half-day.";
  // Why this day, stated only as far as it's true. A day the family chose, or that moved to make
  // room, never claims Wished picked it; a "quietest" claim is checked against their other days.
  const level = plan.crowd != null ? plan.crowd : crowd;
  const others = plan.sameParkDays || [];
  const word = (l) => l <= 3 ? 'quieter' : l <= 5 ? 'moderate' : l <= 7 ? 'busy' : 'peak';
  let crowdLead = '';
  if (level != null && dayName) {
    if (plan.chosen) {
      const ref = others.length ? others.reduce((m, o) => (o.level < m.level ? o : m), others[0]) : null;
      crowdLead = `You chose ${dayName} for ${park}. ` + (ref && ref.level < level
        ? `It's forecast busier than your other ${park} ${others.length > 1 ? 'days' : 'day'}: Day ${ref.day} is ${word(ref.level)}. `
        : ref && ref.level > level ? `It's forecast quieter than your other ${park} ${others.length > 1 ? 'days' : 'day'}. ` : level >= 8 ? "It's forecast busy. " : '');
    } else if (plan.moved) {
      crowdLead = `This day moved to make room for your change. `;
    } else if (others.length && others.every(o => o.level > level)) {
      crowdLead = `${dayName} is the quietest of your ${park} days. `;
    } else if (!others.length && level <= 3) {
      crowdLead = `${dayName} is forecast quieter than most days for ${park}. `;
    } else if (level >= 8) {
      crowdLead = `${dayName} is forecast busy at ${park}. `;
    }
  }
  if (plan.repeat && visitNumber >= 4) return crowdLead + `${visitOrdinal(visitNumber)} ${park} day. You know the park well by now, so this one is yours to shape.`;
  if (plan.repeat && visitNumber === 3) {
    if (park === 'Magic Kingdom') return crowdLead + "Third Magic Kingdom day. No list to get through now: this one is for favourites and the things you spotted on the way past.";
    if (park === 'EPCOT') return crowdLead + `Third EPCOT day. Treat it as a slow one: food, the pavilion films${plan.evening === 'EPCOT' && plan.until !== '8pm' ? ', and the lagoon in the evening' : ''}.`;
    if (park === 'Hollywood Studios') return crowdLead + "Third Hollywood Studios day. This is your re-ride day: you know which ones were worth it.";
    return crowdLead + `Third ${park} day. Go slowly and see the parts you've walked past.`;
  }
  if (plan.repeat) {
    if (park === 'Magic Kingdom') return crowdLead + "Second Magic Kingdom day, and there's still plenty to do.";
    if (park === 'EPCOT') return crowdLead + "Second EPCOT day. The first wasn't enough — this one's for everything you didn't get to.";
    if (park === 'Hollywood Studios') return crowdLead + "Second Hollywood Studios day — usually because the first was too short to do Galaxy's Edge properly.";
    return crowdLead + `Second ${park} day. Whatever you missed last time, this is your shot.`;
  }
  if (park === 'Magic Kingdom') {
    if (hasYoungKids) return crowdLead + "Magic Kingdom is the deepest park you'll visit. Front-load it while everyone's fresh.";
    if (plan.intensity === 'all') return crowdLead + "The headliner day. Tron, Space Mountain, Big Thunder, Seven Dwarfs — all worth queueing for.";
    return crowdLead + (plan.evening === 'Magic Kingdom' && plan.until === 'close' ? "The iconic day. The castle, the parade, the fireworks." : "The iconic day. The castle, the parade and the classic rides.");
  }
  if (park === 'EPCOT') return crowdLead + "EPCOT rewards a longer, slower day. The big rides at the front of the park in the morning, then drift into World Showcase.";
  if (park === 'Hollywood Studios') {
    if (plan.intensity === 'split' && children) return crowdLead + "The most ride-dense park in Walt Disney World, and the one Rider Switch was made for.";
    if (plan.intensity === 'calm') return crowdLead + "Galaxy's Edge, Toy Story Land, and Mickey & Minnie's Runaway Railway carry it for a calmer party.";
    return crowdLead + "Hollywood Studios is the most ride-dense park in Walt Disney World and the most punishing if you don't plan.";
  }
  if (park === 'Animal Kingdom') return crowdLead + "Animal Kingdom closes earlier and feels different — it's a park designed to be wandered.";
  return crowdLead;
}

function buildMorning(plan) {
  const { park, visitNumber } = plan;
  const show = plan.party.kids > 0 || plan.party.under3 > 0;
  const h = (name) => withHeight(name, show);
  if (plan.start === 'evening') return "Travelling. You land in the afternoon, so allow two to three hours from landing to your door: passport control, bags and the drive.";
  if (plan.start === 'midday') return `Travelling. You land around midday, so allow two to three hours from landing to your door: passport control, bags and the drive. Check in and drop your bags at the ${plan.onProperty ? 'resort' : 'hotel'}.`;
  if (plan.start === 'lunch') return "Get to the park around lunch. Don't try to do too much.";
  const llTargets = plan.ll ? openRides(getLLTargets(park, plan.intensity), plan.date) : [];
  const singlePick = plan.singlePassOk ? getSinglePassPick(park, plan.intensity) : null;
  const single = singlePick && !isRideClosed(singlePick, plan.date) ? singlePick : null;
  if (plan.repeat) {
    const llLine = llTargets.length
      ? ` Save Multi Pass for ${llTargets.slice(0, 2).map(h).join(' and ')}.${single ? ` ${h(single)} isn't on Multi Pass. Ride it on standby, or buy its Single Pass if you'd rather skip the queue.` : ''}${riderSwitchLine([...llTargets.slice(0, 2), single].filter(Boolean), plan)}`
      : '';
    const lateLead = plan.start === 'late' ? 'Late start today: arrive around 11am. ' : dayPace(plan) === 'revisit-busy' ? BUSY_REVISIT_LEAD : '';
    if (visitNumber >= 4) return `${lateLead}${visitOrdinal(visitNumber)} visit to ${park}, so no plan needed: favourites first, then wherever the day takes you.${llLine}`;
    if (visitNumber === 3) {
      if (park === 'Magic Kingdom') return `${lateLead}Start in the land you liked most and work outwards from there.${llLine}`;
      if (park === 'EPCOT') return `${lateLead}Start with the ride you'd most like another go on, then take the pavilions slowly.${llLine}`;
      if (park === 'Hollywood Studios') return `${lateLead}Start with your favourite from the last two visits, then fill the gaps.${llLine}`;
      return `${lateLead}A slow morning: the safari again, and anything you walked past last time.${llLine}`;
    }
    if (park === 'Magic Kingdom') return `${lateLead}You've had your first Magic Kingdom day, so this one is for anything that got away last time, then your favourites.${llLine}`;
    if (park === 'EPCOT') return `${lateLead}You've had a first go at EPCOT, so today is for the rides and pavilions you skipped, and the festival booths.${llLine}`;
    if (park === 'Hollywood Studios') return `${lateLead}You've seen the park once, so go back for anything that got away last time, then re-ride your favourites.${llLine}`;
    return `${lateLead}Second time here, so head for whatever you ran out of time for, then the trails at your own pace.${llLine}`;
  }
  if (plan.start === 'late') {
    const picks = openRides(getLLTargets(park, plan.intensity), plan.date).slice(0, 2);
    if (plan.ll) return `Late start today — arrive around 11am. Skip rope drop and use Multi Pass for ${picks.map(h).join(' and ') || 'the headliners'}.${riderSwitchLine(picks, plan)}`;
    return `Late start today — arrive around 11am and skip rope drop. Ride ${picks.map(h).join(' and ') || 'the headliners'} in the last two hours, when standby queues fall.${riderSwitchLine(picks, plan)}`;
  }
  const rope = plan.rope || { early: [], open: [] };
  const named = [...rope.early, ...rope.open];
  const checkout = plan.start === 'checkout' ? 'Check out first and leave your bags with the hotel. ' : '';
  const t = transportLine(plan);
  let prose = checkout + (t ? `${t} ` : `Be at the gate ${plan.earlyEntry ? '30 minutes before Early Entry' : '45 minutes before opening'}. `);
  if (rope.earlyEntry && rope.early.length) {
    prose += `Early Entry gives you 30 minutes before everyone else: ride ${rope.early.map(h).join(', then ')}.`;
    if (rope.open.length) prose += ` ${rope.open.map(h).join(' and ')} ${rope.open.length > 1 ? "aren't" : "isn't"} part of Early Entry, so head there when the rest of the park opens.`;
  } else {
    prose += `Rope drop targets: ${rope.open.map(h).join(', then ')}.`;
    if (!plan.onProperty && rope.open.length) {
      const ee = rope.open.filter(n => (ROPE_DROP[park] || []).some(r => r.name === n && r.ee));
      if (ee.length === rope.open.length) prose += ' Resort guests get in 30 minutes before you, so expect queues to have started.';
    }
  }
  const ll = llTargets.filter(x => !named.includes(x));
  if (ll.length) {
    prose += ` Multi Pass priority: ${ll.slice(0, 2).map(h).join(' and ')}.`;
    named.push(...ll.slice(0, 2));
    if (single && !named.some(x => single.startsWith(x.split(' ')[0]))) { prose += ` ${h(single)} isn't on Multi Pass. Ride it on standby, or buy its Single Pass if you'd rather skip the queue.`; named.push(single); }
  } else if (!plan.ll && plan.start === 'early') {
    prose += ' Without Lightning Lane the first 90 minutes are everything.';
  }
  prose += riderSwitchLine(named, plan);
  return prose;
}

function buildAfternoon(plan, cool) {
  const { park, visitNumber } = plan;
  const gentle = plan.intensity === 'family' || plan.intensity === 'calm';
  if (plan.start === 'evening') return `Check in at the ${plan.onProperty ? 'resort' : 'hotel'}, eat early, and see how everyone feels.`;
  if (plan.start === 'midday') return `If you're going, get to ${park} by mid-afternoon and pick one or two rides on standby.`;
  if (plan.isDeparture) return "Hit the things you missed, then go.";
  const back = plan.evening === park ? `come back to ${park} this evening` : plan.evening ? `you'll head out again this evening, but to ${plan.evening} rather than back here` : 'the evening is yours';
  if (plan.midday === 'resort' || plan.midday === 'hotel') {
    const where = plan.midday === 'resort' ? 'the resort' : 'your hotel';
    const extra = plan.midday === 'hotel' ? ' Keep your parking receipt: one fee covers every Disney park that day.' : '';
    if (cool) return `Back to ${where} from about 1pm for lunch and a proper rest, so everyone has the legs for later. Then ${back}.${extra}`;
    return `Back to ${where} from about 1pm — pool, lunch, a proper break through the hottest hours. Then ${back}.${extra}`;
  }
  if (plan.midday === 'park') {
    return `Take your break in the park from about 1pm: a long sit-down lunch and an indoor show, because a trip back to the hotel and back again takes too long without a car. Then ${back}.`;
  }
  if (plan.midday === 'leave') return "Head back by early afternoon. Lunch and the pool at your hotel, and the rest of the day is yours.";
  if (plan.repeat && visitNumber >= 4) return "Keep the afternoon loose: re-rides, a long lunch, or an early finish.";
  if (plan.repeat && visitNumber === 3) {
    if (park === 'Magic Kingdom') return "A slower afternoon: a show, a long lunch, and the shops on Main Street before the evening crowds.";
    if (park === 'EPCOT') return "Pick a World Showcase country you haven't eaten in yet and have a long lunch there.";
    if (park === 'Hollywood Studios') return "Take it slower this afternoon: Galaxy's Edge for food and a wander, then Toy Story Land as the day cools.";
    if (park === 'Animal Kingdom') return "Animal Kingdom is the easiest park to leave early. Head back for the pool, or stay for the trails you haven't done.";
  }
  if (plan.repeat) {
    if (park === 'Magic Kingdom') return `Afternoon is for the corners you skipped: ${andList(openRides(['the People Mover', 'Pirates of the Caribbean', 'Jungle Cruise'], plan.date))}, and a slower wander through the lands you rushed first time.`;
    if (park === 'EPCOT') return "Work the World Showcase pavilions you didn't reach last time — and on this visit, actually sit down to eat in one.";
    if (park === 'Hollywood Studios') return "Re-ride your favourites as the afternoon lines settle, and catch a show you missed — Indiana Jones or the Frozen sing-along.";
    if (park === 'Animal Kingdom') return "A slower afternoon: the animal trails you didn't reach, at the park's own unhurried pace.";
  }
  if (plan.isArrival) {
    if (park === 'Magic Kingdom') return `Hit the lower-demand rides: ${andList(openRides(['Haunted Mansion', 'Pirates of the Caribbean', 'the People Mover'], plan.date))}.`;
    if (park === 'EPCOT') return "Afternoon is World Showcase time. Walk it counter-clockwise from Mexico.";
    if (park === 'Hollywood Studios') return "Toy Story Land and Galaxy's Edge on standby, at whatever pace suits the first day.";
    return "Animal trails in the afternoon — Maharajah Jungle Trek and Gorilla Falls.";
  }
  if (park === 'Magic Kingdom') return plan.ll ? "Use the rest of your Multi Pass slots mid-afternoon. If you're booking a sit-down lunch, 11am beats the midday rush." : `Hit the lower-demand rides: ${andList(openRides(['Haunted Mansion', 'Pirates of the Caribbean', 'the People Mover'], plan.date))}. If you're booking a sit-down lunch, 11am beats the midday rush.`;
  if (park === 'EPCOT') return "Afternoon is World Showcase time. Walk it counter-clockwise from Mexico.";
  if (park === 'Hollywood Studios') {
    if (gentle) return plan.ll ? "Galaxy's Edge in the afternoon. Use remaining Multi Pass slots on Toy Story Mania or Alien Swirling Saucers." : "Galaxy's Edge in the afternoon. It's as much a place to walk round as a set of rides, so it suits the hottest hours.";
    return plan.ll ? "Galaxy's Edge in the afternoon. Use remaining Multi Pass slots on Tower of Terror or Rock 'n' Roller Coaster." : "Galaxy's Edge in the afternoon. Tower of Terror queues actually drop after lunch.";
  }
  if (park === 'Animal Kingdom') return "Animal trails in the afternoon — Maharajah Jungle Trek and Gorilla Falls.";
  return "";
}

function buildEvening(plan) {
  const park = plan.park;
  const gentle = plan.intensity === 'family' || plan.intensity === 'calm';
  const show = plan.party.kids > 0 || plan.party.under3 > 0;
  const h = (name) => withHeight(name, show);
  const by8 = plan.until === '8pm';
  if (plan.start === 'evening') return park === 'EPCOT'
    ? `Optional: an evening at EPCOT. Wander World Showcase and pick a ride or two on standby${by8 ? ', back by 8pm' : ''}, or skip it and get an early night.`
    : `Optional: an evening at ${park}. Pick a ride or two on standby${by8 ? ', back by 8pm' : ''}, or skip it and get an early night.`;
  if (plan.start === 'midday') return by8 || !plan.evening ? 'Head back by 8pm and get an early night.' : "Stay as long as everyone's enjoying it, then an early night.";
  if (plan.isArrival) return plan.onProperty ? "Dinner at the resort or somewhere off-park. Early to bed." : "Dinner near your hotel. Early to bed.";
  if (plan.isDeparture) return "";
  if (!plan.evening) {
    if (plan.closesEarly) return `${park} closes early today, at ${plan.closesEarly.time}, so there's no evening here: dinner ${plan.onProperty ? 'at the resort' : 'near your hotel'} or Disney Springs instead.`;
    if (plan.midday === 'leave') return 'A free evening: dinner near your hotel, or Disney Springs if you want to be out.';
    if (plan.rhythm === 'split' && park === 'Animal Kingdom') return `Animal Kingdom closes early, so the evening is yours: dinner ${plan.onProperty ? 'at the resort' : 'near your hotel'} or Disney Springs.`;
    return '';
  }
  const ev = plan.evening;
  if (ev !== park) {
    // Evening in a different park (Park Hopper).
    if (plan.rhythm === 'split') {
      const mkRides = plan.intensity === 'calm' ? andList(openRides(["Peter Pan's Flight", 'Haunted Mansion', 'Pirates of the Caribbean'], plan.date))
        : plan.intensity === 'family' ? `${h('Big Thunder Mountain')}, ${h('Seven Dwarfs Mine Train')} and Peter Pan's Flight`
        : `${h('Seven Dwarfs Mine Train')}, ${h('Space Mountain')} and ${h('Big Thunder Mountain')}`;
      const reason = by8 ? {
        'EPCOT': gentle ? `Ride Frozen Ever After or Remy's Ratatouille, then dinner in World Showcase. Head back by 8pm.` : `Ride ${h('Test Track')} or Frozen Ever After on the way in, then dinner in World Showcase. Head back by 8pm.`,
        'Magic Kingdom': `Ride ${mkRides} as the queues drop, and head back by 8pm.`,
        'Hollywood Studios': gentle ? `Galaxy's Edge and Toy Story Land at golden hour, then back by 8pm.` : `Galaxy's Edge at golden hour, then ${h('Tower of Terror')} before you head back by 8pm.`,
      }[ev] : {
        'EPCOT': gentle ? "Ride Frozen Ever After or Remy's Ratatouille, then dinner around World Showcase and the nighttime show to finish." : `Ride ${h('Test Track')} or Frozen Ever After on the way in, then dinner around World Showcase and the nighttime show to finish.`,
        'Magic Kingdom': plan.until === '6pm' ? `Magic Kingdom closes to day guests at 6pm tonight for a party, so it's a short visit: ride ${mkRides} and be out by 6.` : `Cooler and lit up at night — ride ${mkRides} as queues drop, then the Happily Ever After fireworks to close.`,
        'Hollywood Studios': gentle ? `Galaxy's Edge lit up after dark — ride ${h('Rise of the Resistance')} or Mickey & Minnie's Runaway Railway in the final hour, and Fantasmic if it's running.` : `Galaxy's Edge lit up after dark — ride ${h('Rise of the Resistance')} or ${h('Tower of Terror')} in the final hour, and Fantasmic if it's running.`,
      }[ev];
      return `Hop to ${ev} from around 5pm. ${reason || 'A fresh park for the evening.'} The Park Hopper on your tickets lets you hop over once you've tapped into your first park.`;
    }
    return `Park hopper move: from 5pm, hop to ${ev} for the evening — ${by8 ? { 'EPCOT': 'World Showcase and dinner, back by 8pm', 'Magic Kingdom': 'a couple of rides as the queues drop, back by 8pm', 'Hollywood Studios': "Galaxy's Edge at golden hour, back by 8pm" }[ev] : getEveningHopReason(ev)}.`;
  }
  // Evening in the same park.
  const returning = plan.midday ? `Back in from about 5pm. ` : '';
  if (by8) {
    if (park === 'Animal Kingdom') return `${returning}Park closes earlier here anyway — you're out by 7 or 8.`;
    return `${returning}You're heading out before the closing show. Focus on rides you want to repeat — queues drop in the final hours, and you're done by 8pm.`;
  }
  if (park === 'Magic Kingdom') {
    if (plan.until === '6pm') {
      const name = plan.partyNight === 'christmas' ? 'Christmas Party' : 'Halloween Party';
      return `Tonight is a ${name} night — the park closes to day-ticket guests at 6pm and the regular fireworks don't run. Be out by 6, or you'll need a separate party ticket. Save the fireworks for another evening.`;
    }
    return returning + (plan.lateEvenings || plan.rhythm === 'rope' || plan.rhythm === 'split' ? "Stay for Happily Ever After fireworks — find a viewing spot on the hub grass 60 to 90 minutes before it starts." : "Watch fireworks if you can.");
  }
  if (park === 'Hollywood Studios') return returning + (plan.lateEvenings ? "Fantasmic at 8pm or 9pm — get there 45 minutes early." : gentle ? `Ride ${h('Rise of the Resistance')} or Mickey & Minnie's Runaway Railway in the last hour.` : `Ride ${h('Rise of the Resistance')} or ${h('Tower of Terror')} in the last hour.`);
  if (park === 'EPCOT') return returning + (plan.lateEvenings ? "Eat your way around World Showcase. Stay for the lagoon show." : "World Showcase is the dinner.");
  if (park === 'Animal Kingdom') return "Park closes early — by the time you'd think about evenings here, you're done.";
  return "";
}

// Park Hopper evenings rotate across the trip. Each hop goes to the park the family has had the
// fewest evenings at so far (arrival evenings and same-park evenings count), not the park they
// were at last night if there's another, and never Magic Kingdom on a party night, when day guests
// are out by 6pm. Ties go to the park that's easiest from the hotel. Before this, every hop took
// the first park on a fixed list, so a long midday-break trip got EPCOT almost every night.
function eveningOrder(resort) {
  if (resort && (isResortSkyliner(resort) || resort === 'BoardWalk' || resort === 'Beach/Yacht Club')) return ['EPCOT', 'Hollywood Studios', 'Magic Kingdom'];
  if (resort && (resort === 'Contemporary' || resort === 'Polynesian' || resort === 'Grand Floridian')) return ['Magic Kingdom', 'EPCOT', 'Hollywood Studios'];
  return ['EPCOT', 'Magic Kingdom', 'Hollywood Studios'];
}

// The evening park of each day before day i, worked out once per plan and in day order, from the
// same dayPlan() the family reads, so the rotation counts exactly what the plan shows.
const EVENING_MEMO = new WeakMap();
function earlierEvenings(a, sequence, i) {
  let memo = EVENING_MEMO.get(sequence);
  if (!memo || memo.a !== a) { memo = { a, ev: [] }; EVENING_MEMO.set(sequence, memo); }
  while (memo.ev.length < i) {
    const j = memo.ev.length;
    memo.ev.push(null); // hold day j's slot: its own choice only looks at the days before it
    const park = sequence[j];
    if (!isParkName(park)) continue;
    const visit = 1 + sequence.slice(1, j).filter((p, k) => p === park && !isDepartureDay(a, k + 1, sequence.length)).length;
    memo.ev[j] = dayPlan(park, j, sequence.length, a, planDate(a, j), null, visit, sequence).evening || null;
  }
  return memo.ev.slice(0, i);
}

function hopEvening(park, i, a, date, sequence) {
  const options = eveningOrder(a.property === 'on' ? a.resort : null)
    .filter(c => c !== park && !earlyCloseOn(c, date) && !(c === 'Magic Kingdom' && partyKind(date)));
  if (options.length < 2 || !sequence || !sequence.length) return options[0] || null;
  // After a family switches a day, every day they didn't touch keeps the evening it had: the
  // rotation is worked out on the planner's own days, and only a changed day picks again.
  const base = sequence._eveningBase;
  if (base && base !== sequence && base.length === sequence.length && base[i] === park) {
    const kept = earlierEvenings(a, base, i + 1)[i];
    if (kept && options.includes(kept)) return kept;
  }
  const before = earlierEvenings(a, sequence, i);
  const times = c => before.filter(e => e === c).length;
  const last = before[i - 1] || null;
  // Last night's park counts as one and a half extra evenings: only repeat it when the alternative
  // has already had two more.
  const score = c => times(c) + (c === last ? 1.5 : 0);
  return options.slice().sort((x, y) => score(x) - score(y))[0];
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
  tot: 3, fop: 3, navi: 1, everest: 3, safari: 1, pirates: 1,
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
// Rider Switch is for a child who can't ride (or won't) and can't wait alone, so it needs a
// child in the party and two people aged 14 or over to take turns. Empty when it doesn't apply.
function riderSwitchLine(names, plan) {
  const p = plan.party;
  const children = p.kids + p.under3;
  if (!children || !(plan.intensity === 'split' || p.under3 > 0)) return '';
  const limited = [...new Set(names.filter(n => rideHeightCm(n)))].slice(0, 2);
  if (!limited.length) return '';
  if (p.adults + p.teens < 2) return ` ${limited.join(' and ')} ${limited.length > 1 ? 'have height limits' : 'has a height limit'}. Rider Switch needs someone to wait with a child who isn't riding, so with one adult it only works if every child with you can ride.`;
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

function getRopeDropTargets(park, intensity, earlyEntry = false) {
  const r = ropeDropPlan(park, intensity, earlyEntry);
  return [...r.early, ...r.open];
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
  // A midday break doesn't need Park Hopper: without one, the evening is back at the same park.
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
    'Free day':          { edge: '#b9ad94', ink: '#635d70', closed: '#faf8f3', open: '#f4f0e7' },
    'Outside':           { edge: '#c08a6c', ink: '#7d4a32', closed: '#fcf6f2', open: '#f7ece5' },
  }[park];
  return t || { edge: '#bdb5a6', ink: '#51475e', closed: 'rgba(255,253,248,0.6)', open: 'rgba(245,240,230,0.8)' };
}

function slotTone(kind) {
  switch (kind) {
    case 'Magic Kingdom':     return { bg: '#ece9f5', fg: '#4b4b7a' };
    case 'EPCOT':             return { bg: '#e6eef4', fg: '#3a5670' };
    case 'Hollywood Studios': return { bg: '#f4e9ec', fg: '#7a4a57' };
    case 'Animal Kingdom':    return { bg: '#e9f0e6', fg: '#4a6342' };
    case 'water':             return { bg: '#e6f0ef', fg: '#3a6660' };
    case 'springs':           return { bg: '#f3ede2', fg: '#7a5e2e' };
    default:                  return { bg: '#f0ede6', fg: '#746b80' };
  }
}

// Three short slots (morning / midday / evening) for the at-a-glance row, read from the same
// decisions the day's text is written from.
function daySlots(day, a, idx, total) {
  const p = day.park;
  const plan = day.plan || dayPlan(p, idx, total, a, day.date, day.llmp, 1);
  const onProperty = a.property === 'on';
  if (p === 'Travel day') return { am: { label: 'Travel', kind: 'travel' }, mid: { label: 'Arrive & check in', kind: 'travel' }, eve: { label: onProperty ? 'Resort dinner' : 'Settle in', kind: 'free' }, ll: false, note: null };
  if (p === 'Outside') { const lab = (day.outside && day.outside.short) || 'Your plans'; return { am: { label: lab, kind: 'free' }, mid: { label: lab, kind: 'free' }, eve: { label: 'Easy evening', kind: 'free' }, ll: false, note: null }; }
  if (p === 'Free day') return { am: { label: 'Your day', kind: 'free' }, mid: { label: 'Pool or out', kind: 'free' }, eve: { label: 'Easy evening', kind: 'free' }, ll: false, note: null };
  if (p === 'Rest day') {
    const t = a.restDayType;
    if (t === 'morning') return { am: { label: 'Slow morning', kind: 'rest' }, mid: { label: onProperty ? 'Pool / resort' : 'Pool / hotel', kind: 'rest' }, eve: { label: plan.earlyEvenings ? 'Park till 8pm' : 'Evening park', kind: 'free' }, ll: false, note: null };
    if (t === 'evening') return { am: { label: 'Morning park', kind: 'free' }, mid: { label: plan.rhythm === 'late' ? 'Out by 2pm' : 'Out by 1pm', kind: 'free' }, eve: { label: onProperty ? 'Pool / resort' : 'Pool / hotel', kind: 'rest' }, ll: false, note: null };
    return { am: { label: 'Rest', kind: 'rest' }, mid: { label: 'Disney Springs', kind: 'springs' }, eve: { label: 'Easy evening', kind: 'free' }, ll: false, note: null };
  }
  if (p === 'Water park') return { am: { label: 'Water park', kind: 'water' }, mid: { label: 'Water park', kind: 'water' }, eve: { label: 'Free evening', kind: 'free' }, ll: false, note: null };

  const note = plan.until === '6pm' ? (plan.partyNight === 'christmas' ? 'Christmas party — out by 6pm' : 'Halloween party — out by 6pm') : null;
  const ll = day.llmp === true;
  let am, mid, eve;
  if (plan.start === 'evening' || plan.start === 'midday') {
    am = { label: 'Travelling', kind: 'travel' };
    mid = plan.start === 'midday' ? { label: `Check in, then optional ${p}`, kind: p } : { label: 'Land and check in', kind: 'travel' };
    eve = plan.evening ? { label: plan.start === 'evening' ? `Optional: ${p}` : plan.until === '8pm' ? `${p} till 8pm` : p, kind: p } : { label: 'Early night', kind: 'free' };
  } else if (plan.start === 'lunch') {
    am = { label: 'Arrive & check in', kind: 'travel' };
    mid = { label: p, kind: p };
    eve = { label: 'Early night', kind: 'free' };
  } else if (plan.isDeparture) {
    am = { label: p, kind: p };
    mid = { label: 'Out by mid-afternoon', kind: 'free' };
    eve = { label: 'Fly home', kind: 'travel' };
  } else {
    am = plan.start === 'late' ? { label: 'Slow start', kind: 'free' } : { label: p, kind: p };
    if (plan.midday === 'resort') mid = { label: onProperty ? 'Resort break' : 'Hotel break', kind: 'rest' };
    else if (plan.midday === 'hotel') mid = { label: 'Hotel break', kind: 'rest' };
    else if (plan.midday === 'park') mid = { label: 'Long lunch & a show', kind: 'rest' };
    else if (plan.midday === 'leave') mid = { label: 'Out by early afternoon', kind: p };
    else mid = plan.start === 'late' ? { label: p, kind: p } : { label: 'Lunch in park', kind: p };
    if (!plan.evening) eve = { label: 'Free evening', kind: 'free' };
    else if (plan.until === '6pm') eve = { label: 'Out by 6pm', kind: 'free' };
    else eve = { label: plan.until === '8pm' ? `${plan.evening} till 8pm` : plan.evening, kind: plan.evening };
  }
  return { am, mid, eve, ll, note };
}

// "6–20 February 2027", "28 March – 11 April 2027", "29 December 2027 – 6 January 2028".
function formatTripRange(start, end) {
  const s = start ? parseISODate(start) : null;
  const e = end ? parseISODate(end) : null;
  if (!s || !e) return '';
  const sameYear = s.getFullYear() === e.getFullYear();
  const dm = (d, y) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(y ? { year: 'numeric' } : {}) });
  if (sameYear && s.getMonth() === e.getMonth()) return `${s.getDate()}\u2013${dm(e, true)}`;
  return `${dm(s, !sameYear)} \u2013 ${dm(e, true)}`;
}

// The one line on a collapsed day card: what kind of day it is, from the same pace decision the
// rest of the plan uses, plus anything that changes its shape (a midday break, an evening hop).
function dayFocus(d, i, total, a) {
  const p = d.park;
  if (p === 'Travel day') return 'Travel and check in';
  if (p === 'Free day') return 'No Disney park tickets today: yours to fill';
  if (p === 'Outside') return `${d.outside && d.outside.n > 1 ? `Day ${d.outside.k} of ${d.outside.n} · ` : ''}${d.outside && d.outside.how === 'date' ? 'Your date' : 'Placed by Wished'}`;
  if (p === 'Rest day') return a.restDayType === 'evening' ? 'A park in the morning, then the pool' : a.restDayType === 'morning' ? 'Lie-in and the pool, a park in the evening' : `Pool, ${a && a.property === 'off' ? 'hotel' : 'resort'} or Disney Springs`;
  if (p === 'Water park') return 'Water park, then a free evening';
  const plan = d.plan || dayPlan(p, i, total, a, d.date, d.llmp, 1);
  const pace = dayPace({ ...plan, crowd: plan.crowd != null ? plan.crowd : d.crowd });
  const nth = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'][plan.visitNumber] || 'Another';
  let lead;
  if (pace === 'arrival') lead = plan.start === 'lunch' ? 'Arrival day: in by lunch, taking it easy' : plan.start === 'midday' ? `Optional: an easy afternoon at ${p}, or settle in` : plan.evening ? `Optional: ${p} this evening, or settle in` : 'Arrival day: settle in, early night';
  else if (pace === 'departure') lead = 'A last few hours, then the flight home';
  else if (pace === 'late') lead = 'Late start, in by 11am';
  else if (pace === 'push') lead = 'First visit: be there for opening';
  else if (pace === 'revisit-busy') lead = `${nth} visit on a busy day`;
  else lead = `${nth} visit: no rush`;
  const extras = [];
  if (pace !== 'arrival' && pace !== 'departure') {
    if (plan.midday === 'resort' || plan.midday === 'hotel') extras.push('midday break');
    else if (plan.midday === 'leave') extras.push('done by early afternoon');
    if (plan.until === '6pm') extras.push('out by 6pm, party night');
    else if (plan.evening && plan.evening !== p) extras.push(`evening at ${plan.evening}`);
  }
  return [lead, ...extras].join(' \u00b7 ');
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

// A day's title on its card. A water park day names the park when Disney's schedule leaves
// only one open that day.
function dayTitle(d, a) {
  if (d && d.park === 'Outside' && d.outside) return d.outside.name;
  if (d && d.park === 'Water park' && d.date) {
    const wp = waterParkStatus(d.date);
    if (wp.confirmed && wp.open.length === 1) return wp.open[0];
  }
  return dayLabel(d && d.park, a);
}
function dayLabel(park, a) {
  if (park === 'Free day') return 'Your own plans';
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
  const thrill = a.intensity;
  const rhythm = resolveRhythm(a);
  const noRest = a.restDays === 'none';
  const parkDays = days.filter(d => isParkName(d.park)).length;
  const restN = days.filter(d => d.park === 'Rest day').length;
  // The name says who the plan is for; the description says how the days run, from the pace the
  // family chose. Nothing about ages unless they told us there's an under-3.
  let name;
  if (thrill === 'all' && rhythm === 'rope' && noRest && a.lightning !== 'none') name = 'Big Day Strategist';
  else if (thrill === 'all') name = 'Ride-Focused Planner';
  else if (thrill === 'split') name = 'Big Rides, Balanced Days';
  else if (thrill === 'calm') name = 'Slow Magic Seeker';
  else if (noRest && parkDays >= 5) name = 'Full-Throttle Explorer';
  else if (thrill === 'family') name = under3 ? 'Little Ones First' : 'Easygoing Family';
  else name = 'Balanced Explorer';
  const pace = {
    rope: 'Early starts for the big rides while the queues are short, then the day eases off.',
    split: 'Start early for the priority rides, recharge in the afternoon, and come back for the evenings when it suits you.',
    late: 'Later starts and long evenings, with the big rides saved for when the queues drop.',
    morning: 'Mornings in the parks while they are quieter, and the afternoons off.',
  }[rhythm] || 'Early starts for the big rides, then the day eases off.';
  const extras = [];
  if (thrill === 'split') extras.push('Rider Switch is built into the big rides, so whoever waits out doesn\'t queue twice');
  if (under3) extras.push('naps and buggy breaks have room');
  if (restN) extras.push(`${restN === 1 ? 'a rest day keeps' : `${restN} rest days keep`} the energy up`);
  else if (noRest) extras.push('no rest days, so the heavy parks are spaced out');
  const tail = extras.length ? ` ${extras.join(', and ').replace(/^./, c => c.toUpperCase())}.` : '';
  return { name, blurb: pace + tail };
}

// Watch Outs — short, titled advisory blocks. Each fires only when the user's real inputs and the
// generated plan warrant it. The Lightning Lane note only appears for "every day", so it never
// contradicts the trip-shape card or the recommendation.
function watchOuts(a, days) {
  const out = [];
  // Known closures that touch this trip come first: the plan works around them, but families
  // should know.
  const seen = new Map();
  days.forEach(d => (d.plan && d.plan.closures || []).forEach(c => seen.set(`${c.kind}|${c.name || c.park}|${c.from}`, c)));
  if (seen.size) {
    out.push({ title: 'Closures during your trip', body: `${[...seen.values()].map(c => closureLine(c, true)).join('. ')}. Your plan already works around ${seen.size > 1 ? 'these' : 'this'}. We last checked Disney's closures on ${parseISODate(CLOSURES_CHECKED).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}, and rides can close at short notice, so check the My Disney Experience app the week before you fly.` });
  }
  const unsure = new Map();
  days.forEach(d => { if (d.date && isParkName(d.park)) closuresUncertainOn(d.date).filter(c => c.park === d.park || (d.plan && d.plan.evening === c.park)).forEach(c => unsure.set(c.name, c)); });
  if (unsure.size) {
    const list = [...unsure.values()];
    out.push({ title: list.length > 1 ? 'Rides that may have reopened' : 'A ride that may have reopened', body: `${list.map(c => `${c.name} (${c.park}) is due back by ${c.expectedText} after a long closure, but Disney hasn't confirmed the date`).join('. ')}. Your plan doesn't count on ${list.length > 1 ? 'them' : 'it'}. Check the My Disney Experience app nearer the time.` });
  }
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
      out.push({ title: 'Height checks', body: `Disney measures children at the ride entrance, and the limits are strict. In your plan: ${groups.join('; ')}. If a child is too small, or someone would rather not ride, ${(p.adults || 0) + (p.teens || 0) >= 2 ? 'ask the Cast Member at the entrance for Rider Switch: one adult rides while another waits with the child, then up to two of the waiting group ride without queuing again.' : "Rider Switch needs someone to wait with a child who isn't riding, so with one adult a ride only works if every child with you can ride."}${a.lightning === 'none' ? '' : " Using Lightning Lane? Book it for everyone who'll ride."}` });
    }
  }

  if (a.lightning === 'always') {
    out.push({ title: 'Lightning Lane', body: "You've opted for it every park day. It's the right call on your busiest days; on the quieter ones, standby lines may be short enough to skip." });
  }
  {
    const opens = a.dates && a.dates.start ? parseISODate(a.dates.start) : null;
    if (opens) {
      opens.setDate(opens.getDate() - 60);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const when = `${opens.toLocaleDateString('en-GB', { weekday: 'long' })} ${opens.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${opens.getFullYear() !== today.getFullYear() ? ` ${opens.getFullYear()}` : ''}`;
      const onSite = a.property === 'on';
      const lastOpens = a.dates.end ? parseISODate(a.dates.end) : null;
      if (lastOpens) lastOpens.setDate(lastOpens.getDate() - 60);
      const allOpen = opens <= today && (onSite || (lastOpens && lastOpens <= today));
      if (allOpen) out.push({ title: 'Booking sit-down meals', body: `Table-service bookings are open for every date of your trip${onSite ? ', and as a Disney hotel guest you can book your whole stay (up to 10 nights)' : ''}. Book the ones you care about soon: the popular tables go early.` });
      else if (opens <= today) out.push({ title: 'Booking sit-down meals', body: onSite
        ? "Table-service bookings are already open for your dates, and as a Disney hotel guest you can book your whole stay now (up to 10 nights). Book the ones you care about soon: the popular tables go early."
        : "Table-service bookings are already open for the start of your trip, and each later date opens 60 days ahead at 6am Florida time, usually 11am in the UK. Book the ones you care about soon: the popular tables go early." });
      else out.push({ title: 'Booking sit-down meals', body: onSite
        ? `Staying at a Disney hotel, you can book table-service restaurants for your whole stay (up to 10 nights) from ${when}, 60 days before you arrive. Bookings open at 6am Florida time, usually 11am in the UK. The popular ones go within minutes.`
        : `Table-service restaurants open for booking 60 days ahead of each date, so your first days open on ${when}. Bookings open at 6am Florida time, usually 11am in the UK. Disney hotel guests can book their whole stay at once, so the popular ones go early.` });
    }
  }
  if (a.arrival === 'evening' || a.arrival === 'midday') {
    const opt = days && days[0] && days[0].plan && days[0].plan.optional;
    out.push({ title: 'Arrival day', body: opt
      ? `Treat it as a bonus. ${days[0].park} is there if you've got the energy${a.arrival === 'evening' ? ' this evening' : ''}, but nothing in the plan depends on it: your first proper park day is the next morning.`
      : "Keep it light. The plan saves the full days for once you've landed and settled — don't force a big park day on top of travel." });
  }
  if (a.property === 'off' && rhythm === 'split') {
    out.push(a.offPropertyTransport === 'rental'
      ? { title: 'Midday break', body: "Your break means driving back to the hotel and in again. Allow 30 to 45 minutes each way, and keep your parking receipt: one fee covers every Disney park that day." }
      : { title: 'Midday break', body: "Without a car, getting back to the hotel at midday takes too long, so the plan keeps your break inside the park: a long sit-down lunch and an indoor show." });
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
  const parkDays = days.filter(d => isParkName(d.park) && !(d.plan && d.plan.optional)).length;
  const cards = [];
  cards.push({ label: 'Park days', value: String(parkDays) });
  const outsideDays = days.filter(d => d.park === 'Outside' && d.outside);
  if (outsideDays.length) {
    const byName = {};
    outsideDays.forEach(d => { byName[d.outside.short] = (byName[d.outside.short] || 0) + 1; });
    cards.push({ label: 'Outside Disney', value: Object.entries(byName).map(([n, k]) => `${n} ${k}`).join(' · ') });
  }
  const freeCount = days.filter(d => d.park === 'Free day').length;
  if (freeCount) cards.push({ label: 'Free days', value: a.freeDays === 'after' ? `${freeCount}, at the end` : `${freeCount}, spread out` });
  cards.push({ label: 'Pace', value: a.intensity === 'all' ? 'High energy' : a.intensity === 'calm' ? 'Relaxed' : 'Balanced' });
  cards.push({ label: 'Lightning Lane', value: a.lightning === 'always' ? 'Every park day' : a.lightning === 'none' ? 'Not buying' : 'Where it\'s worth it' });
  const restCount = days.filter(d => d.park === 'Rest day').length;
  cards.push({ label: 'Downtime', value: restCount ? `${restCount === 1 ? 'One rest day' : `${restCount} rest days`}${a.restDayType === 'evening' ? ', park mornings' : a.restDayType === 'morning' ? ', park evenings' : ''}` : 'No rest days' });
  cards.push({ label: 'Where you stay', value: a.property === 'on' ? (a.resort || 'On-property') : 'Off-property' });
  cards.push({ label: 'Ride focus', value: a.intensity === 'all' ? 'All the headliners' : a.intensity === 'family' ? 'Family rides' : a.intensity === 'calm' ? 'Calm rides & shows' : 'A mix' });
  return cards;
}

function generateStrategy(a, days) {
  const PARKS = ['Magic Kingdom', 'EPCOT', 'Hollywood Studios', 'Animal Kingdom'];
  const isPark = (p) => PARKS.includes(p);
  const wd = (d) => (d && d.date) ? d.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : null;
  const dayRefs = (ds) => ds.length > 3
    ? `Days ${andList(ds.map(d => String(days.indexOf(d) + 1)))}`
    : andList(ds.map(d => `Day ${days.indexOf(d) + 1} at ${d.park}`));
  // Single Pass rides the plan names, said once: a separate, optional purchase.
  const singles = [...new Set(days.filter(d => isParkName(d.park) && d.plan && d.plan.singlePassOk && d.llmp)
    .map(d => { const n = getSinglePassPick(d.park, d.plan.intensity); return n && !(d.date && isRideClosed(n, d.date)) ? n : null; })
    .filter(Boolean))];
  const singlePassNote = singles.length
    ? ` Single Pass is a separate, optional purchase for ${andList(singles.map(shortRide))}, which ${singles.length > 1 ? "aren't" : "isn't"} on Multi Pass. You don't need it: ${singles.length > 1 ? 'they all have' : 'it has'} a standby queue.`
    : '';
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
  if (days[0] && days[0].plan && days[0].plan.optional && isPark(days[0].park)) {
    out.push({
      decision: 'Treat arrival day as optional.',
      why: (days[0].crowd || 0) >= 7
        ? `${days[0].park} is forecast busy ${a.arrival === 'evening' ? 'tonight' : 'today'}${days[0].crowdNote ? ` (${days[0].crowdNote})` : ''}, so if you go, keep it to a wander and dinner. If not, settle in. Your first proper park day is the next morning, and nothing in the plan depends on it.`
        : `${days[0].park} is easy to dip into ${a.arrival === 'evening' ? 'for an evening' : 'for a few hours'} if you've still got energy. If not, settle in. Your first proper park day is the next morning, and nothing in the plan depends on it.`,
      day: 0,
    });
  } else if (firstPark) {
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
    if (why) out.push({ decision: `Start at ${firstPark.park}.`, why, day: firstParkIdx });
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
        day: mkIdx,
      });
    } else if (firstFull && firstFull.date && partyKind(firstFull.date)) {
      out.push({
        decision: `Magic Kingdom moves to ${wd(mkDay)}.`,
        why: `${wd(firstFull)} is a ${partyKind(firstFull.date) === 'christmas' ? 'Christmas' : 'Halloween'} Party night, when Magic Kingdom closes to day guests at 6pm.`,
        day: mkIdx,
      });
    } else if ((mkDay.crowd || 0) <= median) {
      out.push({
        decision: `Save Magic Kingdom for ${wd(mkDay)}.`,
        why: "It's the most ground you'll cover in a day, so it sits on a lower-crowd day. You don't want the park and the queues working against you at once.",
        day: mkIdx,
      });
    }
  }

  // 2a. Plans outside Disney, and where they went
  const outsideStarts = days.filter(d => d.park === 'Outside' && d.outside && d.outside.k === 1);
  if (outsideStarts.length) {
    const when = (d) => {
      const endDay = days[days.indexOf(d) + d.outside.n - 1];
      const range = d.outside.n > 1 && endDay ? `${wd(d)} to ${wd(endDay)}` : wd(d);
      const why = d.outside.how === 'date' ? 'your date' : d.outside.how === 'auto' ? (d.outside.busier ? 'on busier Disney dates' : 'placed by Wished') : `${d.outside.how === 'middle' ? 'mid-trip' : `at the ${d.outside.how}`}, as you asked`;
      return `${d.outside.name} on ${range} (${why})`;
    };
    out.push({
      decision: 'Disney fits around your other plans.',
      why: `${outsideStarts.map(when).join('. ')}. No Disney park ${outsideStarts.length > 1 || outsideStarts[0].outside.n > 1 ? 'on those days' : 'that day'}, and your Disney days are planned around ${outsideStarts.length > 1 || outsideStarts[0].outside.n > 1 ? 'them' : 'it'}.`,
      day: days.indexOf(outsideStarts[0]),
    });
  }

  // 2b. Rides closing part-way through the trip: the last chance to ride them
  const lastChances = [];
  days.forEach(d => (d.plan && d.plan.lastChance || []).forEach(c => lastChances.push({ c, d })));
  if (lastChances.length) {
    const firstLc = lastChances[0];
    out.push({
      decision: lastChances.length === 1
        ? `Ride ${firstLc.c.name} on ${wd(firstLc.d)}.`
        : `Catch ${andList(lastChances.map(x => x.c.name))} before they close.`,
      why: lastChances.map(x => `${x.c.name} closes from ${fmtLong(x.c.from)} ${closureUntil(x.c)}, and ${wd(x.d)} is your last ${x.c.park} day before then.`).join(' '),
      day: days.indexOf(firstLc.d),
    });
  }

  // 3. Lightning Lane — phrased by what the engine actually recommends
  if (a.lightning === 'none') {
    out.push(resolveRhythm(a) === 'late' ? {
      decision: "Skip Lightning Lane — lean on the last two hours instead.",
      why: "You'd rather not pay for it and you're starting late, so the plan saves the headliners for the end of the day, when standby queues fall.",
    } : {
      decision: "Skip Lightning Lane — lean on rope drop instead.",
      why: "You'd rather not pay for it, so the plan front-loads the headliners into the first hour, when the queues are shortest anyway.",
    });
  } else if (llDays.length === 0) {
    out.push({
      decision: "Don't buy Lightning Lane this trip.",
      why: resolveRhythm(a) === 'morning'
        ? `You're doing mornings only, and Multi Pass saves least in the morning, when standby queues are shortest. On your dates it would save each of you less than ${LL_BUY_MINUTES} minutes of queuing a day. Keep the money.`
        : resolveRhythm(a) === 'late'
          ? `On your dates it would save each of you less than ${LL_BUY_MINUTES} minutes of queuing on any park day, and the last two hours usually cover the big rides. Keep the money.`
          : `On your dates it would save each of you less than ${LL_BUY_MINUTES} minutes of queuing on any park day, and an early start usually covers the big rides. Keep the money.`,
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
    const skipDays = parkDays.filter(d => !llDays.includes(d) && !(d.plan && d.plan.optional)); // full park days only
    const skipList = skipDays.map(d => `Day ${days.indexOf(d) + 1} · ${d.park}`);
    const fullParkDays = parkDays.filter(d => !(d.plan && d.plan.optional));
    const most = llDays.length >= Math.ceil(fullParkDays.length * 0.7);
    const standbyWay = resolveRhythm(a) === 'late' ? 'the last two hours of the day' : 'early starts';
    const one = llDays.length === 1 ? llDays[0] : null;
    // Each skipped day is skipped for a reason, and the text only gives the reason that's true.
    const quietSkips = skipDays.filter(d => d.llmp === false);
    // Arrival and flying-home days never get Lightning Lane, whatever the forecast.
    const partSkips = skipDays.filter(d => d.llmp === null || d.llmp === undefined);
    const mins = llDays.map(d => d.llMinutes).filter(m => Number.isFinite(m));
    const avg = mins.length ? mins.reduce((x, y) => x + y, 0) / mins.length : null;
    const saveNote = avg ? ` It should save each of you about ${queueTime(avg)} of queuing ${one ? 'that day' : 'on each of those days'}. Wished buys it on days it should save at least ${LL_BUY_MINUTES} minutes.` : '';
    const quietNote = (quietSkips.length
      ? ` ${quietSkips.length === 1 ? `On Day ${days.indexOf(quietSkips[0]) + 1}` : partSkips.length ? 'On the other park days' : 'On your other park days'} it would save less than that, so ${standbyWay} can do the work.`
      : '') + (partSkips.length ? ` No Multi Pass on ${partSkips.some(d => days.indexOf(d) === 0) && partSkips.length === 1 ? 'arrival day' : 'arrival or flying-home days'}: it isn't worth paying for while you're travelling.` : '');
    out.push({
      decision: one ? `Buy Lightning Lane Multi Pass on one day: Day ${days.indexOf(one) + 1}, ${one.park}.`
        : !skipDays.length ? "Buy Lightning Lane Multi Pass on every park day."
        : most ? "Buy Lightning Lane Multi Pass on most park days, not all." : "Buy Lightning Lane Multi Pass only on the days that earn it.",
      why: (one
        ? `It's the day it's most worth paying for${one.crowdNote ? ` (${one.crowdNote})` : one.crowd >= 7 ? ', with busy crowds forecast' : ''}.${saveNote}${quietNote}`
        : !skipDays.length
          ? `Your dates are busy, so it pays for itself on every park day.${saveNote}`
          : most
          ? `Your dates are busy, so it pays for itself on most days.${saveNote}${quietNote}`
          : `It's worth it on your busiest days.${saveNote}${quietNote}`) + singlePassNote,
      buyList,
      skipList,
    });
  }

  // 4. Rest days: every one of them, by date, in words that fit where the family is staying
  const restDays = days.filter(d => d.park === 'Rest day' && d.date);
  if (restDays.length) {
    const list = restDays.map(wd);
    const dates = list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
    const kind = a.restDayType === 'evening' ? 'half days: a park in the morning, then the pool'
      : a.restDayType === 'morning' ? 'slow days: a lie-in and the pool, then a park in the evening'
      : a.property === 'on' ? 'resort days' : 'rest days';
    const kindOne = kind.replace('days', 'day').replace('half days', 'half day').replace('slow days', 'slow day');
    out.push({
      decision: restDays.length === 1 ? `Keep ${dates} as a ${kindOne}.` : `Keep ${dates} as ${kind}.`,
      why: `On a ${(a.dates && a.dates.start && a.dates.end) ? tripSpan(a) : numDays}-day trip, ${restDays.length === 1 ? 'one planned breather is' : `${restDays.length} planned rest days are`} the difference between finishing strong and limping to the end.`,
      day: days.indexOf(restDays[0]),
    });
  }

  // 5. Toughest day (never the arrival or departure day, and no early-start advice for late starters)
  const gateDays = parkDays.filter(d => { const i = days.indexOf(d); return i > 0 && !isDepartureDay(a, i, days.length); });
  const gatePeak = gateDays.length ? gateDays.reduce((m, d) => (d.crowd || 0) > (m.crowd || 0) ? d : m, gateDays[0]) : null;
  if (resolveRhythm(a) !== 'late' && gatePeak && (gatePeak.crowd || 0) >= 7 && gatePeak !== firstPark && wd(gatePeak)) {
    const peakDay = gatePeak;
    const revisit = peakDay.plan && peakDay.plan.repeat;
    out.push(revisit ? {
      day: days.indexOf(peakDay),
      decision: `${wd(peakDay)} is your busiest day.`,
      why: `${peakDay.park} is your busiest forecast${peakDay.crowdNote ? ` (${peakDay.crowdNote})` : ''}, and you'll have been before. Go for opening only if a ride is still on your list; otherwise come in after the morning rush.`,
    } : {
      day: days.indexOf(peakDay),
      decision: `Be at the gate before opening on ${wd(peakDay)}.`,
      why: `${peakDay.park} is your busiest forecast${peakDay.crowdNote ? ` (${peakDay.crowdNote})` : ''}. The first hour there is the most valuable of the day.`,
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
  else if (avgCrowd <= 4) lead = `Your dates fall in a quieter ${numDays > 8 ? 'stretch' : 'week'} — that changes the maths. Lightning Lane matters less, rope drop matters less, and you can afford to be lazy in the afternoons.`;
  else if (avgCrowd >= 7) lead = resolveRhythm(a) === 'late'
    ? `Your dates fall in a busier ${numDays > 8 ? 'stretch' : 'week'}, so strategy matters more than usual. With late starts, the plan leans on ${noLightning ? 'the quieter last hours of each day' : 'Lightning Lane and the quieter last hours of each day'}.`
    : `Your dates fall in a busier ${numDays > 8 ? 'stretch' : 'week'}, so strategy matters more than usual. Every recommendation below assumes you're committed to early starts.`;
  else lead = `Your dates fall in a moderate-crowd ${numDays > 8 ? 'stretch' : 'week'}, the kind where good planning genuinely separates a great trip from a mediocre one.`;
  let structure;
  const firstVisit = (pk) => (days || []).find((d, i) => i > 0 && d.park === pk && d.plan && !d.plan.isDeparture);
  const bigFirstsQuiet = avgCrowd !== null && ['Magic Kingdom', 'Hollywood Studios'].every(pk => { const d = firstVisit(pk); return !d || d.crowd == null || d.crowd <= avgCrowd; });
  if (hasYoungKids && numDays >= 4) structure = a.experience !== 'returning'
    ? `We've put Magic Kingdom first while energy is highest, spread the repeat visits out, and kept the early and late days light.`
    : `We've spread the parks and the repeat visits out, and kept the early and late days light.`;
  else if (allCoasters) structure = bigFirstsQuiet
    ? `Hollywood Studios and Magic Kingdom carry the trip, with their first visits on your quieter days.`
    : `Hollywood Studios and Magic Kingdom carry the trip, with the headliners front-loaded into their first visits.`;
  else if (splitIntensity && hasYoungKids && (a.party.adults + a.party.teens) >= 2) structure = `The plan assumes Rider Switch will be a regular feature on the thrill-heavy days.`;
  else structure = `The parks are spread across your trip, with each first visit on a quieter day where the dates allow.`;
  let brace = '';
  const isGateDay = (d) => { const i = days.indexOf(d); return i > 0 && !isDepartureDay(a, i, days.length) && !['Rest day', 'Water park', 'Travel day'].includes(d.park); };
  if (peakDay && peakDay.crowd >= 8 && isGateDay(peakDay) && resolveRhythm(a) !== 'late') {
    const peakDate = peakDay.date ? peakDay.date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : null;
    brace = peakDay.plan && peakDay.plan.repeat
      ? `Your busiest day is ${peakDate ? peakDate + ' at ' : ''}${peakDay.park}, a repeat visit: go early only if a ride is still on your list.`
      : `Your toughest day is ${peakDate ? peakDate + ' at ' : ''}${peakDay.park} — be at the gate before opening.`;
  } else if (noLightning && (allCoasters || splitIntensity) && resolveRhythm(a) !== 'late') brace = `You're skipping the Lightning Lane upcharge — but it makes rope drop non-negotiable on the headliner days.`;
  else if (onProperty && resolveRhythm(a) !== 'late') brace = `Your on-property stay gives you Early Theme Park Entry — use it every day you're not deliberately taking it slow.`;

  // Honest burnout reassurance — only for ambitious plans that genuinely keep downtime. If they
  // chose all-out with no rest at all, we don't claim to protect them; the watch-out flags it instead.
  let reassurance = '';
  if (allCoasters && a.restDays !== 'none') {
    reassurance = `It's an ambitious plan, but it still protects a proper rest day, so no one burns out halfway through.`;
  } else if (allCoasters && resolveRhythm(a) === 'split') {
    reassurance = `It's an ambitious plan, but the midday breaks are built in, so it doesn't run everyone into the ground by mid-week.`;
  }

  return [lead, [structure, brace].filter(Boolean).join(' '), reassurance].filter(Boolean);
}

function generateDayPriority(d, dayIndex, totalDays, a) {
  const park = d.park;
  const plan = d.plan || dayPlan(park, dayIndex, totalDays, a, d.date, d.llmp, 1);
  const crowd = d.crowd;
  const hasYoungKids = a.party.kids > 0 || a.party.under3 > 0;
  const hasTeens = a.party.teens > 0;

  if (park === 'Travel day') return "Settle in. The trip starts properly tomorrow — rest tonight.";
  if (park === 'Free day') return "No Disney park today. Use it however suits you, or not at all.";
  if (park === 'Outside') return `No Disney park today. Your Disney days are planned around ${d.outside && d.outside.n > 1 ? `your ${d.outside.short} days` : 'this'}.`;
  if (park === 'Rest day') {
    if (a.restDayType === 'evening') return "Protect energy. A few hours in the park, then stop: the afternoon off is the point.";
    if (a.restDayType === 'morning') return "Protect energy. A lie-in and the pool first, and keep the evening park visit short.";
    return "Protect energy. This day is what stops the trip falling apart later — don't be tempted to sneak in a park.";
  }
  if (park === 'Water park') return "Switch off. Different pace, no rush — this is the day that recharges everyone for the back half.";

  if (plan.isArrival) return "Ease in. Don't try to win the trip on day one — get your bearings and save the energy.";
  if (plan.isDeparture) return "Loose ends. Hit the one or two things you missed, then go out on a high.";

  if (plan.closesEarly) return `Short day: ${park} closes at ${plan.closesEarly.time} today, so put the rides you care about first and save the evening for ${plan.onProperty ? 'the resort' : 'your hotel or Disney Springs'}.`;

  // Late-start days: never tell someone who's chosen a lie-in to rope drop
  if (plan.start === 'late') {
    const by8 = plan.until === '8pm';
    const lastHours = by8 ? 'the last hours before you leave' : 'the last two hours';
    if (park === 'EPCOT') return plan.ll ? "Ease in late. Arrive around 11, take the front-of-park rides on Multi Pass, then let World Showcase carry the evening." : `Ease in late. Arrive around 11, wander World Showcase, and save the front-of-park rides for ${lastHours}, when standby queues fall.`;
    if (park === 'Hollywood Studios') return plan.ll ? "Multi Pass is your morning. Skip the rope-drop scrum — book the headliners and ride them through the afternoon." : `Skip the rope-drop scrum and save the headliners for ${lastHours}, when standby queues drop.`;
    if (park === 'Animal Kingdom') return "Come in mid-morning and stay late. Pandora after dark is the reason to do this park on a slow-start day.";
    if (park === 'Magic Kingdom') {
      if (by8) return plan.ll ? "Arrive late and let Multi Pass clear the headliners. You're out by 8." : "Arrive late and ride the headliners as the afternoon crowds thin. You're out by 8.";
      return plan.ll ? "Arrive late, stay for fireworks. Let Multi Pass clear the headliners while the early crowd burns itself out." : "Arrive late, stay for fireworks. Ride the headliners in the last two hours, when standby queues fall away.";
    }
    return "Late start today. Skip rope drop and save the big rides for the end of the day, when the queues fall away.";
  }

  const pace = dayPace({ ...plan, crowd: plan.crowd != null ? plan.crowd : crowd });
  if (pace === 'revisit-busy') return "Busy day on a repeat visit. Only a ride you haven't done yet is worth an early start.";
  if (pace === 'revisit') return plan.visitNumber >= 3
    ? "Favourites day. You know the park, so let the day go where it goes."
    : "No rush today. Pick up what you missed first, then re-ride your favourites.";

  // Energy-management priorities mid-trip: a big morning still, but a proper break after it
  if (hasTeens && dayIndex >= 4 && dayIndex <= 6 && plan.rhythm === 'rope') {
    return "Big morning, easy afternoon. This is where teens crash if every day's been rope-to-close, so take the midday break.";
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
  if (park === 'Outside') return (d.outside && d.outside.k === 1 && OUTSIDE_BY_ID[d.outside.id] && OUTSIDE_BY_ID[d.outside.id].note) || null;
  if (park === 'Rest day') return `Disney Springs is free to enter and a good low-effort outing if the ${a.property === 'on' ? 'resort' : 'hotel'} feels too quiet.`;

  const plan = d.plan || dayPlan(park, dayIndex, 1, a, d.date, d.llmp, 1);
  const lateStart = resolveRhythm(a) === 'late';
  const gentle = a.intensity === 'family' || a.intensity === 'calm';
  const ll = d.llmp === true;
  const lastHour = plan.until === '8pm' ? 'the hour before you leave' : 'the last hour before close';
  // Is the family still in this park at the end of the day? If they leave after lunch, or head
  // somewhere else for the evening, no tip may tell them to come back for the last hour.
  const atClose = plan.evening === park && plan.until !== '6pm';
  if (park === 'Water park') return lateStart
    ? "Roll in mid-morning and stay through the afternoon — the opening rush thins out and you'll walk onto the slides everyone queued for at open."
    : "Get there at opening — slides back up faster than rides, so the early advantage is bigger than you'd think.";
  if (plan.isArrival) return "Link your park tickets in the My Disney Experience app before you fly, so you can walk straight in today without queuing at Guest Relations.";
  if (plan.isDeparture) return "Check out first and ask your hotel to hold your bags, so you can enjoy the park without luggage before the airport.";

  const pace = dayPace(plan);
  if (plan.start === 'late' || pace === 'revisit' || pace === 'revisit-busy') {
    const lateTips = {
      'Magic Kingdom': ll
        ? `Book Peter Pan's Flight on Multi Pass. Seven Dwarfs isn't on Multi Pass: ride it on standby${atClose ? ' in the last hour before close, when the queue thins right out' : ''}, or buy its Single Pass if you'd rather skip the queue.`
        : atClose ? `Seven Dwarfs and Peter Pan's Flight have their shortest standby queues in ${lastHour}, so save them for then.`
          : "Seven Dwarfs and Peter Pan's Flight build long queues by mid-morning. If either is still on your list, do it as soon as you arrive.",
      'EPCOT': ll
        ? `Book Multi Pass for the front-of-park headliners before you arrive, then walk World Showcase counter-clockwise${atClose ? ' as it cools off in the evening' : ' from Mexico'}.`
        : atClose ? `Walk World Showcase counter-clockwise from Mexico, and ride the front-of-park headliners in ${lastHour}, when standby queues fall.`
          : "Walk World Showcase counter-clockwise from Mexico, and ride anything still on your list as soon as you arrive, before the queues build.",
      'Hollywood Studios': ll
        ? `Slinky Dog Dash is the toughest Multi Pass here — grab it the second your booking window opens${plan.start === 'late' ? ", since you're skipping the rope-drop shot at it" : ''}.`
        : atClose ? `Slinky Dog Dash and Rise of the Resistance have their shortest standby queues in ${lastHour}.`
          : "Slinky Dog Dash and Rise of the Resistance build long queues. If either is still on your list, head there as soon as you arrive.",
      'Animal Kingdom': gentle
        ? (ll ? `Book Na'vi River Journey on Multi Pass.${atClose ? ' If the park is open after dark, stay for Pandora, when the plants glow.' : ''}` : atClose ? "Na'vi River Journey's queue is shortest late in the day. If the park is open after dark, stay for Pandora, when the plants glow." : "Na'vi River Journey builds a long queue for a short boat ride. If it's still on your list, go there first.")
        : (ll ? `Flight of Passage rarely has a short standby line, and it isn't on Multi Pass. Its Single Pass is an optional extra if you'd rather skip the queue${atClose ? '. See Pandora again after dark if the park is open late' : ''}.` : atClose ? "Flight of Passage rarely has a short standby line. Try it in the last hour, and see Pandora after dark if the park is open late." : "Flight of Passage rarely has a short standby line. If it's still on your list, go there as soon as you arrive."),
    };
    return lateTips[park] || "Standby queues fall in the last two hours, so save your must-dos for then.";
  }

  const rope = plan.rope || { early: [], open: [] };
  const ropeRides = [...rope.early, ...rope.open];
  const tips = {
    'Magic Kingdom': ropeRides.includes("Peter Pan's Flight")
      ? `Peter Pan's Flight builds the longest queue for the least ride, which is why it's in your ${rope.earlyEntry && rope.early.includes("Peter Pan's Flight") ? 'Early Entry half hour' : 'first hour'}. Never ride it standby midday.`
      : ll
        ? "Peter Pan's Flight builds the longest queue for the least ride. Book it on Multi Pass, and never ride it standby midday."
        : atClose ? "Peter Pan's Flight builds the longest queue for the least ride. Ride it in the last hour, never standby midday."
          : "Peter Pan's Flight builds the longest queue for the least ride. Ride it straight after your first rides, never standby midday.",
    'EPCOT': "Walk World Showcase counter-clockwise from Mexico — you'll stay ahead of the crowd flowing the obvious way.",
    'Hollywood Studios': ll
      ? "Slinky Dog Dash is the hardest Multi Pass to get here — book it the moment your window opens, before anything else."
      : ropeRides.includes('Slinky Dog Dash') ? "Slinky Dog Dash builds one of the longest queues here, which is why it's in your first hour."
        : atClose ? "Slinky Dog Dash builds one of the longest queues here. Ride it first thing or in the last hour." : "Slinky Dog Dash builds one of the longest queues here. Ride it first thing.",
    'Animal Kingdom': gentle
      ? (ll ? "Na'vi River Journey builds a long queue for a short boat ride. Do it first thing or on Multi Pass." : atClose ? "Na'vi River Journey builds a long queue for a short boat ride. Do it first thing or late in the day." : "Na'vi River Journey builds a long queue for a short boat ride. Do it first thing.")
      : ropeRides[0] === 'Flight of Passage'
        ? (ll ? "Flight of Passage builds one of the longest waits in all of Disney World, which is why it's first today. If you miss the early window, its Single Pass is an optional way to skip the queue." : "Flight of Passage builds one of the longest waits in all of Disney World, which is why it's first today. Go straight there, before anything else.")
        : ropeRides[0] === 'Kilimanjaro Safaris'
          ? (ll ? "Resort guests head straight for Flight of Passage in Early Entry, so its line is long by the time you're in. Safari first while the animals are up. Flight of Passage's Single Pass is an optional way to skip its queue." : `Resort guests head straight for Flight of Passage in Early Entry, so its line is long by the time you're in. Safari first while the animals are up, then check the Flight of Passage wait${atClose ? ": if it's long, come back in the last hour" : ' and ride it before your break: it rarely gets shorter'}.`)
          : (ll ? "Flight of Passage builds one of the longest waits in all of Disney World. If it isn't one of your first rides, its Single Pass is an optional way to skip the queue." : atClose ? "Flight of Passage builds one of the longest waits in all of Disney World. If it isn't one of your first rides, try it in the last hour." : "Flight of Passage builds one of the longest waits in all of Disney World. If it isn't one of your first rides, ride it as early as you can."),
  };
  return tips[park] || "Standby queues fall in the last two hours, so save your must-dos for then.";
}

function generateTips(a) {
  const tips = [];
  const rhythm = resolveRhythm(a);
  const lateStart = rhythm === 'late';
  const early = a.evenings === 'early';
  const noLL = a.lightning === 'none';
  const offSite = a.property === 'off';

  // The genuine insider tier — specific, researched, the stuff that changes a trip.
  if (early) {
    tips.push({ title: 'Out by 8pm? You can still have the castle moments', body: "The castle lights come on at dusk, which in winter is well before 8pm, and the daytime parade gives you the characters without a late night. Save the fireworks for a trip when the kids are older, or pick one night to stay if everyone's up for it." });
  } else {
    tips.push({ title: 'First Magic Kingdom fireworks? Stand in front of the castle', body: "The projections on the castle are half the show, and you only see them from the front. Claim a spot on the hub grass 60 to 90 minutes early. Seen it before? The seating by Gaston's Tavern behind the castle is calmer, with the fireworks but not the projections." });
  }

  if (lateStart) {
    tips.push({ title: 'The last two hours are your second rope drop', body: "You've chosen late starts — and the back half of the day rewards it. From about 5pm the morning crowd fades and families with young kids head out, so headliner waits often fall as fast as they do at opening. You get the rope-drop advantage without the alarm clock." });
    if (!noLL) tips.push({ title: 'Multi Pass is your morning', body: "Skipping rope drop means giving up the free head start, so make Lightning Lane do that job instead. Book Multi Pass the instant your window opens (7am for the first slot), stack the biggest headliners into your late-morning arrival, then keep modifying upward as better times appear." });
    tips.push({ title: 'Now lunch works for you, not against you', body: "The usual rule is never eat between 12 and 2 — but that's for rope-droppers protecting prime morning ride hours. On a late-start day the middle of the day is exactly when to take a proper sit-down: book 12.30-1.30, when you'd only be fighting peak crowds on the rides anyway." });
    if (!early) tips.push({ title: 'Stay for the night show, then ride', body: "Fireworks and evening spectaculars pull huge crowds off the rides — the 20-30 minutes during and right after are some of the shortest standby waits all day. Don't leave when the show ends; that's your window, and it's the natural payoff of staying till close." });
  } else {
    if (offSite) {
      tips.push({ title: 'Off-site? Rope drop Frontierland, not Fantasyland', body: "Early Entry resort guests flood Fantasyland and Tomorrowland first. If you don't have Early Entry, head the opposite way to Frontierland or Adventureland at opening — Big Thunder and Tiana's Bayou Adventure usually have much shorter queues then, while everyone else heads for Seven Dwarfs." });
    } else {
      tips.push({ title: 'Use your Early Theme Park Entry every morning', body: "Staying on-property gets you into the parks 30 minutes before day guests — that half hour clears more headliners than any Lightning Lane. Not every ride runs during Early Entry (at Magic Kingdom it's Fantasyland and Tomorrowland only), so your plan lists those first." });
    }
    const bundle = offSite
      ? "do Tiana's Bayou Adventure then Big Thunder (both Frontierland)"
      : `do Seven Dwarfs then Winnie the Pooh (both Fantasyland), or ${a.intensity === 'family' || a.intensity === 'calm' ? 'Buzz Lightyear then the People Mover' : 'Space Mountain then Buzz'} (both Tomorrowland)`;
    tips.push({ title: 'Bundle your rope drop rides by location', body: `The first 60 to 90 minutes are worth more than any other part of the day: headliner queues are usually far shorter than at midday. Don't crisscross the park: ${bundle}.` });
    tips.push({ title: 'Use the Tangled bathrooms shortcut', body: "There's a hidden walkway by the Tangled-themed restrooms between Fantasyland and Liberty Square that locals use to cut across the park fast at rope drop. It's the quickest pivot if your first-choice ride is down when you arrive." });
    tips.push({ title: `Arrive 45-60 minutes before ${offSite ? 'posted opening' : 'Early Entry'}`, body: "If you show up at the official opening time, you're already late — the rope-drop advantage is gone. Magic Kingdom is worst for this because you park at the TTC and still have a monorail or ferry to go. Build in the extra hop." });
    if (rhythm !== 'split') tips.push({ title: "Never book a sit-down lunch between 12 and 2", body: `A midday table eats the exact 90 minutes when ${noLL ? 'rope-drop momentum matters most' : 'rope-drop momentum and Lightning Lane matter most'}. Book meals for 11am or after 4pm — prime ride hours stay free and the restaurants are quieter anyway.` });
  }

  if (noLL && (a.intensity === 'all' || a.intensity === 'split')) {
    tips.push({ title: 'Use the single rider lines', body: "Some headliners, including Test Track and Expedition Everest, have a single rider line that's often a fraction of the standby wait. If your group doesn't mind riding in different cars, it's the closest thing to a free Lightning Lane." });
  } else if (noLL) {
    tips.push({ title: 'Ride while the parade is on', body: "Parades and shows pull big crowds away from the rides, so standby queues dip while they're on. Catch the parade once, then use the next one for the rides with the longest waits." });
  } else {
    tips.push({ title: 'Keep modifying your Lightning Lane to a better ride', body: "Once you've booked a Multi Pass slot you can keep changing it. Book the easiest available ride just to start the clock, then modify it upward as better times appear. Refresh through the day. That's how people pick up Peter Pan's Flight or Slinky Dog Dash in the afternoon. (Seven Dwarfs, TRON, Guardians, Rise of the Resistance and Flight of Passage aren't in Multi Pass: they're Single Pass only.)" });
  }
  tips.push({ title: 'Check for closures the week before you fly', body: "Your plan already allows for every closure Disney has announced for your dates. Rides can still close at short notice, so look at the My Disney Experience app the week before you go and swap a day if anything you care about is down." });
  tips.push({ title: 'Your on-ride photos are already in the app', body: "On-ride and character photos sync to My Disney Experience automatically. Memory Maker comes with adult Magic Tickets, so they're free to download. Without it, you can view them in the app but pay to download. Always check there before buying prints at a kiosk." });
  const season = weatherSeason(a.dates && a.dates.start ? parseISODate(a.dates.start) : null);
  if (season === 'cool') tips.push({ title: 'Pack a layer for the evenings', body: "Days from November to March are usually mild, but evenings and early mornings can feel chilly, especially from December to February. A light jumper or fleece for the fireworks saves buying one in the park." });
  else if (season === 'warm') tips.push({ title: 'Rain is your friend, not your enemy', body: "Showers here are usually short. A cheap poncho from home turns a downpour into a quiet, fast hour while the crowds take cover." });
  else tips.push({ title: 'Rain is your friend, not your enemy', body: "Summer storms are daily and brief — they pass in 30 minutes and the crowds flee. A cheap poncho from home turns a downpour into the quietest, fastest hour of your day." });

  return tips;
}

// Multi Pass: buy it on the days it should save each person at least LL_BUY_MINUTES of queuing.
// Minutes saved per ride: Touring Plans' measured average saving vs standby for each park's five
// best-saving Multi Pass rides (mid-2026): Hollywood Studios 25 (Rock 'n' Roller Coaster 40, Slinky 34,
// Toy Story Mania 20, Runaway Railway 17, Smugglers Run 15), Magic Kingdom 21 (Tiana's 24, Peter Pan 23,
// Big Thunder 22, Jungle Cruise 18, Buzz 18), EPCOT 18 (Test Track 38, Frozen 26, Soarin' 10, Living
// with the Land 8, Imagination 6), Animal Kingdom 14 (Safari 21, Na'vi 16, Everest 13, Zootopia 10, Kali 10).
// Crowds: 2025 Lightning Lane bookings saved about 25 minutes each on quiet days, 44 on average days and
// 100 on busy days, so quiet days count 0.6x and busy days 2x.
// Rides per day: about 5 on a full day in one park; 3 booked ahead at the first park plus 2 more at the
// second on a two-park day; 2 on a mornings-only day (the advance picks, used when they save least).
// 75 minutes reproduces what a real family found worth it on a two-week August 2026 trip.
const LL_BUY_MINUTES = 75;
const LL_PER_RIDE = { 'Hollywood Studios': 25, 'Magic Kingdom': 21, 'EPCOT': 18, 'Animal Kingdom': 14 };
function queueTime(m) {
  const r = Math.round(m / 15) * 15;
  if (r < 60) return `${r} minutes`;
  const h = Math.floor(r / 60), q = r % 60;
  if (q === 0) return h === 1 ? 'an hour' : `${h} hours`;
  if (q === 30) return h === 1 ? 'an hour and a half' : `${h} and a half hours`;
  return `${h} hour${h > 1 ? 's' : ''} ${q} minutes`;
}
function llCrowdFactor(level) { const c = level || 5; return c <= 3 ? 0.6 : c <= 6 ? 1 : 2; }
function llMinutesSaved(plan, date) {
  const sessions = !plan.evening ? [[plan.park, 2]]
    : plan.evening === plan.park ? [[plan.park, 5]]
    : [[plan.park, 3], [plan.evening, 2]];
  return Math.round(sessions.reduce((sum, [pk, rides]) =>
    sum + rides * (LL_PER_RIDE[pk] || 0) * llCrowdFactor(date ? crowdInfo(date, pk).level : 5), 0));
}
