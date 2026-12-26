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
          DEFAULT: 'var(--emerald-primary)',
          button: 'var(--emerald-button)',
          foreground: '#FFFFFF',
        },
        foreground: 'var(--text-primary)',
        muted: {
          DEFAULT: 'var(--bg-surface)',
          foreground: 'var(--text-secondary)',
        },
        border: 'var(--border-color)',
        income: 'var(--color-income)',
        expense: 'var(--color-expense)',
        warning: 'var(--color-warning)',
        info: 'var(--color-info)',
        ring: 'var(--emerald-primary)',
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
