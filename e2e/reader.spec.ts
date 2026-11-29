import { expect, test, type Page } from '@playwright/test';

const unit = (p: Page, id: string) => p.locator(`[id="${id}"]`);
const art = (p: Page, key: string) => p.locator(`[id="art-${key}"]`);

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('vmv:init')) {
      localStorage.clear();
      sessionStorage.setItem('vmv:init', '1');
    }
  });
});

test('remissões na margem e no pop-up (CDC, art. 18)', async ({ page }) => {
  await page.goto('/lei/cdc/#art-18');
  const a18 = art(page, '18');
  await expect(a18).toBeVisible();
  // Margem: "inciso I do § 1º deste artigo" (no § 4º) traz o texto do inciso.
  const margin = a18.locator('aside');
  await expect(margin.getByText('CDC, art. 18, § 1º, I', { exact: true })).toBeVisible();
  await expect(margin).toContainText('a substituição do produto por outro da mesma espécie');
  // Pop-up ao passar o mouse.
  const ref = unit(page, 'cdc:art18:p4').locator('a.ref').first();
  await expect(ref).toHaveText('inciso I do § 1° deste artigo');
  await ref.hover();
  const pop = page.getByRole('dialog', { name: 'Dispositivo citado' });
  await expect(pop).toContainText('CDC, art. 18, § 1º, I');
  // Clique fixa o pop-up; "Ir ao texto" leva ao dispositivo.
  await ref.click();
  await pop.getByRole('link', { name: 'Ir ao texto' }).click();
  await expect(page).toHaveURL(/#cdc:art18:p1:iI$/);
  await expect(unit(page, 'cdc:art18:p1:iI')).toBeInViewport();
});

test('remissão para outra lei abre a outra lei no dispositivo (CDC, art. 1º → CF, art. 5º, XXXII)', async ({ page }) => {
  await page.goto('/lei/cdc/#art-1');
  await art(page, '1').locator('aside .tg', { hasText: 'CF/88, art. 5º, XXXII' }).getByRole('link', { name: 'Ir ao texto' }).click();
  await expect(page).toHaveURL(/\/lei\/cf88\/#cf88:art5:iXXXII$/);
  await expect(unit(page, 'cf88:art5:iXXXII')).toContainText('defesa do consumidor');
  await expect(unit(page, 'cf88:art5:iXXXII')).toBeInViewport();
});

test('remissão não resolvida aparece pontilhada com explicação', async ({ page }) => {
  await page.goto('/lei/cdc/#art-77');
  // "art. 60, §1° do Código Penal" resolve (CP está no acervo); "Lei nº 7.347" também. Procuramos uma de lei fora do acervo:
  await page.goto('/lei/cpc/#art-1048');
  const miss = art(page, '1048').locator('a.ref.miss').first();
  await expect(miss).toBeVisible();
  await miss.click();
  await expect(page.getByRole('dialog', { name: 'Dispositivo citado' })).toContainText('ainda não está no acervo');
});

test('checklist: marcar como lido atualiza o progresso e persiste', async ({ page }) => {
  await page.goto('/lei/cdc/#art-2');
  await expect(page.getByText('0 de 130 artigos lidos')).toBeVisible();
  await art(page, '2').getByRole('button', { name: 'Marcar como lido' }).click();
  await expect(page.getByText('1 de 130 artigos lidos')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Sumário' }).getByRole('button', { name: /CAPÍTULO I — Disposições Gerais/ }).first()).toContainText('1/3');
  await page.reload();
  await expect(art(page, '2').getByRole('button', { name: '✓ Lido' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('1 de 130 artigos lidos')).toBeVisible();
});

test('ir para o artigo carrega o bloco certo em códigos grandes (CC, art. 1.337)', async ({ page }) => {
  await page.goto('/lei/cc/');
  await page.getByLabel('Ir para o artigo').fill('1.337');
  await page.getByRole('button', { name: 'Ir', exact: true }).click();
  await expect(art(page, '1337')).toBeInViewport();
  await expect(art(page, '1337')).toContainText('O condômino, ou possuidor, que não cumpre reiteradamente');
  // Artigos anteriores podem ser carregados.
  await expect(page.getByRole('button', { name: 'Carregar artigos anteriores' })).toBeVisible();
});

test('sumário leva ao título escolhido', async ({ page }) => {
  await page.goto('/lei/cdc/');
  await page.getByRole('navigation', { name: 'Sumário' }).getByRole('button', { name: /SEÇÃO IV — Da Decadência e da Prescrição/ }).click();
  await expect(art(page, '26')).toBeInViewport();
});

test('busca dentro da lei ignora acentos e aceita frase exata', async ({ page }) => {
  await page.goto('/lei/cpc/');
  await page.getByRole('button', { name: 'Buscar', exact: true }).first().click();
  await page.getByLabel('Buscar nesta lei').fill('"onus da prova"');
  await page.getByLabel('Buscar nesta lei').press('Enter');
  const results = page.getByRole('button', { name: /^Art\. 373\s+O ônus da prova incumbe/ });
  await expect(results).toBeVisible();
  await results.click();
  await expect(art(page, '373')).toBeInViewport();
});

test('anotação, favorito e "mais cobrado"', async ({ page }) => {
  await page.goto('/lei/cdc/#art-49');
  const a = art(page, '49');
  await a.getByRole('button', { name: 'Anotar' }).click();
  await a.getByLabel('Anotação').fill('Direito de arrependimento: 7 dias.');
  await a.getByRole('button', { name: 'Salvar' }).click();
  await expect(a).toContainText('Direito de arrependimento: 7 dias.');
  await a.getByRole('button', { name: 'Favoritar' }).click();
  await a.getByRole('button', { name: 'Mais cobrado?' }).click();
  await expect(a.locator('.alabel')).toContainText('🔥');
  await page.reload();
  await expect(art(page, '49')).toContainText('Direito de arrependimento: 7 dias.');
  await expect(art(page, '49').getByRole('button', { name: 'Remover dos favoritos' })).toBeVisible();
});

test('grifo: selecionar texto e escolher a cor', async ({ page }) => {
  await page.goto('/lei/cdc/#art-49');
  const text = page.locator('[data-text="cdc:art49"]');
  await expect(text).toBeVisible();
  // Seleciona "prazo de 7 dias" dentro do caput.
  await text.evaluate((el) => {
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent!.includes('prazo de 7 dias'))!;
    const i = node.textContent!.indexOf('prazo de 7 dias');
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 'prazo de 7 dias'.length);
    const s = getSelection()!;
    s.removeAllRanges();
    s.addRange(r);
  });
  await text.dispatchEvent('mouseup');
  await page.getByRole('button', { name: 'Grifar em amarelo' }).click();
  await expect(text.locator('mark.hl-yellow')).toHaveText('prazo de 7 dias');
  await page.reload();
  await expect(page.locator('[data-text="cdc:art49"] mark.hl-yellow')).toHaveText('prazo de 7 dias');
});

test('ajustes de leitura: fonte, tema escuro e modo foco', async ({ page }) => {
  await page.goto('/lei/cdc/');
  await page.getByRole('button', { name: 'Aa' }).click();
  await page.getByRole('button', { name: 'Aumentar fonte' }).click();
  await expect(page.locator('html')).toHaveCSS('--reader-size', '18px');
  await page.getByLabel('Tema').selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Modo foco' }).click();
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeHidden();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('jurisprudência ligada ao artigo aparece na margem e na página de súmulas', async ({ page }) => {
  await page.goto('/lei/cdc/#art-3');
  await expect(art(page, '3').locator('aside')).toContainText('Súmula 297/STJ');
  await page.goto('/juris/');
  await page.getByLabel('Buscar enunciado').fill('instituicoes financeiras');
  await expect(page.getByText('Súmula 297/STJ')).toBeVisible();
  await page.getByRole('link', { name: 'CDC, art. 3, § 2' }).click();
  await expect(unit(page, 'cdc:art3:p2')).toBeInViewport();
});

test('busca global em todas as leis', async ({ page }) => {
  await page.goto('/busca/');
  await page.getByLabel('Buscar').fill('repeticao do indebito');
  await expect(page.getByRole('link', { name: 'CDC, art. 42, parágrafo único' })).toBeVisible({ timeout: 15_000 });
});

test('navegação por teclado: pular para o conteúdo e Esc fecha o pop-up', async ({ page }) => {
  await page.goto('/lei/cdc/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Pular para o conteúdo' })).toBeFocused();
  await page.goto('/lei/cdc/#art-18');
  const ref = unit(page, 'cdc:art18:p3').locator('a.ref').first();
  await ref.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Dispositivo citado' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Dispositivo citado' })).toBeHidden();
});
