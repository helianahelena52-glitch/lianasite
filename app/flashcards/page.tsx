import type { Metadata } from 'next';
import Flashcards from '@/components/study/Flashcards';
import { getCatalog } from '@/lib/data';

export const metadata: Metadata = { title: 'Flashcards' };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl px-[max(4vw,16px)] py-8">
      <h1 className="mb-2 mt-0 font-serif text-3xl font-bold">Flashcards</h1>
      <p className="mb-6 mt-0 text-mut">Cartões gerados da letra da lei e das súmulas, com repetição espaçada (FSRS): o que você erra volta logo; o que acerta, volta cada vez mais tarde.</p>
      <Flashcards catalog={getCatalog()} />
    </div>
  );
}
