/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./js/**/*.js"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "monospace"]
      },
      colors: {
        fairway: {
          50: "#f2f8f5",
          100: "#dfeee6",
          200: "#c1ddd0",
          300: "#96c4b0",
          400: "#64a38a",
          500: "#41866c",
          600: "#2f6b55",
          700: "#265645",
          800: "#214539",
          900: "#1e3b31",
          950: "#0f201a"
        }
      }
    }
  },
  plugins: []
};
