/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: '#09090B',
        charcoal: '#111114',
        midnight: '#16161B',
        bone: '#F5F3EE',
        limeglow: '#C6F135',
        coral: '#FF5D3A',
        surface: 'var(--vybe-surface)',
        'surface-elevated': 'var(--vybe-surface-elevated)',
        accent: {
          DEFAULT: 'var(--vybe-accent)',
          glow: 'var(--vybe-accent-glow)',
          soft: 'var(--vybe-accent-soft)',
          ink: 'var(--vybe-accent-ink)',
        },
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.35rem',
        '4xl': '1.75rem',
      },
      boxShadow: {
        glass: '0 12px 40px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
        glow: '0 0 38px -8px var(--vybe-accent-glow)',
        tactile: '0 2px 0 rgba(255, 255, 255, 0.06) inset, 0 18px 42px -12px rgba(0, 0, 0, 0.6)',
      },
      animation: {
        'pulse-slow': 'pulse 3.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        float: 'float 6s ease-in-out infinite',
        'spin-slow': 'spin 28s linear infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
    },
  },
  plugins: [],
};
