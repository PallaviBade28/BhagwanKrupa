/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        farmGreen: "#1B5E20",
        accentGreen: "#4CAF50",
        cream: "#FAFAF7",
        card: "#FFFFFF",
        dueRed: "#C62828",
        warnAmber: "#E65100",
        textPrimary: "#1A1A1A",
        textSecondary: "#5C5C5C",
        borderSoft: "#E0E0D8"
      },
      fontFamily: {
        marathi: ["'Noto Sans Devanagari'", "system-ui", "sans-serif"],
        numbers: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      boxShadow: {
        card: "0 2px 8px rgba(0,0,0,0.08)"
      }
    }
  },
  plugins: []
};
