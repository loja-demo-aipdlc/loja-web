import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLAG, consultarLimites } from '../site/limites.js';
import {
  estadoInicial,
  pedidoAdicionar,
  pedidoMais,
  sessaoInicial,
  trocarCliente,
  comecarAdicao,
  comecarConsulta,
  concluirAdicao,
  concluirConsulta,
  controlesDisponiveis,
} from '../site/tela.js';

// Fatia 2e (acabamento): clique duplo e resposta velha, sem DOM.
// Enquanto uma consulta de adicionar está em andamento, "Adicionar" e "+" ficam indisponíveis.
// Resposta de uma consulta de outro cliente é descartada: não muda a tela nem o carrinho do cliente novo.

const contrato = JSON.parse(
  readFileSync(new URL('./fixtures/checkout-api-carrinho-limites.json', import.meta.url), 'utf-8'),
);
const API = contrato.url_producao;
const CONFIG_LIGADA = { flags: { [FLAG]: true } };
const A = 'c-mes-0';
const B = 'c-mes-1000';

function exemplo(prefixo) {
  const ex = contrato.exemplos.find((e) => e.caso.startsWith(prefixo));
  assert.ok(ex, `contrato sem o caso "${prefixo}"`);
  return ex;
}

// fetch que só responde quando o teste manda (consulta "em andamento").
function fetchPendente(ex) {
  let liberar;
  const espera = new Promise((r) => (liberar = r));
  const fn = async () => {
    await espera;
    return { ok: ex.status >= 200 && ex.status < 300, status: ex.status, json: async () => ex.resposta };
  };
  fn.liberar = liberar;
  return fn;
}

function consultar(f, pedido) {
  return consultarLimites({ fetch: f, config: CONFIG_LIGADA, apiUrl: API, ...pedido });
}

