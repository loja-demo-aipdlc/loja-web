import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLAG, consultarLimites } from '../site/limites.js';
import {
  VALORES,
  QUANTIDADE_MIN,
  QUANTIDADE_MAX,
  estadoInicial,
  escolherValor,
  alterarQuantidade,
  pedidoAdicionar,
  aposAdicionar,
  pedidoMais,
  aposMais,
  diminuir,
  voltarVitrine,
  descreverEscolha,
  descreverCarrinho,
} from '../site/tela.js';

// Fatia 2c (visual): a lógica nova da escolha e do carrinho, sem DOM.
// Os números e as mensagens de limite vêm da API (fixture); a tela só monta os textos de rótulo das telas-alvo.

const PALAVRAS_PROIBIDAS = ['risco', 'fraude', 'antifraude', 'análise', 'analise', 'garantida'];

const contrato = JSON.parse(
  readFileSync(new URL('./fixtures/checkout-api-carrinho-limites.json', import.meta.url), 'utf-8'),
);
const API = contrato.url_producao;
const CONFIG_LIGADA = { flags: { [FLAG]: true } };

function exemplo(prefixo) {
  const ex = contrato.exemplos.find((e) => e.caso.startsWith(prefixo));
  assert.ok(ex, `contrato sem o caso "${prefixo}"`);
  return ex;
}

function fetchFalso(ex) {
  const chamadas = [];
  const fn = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return { ok: ex.status >= 200 && ex.status < 300, status: ex.status, json: async () => ex.resposta };
  };
  fn.chamadas = chamadas;
  return fn;
}

