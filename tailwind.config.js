export default {
  content: [
    "./index.html",
    "./js/**/*.js",
  ],
  theme: {
    extend: {
      colors: {
        gold: "#14b8a6",
        "gold-light": "#5eead4",
        rose: "#d97742",
        dark: "#0b0f13",
        panel: "#151b22",
        ink: "#e8ecef",
        muted: "#8b95a1",
      },
      keyframes: {
        slideInUp: {
          "0%": { opacity: "0", transform: "translateY(34px) rotateX(4deg)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        pulseGold: {
          "0%, 100%": { color: "#14b8a6" },
          "50%": { color: "#2dd4bf" },
        },
        cardHover: {
          "0%": { transform: "translateY(0) scale(1)" },
          "100%": { transform: "translateY(-8px) scale(1.05)" },
        },
      },
      animation: {
        "slide-in": "slideInUp 0.6s ease-out both",
        "fade-in": "fadeIn 1s ease-out both",
        "pulse-gold": "pulseGold 2s infinite",
        "card-hover": "cardHover 0.4s ease-out forwards",
      },
    },
  },
  plugins: [],
};
