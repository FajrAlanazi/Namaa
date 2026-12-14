/** Namaa — IBM Carbon Gray 100 + ISA-101 high-performance HMI. Sharp grid: radius ≤ 2px, no shadows. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    borderRadius: { none: '0px', DEFAULT: '2px', sm: '2px', md: '2px', lg: '2px', xl: '2px', '2xl': '2px', full: '9999px' },
    boxShadow: { none: 'none', DEFAULT: 'none', sm: 'none', md: 'none', lg: 'none' },
    extend: {
      fontFamily: {
        sans: ['var(--font-ui)'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        bg: 'var(--bg)', panel: 'var(--panel)', panel2: 'var(--panel-2)', line: 'var(--line)', strong: 'var(--line-strong)',
        ink: 'var(--ink)', ink2: 'var(--ink-2)', ink3: 'var(--ink-3)', accent: 'var(--accent)',
        warn: 'var(--warn)', crit: 'var(--crit)', level: 'var(--level)',
        s1: 'var(--s1)', s2: 'var(--s2)', s3: 'var(--s3)',
      },
    },
  },
  plugins: [],
};
