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
