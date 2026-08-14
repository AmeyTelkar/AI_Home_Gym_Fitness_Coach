/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{js,jsx}', './index.html'],
  theme: {
    extend: {
      colors: {
        primary: '#1D9E75',
        danger: '#E24B4A',
        warning: '#BA7517',
        surface: '#1a1a1a',
        surface2: '#242424',
        'border-dark': '#2e2e2e',
        text1: '#f0f0f0',
        text2: '#888888',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
