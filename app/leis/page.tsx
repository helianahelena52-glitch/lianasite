import type { Metadata } from 'next';
import LawList from '@/components/LawList';
import { getCatalog } from '@/lib/data';

export const metadata: Metadata = { title: 'Leis' };

export default function Leis() {
  return (
    <div className="px-[max(4vw,16px)] py-8">
      <h1 className="mb-2 mt-0 font-serif text-3xl font-bold">Leis</h1>
      <p className="mb-6 mt-0 max-w-[70ch] text-mut">
        Texto vigente das páginas oficiais do Planalto, sem a redação tachada. Leis federais são de domínio público (Lei nº 9.610/1998, art. 8º, IV); cada lei traz o link da fonte oficial.
      </p>
      <LawList catalog={getCatalog()} />
    </div>
  );
}
