import type { Config } from 'tailwindcss';

/**
 * Admin palette follows the LocalGo admin language: deep teal sidebar,
 * brand teal (#33D7D1) everywhere; neutrals are CSS-variable backed (light/dark).
 * Token names are kept (`vivugo.teal` = primary action scale) so every page restyles at once.
 */
const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        vivugo: {
          // Primary action scale (sky-cyan)
          teal: {
            50: '#F0FDFC', 100: '#CCFBF6', 200: '#99F6EC', 300: '#5EE7DF',
            400: '#33D7D1', 500: '#1FBFB8', 600: '#0F9D94', 700: '#0E7C76',
            800: '#115E59', 900: '#134E4A',
          },
          // Navigation / AI accent (violet)
          purple: {
            50: '#F0FDFC', 100: '#CCFBF6', 200: '#99F6EC', 300: '#5EE7DF',
            400: '#33D7D1', 500: '#1FBFB8', 600: '#0F9D94', 700: '#0E7C76',
            800: '#115E59', 900: '#134E4A',
          },
          sky: {
            50: '#F0FDFC', 100: '#CCFBF6', 200: '#99F6EC', 300: '#5EE7DF',
            400: '#33D7D1', 500: '#1FBFB8', 600: '#0F9D94', 700: '#0E7C76',
            800: '#115E59', 900: '#134E4A',
          },
          gold: { 50: '#FEFCE8', 100: '#FEF9C3', 500: '#CA8A04', 700: '#A16207' },
          mint: { 50: '#ECFDF5', 100: '#D1FAE5', 200: '#A7F3D0', 500: '#10B981', 600: '#059669', 700: '#047857' },
          amber: { 50: '#FFFBEB', 100: '#FEF3C7', 200: '#FDE68A', 500: '#F59E0B', 600: '#D97706', 700: '#B45309' },
          red: { 50: '#FEF2F2', 100: '#FEE2E2', 200: '#FECACA', 500: '#EF4444', 600: '#DC2626', 700: '#B91C1C' },
          neutral: {
            0: 'rgb(var(--n-0) / <alpha-value>)',
            50: 'rgb(var(--n-50) / <alpha-value>)',
            100: 'rgb(var(--n-100) / <alpha-value>)',
            200: 'rgb(var(--n-200) / <alpha-value>)',
            300: 'rgb(var(--n-300) / <alpha-value>)',
            400: 'rgb(var(--n-400) / <alpha-value>)',
            500: 'rgb(var(--n-500) / <alpha-value>)',
            600: 'rgb(var(--n-600) / <alpha-value>)',
            700: 'rgb(var(--n-700) / <alpha-value>)',
            800: 'rgb(var(--n-800) / <alpha-value>)',
            900: 'rgb(var(--n-900) / <alpha-value>)',
          },
          space: { 800: '#0F2E2E', 900: '#0B2B2B', 950: '#071F1F' },
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgba(15,23,42,0.03), 0 8px 24px rgba(15,23,42,0.04)',
        lift: '0 12px 28px rgba(15,23,42,0.08)',
        glow: '0 10px 24px rgba(20,184,166,0.28)',
        violet: '0 10px 24px rgba(20,184,166,0.32)',
      },
      keyframes: {
        'fade-up': { from: { opacity: '0', transform: 'translateY(8px)' }, to: { opacity: '1', transform: 'none' } },
        // Opacity only: a transform on a page wrapper would trap position:fixed drawers inside it.
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: {
        'fade-up': 'fade-up 380ms cubic-bezier(0.2,0.8,0.2,1) both',
        'fade-in': 'fade-in 300ms ease-out backwards',
      },
    },
  },
  plugins: [],
};

export default config;
