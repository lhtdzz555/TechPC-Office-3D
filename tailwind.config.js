/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#0B1524',
          900: '#0F1E36',
          800: '#17263B',
          700: '#1E324D',
        },
        brand: {
          blue: '#2563EB',
          cyan: '#06B6D4',
        },
        surface: {
          light: '#F1F5F9',
        },
        status: {
          success: '#16A34A',
          warning: '#D97706',
          danger: '#DC2626',
        },
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(23, 38, 59, 0.06), 0 1px 2px -1px rgba(23, 38, 59, 0.04)',
        elevated: '0 10px 25px -5px rgba(15, 30, 54, 0.12), 0 4px 10px -2px rgba(15, 30, 54, 0.06)',
      },
    },
  },
  plugins: [],
};
