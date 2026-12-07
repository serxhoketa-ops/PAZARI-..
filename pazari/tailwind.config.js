/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        wine: {
          50: '#fbf1f4',
          100: '#f7e2e8',
          200: '#efc5d2',
          300: '#e29ab1',
          400: '#cf6487',
          500: '#b23a61',
          600: '#8a2b46',
          700: '#73243b',
          800: '#5b1c2f',
          900: '#461523'
        },
        ink: {
          900: '#141419',
          800: '#1b1b22',
          700: '#24242c',
          600: '#31313b'
        }
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,16,20,.05), 0 1px 3px rgba(16,16,20,.04)',
        pop: '0 10px 40px rgba(20,20,25,.18)'
      }
    }
  },
  plugins: []
};
