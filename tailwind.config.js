/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sorani: ['"Noto Sans Arabic"', 'sans-serif'],
      },
      colors: {
        ivory: '#efe5d2',
        gold: '#d9a441',
        ember: '#ef5a2b',
        obsidian: '#141218',
        crimson: '#8f1d2c',
      },
      boxShadow: {
        glow: '0 0 30px rgba(217,164,65,0.28)',
        ember: '0 0 30px rgba(239,90,43,0.35)',
      },
    },
  },
  plugins: [],
}
