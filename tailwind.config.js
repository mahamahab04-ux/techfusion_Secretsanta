/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        ivory: {
          50: '#FDFCF9',
          100: '#FAF8F3',
          200: '#F4EFE4',
          300: '#EAE1CC',
        },
        gold: {
          100: '#FBF5E6',
          200: '#F2E3BE',
          300: '#E2C581',
          400: '#CFA754',
          500: '#B88A3B',
          600: '#9A6F26',
          700: '#7B561B',
          800: '#5C3F13',
        },
        onyx: {
          950: '#0D0B09',
          900: '#171411',
          800: '#241F1A',
          700: '#3B332A',
        },
        obsidian: {
          950: '#0D0B09',
          900: '#14110E',
          850: '#1B1713',
          800: '#221D18',
          750: '#2B241E',
          700: '#362D25',
        },
        cobalt: {
          400: '#D6B162',
          500: '#B88A3B',
          600: '#9A6F26',
          700: '#7B561B',
        },
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(184,138,59,0.28), 0 14px 36px -12px rgba(154,111,38,0.34)',
        luxury: '0 1px 2px rgba(23,20,17,0.04), 0 18px 46px -22px rgba(23,20,17,0.14)',
        card: '0 10px 30px -14px rgba(23,20,17,0.1)',
      },
    },
  },
  plugins: [],
};
