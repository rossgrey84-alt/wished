const SITE = "https://getwished.com";

const PAGES = [
  { path: "", priority: 1 },
  { path: "/guides", priority: 0.8 },
  { path: "/lightning-lane", priority: 0.7 },
  { path: "/fireworks", priority: 0.7 },
  { path: "/quick-service-dining", priority: 0.7 },
  { path: "/split-your-day", priority: 0.7 },
  { path: "/what-to-pack", priority: 0.7 },
  { path: "/about", priority: 0.5 },
  { path: "/contact", priority: 0.4 },
  { path: "/privacy", priority: 0.3 },
];

export default function sitemap() {
  const lastModified = new Date();
  return PAGES.map((p) => ({
    url: `${SITE}${p.path}`,
    lastModified,
    changeFrequency: "monthly",
    priority: p.priority,
  }));
}
