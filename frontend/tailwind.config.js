/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Price-stack buckets: an indigo→slate sequence, darkest = biggest/most fundamental.
        bucket: {
          crude: '#312e81',
          refining: '#4f46e5',
          distribution: '#a5b4fc',
          taxes: '#cbd5e1',
        },
      },
      keyframes: {
        dash: { to: { strokeDashoffset: '-12' } },
      },
    },
  },
  plugins: [],
}
