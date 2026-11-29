'use client';
/**
 * Questões discursivas com a API do Claude (opcional).
 *
 * O site é estático e não guarda segredos: cada pessoa usa a própria chave da API, que fica só no
 * navegador (localStorage, fora do backup) e é enviada direto para a Anthropic.
 */
import Anthropic from '@anthropic-ai/sdk';

export const MODEL = 'claude-sonnet-5-5';
const KEY = 'vmv:anthropic-key';

export const getApiKey = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};
export const setApiKey = (k: string) => {
  try {
    if (k) localStorage.setItem(KEY, k);
    else localStorage.removeItem(KEY);
  } catch {
    /* sem armazenamento */
  }
};

const SYSTEM = `Você é professor de Direito e prepara candidatos para concursos públicos no Brasil.
Trabalhe sempre a partir do texto legal fornecido entre as tags <dispositivo>, que é a redação vigente.
Escreva em português do Brasil, de forma clara e objetiva, citando o dispositivo pelo nome (por exemplo, "CDC, art. 18, § 1º").
Não invente dispositivos, súmulas ou números de lei que não estejam no texto fornecido; se algo depender de jurisprudência ou de outra lei, diga isso de forma genérica.`;

export class ClaudeError extends Error {}

async function ask(apiKey: string, prompt: string, effort: 'medium' | 'high'): Promise<string> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      // Se um classificador de segurança recusar, a API refaz o pedido num modelo de reserva.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort },
      system: SYSTEM,
      messages: [{ role: 'user', content: prompt }],
    });
    if (res.stop_reason === 'refusal') throw new ClaudeError('O modelo não quis responder a este pedido. Tente outro dispositivo.');
    const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
    if (!text) throw new ClaudeError(res.stop_reason === 'max_tokens' ? 'A resposta ficou longa demais. Tente de novo.' : 'Resposta vazia.');
    return text;
  } catch (e) {
    if (e instanceof ClaudeError) throw e;
    if (e instanceof Anthropic.AuthenticationError) throw new ClaudeError('Chave da API inválida. Confira a chave em console.anthropic.com.');
    if (e instanceof Anthropic.PermissionDeniedError) throw new ClaudeError('Esta chave não tem permissão para usar o modelo.');
    if (e instanceof Anthropic.RateLimitError) throw new ClaudeError('Limite de uso atingido. Espere um pouco e tente de novo.');
    if (e instanceof Anthropic.APIConnectionError) throw new ClaudeError('Não foi possível falar com a API (sem conexão?).');
    if (e instanceof Anthropic.APIError) throw new ClaudeError(`Erro da API (${e.status ?? '?'}): ${e.message}`);
    throw e;
  }
}

const block = (cite: string, text: string, lead?: string) =>
  `<dispositivo citacao="${cite.replace(/"/g, '')}">\n${lead ? lead + '\n' : ''}${text}\n</dispositivo>`;

/** Gera uma questão discursiva sobre o dispositivo (só o enunciado, sem resposta). */
export function generateDiscursive(apiKey: string, cite: string, text: string, lead?: string): Promise<string> {
  return ask(
    apiKey,
    `${block(cite, text, lead)}

Escreva UMA questão discursiva de concurso (estilo prova de segunda fase) que exija do candidato explicar e aplicar este dispositivo.
Pode ser um caso concreto curto. Peça a fundamentação legal. Escreva só o enunciado, sem a resposta, em no máximo 120 palavras.`,
    'medium',
  );
}

/** Corrige a resposta do candidato, citando o dispositivo. Começa com "Nota: X/10". */
export function correctDiscursive(apiKey: string, cite: string, text: string, question: string, answer: string, lead?: string): Promise<string> {
  return ask(
    apiKey,
    `${block(cite, text, lead)}

<questao>
${question}
</questao>

<resposta_do_candidato>
${answer}
</resposta_do_candidato>

Corrija a resposta como um examinador de concurso. Comece com uma linha exatamente no formato "Nota: X/10" (X inteiro).
Depois, em tópicos curtos: o que está correto; o que faltou ou está errado; e uma resposta-modelo de até 150 palavras.
Cite o dispositivo pelo nome e baseie a correção no texto legal fornecido.`,
    'high',
  );
}

/** Extrai a nota de "Nota: 7/10". */
export function parseGrade(text: string): number | null {
  const m = /Nota:\s*(\d{1,2})(?:[.,]\d)?\s*\/\s*10/i.exec(text);
  return m ? Math.min(10, +m[1]) : null;
}
