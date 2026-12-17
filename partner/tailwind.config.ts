import type { Config } from 'tailwindcss';

/**
 * Partner palette: same layout language as the admin (dark sidebar, soft cards) but its own
 * identity — deep lagoon sidebar, VivuGo teal (#00A8A2, the traveller site's brand) for actions,
 * slate neutrals. Token names match the admin so shared class recipes read the same.
 */
const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        vivugo: {
          teal: {
            50: '#ECFDFB', 100: '#CCFBF5', 200: '#99F3EA', 300: '#5FE3D8',
            400: '#2DD4C8', 500: '#14B8AE', 600: '#00A8A2', 700: '#0B7F7B',
            800: '#0F6563', 900: '#114E4D',
          },
          sky: {
            50: '#F0F9FF', 100: '#E0F2FE', 200: '#BAE6FD', 300: '#7DD3FC',
            400: '#38BDF8', 500: '#0EA5E9', 600: '#0284C7', 700: '#0369A1',
            800: '#075985', 900: '#0C4A6E',
          },
          purple: {
            50: '#F5F3FF', 100: '#EDE9FE', 200: '#DDD6FE', 300: '#C4B5FD',
            400: '#A78BFA', 500: '#8B5CF6', 600: '#7C3AED', 700: '#6D28D9',
            800: '#5B21B6', 900: '#4C1D95',
          },
          gold: { 50: '#FEFCE8', 100: '#FEF9C3', 500: '#CA8A04', 700: '#A16207' },
          mint: { 50: '#ECFDF5', 100: '#D1FAE5', 200: '#A7F3D0', 500: '#10B981', 600: '#059669', 700: '#047857' },
          amber: { 50: '#FFFBEB', 100: '#FEF3C7', 200: '#FDE68A', 500: '#F59E0B', 600: '#D97706', 700: '#B45309' },
          red: { 50: '#FEF2F2', 100: '#FEE2E2', 200: '#FECACA', 500: '#EF4444', 600: '#DC2626', 700: '#B91C1C' },
          neutral: {
            0: '#FFFFFF', 50: '#F8FAFC', 100: '#F1F5F9', 200: '#E2E8F0',
            300: '#CBD5E1', 400: '#94A3B8', 500: '#64748B', 600: '#475569', 700: '#334155',
            800: '#1E293B', 900: '#0F172A',
          },
          lagoon: { 800: '#0B2B2E', 900: '#071F22', 950: '#041417' },
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.5rem' },
      boxShadow: {
        soft: '0 1px 2px rgba(15,23,42,0.03), 0 8px 24px rgba(15,23,42,0.04)',
        lift: '0 12px 28px rgba(15,23,42,0.08)',
        teal: '0 10px 24px rgba(0,168,162,0.30)',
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
