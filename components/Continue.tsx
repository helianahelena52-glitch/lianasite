'use client';
import Link from 'next/link';
import { useUser } from '@/lib/store';

export default function Continue() {
  const last = useUser((s) => s.last);
  if (!last) return <Link href="/leis/" className="btn !border-acc !bg-acc">Escolher uma lei</Link>;
  return (
    <Link href={`/lei/${last.law}/#art-${last.art}`} className="btn !border-acc !bg-acc">
      Continuar: {last.law.toUpperCase()}, {last.label.replace('Art.', 'art.')}
    </Link>
  );
}
