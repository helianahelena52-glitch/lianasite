'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { today, useUser } from '@/lib/store';

const NAV = [
  { href: '/', label: 'Início' },
  { href: '/estudo/', label: 'Meu estudo' },
  { href: '/leis/', label: 'Leis' },
  { href: '/flashcards/', label: 'Flashcards' },
  { href: '/questoes/', label: 'Questões' },
  { href: '/juris/', label: 'Jurisprudência' },
  { href: '/busca/', label: 'Busca' },
  { href: '/conta/', label: 'Conta e backup' },
];

/** Service worker (offline/PWA) no build de produção e sincronização, se configurada. */
function useBackground() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) import('@/lib/sync').then((m) => m.startSync());
  }, []);
}

/** Cartões já estudados que vencem hoje (os novos não entram na conta). */
function useDueCount(): number {
  const cards = useUser((u) => u.cards);
  const suspended = useUser((u) => u.suspended);
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = today();
    setN(Object.entries(cards).filter(([id, c]) => c.due <= t && !suspended[id]).length);
  }, [cards, suspended]);
  return n;
}

/** Aplica as preferências (tema, tamanho da fonte, modo foco) ao documento. */
function useApplySettings() {
  const s = useUser((u) => u.settings);
  useEffect(() => {
    const el = document.documentElement;
    if (s.theme === 'auto') el.removeAttribute('data-theme');
    else el.setAttribute('data-theme', s.theme);
    el.style.setProperty('--reader-size', `${s.size}px`);
    el.setAttribute('data-focus', s.focus ? '1' : '0');
  }, [s.theme, s.size, s.focus]);
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  useApplySettings();
  const due = useDueCount();
  useBackground();
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href) || (href === '/leis/' && path.startsWith('/lei/')));
  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-[220px_minmax(0,1fr)]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-paper focus:p-2">
        Pular para o conteúdo
      </a>
      <aside className="chrome sticky top-0 z-30 flex items-center gap-1 overflow-x-auto bg-bind px-3 py-2 text-onb lg:h-screen lg:flex-col lg:items-stretch lg:gap-1 lg:px-3.5 lg:py-5">
        <Link href="/" className="flex-none px-2 font-serif text-lg font-bold leading-tight text-onb no-underline lg:pb-4 lg:text-[22px]">
          Vade Mecum Vivo
          <small className="mt-1.5 hidden font-sans text-xs font-medium opacity-75 lg:block">Leis com as remissões ao lado</small>
        </Link>
        <nav aria-label="Principal" className="flex flex-none gap-0.5 lg:flex-col">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active(n.href) ? 'page' : undefined}
              className={`flex min-h-tap items-center whitespace-nowrap rounded-[10px] px-3 text-sm font-medium text-onb no-underline hover:bg-white/10 lg:text-base ${active(n.href) ? 'bg-bind2 shadow-[inset_3px_0_0_var(--acc)]' : ''}`}
            >
              {n.label}
              {n.href === '/flashcards/' && due > 0 && (
                <span className="ml-2 rounded-full bg-acc px-2 text-xs font-semibold" style={{ color: 'var(--on-acc)' }} aria-label={`${due} para revisar hoje`}>{due}</span>
              )}
            </Link>
          ))}
        </nav>
        <p className="mt-auto hidden px-2.5 text-xs opacity-70 lg:block">
          Texto das páginas oficiais do Planalto. Leis federais são de domínio público (Lei 9.610/98, art. 8º, IV).
          <Link href="/privacidade/" className="mt-2 block text-onb">Privacidade</Link>
        </p>
      </aside>
      <main id="conteudo" className="min-w-0">{children}</main>
    </div>
  );
}
