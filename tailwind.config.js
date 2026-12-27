/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sorani: ['"Noto Sans Arabic"', 'ui-sans-serif', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink: '#0b0714',
        plum: '#17101f',
        plum2: '#211631',
        neon: '#ff4d8d',
        amber2: '#ff8a3d',
        goldk: '#f5c542',
        mint: '#2dd4bf',
      },
      boxShadow: {
        glow: '0 10px 40px rgba(255,77,141,0.35)',
        soft: '0 10px 30px rgba(0,0,0,0.45)',
      },
    },
  },
  plugins: [],
}
