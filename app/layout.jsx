import "@fontsource-variable/fraunces/opsz.css";
import "@fontsource-variable/fraunces/opsz-italic.css";
import "@fontsource-variable/manrope/wght.css";
import "./globals.css";
import Link from "next/link";

const SITE = "https://getwished.com";
const TITLE = "Wished: free Walt Disney World planner for UK families";
const DESCRIPTION =
  "Answer 11 quick questions and get a free day-by-day Walt Disney World plan, built for UK families: which park when, rest days, Lightning Lane and more.";

// No site-wide canonical tag. A canonical of "/" here was inherited by every page,
// telling search engines each guide was a copy of the homepage. Pages that need one
// set their own.
export const metadata = {
  metadataBase: new URL(SITE),
  title: { default: TITLE, template: "%s | Wished" },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Wished",
    locale: "en_GB",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

function SiteFooter() {
  const links = [
    { href: "/", label: "Planner" },
    { href: "/guides", label: "Guides" },
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
    { href: "/privacy", label: "Privacy" },
  ];
  return (
    <footer className="no-print print:hidden w-full" style={{ background: "#f4f0e8" }}>
      <div className="max-w-3xl mx-auto px-6 pb-12">
        <div className="h-px w-full mb-6" style={{ background: "rgba(144,101,45,0.35)" }}></div>
        <nav
          className="flex flex-wrap items-center gap-x-6 gap-y-0 mb-4"
          style={{ fontFamily: 'var(--font-wished)' }}
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-[13px] font-bold inline-flex items-center min-h-[44px]"
              style={{ color: "#51475e", textDecoration: "none" }}
            >
              {l.label}
            </Link>
          ))}
          <a
            href="https://www.tiktok.com/@getwished"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Wished on TikTok (@getwished)"
            className="text-[13px] font-bold inline-flex items-center gap-1.5 min-h-[44px]"
            style={{ color: "#51475e", textDecoration: "none" }}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="currentColor">
              <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
            </svg>
            TikTok
          </a>
          <a
            href="mailto:hello@getwished.com"
            className="text-[13px] font-bold inline-flex items-center min-h-[44px]"
            style={{ color: "#51475e", textDecoration: "none" }}
          >
            hello@getwished.com
          </a>
        </nav>
        <p className="text-sm leading-relaxed max-w-xl" style={{ color: "#635d70", fontFamily: 'var(--font-wished)' }}>
          Wished is an independent planner, made in the UK. It is not affiliated with, endorsed by or
          sponsored by Disney. Walt Disney World and its park and attraction names are trademarks of Disney.
        </p>
        <p className="text-xs mt-3" style={{ color: "#635d70", fontFamily: 'var(--font-wished)' }}>
          &copy; {new Date().getFullYear()} Wished
        </p>
      </div>
    </footer>
  );
}

export default function RootLayout({ children }) {
  return (
    <html lang="en-GB">
      <body style={{ background: "#f4f0e8" }}>
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
