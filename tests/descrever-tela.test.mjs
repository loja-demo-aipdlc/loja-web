import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLAG, ROTULOS, consultarLimites, descreverTela } from '../site/limites.js';

// Rodada 2: o que a tela mostra (textos e números), decidido sem DOM por descreverTela(atual, anterior).
// `atual` e `anterior` são o retorno de consultarLimites (consulta atual e consulta anterior, sem `add`).

const PALAVRAS_PROIBIDAS = ['risco', 'fraude', 'antifraude', 'análise', 'analise', 'garantida'];

const contrato = JSON.parse(
  readFileSync(new URL('./fixtures/checkout-api-carrinho-limites.json', import.meta.url), 'utf-8'),
);
const CONFIG_LIGADA = { flags: { [FLAG]: true } };

function exemplo(prefixo) {
  const ex = contrato.exemplos.find((e) => e.caso.startsWith(prefixo));
  assert.ok(ex, `contrato sem o caso "${prefixo}"`);
  return ex;
}

async function consulta(prefixo) {
  const ex = exemplo(prefixo);
  const fetch = async () => ({ ok: ex.status === 200, status: ex.status, json: async () => ex.resposta });
  return consultarLimites({
    fetch,
    config: CONFIG_LIGADA,
    apiUrl: contrato.url_producao,
    customerId: ex.pedido.customer_id,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
}

function textoDaTela(d) {
  return [d.saldoMes, d.aindaCabe, d.aviso].filter(Boolean).join(' | ');
}

function semPalavraProibida(texto) {
  for (const p of PALAVRAS_PROIBIDAS) {
    assert.ok(!texto.toLowerCase().includes(p), `texto tem a palavra proibida "${p}": ${texto}`);
  }
}

// R$ 0 isolado (e não o começo de outro valor).
const REAIS_ZERO = /R\$ 0(?![\d.,])/;

test('uow-loja-2026-0209 CA-01: a escolha mostra o saldo do mês e a mensagem da API', async () => {
  const d = descreverTela(await consulta('CA-01'));
  assert.equal(d.classe, '');
  assert.ok(d.saldoMes.includes('R$ 2.000'), d.saldoMes);
  assert.ok(d.saldoMes.includes(ROTULOS.saldoMes), d.saldoMes);
  assert.equal(d.aviso, exemplo('CA-01').resposta.mensagem);
  semPalavraProibida(textoDaTela(d));
});

test('uow-loja-2026-0209 CA-02: o carrinho mostra valor e unidades que ainda cabem, o pedido restringe', async () => {
  const d = descreverTela(await consulta('CA-02'));
  assert.equal(d.classe, '');
  assert.equal(d.restringe, 'pedido');
  assert.ok(d.aindaCabe.includes('R$ 1.000'), d.aindaCabe);
  assert.match(d.aindaCabe, /\b3\b/);
  assert.ok(d.saldoMes.includes('R$ 2.000'), d.saldoMes);
  assert.equal(d.aviso, exemplo('CA-02').resposta.mensagem);
  semPalavraProibida(textoDaTela(d));
});

test('uow-loja-2026-0209 CA-03: quando o mês restringe, a tela diz que é o mês e não "neste pedido"', async () => {
  const d = descreverTela(await consulta('CA-03'));
  assert.equal(d.classe, '');
  assert.equal(d.restringe, 'mes');
  assert.ok(d.aindaCabe.includes('R$ 500'), d.aindaCabe);
  assert.match(d.aindaCabe, /\b3\b/);
  assert.ok(!/neste pedido/i.test(d.aindaCabe), `a linha de "ainda cabe" nomeia o pedido: ${d.aindaCabe}`);
  assert.equal(d.aviso, exemplo('CA-03').resposta.mensagem);
  assert.match(d.aviso, /neste mês/);
  semPalavraProibida(textoDaTela(d));
});

test('uow-loja-2026-0209 CA-04: sem unidades, a tela mostra 0 unidades, R$ 1.750 e a mensagem da API', async () => {
  const d = descreverTela(await consulta('CA-04'));
  assert.equal(d.classe, '');
  assert.equal(d.restringe, 'unidades');
  assert.ok(d.aindaCabe.includes('R$ 1.750'), d.aindaCabe);
  assert.match(d.aindaCabe, /\b0\b/);
  assert.ok(!/neste pedido/i.test(d.aindaCabe), `a linha de "ainda cabe" nomeia o pedido: ${d.aindaCabe}`);
  assert.equal(d.aviso, exemplo('CA-04').resposta.mensagem);
  semPalavraProibida(textoDaTela(d));
});

// O contrato não traz a consulta anterior (sem `add`) dos cenários de bloqueio. Os testes usam outro exemplo do
// contrato como "consulta anterior", só para provar que os números mostrados vêm dela e não da resposta barrada.

test('uow-loja-2026-0209 CA-07: no bloqueio pelo pedido, mostra os saldos de antes e a mensagem da API', async () => {
  const atual = await consulta('CA-07');
  const anterior = await consulta('CA-02');
  const d = descreverTela(atual, anterior);
  assert.equal(d.classe, 'barrado');
  assert.equal(d.aviso, exemplo('CA-07').resposta.mensagem);
  assert.ok(d.aindaCabe.includes('R$ 1.000'), d.aindaCabe);
  assert.match(d.aindaCabe, /\b3\b/);
  assert.ok(d.saldoMes.includes('R$ 2.000'), d.saldoMes);
  assert.ok(!REAIS_ZERO.test(d.aindaCabe), `mostra o saldo da resposta barrada: ${d.aindaCabe}`);
  semPalavraProibida(textoDaTela(d));
});

test('uow-loja-2026-0209 CA-08: no bloqueio pelo mês, mostra o saldo do mês de antes e a mensagem da API', async () => {
  const atual = await consulta('CA-08');
  const anterior = await consulta('CA-01');
  const d = descreverTela(atual, anterior);
  assert.equal(d.classe, 'barrado');
  assert.equal(d.aviso, exemplo('CA-08').resposta.mensagem);
  assert.ok(d.saldoMes.includes('R$ 2.000'), d.saldoMes);
  assert.ok(!REAIS_ZERO.test(d.saldoMes), `mostra o saldo da resposta barrada: ${d.saldoMes}`);
  assert.ok(d.aindaCabe.includes('R$ 2.000'), d.aindaCabe);
  assert.ok(!REAIS_ZERO.test(d.aindaCabe), `mostra o saldo da resposta barrada: ${d.aindaCabe}`);
  semPalavraProibida(textoDaTela(d));
});

test('uow-loja-2026-0209 CA-09: no bloqueio por unidades, mostra as unidades de antes e a mensagem da API', async () => {
  const atual = await consulta('CA-09');
  const anterior = await consulta('CA-02');
  const d = descreverTela(atual, anterior);
  assert.equal(d.classe, 'barrado');
  assert.equal(d.aviso, exemplo('CA-09').resposta.mensagem);
  assert.match(d.aindaCabe, /\b3\b/);
  assert.ok(!/\b0\b/.test(d.aindaCabe), `mostra as unidades da resposta barrada: ${d.aindaCabe}`);
  assert.ok(d.aindaCabe.includes('R$ 1.000'), d.aindaCabe);
  semPalavraProibida(textoDaTela(d));
});

test('uow-loja-2026-0209 CA-07 a CA-09: bloqueio sem consulta anterior não mostra os saldos da resposta barrada', async () => {
  for (const prefixo of ['CA-07', 'CA-08', 'CA-09']) {
    const d = descreverTela(await consulta(prefixo));
    assert.equal(d.classe, 'barrado');
    assert.equal(d.aviso, exemplo(prefixo).resposta.mensagem);
    assert.equal(d.saldoMes, null);
    assert.equal(d.aindaCabe, null);
  }
});

test('uow-loja-2026-0209 descreverTela: sem bloqueio, os números são os da consulta atual mesmo havendo anterior', async () => {
  const d = descreverTela(await consulta('CA-03'), await consulta('CA-02'));
  assert.equal(d.classe, '');
  assert.ok(d.aindaCabe.includes('R$ 500'), d.aindaCabe);
  assert.ok(d.saldoMes.includes('R$ 500'), d.saldoMes);
});

test('uow-loja-2026-0209 descreverTela: falha da consulta mostra só o aviso de falha, nunca como limite', async () => {
  const falha = await consulta('cliente desconhecido');
  const d = descreverTela(falha, await consulta('CA-02'));
  assert.equal(d.classe, 'falha');
  assert.equal(d.aviso, ROTULOS.erroConsulta);
  assert.ok(!/limite/i.test(d.aviso));
});