// Resposta do contrato como retorno de consultarLimites.
async function consulta(prefixo, config = CONFIG_LIGADA) {
  const ex = exemplo(prefixo);
  return consultarLimites({
    fetch: fetchFalso(ex),
    config,
    apiUrl: API,
    customerId: ex.pedido.customer_id,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
}

function semPalavraProibida(texto) {
  for (const p of PALAVRAS_PROIBIDAS) {
    assert.ok(!texto.toLowerCase().includes(p), `texto tem a palavra proibida "${p}": ${texto}`);
  }
}

function textos(obj) {
  return JSON.stringify(obj);
}

const HOSPEDA = (reais, quantity) => ({ sku: 'hospedamais', unit_cents: reais * 100, quantity });

function estadoCom(valor, quantidade, items = [], visao = 'escolha') {
  return { ...estadoInicial(), valor, quantidade, items, visao };
}

// ---------- escolha: valor, quantidade e total ----------

test('uow-loja-2026-0209 2c escolha: os valores são R$ 50, R$ 100, R$ 200 e R$ 500, e a quantidade vai de 1 a 5', () => {
  assert.deepEqual(VALORES, [50, 100, 200, 500]);
  assert.equal(QUANTIDADE_MIN, 1);
  assert.equal(QUANTIDADE_MAX, 5);
  const e = estadoInicial();
  assert.equal(e.visao, 'escolha');
  assert.equal(e.quantidade, 1);
  assert.ok(VALORES.includes(e.valor));
  assert.deepEqual(e.items, []);
});

test('uow-loja-2026-0209 2c escolha: escolher valor marca só esse valor; valor fora da lista é ignorado', () => {
  const e = escolherValor(estadoInicial(), 200);
  assert.equal(e.valor, 200);
  const d = descreverEscolha(e, null);
  assert.deepEqual(
    d.valores.map((v) => [v.valor, v.rotulo, v.selecionado]),
    [
      [50, 'R$ 50', false],
      [100, 'R$ 100', false],
      [200, 'R$ 200', true],
      [500, 'R$ 500', false],
    ],
  );
  assert.equal(escolherValor(e, 75).valor, 200);
  assert.equal(escolherValor(e, 'abc').valor, 200);
});

test('uow-loja-2026-0209 2c escolha: − e + mudam a quantidade e param em 1 e em 5', () => {
  let e = estadoCom(500, 1);
  assert.equal(alterarQuantidade(e, -1).quantidade, 1);
  assert.equal(descreverEscolha(e, null).podeMenos, false);
  assert.equal(descreverEscolha(e, null).podeMais, true);
  e = alterarQuantidade(e, +1);
  assert.equal(e.quantidade, 2);
  e = estadoCom(500, 5);
  assert.equal(alterarQuantidade(e, +1).quantidade, 5);
  assert.equal(descreverEscolha(e, null).podeMais, false);
  assert.equal(descreverEscolha(e, null).podeMenos, true);
  assert.equal(alterarQuantidade(e, -1).quantidade, 4);
});

test('uow-loja-2026-0209 2c escolha: as funções não mudam o estado recebido', () => {
  const e = estadoCom(100, 2);
  const copia = JSON.parse(JSON.stringify(e));
  escolherValor(e, 500);
  alterarQuantidade(e, +1);
  pedidoAdicionar(e, 'c-mes-0');
  assert.deepEqual(e, copia);
});

test('uow-loja-2026-0209 2c escolha: o botão principal mostra "Adicionar" e o total (valor × quantidade)', () => {
  const d = descreverEscolha(estadoCom(500, 3), null);
  assert.equal(d.titulo, 'HospedaMais');
  assert.equal(d.botao, 'Adicionar');
  assert.equal(d.total, 'R$ 1.500');
  assert.equal(d.quantidade, 3);
  assert.equal(descreverEscolha(estadoCom(50, 1), null).total, 'R$ 50');
  assert.equal(descreverEscolha(estadoCom(200, 5), null).total, 'R$ 1.000');
});

// ---------- escolha: caixa de saldo ----------

test('uow-loja-2026-0209 CA-01: a caixa da escolha diz quanto ainda pode comprar no mês, com o valor da API', async () => {
  const d = descreverEscolha(estadoCom(500, 3), await consulta('CA-01'));
  assert.equal(d.caixa.classe, '');
  assert.equal(d.caixa.texto, 'Neste mês você ainda pode comprar R$ 2.000 em HospedaMais');
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-07: a caixa da escolha mostra a mensagem da API quando o pedido barra o item', async () => {
  const d = descreverEscolha(estadoCom(500, 2), await consulta('CA-07'));
  assert.equal(d.caixa.classe, 'barrado');
  assert.equal(d.caixa.texto, exemplo('CA-07').resposta.mensagem);
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-08: a caixa da escolha mostra a mensagem da API quando o mês barra o item', async () => {
  const d = descreverEscolha(estadoCom(500, 2), await consulta('CA-08'));
  assert.equal(d.caixa.classe, 'barrado');
  assert.equal(d.caixa.texto, exemplo('CA-08').resposta.mensagem);
  assert.ok(!d.caixa.texto.includes('Neste mês você ainda pode comprar'));
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-09: a caixa da escolha mostra a mensagem da API quando as unidades barram o item', async () => {
  const d = descreverEscolha(estadoCom(50, 2), await consulta('CA-09'));
  assert.equal(d.caixa.classe, 'barrado');
  assert.equal(d.caixa.texto, exemplo('CA-09').resposta.mensagem);
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 2c escolha: falha da consulta mostra "não foi possível consultar o saldo agora", nunca como limite', async () => {
  const d = descreverEscolha(estadoCom(500, 1), await consulta('cliente desconhecido'));
  assert.equal(d.caixa.classe, 'falha');
  assert.equal(d.caixa.texto, 'não foi possível consultar o saldo agora');
  assert.ok(!/limite|neste mês você ainda pode/i.test(d.caixa.texto));
});

test('uow-loja-2026-0209 2c flag desligada: a escolha não tem caixa de saldo', async () => {
  const desligada = await consulta('CA-01', { flags: { [FLAG]: false } });
  assert.equal(desligada.ativo, false);
  const d = descreverEscolha(estadoCom(500, 3), desligada);
  assert.equal(d.caixa.texto, null);
  assert.equal(d.caixa.classe, '');
  assert.equal(descreverEscolha(estadoCom(500, 3), null).caixa.texto, null);
});

// ---------- Adicionar: a API é perguntada antes ----------

test('uow-loja-2026-0209 2c adicionar: o pedido à API leva o carrinho atual e o item escolhido em add', async () => {
  const e = estadoCom(500, 3, [HOSPEDA(50, 1)]);
  const p = pedidoAdicionar(e, 'c-mes-0');
  assert.deepEqual(p, {
    customerId: 'c-mes-0',
    items: [HOSPEDA(50, 1)],
    add: HOSPEDA(500, 3),
  });
  // serve direto para consultarLimites
  const ex = exemplo('adicionar que cabe');
  const f = fetchFalso(ex);
  await consultarLimites({ fetch: f, config: CONFIG_LIGADA, apiUrl: API, ...p });
  assert.deepEqual(JSON.parse(f.chamadas[0].opcoes.body), {
    customer_id: 'c-mes-0',
    items: [HOSPEDA(50, 1)],
    add: HOSPEDA(500, 3),
  });
});

test('uow-loja-2026-0209 2c adicionar: com a API aceitando, o item entra e o carrinho abre', async () => {
  const e = estadoCom(100, 1);
  const r = aposAdicionar(e, await consulta('adicionar que cabe'));
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(100, 1)]);
});

