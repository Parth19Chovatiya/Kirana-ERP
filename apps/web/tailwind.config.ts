import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        alabaster: '#F7F8FA',
        emeraldDeep: '#064E3B',
        emeraldBrand: '#047857',
        saffron: '#F59E0B',
        coral: '#E11D48',
        ice: '#0284C7',
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        glass: '0 1px 2px rgba(15, 23, 42, 0.04), 0 10px 28px -10px rgba(15, 23, 42, 0.08)',
        cardLift: '0 14px 30px -12px rgba(6, 78, 59, 0.16)',
      },
    },
  },
  plugins: [],
};

export default config;
