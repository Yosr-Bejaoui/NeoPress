/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fraunces"', '"IBM Plex Sans Arabic"', 'Georgia', 'serif'],
        serif: ['"Fraunces"', '"IBM Plex Sans Arabic"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', '"IBM Plex Sans Arabic"', 'system-ui', '-apple-system', 'sans-serif'],
        arabic: ['"IBM Plex Sans Arabic"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        paper: {
          DEFAULT: '#F7F5F0',
          tint: '#EFECE5',
          card: '#FFFFFF',
          line: '#E3DED5',
        },
        ink: {
          DEFAULT: '#141311',
          soft: '#4F4A43',
          muted: '#6D675E',
          obsidian: '#0F0F0E',
          charcoal: '#171715',
          band: '#151412',
          rule: '#2A2824',
        },
        lapis: {
          DEFAULT: '#1E3A8A',
          hover: '#172E6E',
          dark: '#8BB2FF',
        },
      },
    },
  },
  plugins: [],
};