/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#171412",
        muted: "#655f58",
        paper: "#fffaf2",
        cream: "#f5efe3",
        clay: "#b94f35",
        moss: "#436c4b",
        marigold: "#d99b28",
        river: "#28637a",
        coral: "#d86f59",
      },
      boxShadow: {
        soft: "0 18px 44px rgba(36, 28, 22, 0.10)",
        lift: "0 22px 60px rgba(36, 28, 22, 0.16)",
      },
      fontFamily: {
        body: ["Inter", "Aptos", "Segoe UI", "sans-serif"],
        display: ["Fraunces", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
