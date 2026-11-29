import type { Metadata } from 'next';
import StudyDashboard from '@/components/StudyDashboard';
import { getCatalog } from '@/lib/data';

export const metadata: Metadata = { title: 'Meu estudo' };

export default function Estudo() {
  return (
    <div className="px-[max(4vw,16px)] py-8">
      <h1 className="mb-6 mt-0 font-serif text-3xl font-bold">Meu estudo</h1>
      <StudyDashboard catalog={getCatalog()} />
    </div>
  );
}
