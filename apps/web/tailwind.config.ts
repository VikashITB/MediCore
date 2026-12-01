import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: { extend: { colors: { brand: { 50: '#eff8ff', 100: '#dff1ff', 500: '#1784c7', 600: '#0f6da8', 700: '#0c5686' } } } },
  plugins: [],
};

export default config;
