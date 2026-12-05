/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        ui: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ink: {
          950: '#0b0d10',
          900: '#111418',
          850: '#171b21',
          800: '#1e232b',
          700: '#2a303a',
          600: '#3a4250',
          500: '#5a6474',
          400: '#8b95a5',
          300: '#b6bec9',
        },
      },
      boxShadow: {
        panel: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 18px 40px -24px rgba(0,0,0,0.7)',
        page: '0 24px 60px -20px rgba(0,0,0,0.75), 0 2px 8px rgba(0,0,0,0.35)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { 'fade-in': 'fade-in .18s ease-out both' },
    },
  },
  plugins: [],
}
