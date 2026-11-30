import type { Metadata } from 'next';
import Link from 'next/link';
import AccountPanel from '@/components/AccountPanel';
import BackupPanel from '@/components/BackupPanel';
import OfflinePanel from '@/components/OfflinePanel';
import { getCatalog } from '@/lib/data';

export const metadata: Metadata = { title: 'Conta e backup' };

export default function Conta() {
  return (
    <div className="mx-auto grid max-w-3xl gap-6 px-[max(4vw,16px)] py-8">
      <h1 className="m-0 font-serif text-3xl font-bold">Conta e backup</h1>
      <AccountPanel />
      <BackupPanel />
      <OfflinePanel catalog={getCatalog().map((l) => ({ id: l.id, short: l.short }))} />
      <p className="m-0 text-sm text-mut"><Link href="/privacidade/">Política de privacidade</Link></p>
    </div>
  );
}
