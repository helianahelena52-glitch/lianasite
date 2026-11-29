import Link from 'next/link';
import Continue from '@/components/Continue';
import LawList from '@/components/LawList';
import StudyStats from '@/components/StudyStats';
import { getCatalog } from '@/lib/data';

export default function Home() {
  const catalog = getCatalog();
  const arts = catalog.reduce((n, l) => n + l.arts, 0);
  return (
    <>
      <section className="bg-bind px-[max(4vw,16px)] py-[clamp(28px,4vw,56px)] text-onb">
        <h1 className="m-0 max-w-[20ch] text-balance font-serif text-[clamp(32px,4.4vw,52px)] font-bold leading-[1.05]">
          Sua lei, com cada remissão aberta ao lado.
        </h1>
        <p className="mt-3 max-w-[62ch] opacity-85">
          Quando o texto diz “inciso I do § 1º deste artigo” ou “nos termos do art. 373, § 1º, do CPC”, o dispositivo citado aparece na margem — sem voltar páginas nem trocar de lei.
          {' '}{catalog.length} leis, {arts.toLocaleString('pt-BR')} artigos.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Continue />
          <Link href="/lei/cdc/#art-18" className="btn-alt !border-white/30 !text-onb">Ver o CDC, art. 18</Link>
          <Link href="/busca/" className="btn-alt !border-white/30 !text-onb">Buscar em todas as leis</Link>
        </div>
      </section>
      <div className="px-[max(4vw,16px)] py-8">
        <section aria-labelledby="hoje" className="mb-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="hoje" className="m-0 font-serif text-2xl font-bold">Seu checklist</h2>
            <Link href="/estudo/" className="text-sm font-semibold">Ver o painel completo</Link>
          </div>
          <StudyStats totalArts={arts} />
        </section>
        <LawList catalog={catalog} compact />
      </div>
    </>
  );
}
