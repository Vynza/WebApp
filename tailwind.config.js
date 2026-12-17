/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Inter"', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"SF Mono"', 'monospace'],
      },
      colors: {
        surface: {
          0: '#000000',
          1: '#060608',
          2: '#0a0a0d',
          3: '#0f0f13',
          4: '#141418',
          5: '#19191f',
          6: '#1e1e26',
          7: '#25252f',
        },
        edge: {
          DEFAULT: 'rgba(255,255,255,0.06)',
          hover: 'rgba(255,255,255,0.1)',
          active: 'rgba(255,255,255,0.15)',
        },
      },
      animation: {
        'pulse-slow': 'pulse 4s cubic-bezier(0.4,0,0.6,1) infinite',
        'bars': 'eqBar 1.2s ease-in-out infinite alternate',
      },
      keyframes: {
        eqBar: {
          '0%': { height: '25%' },
          '100%': { height: '90%' },
        },
      },
    },
  },
  plugins: [],
}
