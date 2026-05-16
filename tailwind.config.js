/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // === New dark-first design system ===
        surface: {
          primary:   "#0A0E1A",
          secondary: "#111827",
          card:      "#1A2236",
          border:    "#1E293B",
          hover:     "#1F2D45",
        },
        text: {
          primary:   "#F1F5F9",
          secondary: "#94A3B8",
          tertiary:  "#475569",
          muted:     "#334155",
        },
        accent: {
          blue:      "#3B82F6",
          "blue-hover": "#2563EB",
          blue100:   "#DBEAFE",
        },
        profit: {
          DEFAULT: "#10B981",
          dim:     "#059669",
          bg:      "rgba(16,185,129,0.1)",
          glow:    "rgba(16,185,129,0.15)",
        },
        loss: {
          DEFAULT: "#EF4444",
          dim:     "#DC2626",
          bg:      "rgba(239,68,68,0.1)",
          glow:    "rgba(239,68,68,0.15)",
        },
        warning: "#F59E0B",
        gold:    "#EAB308",
        nse:     "#F97316",
        bse:     "#0EA5E9",

        // === Legacy tokens (keep for existing components) ===
        brand: {
          50:  "#eef6ff",
          100: "#d9eaff",
          200: "#b9d8ff",
          300: "#8bbcff",
          400: "#5497ff",
          500: "#3B82F6",
          600: "#2563EB",
          700: "#1842b0",
          800: "#163a8e",
          900: "#143372",
        },
        ink: {
          50:  "#f7f8fa",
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
      fontFamily: {
        sans:  ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "sans-serif"],
        mono:  ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        "price": ["14px", { lineHeight: "1.4", fontFamily: "JetBrains Mono, monospace" }],
      },
      boxShadow: {
        card:          "0 4px 24px rgba(0, 0, 0, 0.4)",
        elevated:      "0 8px 40px rgba(0, 0, 0, 0.6)",
        "glow-green":  "0 0 20px rgba(16, 185, 129, 0.15)",
        "glow-red":    "0 0 20px rgba(239, 68, 68, 0.15)",
        "glow-blue":   "0 0 20px rgba(59, 130, 246, 0.2)",
      },
      borderRadius: {
        card:   "12px",
        button: "8px",
        badge:  "4px",
      },
      spacing: {
        sidebar:  "240px",
        "sidebar-collapsed": "64px",
      },
      animation: {
        ticker:    "ticker 30s linear infinite",
        "fade-in": "fadeIn 0.2s ease-out",
        "slide-up": "slideUp 0.25s ease-out",
        "count-up": "countUp 0.6s ease-out",
        "flash-green": "flashGreen 0.3s ease-out",
        "flash-red":   "flashRed 0.3s ease-out",
      },
      keyframes: {
        ticker: {
          "0%":   { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        fadeIn: {
          "0%":   { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%":   { transform: "translateY(8px)", opacity: "0" },
          "100%": { transform: "translateY(0)",   opacity: "1" },
        },
        flashGreen: {
          "0%":   { backgroundColor: "rgba(16,185,129,0.3)" },
          "100%": { backgroundColor: "transparent" },
        },
        flashRed: {
          "0%":   { backgroundColor: "rgba(239,68,68,0.3)" },
          "100%": { backgroundColor: "transparent" },
        },
      },
      backgroundImage: {
        "grid-pattern": "radial-gradient(circle, #1E293B 1px, transparent 1px)",
      },
    },
  },
  plugins: [],
};
