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
};
module.exports = nextConfig;
