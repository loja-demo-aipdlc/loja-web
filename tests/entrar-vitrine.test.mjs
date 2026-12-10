import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { descreverEntrar, telaInicial, proximaTela } from '../site/entrar.js';
import { FLAG } from '../site/limites.js';

// uow-loja-2026-0214 (KAN-12): correção da 0213. Com a flag signin-demo ligada, a vitrine aparece com um
// botão "Entrar" no topo; ele abre a tela de entrar, que tem "Voltar para a loja". Sem backend, mesma flag.

const LIGADA = { flags: { [FLAG]: true, 'signin-demo': true } };
const DESLIGADA = { flags: { [FLAG]: true } };
const css = readFileSync(new URL('../site/estilo.css', import.meta.url), 'utf-8');
const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf-8');
const app = readFileSync(new URL('../site/app.js', import.meta.url), 'utf-8');
const entrarJs = readFileSync(new URL('../site/entrar.js', import.meta.url), 'utf-8');

test('0214 CA-01: com a flag ligada a tela inicial é a vitrine, não a tela de entrar', () => {
  assert.equal(telaInicial(LIGADA), 'vitrine');
  assert.equal(telaInicial(DESLIGADA), 'vitrine');
});

test('0214 CA-02: os textos do botão "Entrar" e do "Voltar para a loja"', () => {
  const t = descreverEntrar(LIGADA);
  assert.equal(t.abrir, 'Entrar');
  assert.equal(t.voltar, 'Voltar para a loja');
});

test('0214 CA-02/03: Entrar abre a tela de entrar e Voltar para a loja volta à vitrine', () => {
  assert.equal(proximaTela('vitrine', 'abrir'), 'entrar');
  assert.equal(proximaTela('entrar', 'voltar'), 'vitrine');
  assert.equal(proximaTela('vitrine', 'voltar'), 'vitrine');
  assert.equal(proximaTela('entrar', 'abrir'), 'entrar');
});

test('0214 CA-01: o HTML tem o botão Entrar escondido no topo (nav) da vitrine', () => {
  assert.match(html, /<p class="nav">[\s\S]*?<button[^>]*id="abrir-entrar"[^>]*\bhidden\b[^>]*>[\s\S]*?<\/p>/);
  const botao = html.match(/<button[^>]*id="abrir-entrar"[^>]*>/)[0];
  assert.match(botao, /type="button"/);
});

test('0214 CA-02: a tela de entrar tem o botão "Voltar para a loja" (type=button), depois de Entrar', () => {
  const secao = html.slice(html.indexOf('id="entrar"'), html.indexOf('id="limites"'));
  assert.match(secao, /<button[^>]*id="entrar-voltar"[^>]*type="button"|<button[^>]*type="button"[^>]*id="entrar-voltar"/);
  assert.ok(secao.indexOf('id="entrar-botao"') < secao.indexOf('id="entrar-voltar"'));
  assert.doesNotMatch(secao, /criar conta|google/i);
});

test('0214 CA-01: o app só mostra o botão Entrar quando a flag está ligada e não esconde mais a vitrine', () => {
  assert.doesNotMatch(app, /if \(entrarDemoLigado\(config\)\) \{\s*mostrarEntrar\(config\);\s*\} else if/);
  assert.match(app, /if \(entrarDemoLigado\(config\)\)/);
  assert.match(app, /abrir-entrar'\)\.hidden = false/);
  assert.match(app, /abrir-entrar[\s\S]{0,200}addEventListener\('click'/);
  assert.match(app, /entrar-voltar[\s\S]{0,200}addEventListener\('click'/);
});

test('0214 CA-03: voltar só alterna as telas, sem recriar a vitrine (o carrinho fica como estava)', () => {
  const i = app.indexOf('function mostrarTela');
  assert.ok(i > 0, 'esperava a função mostrarTela');
  const corpo = app.slice(i, app.indexOf('\n}\n', i));
  assert.match(corpo, /\$\('limites'\)\.hidden/);
  assert.match(corpo, /\$\('entrar'\)\.hidden/);
  assert.doesNotMatch(corpo, /montar\(|estadoInicial\(/);
});

test('0214 CA-04: sem backend: nenhum fetch novo em entrar.js e o formulário continua sem enviar', () => {
  assert.doesNotMatch(entrarJs, /fetch\(|XMLHttpRequest|WebSocket/);
  assert.match(app, /entrar-form[\s\S]{0,200}preventDefault/);
});

test('0214 CA-04: o CSS novo fica atrás de #entrar ou de #limites .abrir-entrar, e o botão nasce escondido', () => {
  const i = css.indexOf('/* botão entrar na vitrine (signin-demo)');
  assert.ok(i > 0, 'esperava o bloco "/* botão entrar na vitrine (signin-demo)"');
  const fim = css.indexOf('/* tela entrar (signin-demo)', i);
  assert.ok(fim > i, 'o bloco do botão vem antes do bloco da tela de entrar');
  const bloco = css.slice(i, fim).replace(/\/\*[\s\S]*?\*\//g, '');
  const seletores = [...bloco.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1].trim());
  assert.ok(seletores.length >= 1);
  for (const lista of seletores) {
    for (const s of lista.split(',').map((x) => x.trim())) assert.ok(s.startsWith('#limites .abrir-entrar'), `seletor fora do botão: ${s}`);
  }
  assert.match(bloco, /#limites \.abrir-entrar\s*\{[^}]*margin-left:\s*auto/);
  assert.doesNotMatch(css.slice(0, i), /abrir-entrar/);
});

test('0214 design B: botão com contorno branco e ícone de pessoa; Voltar com contorno verde', () => {
  assert.match(css, /#limites \.abrir-entrar\s*\{[^}]*border:\s*2px solid #fff/);
  assert.match(html, /id="abrir-entrar"[\s\S]*?<svg/);
  assert.match(css, /#entrar \.entrar-voltar\s*\{[^}]*border:\s*2px solid #0e5c47[^}]*height:\s*52px|#entrar \.entrar-voltar\s*\{[^}]*height:\s*52px[^}]*border:\s*2px solid #0e5c47/);
});

test('0214 CA-05: flag desligada: o botão nunca é mostrado fora do bloco da flag', () => {
  const fora = app.replace(/if \(entrarDemoLigado\(config\)\) \{[\s\S]*?\n\}\n/, '');
  assert.match(app, /if \(entrarDemoLigado\(config\)\) \{[^}]*abrir-entrar'\)\.hidden = false/);
  assert.doesNotMatch(fora, /abrir-entrar'\)\.hidden = false/);
});
