import type { Config } from 'tailwindcss';
import plugin from 'tailwindcss/plugin';

/** Design tokens copied from the Stitch project "Reelwise AI Video Landing Page". */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'accent': '#C6F432',
        'on-accent': '#0B0B0B',
        'primary': '#0B0B0B',
        'on-primary': '#FFFFFF',
        'secondary': '#EDE6D8',
        'on-secondary': '#0B0B0B',
        'surface': '#F6F1E7',
        'on-surface': '#0B0B0B',
        'surface-muted': '#EDE6D8',
        'on-surface-muted': '#0B0B0B',
        'surface-card': '#FBF8F2',
        'on-surface-card': '#0B0B0B',
        'surface-dark': '#0B0B0B',
        'on-surface-dark': '#FFFFFF',
        'surface-chip': '#EDE6D8',
        'on-surface-chip': '#0B0B0B',
        'text-secondary': '#5F5E5E',
        'text-muted-dark': '#ADAAAA',
        'outline': '#DED7C9',
        'outline-strong': '#C9C6C5',
      },
      borderRadius: {
        'sm': '8px',
        'DEFAULT': '12px',
        'md': '16px',
        'lg': '20px',
        'xl': '24px',
        'full': '9999px',
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        'section-md': '64px',
        'section-lg': '96px',
        'page-margin': '32px',
      },
      fontFamily: {
        display: ['var(--font-inter)', 'sans-serif'],
        headline: ['var(--font-inter)', 'sans-serif'],
        body: ['var(--font-inter)', 'sans-serif'],
        label: ['var(--font-inter)', 'sans-serif'],
        mono: ['var(--font-spline-mono)', 'monospace'],
      },
      fontSize: {
        'display-xl': ['64px', { lineHeight: '68px', letterSpacing: '-2.2px', fontWeight: '800' }],
        'display-xl-mobile': ['32px', { lineHeight: '36px', letterSpacing: '-1px', fontWeight: '800' }],
        'display-lg': ['48px', { lineHeight: '52px', letterSpacing: '-1.6px', fontWeight: '800' }],
        'display-lg-mobile': ['28px', { lineHeight: '32px', letterSpacing: '-0.8px', fontWeight: '800' }],
        'headline-lg': ['32px', { lineHeight: '38px', letterSpacing: '-0.9px', fontWeight: '700' }],
        'headline-md': ['24px', { lineHeight: '30px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'title-lg': ['20px', { lineHeight: '28px', letterSpacing: '-0.3px', fontWeight: '600' }],
        'body-lg': ['18px', { lineHeight: '28px', letterSpacing: '-0.1px', fontWeight: '400' }],
        'body-md': ['15px', { lineHeight: '23px', letterSpacing: '0px', fontWeight: '400' }],
        'label-lg': ['15px', { lineHeight: '20px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'label-md': ['13px', { lineHeight: '18px', letterSpacing: '0px', fontWeight: '600' }],
        'mono-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.4px', fontWeight: '500' }],
      },
      transitionDuration: {
        'state-change': '150ms',
        'card-hover': '220ms',
      },
      transitionTimingFunction: {
        'state-change': 'cubic-bezier(0.2, 0, 0, 1)',
        'card-hover': 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [
    // Phones and tablets without much height, where the sign-in photo would push the button off the screen.
    plugin(({ addVariant }) => {
      addVariant('short', '@media (max-width: 1023px) and (max-height: 700px)');
      addVariant('shorter', '@media (max-width: 1023px) and (max-height: 600px)');
      addVariant('phone-landscape', '@media (min-width: 560px) and (max-width: 1023px) and (max-height: 480px)');
    }),
  ],
};

export default config;
