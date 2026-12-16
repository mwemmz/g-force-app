import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: { extend: {
    colors: {
      background: 'var(--background)', foreground: 'var(--foreground)', primary: 'var(--primary)', 'primary-foreground': 'var(--primary-foreground)',
      secondary: 'var(--secondary)', 'secondary-foreground': 'var(--secondary-foreground)', muted: 'var(--muted)', 'muted-foreground': 'var(--muted-foreground)',
      card: 'var(--card)', 'card-foreground': 'var(--card-foreground)', border: 'var(--border)', input: 'var(--input)', ring: 'var(--ring)',
      positive: 'var(--positive)', warning: 'var(--warning)', danger: 'var(--danger)', info: 'var(--info)'
    }, borderRadius: { DEFAULT: 'var(--radius)' }
  } }, plugins: []
};

export default config;