test('uow-loja-2026-0209 2c adicionar: o mesmo valor soma a quantidade no item que já está no carrinho', async () => {
  const e = estadoCom(100, 2, [HOSPEDA(100, 1)]);
  const r = aposAdicionar(e, await consulta('adicionar que cabe'));
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(100, 3)]);
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: com a API barrando, o item não entra e a tela segue na escolha', async () => {
  for (const prefixo of ['CA-07', 'CA-08', 'CA-09']) {
    const e = estadoCom(500, 2, [HOSPEDA(50, 1)]);
    const r = aposAdicionar(e, await consulta(prefixo));
    assert.equal(r.visao, 'escolha', prefixo);
    assert.deepEqual(r.items, [HOSPEDA(50, 1)], prefixo);
  }
});

test('uow-loja-2026-0209 2c adicionar: com a consulta falhando, o item não entra e a tela segue na escolha', async () => {
  const r = aposAdicionar(estadoCom(500, 1), await consulta('cliente desconhecido'));
  assert.equal(r.visao, 'escolha');
  assert.deepEqual(r.items, []);
});

// ---------- carrinho ----------

test('uow-loja-2026-0209 2c carrinho: estrutura da tela-alvo (voltar, título, item, total, pagamento desabilitado)', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 3)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-03'));
  assert.equal(d.voltar, 'Voltar à vitrine');
  assert.equal(d.titulo, 'Seu carrinho');
  assert.equal(d.itens.length, 1);
  assert.equal(d.itens[0].nome, 'HospedaMais');
  assert.equal(d.itens[0].preco, 'R$ 500 cada');
  assert.equal(d.itens[0].quantidade, 3);
  assert.equal(d.total, 'R$ 1.500');
  assert.equal(d.pagamento.rotulo, 'Ir para o pagamento');
  assert.equal(d.pagamento.desabilitado, true);
  assert.equal(d.pagamento.nota, 'Demonstração: o pagamento não está nesta versão');
});

test('uow-loja-2026-0209 2c carrinho: o total soma todos os itens', () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 2), HOSPEDA(50, 3)], 'carrinho');
  assert.equal(descreverCarrinho(e, null).total, 'R$ 1.150');
});

test('uow-loja-2026-0209 CA-02: a caixa do carrinho diz quanto ainda pode adicionar e quanto resta no pedido e no mês', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-02'));
  assert.equal(d.caixa.classe, '');
  assert.equal(d.caixa.titulo, 'Você ainda pode adicionar R$ 1.000 e 3 gift cards');
  assert.equal(d.caixa.detalhe, 'Neste pedido, restam R$ 1.000. No mês, restam R$ 2.000.');
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-03: com o mês restringindo, "pode adicionar" é o valor do mês e os restos vêm da API', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-03'));
  assert.equal(d.caixa.titulo, 'Você ainda pode adicionar R$ 500 e 3 gift cards');
  assert.equal(d.caixa.detalhe, 'Neste pedido, restam R$ 1.000. No mês, restam R$ 500.');
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-02 CA-03: com 1 unidade que ainda cabe, o título fala "1 gift card" no singular', async () => {
  const ex = structuredClone(exemplo('CA-03'));
  ex.resposta.ainda_cabe.unidades = 1;
  const c = await consultarLimites({
    fetch: fetchFalso(ex),
    config: CONFIG_LIGADA,
    apiUrl: API,
    customerId: ex.pedido.customer_id,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
  const d = descreverCarrinho(estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho'), c);
  assert.equal(d.caixa.titulo, 'Você ainda pode adicionar R$ 500 e 1 gift card');
  assert.equal(d.caixa.detalhe, 'Neste pedido, restam R$ 1.000. No mês, restam R$ 500.');
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-04: sem unidades, a caixa do carrinho mostra a mensagem da API em vez de "pode adicionar"', async () => {
  const e = estadoCom(50, 1, [HOSPEDA(50, 5)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-04'));
  assert.equal(d.caixa.titulo, null);
  assert.equal(d.caixa.detalhe, exemplo('CA-04').resposta.mensagem);
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-05 CA-06: nenhum texto da escolha nem do carrinho fala de risco, análise ou promete a compra', async () => {
  const casos = ['CA-01', 'CA-02', 'CA-03', 'CA-04', 'CA-07', 'CA-08', 'CA-09', 'cliente desconhecido'];
  for (const prefixo of casos) {
    const c = await consulta(prefixo);
    semPalavraProibida(textos(descreverEscolha(estadoCom(500, 3), c)));
    semPalavraProibida(textos(descreverCarrinho(estadoCom(500, 1, [HOSPEDA(500, 3)], 'carrinho'), c)));
  }
});

test('uow-loja-2026-0209 2c carrinho: falha da consulta mostra o aviso de falha, nunca como limite', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 3)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('cliente desconhecido'));
  assert.equal(d.caixa.classe, 'falha');
  assert.equal(d.caixa.titulo, null);
  assert.equal(d.caixa.detalhe, 'não foi possível consultar o saldo agora');
});

