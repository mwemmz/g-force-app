import type { Config } from 'tailwindcss';

// Colours come from CSS variables so each screen can switch theme. This helper keeps Tailwind's opacity
// shorthand (bg-danger/10) working with them.
const v = (name: string): string => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  // Hover styles apply only on devices that really hover, so a tap on a phone never leaves a stuck hover state.
  future: { hoverOnlyWhenSupported: true },
  theme: {
    extend: {
      colors: {
        background: v('background'), foreground: v('foreground'), primary: v('primary'), 'primary-foreground': v('primary-foreground'),
        secondary: v('secondary'), 'secondary-foreground': v('secondary-foreground'), muted: v('muted'), 'muted-foreground': v('muted-foreground'),
        card: v('card'), 'card-foreground': v('card-foreground'), border: v('border'), input: v('input'), ring: v('ring'),
        positive: v('positive'), warning: v('warning'), danger: v('danger'), 'danger-solid': v('danger-solid'), info: v('info'),
        // Fixed dark navy used for the top bar and side bar in both themes.
        gold: v('gold'), chrome: v('chrome'), 'chrome-border': v('chrome-border'),
      },
      // One corner scale for the whole app: controls 12px, cards 20px, large panels 28px, pills fully round.
      borderRadius: { none: '0', sm: '8px', DEFAULT: '12px', md: '12px', lg: '14px', xl: '16px', '2xl': '20px', '3xl': '28px', full: '9999px' },
      fontFamily: { display: ['var(--font-display)'] },
      fontSize: { '2xs': ['0.75rem', { lineHeight: '1rem' }] },
      transitionTimingFunction: { strong: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    },
  },
  plugins: [],
};

export default config;
