"use client";
import { useState } from "react";

const EMAIL = "hello@getwished.com";

// The address in full, a copy button and a mail link. The copy button matters on laptops,
// where an email link does nothing unless a mail app is set up.
export default function CopyEmail() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked: the address is on screen to copy by hand */
    }
  };
  return (
    <div className="rounded-lg px-5 py-5" style={{ border: "1px solid #e7ddc8", background: "#fdfaf3" }}>
      <div className="text-2xl md:text-3xl text-stone-900 mb-4 break-all select-all" style={{ fontFamily: "Georgia, serif" }}>
        {EMAIL}
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          onClick={copy}
          className="px-5 min-h-[44px] text-xs tracking-[0.18em] uppercase"
          style={{ fontFamily: "Helvetica, Arial, sans-serif", background: "#1c1917", color: "#f4f1ea", borderRadius: "10px" }}
        >
          {copied ? "Copied" : "Copy address"}
        </button>
        <a
          href={`mailto:${EMAIL}`}
          className="px-5 min-h-[44px] inline-flex items-center text-xs tracking-[0.18em] uppercase"
          style={{ fontFamily: "Helvetica, Arial, sans-serif", color: "#7b6224", border: "1px solid #c9a94e", borderRadius: "10px", textDecoration: "none" }}
        >
          Open in your email app
        </a>
      </div>
    </div>
  );
}
