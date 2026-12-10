import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLAG_SIGNIN_DEMO, entrarDemoLigado, descreverEntrar } from '../site/entrar.js';

// uow-loja-2026-0213 (KAN-7): tela de entrar do modo demo (design B), atrás da flag "signin-demo".
// Só a tela, sem backend. Com a flag desligada, a tela fica idêntica à de hoje.

const LIGADA = { flags: { 'signin-demo': true } };
const css = readFileSync(new URL('../site/estilo.css', import.meta.url), 'utf-8');
const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf-8');
const app = readFileSync(new URL('../site/app.js', import.meta.url), 'utf-8');
const MARCA = '/* tela entrar (signin-demo)';

test('CA-01: a flag se chama signin-demo', () => {
  assert.equal(FLAG_SIGNIN_DEMO, 'signin-demo');
});

test('CA-01: só a flag === true liga a tela de entrar', () => {
  assert.equal(entrarDemoLigado(LIGADA), true);
  for (const config of [null, undefined, {}, { flags: {} }, { flags: { 'signin-demo': false } }, { flags: { 'signin-demo': 'true' } }, { flags: { 'signin-demo': 1 } }]) {
    assert.equal(entrarDemoLigado(config), false);
    assert.equal(descreverEntrar(config), null);
  }
});

test('CA-02: os textos do design B (modo demo, só com convite)', () => {
  const t = descreverEntrar(LIGADA);
  assert.equal(t.marca, 'Loja Demo');
  assert.equal(t.titulo, 'Oi! Vamos começar?');
  assert.equal(t.etiqueta, 'Modo demo · só com convite');
  assert.equal(t.email, 'E-mail');
  assert.equal(t.senha, 'Senha');
  assert.equal(t.esqueci, 'Esqueci a senha');
  assert.equal(t.entrar, 'Entrar');
  assert.equal(t.semConvite, 'Ainda não tem convite?\nPeça para a pessoa que administra a demo.'); // duas linhas, como no design
});

test('CA-03: o modo demo não oferece Criar conta nem Google', () => {
  const textos = JSON.stringify(descreverEntrar(LIGADA));
  assert.doesNotMatch(textos, /criar conta|google|\bou\b/i);
  const secao = html.slice(html.indexOf('id="entrar"'));
  assert.doesNotMatch(secao, /criar conta|google/i);
});

test('CA-02: o HTML tem a seção #entrar escondida, com e-mail, senha, Esqueci a senha e Entrar', () => {
  assert.match(html, /<section id="entrar"[^>]*\bhidden\b/);
  assert.match(html, /<input[^>]*id="entrar-email"[^>]*type="email"|<input[^>]*type="email"[^>]*id="entrar-email"/);
  assert.match(html, /<input[^>]*id="entrar-senha"[^>]*type="password"|<input[^>]*type="password"[^>]*id="entrar-senha"/);
  assert.match(html, /id="entrar-esqueci"/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>/);
});

test('CA-04: sem backend: o formulário não envia nada e o código da tela não chama fetch', () => {
  assert.match(app, /entrar-form[\s\S]{0,200}preventDefault/);
  const entrar = readFileSync(new URL('../site/entrar.js', import.meta.url), 'utf-8');
  assert.doesNotMatch(entrar, /fetch\(|XMLHttpRequest|WebSocket/);
});

test('CA-05: flag desligada: app.js só mostra a tela de entrar se a flag estiver ligada', () => {
  assert.match(app, /if \(entrarDemoLigado\(config\)\)/);
  assert.match(html, /<main id="pagina"><h1>Loja Demo<\/h1>/); // a página de hoje continua igual
  assert.match(html, /<div id="limites" hidden>/);
});

test('CA-05: todo o CSS da tela de entrar fica atrás de #entrar', () => {
  const i = css.indexOf(MARCA);
  assert.ok(i > 0, 'o CSS precisa começar com o comentário "/* tela entrar (signin-demo)"');
  const fim = css.indexOf('/* tema fim-de-ano', i);
  const bloco = css.slice(i, fim > 0 ? fim : undefined).replace(/\/\*[\s\S]*?\*\//g, '');
  const seletores = [...bloco.matchAll(/(?:^|\})\s*([^{}@]+)\{/g)].map((m) => m[1].trim());
  assert.ok(seletores.length >= 8, 'esperava as regras da tela');
  for (const lista of seletores) {
    for (const s of lista.split(',').map((x) => x.trim())) {
      assert.ok(s.startsWith('#entrar') || s.startsWith('body:has(#entrar'), `seletor fora da tela: ${s}`);
    }
  }
  assert.doesNotMatch(css.slice(0, i), /#entrar/);
});

test('CA-02: o visual do design: verde no topo, etiqueta creme, botão verde de 56 px', () => {
  const ini = css.indexOf(MARCA);
  const fim = css.indexOf('/* tema fim-de-ano', ini);
  const bloco = css.slice(ini, fim > 0 ? fim : undefined);
  assert.match(bloco, /#0e5c47/i);
  assert.match(bloco, /#fff0dc/i);
  assert.match(bloco, /#entrar \.entrar-botao\s*\{[^}]*height:\s*56px/);
});

test('CA-02 (revisão do PR): o texto do convite quebra a linha depois de "convite?", como no design', () => {
  const bloco = css.slice(css.indexOf(MARCA));
  assert.match(bloco, /#entrar \.entrar-sem-convite\s*\{[^}]*white-space:\s*pre-line/);
  assert.match(descreverEntrar(LIGADA).semConvite, /^Ainda não tem convite\?\nPeça para/);
});
