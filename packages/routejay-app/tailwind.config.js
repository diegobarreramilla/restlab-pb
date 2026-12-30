/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ['./src/**/*.{js,jsx}'],
  prefix: '',
  theme: {
    // The same scale as `font.size` in the themes, so classes and styles never differ.
    extend: {
      fontSize: {
        '2xs': ['var(--t-font-size-xs)', '1rem'],
        'xs': ['var(--t-font-size-sm)', '1rem'],
        'sm': ['var(--t-font-size-base)', '1.25rem'],
        'base': ['var(--t-font-size-md)', '1.5rem'],
        'lg': ['var(--t-font-size-lg)', '1.5rem'],
        'xl': ['var(--t-font-size-xl)', '1.75rem'],
        '2xl': ['var(--text-title)', '2rem']
      },
      fontFamily: { mono: 'var(--ui-mono)' }
    }
  },
  plugins: []
};
