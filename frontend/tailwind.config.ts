import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        clinical: {
          bg: 'var(--color-canvas, #F8FAFC)',
          surface: 'var(--color-surface, #FFFFFF)',
          muted: 'var(--color-surface-muted, #F1F5F9)',
          border: 'var(--color-surface-border, #CBD5E1)',
          'border-subtle': '#E2E8F0',
          text: 'var(--color-text-primary, #0F172A)',
          subtext: 'var(--color-text-secondary, #334155)',
          mutedtext: 'var(--color-text-muted, #64748B)',
          primary: '#0F766E', // Deep Teal institucional MINSAL
          'primary-hover': '#115E59',
          accent: '#0284c7', // Sky-600 médico de alta fidelidad
          'accent-hover': '#0369a1',
          danger: '#ef4444', // Crimson urgencias
          'danger-bg': '#FEF2F2',
          warning: '#f59e0b', // Amber alertas clínicas
          'warning-bg': '#FEF3C7',
          healthy: '#10b981', // Emerald RNPI verificado / salud
          'healthy-bg': '#ECFDF5',
        },
        medical: {
          blue: '#0284c7',
          'blue-dark': '#0369a1',
          'blue-light': '#e0f2fe',
          teal: '#0F766E',
          'teal-dark': '#115E59',
          'teal-light': '#ccfbf1',
          emerald: '#10b981',
          amber: '#f59e0b',
          crimson: '#ef4444',
        },
        fonasa: {
          a: '#64748B',
          b: '#0284C7',
          c: '#7C3AED',
          d: '#D97706',
          isapre: '#0F766E',
        },
      },
      boxShadow: {
        'clinical-sm': '0 1px 2px 0 rgba(15, 23, 42, 0.05)',
        'clinical-md': '0 4px 6px -1px rgba(15, 23, 42, 0.07), 0 2px 4px -2px rgba(15, 23, 42, 0.05)',
        'clinical-lg': '0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.04)',
        'clinical-glow': '0 0 20px -5px rgba(2, 132, 199, 0.25)',
        'clinical-glow-healthy': '0 0 20px -5px rgba(16, 185, 129, 0.25)',
      },
      fontFamily: {
        sans: ['var(--font-plus-jakarta)', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        card: '14px',
        control: '10px',
      },
      animation: {
        'heart-beat': 'heart-beat 1.6s ease-in-out infinite',
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        'heart-beat': {
          '0%, 100%': { transform: 'scale(1)' },
          '14%': { transform: 'scale(1.18)' },
          '28%': { transform: 'scale(1)' },
          '42%': { transform: 'scale(1.12)' },
          '70%': { transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
