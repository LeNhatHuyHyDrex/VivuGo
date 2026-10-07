import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        /* Living Atlas semantic palette + design tokens */
        vivugo: {
          ink: { DEFAULT: '#102238', soft: '#31445B', dark: '#0D1724' },
          paper: { DEFAULT: '#F6F8F7', raised: '#FFFFFF', dark: '#162536' },
          jade: { DEFAULT: '#0E8175', deep: '#08645E', light: '#EAF4F1' },
          indigo: { DEFAULT: '#4436A8', deep: '#2B236F', light: '#F5F0FB' },
          sun: { DEFAULT: '#F4B942', light: '#FDF7EB' },
          terracotta: { DEFAULT: '#D97455', light: '#FBF0EC' },
          coral: '#E76F51',
          /* Design tokens from docs/design/DESIGN_TOKENS.md (ACCEPTED) */
          teal: {
            50: '#EAF4F1',
            100: '#D3E8E1',
            200: '#A8D1C4',
            300: '#7DB8A6',
            400: '#529E88',
            500: '#2E8569',
            600: '#17705A',
            700: '#0B5C46', /* CTA primary */
            800: '#084534',
            900: '#063025',
          },
          purple: {
            50: '#F5F0FB',
            100: '#E9DFF6',
            200: '#D3BFEA',
            300: '#B79FDB',
            400: '#9A7FC9',
            500: '#7C5CB4', /* AI accent */
            600: '#64479B',
            700: '#4E3579',
            800: '#38265A',
            900: '#26183C',
          },
          sky: {
            50: '#EFF7FD',
            100: '#DFEFFA',
            200: '#BFE0F3',
            300: '#8FC7E8',
            400: '#5FA9D8',
            500: '#3B8CC2',
            600: '#2A6F9E',
            700: '#1F5678',
            800: '#163E55',
            900: '#0F2C3C',
          },
          gold: {
            50: '#FBF5E6',
            100: '#F5E9C9',
            500: '#C9A227', /* Verified badge */
            700: '#8F7118',
          },
          mint: {
            50: '#E7F5EF',
            100: '#CFEBDE',
            500: '#1E8A5E', /* Trust/success */
            700: '#126B45',
          },
          amber: {
            50: '#FFF6E5',
            100: '#FFE9C2',
            500: '#E8A317',
            700: '#9C6B08',
          },
          red: {
            50: '#FDECEC',
            100: '#F9D4D4',
            500: '#D64545',
            700: '#A32E2E',
          },
          neutral: {
            0: '#FFFFFF',
            50: '#F7F7F5', /* app background */
            100: '#EFEFEC', /* divider, chip bg */
            200: '#E0E0DB', /* border light */
            300: '#C8C8C1', /* disabled */
            400: '#9A9A91', /* placeholder */
            500: '#6E6E66', /* secondary text */
            700: '#3A3A35', /* body text */
            900: '#1C1E1C', /* heading */
          },
        },
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Be Vietnam Pro"', 'Inter', 'sans-serif'],
      },
      backgroundImage: {
        'dawn-route': 'linear-gradient(135deg, #4436A8 0%, #4EA8DE 100%)',
        'coastal-wash': 'linear-gradient(135deg, #08645E 0%, #4EA8DE 100%)',
        'editorial-scrim': 'linear-gradient(180deg, rgba(16,34,56,0) 30%, rgba(16,34,56,.88) 100%)',
      },
      animation: {
        'fade-in': 'fadeIn 220ms ease-out',
        'slide-up': 'slideUp 280ms cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};

export default config;
