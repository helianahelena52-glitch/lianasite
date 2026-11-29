import type { Metadata } from 'next';
import Questions from '@/components/study/Questions';
import { getCatalog } from '@/lib/data';

export const metadata: Metadata = { title: 'Questões' };

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-[max(4vw,16px)] py-8">
      <h1 className="mb-2 mt-0 font-serif text-3xl font-bold">Questões</h1>
      <p className="mb-6 mt-0 text-mut">Geradas da letra da lei e das súmulas, ou cadastradas por você. A correção sempre mostra o texto legal.</p>
      <Questions catalog={getCatalog()} />
    </div>
  );
}
