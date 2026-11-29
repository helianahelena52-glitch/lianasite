import type { Metadata, Viewport } from 'next';
import Shell from '@/components/Shell';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Vade Mecum Vivo', template: '%s · Vade Mecum Vivo' },
  description: 'Legislação brasileira com as remissões abertas ao lado, checklist de leitura, flashcards e questões.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' }],
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: { capable: true, title: 'Vade Mecum', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#0f3b33' },
    { media: '(prefers-color-scheme: dark)', color: '#0a2721' },
  ],
};

// Aplica tema, tamanho e modo foco antes da primeira pintura (evita "piscar").
const BOOT = `try{var s=JSON.parse(localStorage.getItem('vmv:settings')||'null')||(JSON.parse(localStorage.getItem('vmv:user')||'{}').settings)||{};var d=document.documentElement;if(s.theme&&s.theme!=='auto')d.setAttribute('data-theme',s.theme);if(s.size)d.style.setProperty('--reader-size',s.size+'px');if(s.focus)d.setAttribute('data-focus','1')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&display=swap"
        />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
