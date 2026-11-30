import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacidade' };

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export default function Privacidade() {
  return (
    <article className="mx-auto grid max-w-3xl gap-4 px-[max(4vw,16px)] py-8">
      <h1 className="m-0 font-serif text-3xl font-bold">Política de privacidade</h1>

      <h2 className="m-0 text-lg font-semibold">Sem conta</h2>
      <p className="m-0">Lidos, anotações, grifos, favoritos, flashcards, respostas, questões próprias e preferências ficam guardados só no seu navegador. Este site não usa ferramentas de publicidade nem de análise de audiência.</p>

      <h2 className="m-0 text-lg font-semibold">Com conta (opcional)</h2>
      <p className="m-0">Se a sincronização estiver ativada e você entrar, guardamos seu e-mail e o progresso descrito acima no Supabase, para sincronizar entre aparelhos. Ao entrar com o Google, o Google também informa ao Supabase os dados básicos do seu perfil. A finalidade é só o funcionamento da conta. Cada pessoa acessa apenas os próprios registros; quem administra o site tem acesso técnico ao banco de dados.</p>

      <h2 className="m-0 text-lg font-semibold">Questões discursivas (opcional)</h2>
      <p className="m-0">Se você informar uma chave da API da Anthropic, ela fica só no seu navegador. O dispositivo escolhido, a questão e a sua resposta são enviados direto à Anthropic, conforme os termos dela. Não escreva dados pessoais nas respostas.</p>

      <h2 className="m-0 text-lg font-semibold">Serviços de terceiros</h2>
      <p className="m-0">As fontes do texto são carregadas do Google Fonts e o serviço de hospedagem pode registrar dados de acesso, como endereço IP e navegador.</p>

      <h2 className="m-0 text-lg font-semibold">Seus direitos</h2>
      <p className="m-0">Pela Lei Geral de Proteção de Dados (<Link href="/lei/lgpd/#art-18">LGPD, art. 18</Link>), você pode acessar, corrigir e excluir seus dados. Em <Link href="/conta/">Conta e backup</Link> dá para baixar uma cópia do progresso e excluir a conta com tudo o que está no servidor. Para apagar o que está no aparelho, limpe os dados do site no navegador.</p>
      {CONTACT && <p className="m-0">Contato para assuntos de privacidade: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>}
    </article>
  );
}
