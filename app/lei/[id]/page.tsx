import type { Metadata } from 'next';
import Reader from '@/components/reader/Reader';
import { getCatalog, getChunk, getLawIndex } from '@/lib/data';

export const dynamicParams = false;

export function generateStaticParams() {
  return getCatalog().map((l) => ({ id: l.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const ix = getLawIndex(id);
  return { title: ix.short === ix.title ? ix.title : `${ix.short} — ${ix.title}`, description: ix.ementa ?? ix.title };
}

export default async function LawPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Reader index={getLawIndex(id)} first={getChunk(id, 0)} />;
}
