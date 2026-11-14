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
        daksina: {
          red: {
            DEFAULT: '#BC2229',
            dark: '#9B1B21',
            light: '#E23C44',
            50: '#FDF2F2',
            100: '#FDE8E8',
            500: '#BC2229',
            600: '#A71D23',
            700: '#8A181D',
          },
          gold: {
            DEFAULT: '#F89F35',
            dark: '#D9821E',
            light: '#FBBF6F',
            50: '#FEF8EE',
            100: '#FDF0DC',
            500: '#F89F35',
          },
          charcoal: {
            DEFAULT: '#424143',
            dark: '#2A2A2B',
            light: '#5E5D60',
            50: '#F4F4F5',
            100: '#E4E4E7',
            800: '#27272A',
            900: '#18181B',
          },
          surface: '#F8F9FA',
          border: '#E5E7EB',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
