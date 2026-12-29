/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef3f9',
          100: '#d5e2f0',
          200: '#adc5e1',
          300: '#7ca2cc',
          400: '#4e7db3',
          500: '#2d5c94',
          600: '#1d4475',
          700: '#15345c',
          800: '#0f2544',
          900: '#0b1b33',
          950: '#071222',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 3px rgba(15, 37, 68, 0.06), 0 1px 2px rgba(15, 37, 68, 0.04)',
        card: '0 4px 16px -4px rgba(15, 37, 68, 0.08), 0 1px 3px rgba(15, 37, 68, 0.04)',
      },
    },
  },
  plugins: [],
};
