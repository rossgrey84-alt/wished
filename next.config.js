/** @type {import('next').NextConfig} */
const nextConfig = {
  // The plan email loads Wished's fonts from getwished.com/fonts (mail apps that support web
  // fonts, such as Apple Mail). Allow them to be fetched from anywhere and cache them for a year.
  async headers() {
    return [
      {
        source: "/fonts/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
  // Short addresses for social videos, where there is no clickable link. Each one lands on the
  // homepage tagged with its source, so PostHog can tell those visitors apart from people who type
  // getwished.com. Temporary redirects, so the destination can change later.
  async redirects() {
    const tiktok = "/?utm_source=tiktok&utm_medium=social&utm_campaign=video";
    return ["/tiktok", "/TikTok", "/Tiktok", "/TIKTOK"].map((source) => ({
      source,
      destination: tiktok,
      permanent: false,
    }));
  },
};
module.exports = nextConfig;
