import { GuideLayout } from "../GuideLayout";
import Link from "next/link";

export const metadata = {
  title: "Disney World planning guides for UK families",
  description: "Short, specific guides for a first Walt Disney World trip: Lightning Lane, where to watch the fireworks, quick-service food, what to pack and how to pace your days.",
  alternates: { canonical: "/guides" },
  openGraph: {
    type: "article",
    siteName: "Wished",
    locale: "en_GB",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: "Wished" }],
    url: "/guides",
    title: "Disney World planning guides for UK families",
    description: "Short, specific guides for a first Walt Disney World trip: Lightning Lane, where to watch the fireworks, quick-service food, what to pack and how to pace your days.",
  },
  twitter: {
    card: "summary_large_image",
    images: ["/opengraph-image.png"],
    title: "Disney World planning guides for UK families",
    description: "Short, specific guides for a first Walt Disney World trip: Lightning Lane, where to watch the fireworks, quick-service food, what to pack and how to pace your days.",
  },
};

const guides = [
  {
    href: "/split-your-day",
    title: "Why we split every park day into three",
    blurb:
      "The rhythm that saves your week — morning, a midday break, then the evening. Especially in the August heat.",
  },
  {
    href: "/quick-service-dining",
    title: "Getting the most out of your quick service dining plan",
    blurb:
      "The park-by-park bench of where to eat, and how to spend your credits so you're not throwing money away.",
  },
  {
    href: "/what-to-pack",
    title: "What to pack",
    blurb:
      "What actually earns its place in your park bag in Florida heat — and what to leave at home.",
  },
  {
    href: "/lightning-lane",
    title: "Lightning Lane, made simple",
    blurb: "When paying to skip the line is worth it, and when it isn't.",
  },
  {
    href: "/fireworks",
    title: "Where to watch the fireworks",
    blurb:
      "The best spots for the nighttime shows — including a few free ones most people never think to use.",
  },
];

export default function GuidesPage() {
  return (
    <GuideLayout
      active="/guides"
      eyebrow="The Guides"
      title="Everything we wish we'd known"
      intro="The hard-won stuff, written down — the decisions, tactics and small habits that quietly make or break a Disney World trip. Read them before you go."
    >
      <div className="space-y-8">
        {guides.map((g) => (
          <Link key={g.href} href={g.href} className="block" style={{ textDecoration: "none" }}>
            <div className="group cursor-pointer">
              <h2
                className="text-2xl font-semibold tracking-tight mb-2 leading-tight transition-colors"
                style={{ fontFamily: 'var(--font-display)', color: "#29233d" }}
              >
                {g.title}
              </h2>
              <p className="text-stone-700 leading-relaxed">{g.blurb}</p>
              <span
                className="inline-block mt-2 text-xs tracking-[0.2em] uppercase"
                style={{ fontFamily: 'var(--font-wished)', color: "#90652d" }}
              >
                Read →
              </span>
            </div>
          </Link>
        ))}
      </div>
    </GuideLayout>
  );
}
