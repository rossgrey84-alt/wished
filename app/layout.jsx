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
    <footer className="no-print print:hidden w-full" style={{ background: "#ebe5d8" }}>
      <div className="max-w-3xl mx-auto px-6 pb-12">
        <div className="h-px w-full mb-6" style={{ background: "rgba(154,123,46,0.35)" }}></div>
        <nav
          className="flex flex-wrap items-center gap-x-6 gap-y-0 mb-4"
          style={{ fontFamily: 'var(--font-wished)' }}
        >
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-xs tracking-[0.18em] uppercase inline-flex items-center min-h-[44px]"
              style={{ color: "#57534e", textDecoration: "none" }}
            >
              {l.label}
            </Link>
          ))}
          <a
            href="mailto:hello@getwished.com"
            className="text-xs tracking-[0.08em] inline-flex items-center min-h-[44px]"
            style={{ color: "#57534e", textDecoration: "none" }}
          >
            hello@getwished.com
          </a>
        </nav>
        <p className="text-sm leading-relaxed max-w-xl" style={{ color: "#57534e", fontFamily: 'var(--font-wished)' }}>
          Wished is an independent planner, made in the UK. It is not affiliated with, endorsed by or
          sponsored by Disney. Walt Disney World and its park and attraction names are trademarks of Disney.
        </p>
        <p className="text-xs mt-3" style={{ color: "#57534e", fontFamily: 'var(--font-wished)' }}>
          &copy; {new Date().getFullYear()} Wished
        </p>
      </div>
    </footer>
  );
}

export default function RootLayout({ children }) {
  return (
    <html lang="en-GB">
      <body style={{ background: "#ebe5d8" }}>
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
