"use client";
import Link from "next/link";
import WishLockup from "./WishLockup";

export default function SiteHeader({ active }) {
  const links = [
    { href: "/", label: "Planner" },
    { href: "/guides", label: "Guides" },
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
  ];
  return (
    <header className="mb-12">
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <Link href="/" style={{ textDecoration: "none" }} aria-label="Wished home">
          <WishLockup height={27} />
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-3 min-[360px]:gap-4 sm:gap-7 flex-wrap">
          {links.map((l) => (
            <Link key={l.href} href={l.href} style={{ textDecoration: "none" }} aria-current={active === l.href ? "page" : undefined}
              className="min-h-[44px] flex items-center">
              <span
                className="text-[12px] min-[360px]:text-[13px] sm:text-[14px] font-bold"
                style={{
                  color: active === l.href ? "#88632a" : "#51475e",
                  borderBottom: active === l.href ? "2px solid #c49a3e" : "2px solid transparent",
                  paddingBottom: "2px",
                }}
              >
                {l.label}
              </span>
            </Link>
          ))}
        </nav>
      </div>
      <div className="h-px w-full" style={{ background: "#e1d8c8" }}></div>
    </header>
  );
}
