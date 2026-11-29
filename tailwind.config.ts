import type { Config } from 'tailwindcss';

const v = (name: string) => `var(--${name})`;

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), paper: v('paper'), ink: v('ink'), mut: v('mut'), line: v('line'),
        bind: v('bind'), bind2: v('bind2'), onb: v('onb'),
        acc: v('acc'), accs: v('accs'), ref: v('ref'), refs: v('refs'),
        ok: v('ok'), oks: v('oks'), warn: v('warn'), warns: v('warns'),
      },
      fontFamily: { serif: v('serif'), sans: v('sans') },
      minHeight: { tap: '44px' },
      minWidth: { tap: '44px' },
    },
  },
  plugins: [],
} satisfies Config;
