"use client";
import SiteHeader from "./SiteHeader";
import Link from "next/link";

export function GuideLayout({ active, eyebrow, title, intro, children }) {
  return (
    <div
      className="min-h-screen w-full"
      style={{
        background: "radial-gradient(760px 460px at 92% 0%, rgba(241,231,243,0.95) 0%, rgba(241,231,243,0) 72%), linear-gradient(180deg, #faf7ef 0px, #f4f0e8 900px, #f4f0e8 100%)",
        fontFamily: 'var(--font-wished)',
      }}
    >
      <div className="max-w-3xl mx-auto px-6 py-12 md:py-16">
        <SiteHeader active={active} />

        <div className="mb-12">
          <div
            className="text-xs tracking-[0.3em] uppercase mb-4"
            style={{ fontFamily: 'var(--font-wished)', color: "#90652d" }}
          >
            {eyebrow}
          </div>
          <h1 className="text-4xl md:text-5xl text-stone-900 font-semibold tracking-tight mb-6 leading-tight" style={{ fontFamily: "var(--font-display)" }}>
            {title}
          </h1>
          <p className="text-lg text-stone-700 leading-relaxed max-w-2xl">{intro}</p>
        </div>

        <div className="space-y-12">{children}</div>

        <div className="mt-16 pt-10 border-t border-stone-300">
          <Link href="/" style={{ textDecoration: "none" }}>
            <span
              className="inline-flex items-center gap-2 text-xs tracking-[0.2em] uppercase transition-colors"
              style={{ fontFamily: 'var(--font-wished)', color: "#90652d" }}
            >
              ← Build your plan with Wished
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export function Section({ heading, children }) {
  return (
    <section>
      <h2
        className="text-2xl text-stone-900 font-semibold tracking-tight mb-4 leading-tight"
        style={{ fontFamily: 'var(--font-display)' }}
      >
        {heading}
      </h2>
      <div className="space-y-4 text-stone-700 leading-relaxed">{children}</div>
    </section>
  );
}

export function Tip({ label, children }) {
  return (
    <div className="p-4 bg-stone-100/70" style={{ borderLeft: "2px solid #90652d" }}>
      <div
        className="text-xs tracking-[0.2em] uppercase mb-1.5"
        style={{ fontFamily: 'var(--font-wished)', color: "#90652d" }}
      >
        {label || "Insider tip"}
      </div>
      <div className="text-stone-700 leading-relaxed text-sm" style={{ fontStyle: "italic" }}>
        {children}
      </div>
    </div>
  );
}
