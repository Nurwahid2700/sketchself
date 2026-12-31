/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        bg: 'var(--color-bg)',
        card: 'var(--color-card)',
        text: 'var(--color-text)',
        'text-secondary': 'var(--color-text-secondary)',
        border: 'var(--color-border)',
        accent: 'var(--color-accent)',
        'accent-text': 'var(--color-accent-text)',
        'accent-secondary': 'var(--color-accent-secondary)',
      },
      borderRadius: {
        card: '12px',
      },
      boxShadow: {
        soft: '0 2px 10px rgba(36, 34, 31, 0.06)',
        'soft-lg': '0 8px 24px rgba(36, 34, 31, 0.1)',
      },
    },
  },
  plugins: [],
};
