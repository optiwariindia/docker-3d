import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        universe: {
          bg: '#050914',
          surface: '#0a1226',
          card: '#0e1933',
          border: 'rgba(56, 189, 248, 0.18)',
          blue: '#38bdf8',
          electric: '#0ea5e9',
          amber: '#facc15',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(14, 165, 233, 0.35)',
        amberGlow: '0 0 24px -6px rgba(250, 204, 21, 0.3)',
      },
    },
  },
  plugins: [],
};

export default config;
