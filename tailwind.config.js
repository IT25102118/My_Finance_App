/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '"Noto Sans Sinhala"', 'system-ui', '-apple-system', 'sans-serif'],
        sinhala: ['"Noto Sans Sinhala"', 'Inter', 'sans-serif'],
      },
      colors: {
        background: 'var(--bg-main)',
        surface: 'var(--bg-surface)',
        card: {
          DEFAULT: 'var(--bg-card)',
          foreground: 'var(--text-primary)',
        },
        primary: {
          DEFAULT: 'rgb(var(--emerald-primary-rgb) / <alpha-value>)',
          button: 'rgb(var(--emerald-button-rgb) / <alpha-value>)',
          foreground: '#FFFFFF',
        },
        foreground: 'var(--text-primary)',
        muted: {
          DEFAULT: 'var(--bg-surface)',
          foreground: 'var(--text-secondary)',
        },
        border: 'var(--border-color)',
        income: 'rgb(var(--color-income-rgb) / <alpha-value>)',
        expense: 'rgb(var(--color-expense-rgb) / <alpha-value>)',
        warning: 'rgb(var(--color-warning-rgb) / <alpha-value>)',
        info: 'rgb(var(--color-info-rgb) / <alpha-value>)',
        ring: 'rgb(var(--emerald-primary-rgb) / <alpha-value>)',
      },
      borderRadius: {
        card: '14px',
        lg: '12px',
        xl: '16px',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        nav: 'var(--shadow-nav)',
      },
      spacing: {
        touch: '44px',
      },
    },
  },
  plugins: [],
};