async function consulta(prefixo, config = CONFIG_LIGADA) {
  const ex = exemplo(prefixo);
  const f = fetchPendente(ex);
  f.liberar();
  return consultarLimites({
    fetch: f,
    config,
    apiUrl: API,
    customerId: ex.pedido.customer_id,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
}

const HOSPEDA = (reais, quantity) => ({ sku: 'hospedamais', unit_cents: reais * 100, quantity });

function estadoCom(valor, quantidade, items = [], visao = 'escolha') {
  return { ...estadoInicial(), valor, quantidade, items, visao };
}

// ---------- clique duplo ----------

test('uow-loja-2026-0209 2e sessão: sem consulta em andamento, Adicionar e + estão disponíveis', () => {
  const s = sessaoInicial(A);
  assert.equal(s.cliente, A);
  assert.deepEqual(controlesDisponiveis(s), { adicionar: true, mais: true });
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: enquanto a consulta de adicionar não volta, Adicionar e + ficam indisponíveis', async () => {
  const e = estadoCom(100, 1);
  const f = fetchPendente(exemplo('adicionar que cabe'));
  const { sessao, ticket } = comecarAdicao(sessaoInicial(A));
  assert.ok(ticket);
  assert.deepEqual(controlesDisponiveis(sessao), { adicionar: false, mais: false });

  const promessa = consultar(f, pedidoAdicionar(e, A));
  assert.deepEqual(controlesDisponiveis(sessao), { adicionar: false, mais: false });
  f.liberar();
  const r = await promessa;
  const fim = concluirAdicao(sessao, ticket, e, r);
  assert.deepEqual(controlesDisponiveis(fim.sessao), { adicionar: true, mais: true });
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: um segundo Adicionar durante a consulta não começa outra e não soma o item de novo', async () => {
  const e = estadoCom(100, 1);
  const s0 = sessaoInicial(A);
  const primeiro = comecarAdicao(s0);
  const segundo = comecarAdicao(primeiro.sessao);
  assert.ok(primeiro.ticket);
  assert.equal(segundo.ticket, null);
  assert.deepEqual(segundo.sessao, primeiro.sessao);

  const fim = concluirAdicao(primeiro.sessao, primeiro.ticket, e, await consulta('adicionar que cabe'));
  assert.equal(fim.descartada, false);
  assert.equal(fim.estado.visao, 'carrinho');
  assert.deepEqual(fim.estado.items, [HOSPEDA(100, 1)]);
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: o + do carrinho também não começa outra consulta durante a primeira', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
  const primeiro = comecarAdicao(sessaoInicial(A));
  const segundo = comecarAdicao(primeiro.sessao);
  assert.equal(segundo.ticket, null);

  const fim = concluirAdicao(primeiro.sessao, primeiro.ticket, e, await consulta('adicionar que cabe'), 0);
  assert.deepEqual(fim.estado.items, [HOSPEDA(500, 3)]);
  assert.equal(fim.estado.visao, 'carrinho');
  // o pedido do + continua sendo de 1 unidade do mesmo item
  assert.deepEqual(pedidoMais(e, A, 0).add, HOSPEDA(500, 1));
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: com a API barrando, o item não entra e os botões voltam a ficar disponíveis', async () => {
  for (const prefixo of ['CA-07', 'CA-08', 'CA-09']) {
    const e = estadoCom(500, 2, [HOSPEDA(50, 1)]);
    const { sessao, ticket } = comecarAdicao(sessaoInicial(A));
    const fim = concluirAdicao(sessao, ticket, e, await consulta(prefixo));
    assert.equal(fim.descartada, false, prefixo);
    assert.equal(fim.estado.visao, 'escolha', prefixo);
    assert.deepEqual(fim.estado.items, [HOSPEDA(50, 1)], prefixo);
    assert.deepEqual(controlesDisponiveis(fim.sessao), { adicionar: true, mais: true }, prefixo);
  }
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: com a API barrando, o + não muda o carrinho e os botões voltam', async () => {
  for (const prefixo of ['CA-07', 'CA-08', 'CA-09']) {
    const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
    const { sessao, ticket } = comecarAdicao(sessaoInicial(A));
    const fim = concluirAdicao(sessao, ticket, e, await consulta(prefixo), 0);
    assert.deepEqual(fim.estado.items, [HOSPEDA(500, 2)], prefixo);
    assert.deepEqual(controlesDisponiveis(fim.sessao), { adicionar: true, mais: true }, prefixo);
  }
});

test('uow-loja-2026-0209 2e sessão: consulta com falha não adiciona o item e libera os botões', async () => {
  const e = estadoCom(500, 1);
  const { sessao, ticket } = comecarAdicao(sessaoInicial(A));
  const fim = concluirAdicao(sessao, ticket, e, await consulta('cliente desconhecido'));
  assert.deepEqual(fim.estado.items, []);
  assert.equal(fim.estado.visao, 'escolha');
  assert.deepEqual(controlesDisponiveis(fim.sessao), { adicionar: true, mais: true });
});

test('uow-loja-2026-0209 2e sessão: consulta de saldo (sem add) não bloqueia Adicionar nem +', () => {
  const { sessao, ticket } = comecarConsulta(sessaoInicial(A));
  assert.ok(ticket);
  assert.deepEqual(controlesDisponiveis(sessao), { adicionar: true, mais: true });
  const fim = concluirConsulta(sessao, ticket);
  assert.equal(fim.descartada, false);
});

test('uow-loja-2026-0209 2e sessão: as funções não mudam a sessão nem o estado recebidos', async () => {
  const s = sessaoInicial(A);
  const sCopia = JSON.parse(JSON.stringify(s));
  const e = estadoCom(100, 1);
  const eCopia = JSON.parse(JSON.stringify(e));
  const { sessao, ticket } = comecarAdicao(s);
  assert.deepEqual(s, sCopia);
  const sessaoAntes = JSON.parse(JSON.stringify(sessao));
  concluirAdicao(sessao, ticket, e, await consulta('adicionar que cabe'));
  trocarCliente(sessao, B);
  assert.deepEqual(sessao, sessaoAntes);
  assert.deepEqual(e, eCopia);
});

// ---------- resposta velha ----------

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: resposta de adicionar aceita de um cliente que já foi trocado é descartada', async () => {
  const antigo = comecarAdicao(sessaoInicial(A));
  const trocada = trocarCliente(antigo.sessao, B);
  assert.equal(trocada.cliente, B);

  const estadoNovo = estadoInicial();
  const fim = concluirAdicao(trocada, antigo.ticket, estadoNovo, await consulta('adicionar que cabe'));
  assert.equal(fim.descartada, true);
  assert.deepEqual(fim.estado, estadoNovo);
  assert.deepEqual(fim.estado.items, []);
  assert.equal(fim.estado.visao, 'escolha');
  assert.equal(fim.sessao.cliente, B);
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: resposta de adicionar barrada de um cliente trocado também é descartada', async () => {
  for (const prefixo of ['CA-07', 'CA-08', 'CA-09']) {
    const antigo = comecarAdicao(sessaoInicial(A));
    const trocada = trocarCliente(antigo.sessao, B);
    const estadoNovo = estadoCom(200, 3, [HOSPEDA(50, 1)]);
    const fim = concluirAdicao(trocada, antigo.ticket, estadoNovo, await consulta(prefixo));
    assert.equal(fim.descartada, true, prefixo);
    assert.deepEqual(fim.estado, estadoNovo, prefixo);
  }
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: resposta do + de um cliente trocado é descartada e não muda o carrinho novo', async () => {
  const antigo = comecarAdicao(sessaoInicial(A));
  const trocada = trocarCliente(antigo.sessao, B);
  const estadoNovo = estadoCom(500, 1, [HOSPEDA(500, 1)], 'carrinho');
  const fim = concluirAdicao(trocada, antigo.ticket, estadoNovo, await consulta('adicionar que cabe'), 0);
  assert.equal(fim.descartada, true);
  assert.deepEqual(fim.estado.items, [HOSPEDA(500, 1)]);
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: trocar o cliente com consulta em andamento libera Adicionar e + para o cliente novo', () => {
  const antigo = comecarAdicao(sessaoInicial(A));
  assert.deepEqual(controlesDisponiveis(antigo.sessao), { adicionar: false, mais: false });
  const trocada = trocarCliente(antigo.sessao, B);
  assert.deepEqual(controlesDisponiveis(trocada), { adicionar: true, mais: true });
  assert.notEqual(comecarAdicao(trocada).ticket, null);
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: a resposta velha não libera a consulta em andamento do cliente novo', async () => {
  const antigo = comecarAdicao(sessaoInicial(A));
  const novo = comecarAdicao(trocarCliente(antigo.sessao, B));
  assert.ok(novo.ticket);

  const velha = concluirAdicao(novo.sessao, antigo.ticket, estadoInicial(), await consulta('adicionar que cabe'));
  assert.equal(velha.descartada, true);
  assert.deepEqual(controlesDisponiveis(velha.sessao), { adicionar: false, mais: false });
  assert.equal(comecarAdicao(velha.sessao).ticket, null);

  const e = estadoCom(100, 1);
  const fim = concluirAdicao(velha.sessao, novo.ticket, e, await consulta('adicionar que cabe'));
  assert.equal(fim.descartada, false);
  assert.deepEqual(fim.estado.items, [HOSPEDA(100, 1)]);
  assert.deepEqual(controlesDisponiveis(fim.sessao), { adicionar: true, mais: true });
});

test('uow-loja-2026-0209 CA-01 CA-02 CA-03: resposta de saldo de um cliente trocado é descartada; a do cliente atual vale', () => {
  const antigo = comecarConsulta(sessaoInicial(A));
  const trocada = trocarCliente(antigo.sessao, B);
  assert.equal(concluirConsulta(trocada, antigo.ticket).descartada, true);

  const atual = comecarConsulta(trocada);
  assert.equal(concluirConsulta(atual.sessao, atual.ticket).descartada, false);
});

// ---------- flag desligada ----------

test('uow-loja-2026-0209 2e flag desligada: sem consulta, nada entra no carrinho e os botões ficam disponíveis', async () => {
  const desligada = await consulta('adicionar que cabe', { flags: { [FLAG]: false } });
  assert.equal(desligada.ativo, false);
  const e = estadoCom(100, 1);
  const { sessao, ticket } = comecarAdicao(sessaoInicial(A));
  const fim = concluirAdicao(sessao, ticket, e, desligada);
  assert.deepEqual(fim.estado.items, []);
  assert.deepEqual(controlesDisponiveis(fim.sessao), { adicionar: true, mais: true });
});
