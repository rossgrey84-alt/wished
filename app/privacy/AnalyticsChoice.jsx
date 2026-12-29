"use client";
import { useEffect, useState } from "react";

// Same key the planner checks in app/page.jsx before it sends any analytics.
const KEY = "wished_analytics";

function browserSaysNo() {
  try {
    return navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
  } catch {
    return false;
  }
}

// Remove PostHog's random ID and settings from this browser.
function clearAnalyticsStorage() {
  [window.localStorage, window.sessionStorage].forEach((store) => {
    try {
      Object.keys(store)
        .filter((k) => k.startsWith("ph_") || k.includes("posthog"))
        .forEach((k) => store.removeItem(k));
    } catch { /* storage blocked */ }
  });
}

export default function AnalyticsChoice() {
  const [state, setState] = useState(null); // null until we've looked | 'on' | 'off' | 'browser'
  const [justChanged, setJustChanged] = useState(false);

  useEffect(() => {
    if (browserSaysNo()) { setState("browser"); return; }
    try {
      setState(window.localStorage.getItem(KEY) === "off" ? "off" : "on");
    } catch {
      setState("on");
    }
  }, []);

  const turnOff = () => {
    try { window.localStorage.setItem(KEY, "off"); } catch { /* storage blocked */ }
    clearAnalyticsStorage();
    setState("off");
    setJustChanged(true);
  };
  const turnOn = () => {
    try { window.localStorage.removeItem(KEY); } catch { /* storage blocked */ }
    setState("on");
    setJustChanged(true);
  };

  const sans = { fontFamily: "Helvetica, Arial, sans-serif" };
  const label =
    state === null ? "Checking…" :
    state === "on" ? "On" :
    state === "off" ? "Off" : "Off, because of your browser settings";
  const note =
    state === "on" ? "Wished counts how the planner is used on this device, as described above." :
    state === "off" ? "Nothing is sent from this device. This choice is saved in this browser only, so set it again on other devices." :
    state === "browser" ? "Your browser sends Do Not Track or Global Privacy Control, so Wished never turns analytics on here." : "";

  return (
    <div className="rounded-lg px-5 py-4" style={{ border: "1px solid rgba(154,123,46,0.35)", background: "#fbf8f1" }} aria-live="polite">
      <div className="text-xs tracking-[0.2em] uppercase mb-1" style={{ ...sans, color: "#7b6224" }}>
        Analytics on this device
      </div>
      <div className="text-xl text-stone-900 mb-1" style={{ fontFamily: "Georgia, serif" }}>{label}</div>
      {note && <p className="text-[15px] text-stone-600 leading-relaxed mb-3">{note}</p>}
      {state === "on" && (
        <button type="button" onClick={turnOff} className="min-h-[44px] px-5 text-sm tracking-[0.12em] uppercase rounded-md"
          style={{ ...sans, background: "#1c1917", color: "#f4f1ea" }}>
          Turn analytics off
        </button>
      )}
      {state === "off" && (
        <button type="button" onClick={turnOn} className="min-h-[44px] px-5 text-sm tracking-[0.12em] uppercase rounded-md"
          style={{ ...sans, border: "1px solid #9a7b2e", color: "#7b6224", background: "transparent" }}>
          Turn analytics back on
        </button>
      )}
      {justChanged && <p className="text-sm text-stone-500 mt-3" style={sans}>Saved.</p>}
    </div>
  );
}
