import type { Metadata } from 'next';
import JurisList from '@/components/JurisList';
import { getJuris } from '@/lib/data';

export const metadata: Metadata = { title: 'Jurisprudência' };

export default function Juris() {
  return (
    <div className="px-[max(4vw,16px)] py-8">
      <h1 className="mb-2 mt-0 font-serif text-3xl font-bold">Jurisprudência</h1>
      <p className="mb-6 mt-0 max-w-[70ch] text-mut">
        Súmulas, súmulas vinculantes, OJs e teses, cada uma ligada aos artigos a que se refere. No leitor, elas aparecem na margem do artigo, abaixo das remissões.
      </p>
      <JurisList items={getJuris()} />
    </div>
  );
}
