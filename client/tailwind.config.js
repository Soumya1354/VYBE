/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        display: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        accent: {
          DEFAULT: 'var(--vybe-accent)',
          hover: 'var(--vybe-accent-hover)',
          soft: 'var(--vybe-accent-soft)',
          ink: 'var(--vybe-accent-ink)',
        },
        panel: 'var(--vybe-panel)',
        header: 'var(--vybe-header)',
        canvas: 'var(--vybe-chat-bg)',
        bubble: {
          in: 'var(--vybe-bubble-in)',
          out: 'var(--vybe-bubble-out)',
        },
      },
    },
  },
  plugins: [],
};
