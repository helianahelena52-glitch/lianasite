import type { Metadata } from 'next';
import GlobalSearch from '@/components/GlobalSearch';
import { getCatalog } from '@/lib/data';

export const metadata: Metadata = { title: 'Busca' };

export default function Busca() {
  return (
    <div className="px-[max(4vw,16px)] py-8">
      <h1 className="mb-4 mt-0 font-serif text-3xl font-bold">Busca em leis, súmulas e anotações</h1>
      <GlobalSearch laws={getCatalog().map((l) => ({ id: l.id, short: l.short }))} />
    </div>
  );
}