test('uow-loja-2026-0209 2c flag desligada: o carrinho não tem caixa de limite', async () => {
  const desligada = await consulta('CA-02', { flags: { [FLAG]: false } });
  const d = descreverCarrinho(estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho'), desligada);
  assert.equal(d.caixa.titulo, null);
  assert.equal(d.caixa.detalhe, null);
  assert.equal(d.caixa.classe, '');
});

// ---------- carrinho: + pergunta à API, − sempre pode ----------

test('uow-loja-2026-0209 2c carrinho: o + pergunta à API com add de 1 unidade do mesmo item', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(100, 1), HOSPEDA(500, 2)], 'carrinho');
  const p = pedidoMais(e, 'c-mes-0', 1);
  assert.deepEqual(p, {
    customerId: 'c-mes-0',
    items: [HOSPEDA(100, 1), HOSPEDA(500, 2)],
    add: HOSPEDA(500, 1),
  });
  const f = fetchFalso(exemplo('adicionar que cabe'));
  await consultarLimites({ fetch: f, config: CONFIG_LIGADA, apiUrl: API, ...p });
  assert.equal(f.chamadas.length, 1);
  assert.deepEqual(JSON.parse(f.chamadas[0].opcoes.body).add, HOSPEDA(500, 1));
});

test('uow-loja-2026-0209 2c carrinho: com a API aceitando, o + soma uma unidade ao item', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
  const r = aposMais(e, await consulta('adicionar que cabe'), 0);
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(500, 3)]);
});

test('uow-loja-2026-0209 CA-07 CA-08 CA-09: com a API barrando, o + não muda o carrinho', async () => {
  for (const prefixo of ['CA-07', 'CA-08', 'CA-09']) {
    const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
    const r = aposMais(e, await consulta(prefixo), 0);
    assert.equal(r.visao, 'carrinho', prefixo);
    assert.deepEqual(r.items, [HOSPEDA(500, 2)], prefixo);
  }
});

test('uow-loja-2026-0209 2c carrinho: com a consulta falhando, o + não muda o carrinho', async () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 2)], 'carrinho');
  const r = aposMais(e, await consulta('cliente desconhecido'), 0);
  assert.deepEqual(r.items, [HOSPEDA(500, 2)]);
});

test('uow-loja-2026-0209 2c carrinho: o − tira uma unidade sem perguntar à API', () => {
  const e = estadoCom(500, 1, [HOSPEDA(500, 3)], 'carrinho');
  const r = diminuir(e, 0);
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(500, 2)]);
  assert.deepEqual(e.items, [HOSPEDA(500, 3)]);
});

test('uow-loja-2026-0209 2c carrinho: o − na última unidade tira o item e, sem itens, volta à escolha', () => {
  const dois = estadoCom(500, 1, [HOSPEDA(100, 1), HOSPEDA(500, 1)], 'carrinho');
  const r1 = diminuir(dois, 0);
  assert.equal(r1.visao, 'carrinho');
  assert.deepEqual(r1.items, [HOSPEDA(500, 1)]);
  const r2 = diminuir(r1, 0);
  assert.equal(r2.visao, 'escolha');
  assert.deepEqual(r2.items, []);
});

// ---------- troca entre escolha e carrinho ----------

test('uow-loja-2026-0209 2c troca de tela: "Voltar à vitrine" volta à escolha e guarda o carrinho', () => {
  const e = estadoCom(200, 4, [HOSPEDA(500, 3)], 'carrinho');
  const r = voltarVitrine(e);
  assert.equal(r.visao, 'escolha');
  assert.deepEqual(r.items, [HOSPEDA(500, 3)]);
  assert.equal(r.valor, 200);
  assert.equal(r.quantidade, 4);
});

test('uow-loja-2026-0209 2c troca de tela: escolha, adicionar aceito, carrinho, voltar e adicionar outro valor', async () => {
  let e = escolherValor(estadoInicial(), 500);
  e = alterarQuantidade(alterarQuantidade(e, +1), +1);
  assert.equal(descreverEscolha(e, null).total, 'R$ 1.500');
  e = aposAdicionar(e, await consulta('adicionar que cabe'));
  assert.equal(e.visao, 'carrinho');
  assert.equal(descreverCarrinho(e, null).total, 'R$ 1.500');
  e = voltarVitrine(e);
  assert.equal(e.visao, 'escolha');
  e = aposAdicionar(escolherValor(e, 50), await consulta('adicionar que cabe'));
  assert.equal(e.visao, 'carrinho');
  assert.equal(descreverCarrinho(e, null).itens.length, 2);
});
