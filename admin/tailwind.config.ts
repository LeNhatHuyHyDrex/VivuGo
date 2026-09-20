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
        vivugo: {
          teal: {
            50: '#EAF4F1', 100: '#D3E8E1', 200: '#A8D1C4', 300: '#7DB8A6',
            400: '#529E88', 500: '#2E8569', 600: '#17705A', 700: '#0B5C46',
            800: '#084534', 900: '#063025',
          },
          purple: {
            50: '#F5F0FB', 100: '#E9DFF6', 200: '#D3BFEA', 300: '#B79FDB',
            400: '#9A7FC9', 500: '#7C5CB4', 600: '#64479B', 700: '#4E3579',
            800: '#38265A', 900: '#26183C',
          },
          sky: {
            50: '#EFF7FD', 100: '#DFEFFA', 200: '#BFE0F3', 300: '#8FC7E8',
            400: '#5FA9D8', 500: '#3B8CC2', 600: '#2A6F9E', 700: '#1F5678',
            800: '#163E55', 900: '#0F2C3C',
          },
          gold: { 500: '#C9A227', 700: '#8F7118' },
          mint: { 500: '#1E8A5E', 700: '#126B45' },
          amber: { 500: '#E8A317', 700: '#9C6B08' },
          red: { 500: '#D64545', 700: '#A32E2E' },
          neutral: {
            0: '#FFFFFF', 50: '#F7F7F5', 100: '#EFEFEC', 200: '#E0E0DB',
            300: '#C8C8C1', 400: '#9A9A91', 500: '#6E6E66', 700: '#3A3A35',
            900: '#1C1E1C',
          },
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
