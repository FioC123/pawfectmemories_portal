// Prebuilt Tailwind for GitHub Pages.
// The browser must not compile styles. After adding or renaming classes in
// HTML or JS, run `npm run build:css` and commit tailwind.css with the change.
// shadow-taste reads --pm-shadow-taste so each page can keep its own shadow.

/** @type {import('tailwindcss').Config} */
module.exports = {
  future: { hoverOnlyWhenSupported: true },
  darkMode: "class",
  content: ["./*.html", "./*.js"],
  theme: {
    extend: {
      colors: {
        "pm-green": "rgb(var(--pm-primary) / <alpha-value>)",
        "pm-oak": "rgb(var(--pm-primary) / <alpha-value>)",
        "pm-cream": "rgb(var(--pm-page) / <alpha-value>)",
        "pm-dark-bg": "rgb(var(--pm-page) / <alpha-value>)",
        "pm-dark-surface": "rgb(var(--pm-card) / <alpha-value>)",
        "pm-dark-border": "rgb(var(--pm-line) / <alpha-value>)",
        "pm-sidebar": "rgb(var(--pm-sidebar) / <alpha-value>)",
        "pm-fill": "rgb(var(--pm-fill) / <alpha-value>)",
        "pm-elevated": "rgb(var(--pm-elevated) / <alpha-value>)",
        "pm-ink": "rgb(var(--pm-ink) / <alpha-value>)",
        "pm-page": "rgb(var(--pm-page) / <alpha-value>)",
        "pm-on": "rgb(var(--pm-on) / <alpha-value>)",
        "pm-secondary": "rgb(var(--pm-secondary) / <alpha-value>)",
        "pm-muted": "rgb(var(--pm-muted) / <alpha-value>)",
        "pm-success": "rgb(var(--pm-success) / <alpha-value>)",
        "pm-warning": "rgb(var(--pm-warning) / <alpha-value>)",
        "pm-danger": "rgb(var(--pm-danger) / <alpha-value>)",
        "pm-info": "rgb(var(--pm-info) / <alpha-value>)",
        "pm-sage": "rgb(var(--pm-sage) / <alpha-value>)",
        "pm-clay": "rgb(var(--pm-clay) / <alpha-value>)",
        error: "rgb(var(--pm-danger) / <alpha-value>)"
      },
      fontFamily: {
        serif: ['"Playfair Display"', "serif"],
        sans: ['"Noto Sans HK"', '"Inter"', "sans-serif"]
      },
      boxShadow: {
        taste: "var(--pm-shadow-taste)",
        "taste-dark": "var(--pm-shadow-taste-dark)"
      }
    }
  },
  plugins: [
    require("@tailwindcss/forms"),
    require("@tailwindcss/container-queries")
  ]
};
