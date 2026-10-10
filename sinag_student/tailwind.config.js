/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./App.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
    "./app/**/*.{js,jsx,ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        "light-bg": "#FFF8EA",
        "light-card": "#FFFEF9", "light-heading": "#3F2B32", "light-muted": "#77675F", "light-primary": "#7A304A", "light-soft": "#F7EDDD", "light-track": "#EBDDCC", "light-border": "#EBDDCC", "light-gold": "#F2BD50",
        "student-card": "#FFFCF1",
        "student-heading": "#542E43",
        "student-muted": "#8A675C",
        "student-primary": "#7A304A",
        "student-soft": "#FFE9CF",
        "student-track": "#EFCB76",
        "student-border": "#E9BC58",
        "student-gold": "#E2A437",
        "surface-bright": "#f6f9ff",
        "primary": "#0061a5",
        "primary-fixed": "#d2e4ff",
        "secondary-fixed": "#d6e3ff",
        "surface-container-high": "#e4e9f0",
        "surface-container-lowest": "#ffffff",
        "on-surface": "#171c21",
        "on-surface-variant": "#3f4753",
        "outline-variant": "#bfc7d5",
        "outline": "#707884",
        "on-primary": "#ffffff",
        "primary-container": "#0099ff"
      }
    },
  },
  plugins: [],
}
