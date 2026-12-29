/** @type {import('tailwindcss').Config} */
// Wished palette: the "stone" greys are replaced with the site's warm ivory to plum-ink scale,
// so every stone-* class across the site uses the same colours as the homepage.
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        stone: {
          50: "#fbf8f1",
          100: "#f5f0e6",
          200: "#e7ddce",
          300: "#dcd2c3",
          400: "#988ea0",
          500: "#746b80",
          600: "#635d70",
          700: "#51475e",
          800: "#3a3150",
          900: "#29233d",
          950: "#1d1830",
        },
      },
    },
  },
  plugins: [],
};
