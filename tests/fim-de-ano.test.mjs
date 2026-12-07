import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLAG_FIM_DE_ANO, temaFimDeAno, descreverTema } from '../site/tema.js';
import { FLAG } from '../site/limites.js';

// uow-loja-2026-0212: vitrine com tema de fim de ano (B · Réveillon), atrás da flag "fim-de-ano".
// Com a flag desligada, a tela fica idêntica à de hoje.

const LIGADA = { flags: { [FLAG]: true, 'fim-de-ano': true } };
const DESLIGADA = { flags: { [FLAG]: true, 'fim-de-ano': false } };
const SEM_FLAG = { flags: { [FLAG]: true } };

const css = readFileSync(new URL('../site/estilo.css', import.meta.url), 'utf-8');
const MARCA = '/* tema fim-de-ano';

test('uow-loja-2026-0212 CA-01: a flag se chama fim-de-ano', () => {
  assert.equal(FLAG_FIM_DE_ANO, 'fim-de-ano');
});

test('uow-loja-2026-0212 CA-01: flag ligada aplica a classe do tema e o enfeite do topo', () => {
  assert.equal(temaFimDeAno(LIGADA), true);
  const t = descreverTema(LIGADA);
  assert.equal(t.classe, 'fim-de-ano');
  assert.match(t.enfeite, /^<svg class="deco"/);
  assert.match(t.enfeite, /aria-hidden="true"/);
  assert.match(t.enfeite, /#f5c451/); // dourado do confete
});

test('uow-loja-2026-0212 CA-02: flag desligada ou ausente não muda nada na tela', () => {
  for (const config of [null, undefined, {}, { flags: {} }, SEM_FLAG, DESLIGADA, { flags: { 'fim-de-ano': 'true' } }, { flags: { 'fim-de-ano': 1 } }]) {
    assert.equal(temaFimDeAno(config), false);
    assert.deepEqual(descreverTema(config), { classe: '', enfeite: '' });
  }
});

test('uow-loja-2026-0212 CA-01: o enfeite é conteúdo fixo, sem script nem dado de fora', () => {
  const { enfeite } = descreverTema(LIGADA);
  assert.doesNotMatch(enfeite, /<script|on\w+=|href=|<image/i);
});

test('uow-loja-2026-0212 CA-02: todo o CSS do tema fica atrás da classe fim-de-ano', () => {
  const i = css.indexOf(MARCA);
  assert.ok(i > 0, 'o CSS do tema precisa começar com o comentário "/* tema fim-de-ano"');
  const tema = css.slice(i).replace(/\/\*[\s\S]*?\*\//g, '');
  const seletores = [...tema.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1].trim());
  assert.ok(seletores.length >= 4, 'esperava as regras do tema');
  for (const lista of seletores) {
    for (const s of lista.split(',').map((x) => x.trim())) {
      assert.ok(s.startsWith('#limites.fim-de-ano'), `seletor fora do tema: ${s}`);
    }
  }
});

test('uow-loja-2026-0212 CA-02: o CSS de hoje (antes do tema) não ganhou cor de fim de ano', () => {
  const hoje = css.slice(0, css.indexOf(MARCA));
  assert.doesNotMatch(hoje, /#131b3a|#f5c451|#243063/i);
  assert.match(hoje, /--verde: #0e5c47;/);
});

test('uow-loja-2026-0212 CA-01: o tema usa o azul-noite no topo e o dourado no botão Adicionar', () => {
  const tema = css.slice(css.indexOf(MARCA));
  assert.match(tema, /--verde:\s*#131b3a/i);
  assert.match(tema, /#limites\.fim-de-ano #adicionar\s*\{[^}]*background:\s*#f5c451/i);
});

test('uow-loja-2026-0212 CA-03: o tema não mexe em texto, preço nem regra (só o CSS e o enfeite mudam)', () => {
  const tema = css.slice(css.indexOf(MARCA));
  assert.doesNotMatch(tema, /content\s*:/); // nenhum texto novo pelo CSS
  assert.doesNotMatch(tema, /display\s*:\s*none/); // nada some da tela
});
