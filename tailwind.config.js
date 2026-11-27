/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#101214', 900: '#16181b', 800: '#1d2024', 700: '#272b30', 600: '#363b41', 500: '#4a5058', 400: '#7b838d', 300: '#a3abb4', 200: '#c9cfd6', 100: '#e6e9ec' },
        accent: { DEFAULT: '#5b9bd5', dim: '#2f5b86' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
};
