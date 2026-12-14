const names = [
  "page", "card", "raised", "ink", "soft", "muted", "line", "edge", "brand", "brand-hover", "on-brand",
  "good", "tint", "warn", "bad", "small", "small-fill", "gone", "shelf",
];

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // The light and dark values are in src/index.css.
      colors: Object.fromEntries(names.map((name) => [name, `rgb(var(--${name}) / <alpha-value>)`])),
    },
  },
  plugins: [],
};