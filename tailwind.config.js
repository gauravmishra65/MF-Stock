/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef6ff",
          100: "#d9eaff",
          200: "#b9d8ff",
          300: "#8bbcff",
          400: "#5497ff",
          500: "#2e72f5",
          600: "#1c56db",
          700: "#1842b0",
          800: "#163a8e",
          900: "#143372",
        },
        ink: {
          50: "#f7f8fa",
          100: "#eef0f4",
          200: "#dde2ea",
          300: "#bcc3cf",
          400: "#8a93a3",
          500: "#5e6878",
          600: "#404a5b",
          700: "#2d3645",
          800: "#1f2632",
          900: "#141923",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)",
      },
    },
  },
  plugins: [],
};
