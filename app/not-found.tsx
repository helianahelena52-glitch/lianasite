import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Página não encontrada' };

export default function NotFound() {
  return (
    <div className="mx-auto grid max-w-3xl justify-items-start gap-4 px-[max(4vw,16px)] py-8">
      <h1 className="m-0 font-serif text-3xl font-bold">Página não encontrada</h1>
      <p className="m-0 text-mut">O endereço não existe ou mudou.</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/leis/" className="btn no-underline">Ver as leis</Link>
        <Link href="/busca/" className="btn-alt no-underline">Buscar</Link>
      </div>
    </div>
  );
}
