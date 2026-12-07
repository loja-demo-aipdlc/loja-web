import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { FLAG, consultarLimites } from '../site/limites.js';
import {
  GIFT_CARDS,
  SKUS,
  estadoInicial,
  escolherGiftCard,
  escolherValor,
  alterarQuantidade,
  pedidoAdicionar,
  aposAdicionar,
  pedidoMais,
  aposMais,
  diminuir,
  descreverEscolha,
  descreverCarrinho,
  sessaoInicial,
  trocarCliente,
  comecarAdicao,
  concluirAdicao,
  controlesDisponiveis,
} from '../site/tela.js';

// Fatia 3b (carrinho misto na tela): HospedaMais e RotaJá, sem DOM.
// Os números e as mensagens de limite vêm da API (fixture); a tela só monta os rótulos.
// Interface assumida: ver o relatório da sessão de testes (GIFT_CARDS, SKUS, escolherGiftCard, estado.sku,
// consulta.sku, consulta.porSku e caixa.porGiftCard).

const PALAVRAS_PROIBIDAS = ['risco', 'fraude', 'antifraude', 'análise', 'analise', 'garantida'];

const contrato = JSON.parse(
  readFileSync(new URL('./fixtures/checkout-api-carrinho-limites.json', import.meta.url), 'utf-8'),
);
const API = contrato.url_producao;
const CONFIG_LIGADA = { flags: { [FLAG]: true } };
const CONFIG_DESLIGADA = { flags: { [FLAG]: false } };
const A = 'c-mes-0';
const B = 'c-mes-1000';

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

function consultarEx(ex, config = CONFIG_LIGADA) {
  return consultarLimites({
    fetch: fetchFalso(ex),
    config,
    apiUrl: API,
    customerId: ex.pedido.customer_id,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
}

const consulta = (prefixo, config = CONFIG_LIGADA) => consultarEx(exemplo(prefixo), config);

// A API de antes da 3a: a mesma resposta, sem `sku` e sem `por_sku`.
function exemploApiAntiga(prefixo) {
  const ex = structuredClone(exemplo(prefixo));
  delete ex.resposta.sku;
  delete ex.resposta.por_sku;
  return ex;
}

function semPalavraProibida(texto) {
  for (const p of PALAVRAS_PROIBIDAS) {
    assert.ok(!texto.toLowerCase().includes(p), `texto tem a palavra proibida "${p}": ${texto}`);
  }
}

const textos = (obj) => JSON.stringify(obj);

const HOSPEDA = (reais, quantity) => ({ sku: 'hospedamais', unit_cents: reais * 100, quantity });
const ROTAJA = (reais, quantity) => ({ sku: 'rotaja', unit_cents: reais * 100, quantity });

function estadoCom(sku, valor, quantidade, items = [], visao = 'escolha') {
  return { ...estadoInicial(), sku, valor, quantidade, items, visao };
}

// ---------- vitrine com dois gift cards ----------

test('uow-loja-2026-0209 3b vitrine: os gift cards são HospedaMais e RotaJá, o HospedaMais começa escolhido', () => {
  assert.deepEqual(SKUS, ['hospedamais', 'rotaja']);
  assert.equal(estadoInicial().sku, 'hospedamais');
  assert.equal(GIFT_CARDS.hospedamais.nome, 'HospedaMais');
  assert.equal(GIFT_CARDS.rotaja.nome, 'RotaJá');
  const d = descreverEscolha(estadoInicial(), null);
  assert.deepEqual(
    d.giftCards.map((g) => [g.sku, g.nome, g.selecionado]),
    [
      ['hospedamais', 'HospedaMais', true],
      ['rotaja', 'RotaJá', false],
    ],
  );
});

test('uow-loja-2026-0209 3b vitrine: os valores do RotaJá são R$ 50, R$ 100, R$ 200 e R$ 250; os do HospedaMais não mudam', () => {
  assert.deepEqual(GIFT_CARDS.rotaja.valores, [50, 100, 200, 250]);
  assert.deepEqual(GIFT_CARDS.hospedamais.valores, [50, 100, 200, 500]);
  const d = descreverEscolha(estadoCom('rotaja', 100, 1), null);
  assert.equal(d.titulo, 'RotaJá');
  assert.deepEqual(
    d.valores.map((v) => [v.valor, v.rotulo, v.selecionado]),
    [
      [50, 'R$ 50', false],
      [100, 'R$ 100', true],
      [200, 'R$ 200', false],
      [250, 'R$ 250', false],
    ],
  );
  assert.deepEqual(
    descreverEscolha(estadoCom('hospedamais', 500, 1), null).valores.map((v) => v.rotulo),
    ['R$ 50', 'R$ 100', 'R$ 200', 'R$ 500'],
  );
  assert.deepEqual(
    descreverEscolha(estadoCom('rotaja', 250, 1), null).giftCards.map((g) => [g.sku, g.selecionado]),
    [
      ['hospedamais', false],
      ['rotaja', true],
    ],
  );
});

test('uow-loja-2026-0209 3b vitrine: valor fora da lista do gift card escolhido é ignorado (R$ 500 no RotaJá, R$ 250 no HospedaMais)', () => {
  assert.equal(escolherValor(estadoCom('rotaja', 100, 1), 250).valor, 250);
  assert.equal(escolherValor(estadoCom('rotaja', 100, 1), 500).valor, 100);
  assert.equal(escolherValor(estadoCom('hospedamais', 100, 1), 500).valor, 500);
  assert.equal(escolherValor(estadoCom('hospedamais', 100, 1), 250).valor, 100);
});

test('uow-loja-2026-0209 3b vitrine: a quantidade vai de 1 até o limite do gift card (5 no HospedaMais, 2 no RotaJá)', () => {
  assert.equal(GIFT_CARDS.hospedamais.quantidadeMax, 5);
  assert.equal(GIFT_CARDS.rotaja.quantidadeMax, 2);
  let e = estadoCom('rotaja', 100, 1);
  assert.equal(descreverEscolha(e, null).podeMenos, false);
  assert.equal(descreverEscolha(e, null).podeMais, true);
  e = alterarQuantidade(e, +1);
  assert.equal(e.quantidade, 2);
  assert.equal(descreverEscolha(e, null).podeMais, false);
  assert.equal(descreverEscolha(e, null).podeMenos, true);
  assert.equal(alterarQuantidade(e, +1).quantidade, 2);
  assert.equal(alterarQuantidade(e, -1).quantidade, 1);
  const h = estadoCom('hospedamais', 100, 4);
  assert.equal(alterarQuantidade(h, +1).quantidade, 5);
  assert.equal(alterarQuantidade(alterarQuantidade(h, +1), +1).quantidade, 5);
});

test('uow-loja-2026-0209 3b vitrine: trocar de gift card mantém valor e quantidade que valem nele e ajusta o que não vale', () => {
  const r = escolherGiftCard(estadoCom('hospedamais', 200, 2, [HOSPEDA(500, 1)]), 'rotaja');
  assert.equal(r.sku, 'rotaja');
  assert.equal(r.valor, 200);
  assert.equal(r.quantidade, 2);
  assert.deepEqual(r.items, [HOSPEDA(500, 1)]);

  const ajustado = escolherGiftCard(estadoCom('hospedamais', 500, 4), 'rotaja');
  assert.ok(GIFT_CARDS.rotaja.valores.includes(ajustado.valor));
  assert.equal(ajustado.quantidade, 2);

  const volta = escolherGiftCard(estadoCom('rotaja', 250, 2), 'hospedamais');
  assert.equal(volta.sku, 'hospedamais');
  assert.ok(GIFT_CARDS.hospedamais.valores.includes(volta.valor));

  const e = estadoCom('hospedamais', 100, 1);
  assert.equal(escolherGiftCard(e, 'outro').sku, 'hospedamais');
});

test('uow-loja-2026-0209 3b vitrine: o botão principal do RotaJá mostra "Adicionar" e o total (valor × quantidade)', () => {
  const d = descreverEscolha(estadoCom('rotaja', 250, 2), null);
  assert.equal(d.botao, 'Adicionar');
  assert.equal(d.total, 'R$ 500');
  assert.equal(d.quantidade, 2);
});

test('uow-loja-2026-0209 3b vitrine: as funções novas não mudam o estado recebido', () => {
  const e = estadoCom('hospedamais', 100, 2, [HOSPEDA(100, 1)]);
  const copia = JSON.parse(JSON.stringify(e));
  escolherGiftCard(e, 'rotaja');
  pedidoAdicionar(e, A);
  assert.deepEqual(e, copia);
});

// ---------- pedido à API com o sku do gift card escolhido ----------

test('uow-loja-2026-0209 3b pedido: o add leva o sku do gift card escolhido, com o carrinho atual em items', async () => {
  const e = estadoCom('rotaja', 200, 1, [HOSPEDA(500, 3)]);
  const p = pedidoAdicionar(e, A);
  assert.deepEqual(p, { customerId: A, items: [HOSPEDA(500, 3)], add: ROTAJA(200, 1) });
  const ex = exemplo('CA-13 carrinho misto: adicionar');
  assert.deepEqual({ customer_id: p.customerId, items: p.items, add: p.add }, ex.pedido);

  const f = fetchFalso(ex);
  await consultarLimites({ fetch: f, config: CONFIG_LIGADA, apiUrl: API, ...p });
  assert.deepEqual(JSON.parse(f.chamadas[0].opcoes.body), ex.pedido);

  const h = pedidoAdicionar(estadoCom('hospedamais', 100, 2, [ROTAJA(50, 1)]), A);
  assert.equal(h.add.sku, 'hospedamais');
});

test('uow-loja-2026-0209 3b pedido: o + de um item do RotaJá no carrinho pergunta com o sku dele', () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(100, 1)], 'carrinho');
  assert.deepEqual(pedidoMais(e, A, 1), { customerId: A, items: [HOSPEDA(500, 3), ROTAJA(100, 1)], add: ROTAJA(100, 1) });
  assert.deepEqual(pedidoMais(e, A, 0).add, HOSPEDA(500, 1));
});

// ---------- o que a consulta devolve com sku e por_sku ----------

test('uow-loja-2026-0209 CA-13: a consulta sem add guarda o saldo de cada gift card do carrinho, a partir de por_sku', async () => {
  const c = await consulta('CA-13 carrinho misto sem add');
  assert.equal(c.ok, true);
  assert.deepEqual(Object.keys(c.porSku).sort(), ['hospedamais', 'rotaja']);
  assert.deepEqual(c.porSku.hospedamais, {
    aindaCabe: { valor: 'R$ 500', unidades: 2 },
    saldoPedido: 'R$ 500',
    saldoMes: 'R$ 1.500',
    limiteQueRestringe: 'pedido',
  });
  assert.deepEqual(c.porSku.rotaja, {
    aindaCabe: { valor: 'R$ 300', unidades: 1 },
    saldoPedido: 'R$ 300',
    saldoMes: 'R$ 800',
    limiteQueRestringe: 'pedido',
  });
});

test('uow-loja-2026-0209 3b consulta: guarda de qual gift card os campos de topo falam (sku)', async () => {
  assert.equal((await consulta('CA-13 carrinho misto: adicionar')).sku, 'rotaja');
  assert.equal((await consulta('CA-13 carrinho misto sem add')).sku, 'hospedamais');
  assert.equal((await consulta('CA-02')).sku, 'hospedamais');
});

// ---------- carrinho com os dois gift cards ----------

test('uow-loja-2026-0209 CA-13: o carrinho mostra os dois gift cards, cada item com o nome dele, e o total soma os dois', () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(200, 1)], 'carrinho');
  const d = descreverCarrinho(e, null);
  assert.equal(d.itens.length, 2);
  assert.deepEqual(
    d.itens.map((i) => [i.nome, i.preco, i.quantidade]),
    [
      ['HospedaMais', 'R$ 500 cada', 3],
      ['RotaJá', 'R$ 200 cada', 1],
    ],
  );
  assert.equal(d.total, 'R$ 1.700');
});

test('uow-loja-2026-0209 CA-13: o carrinho mostra o que ainda cabe de cada gift card do carrinho, a partir de por_sku', async () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(200, 1)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-13 carrinho misto sem add'));
  assert.equal(d.caixa.classe, '');
  assert.deepEqual(
    d.caixa.porGiftCard.map((g) => [g.sku, g.nome, g.titulo, g.detalhe]),
    [
      ['hospedamais', 'HospedaMais', 'Você ainda pode adicionar R$ 500 e 2 gift cards', 'Neste pedido, restam R$ 500. No mês, restam R$ 1.500.'],
      ['rotaja', 'RotaJá', 'Você ainda pode adicionar R$ 300 e 1 gift card', 'Neste pedido, restam R$ 300. No mês, restam R$ 800.'],
    ],
  );
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-13: carrinho só de RotaJá mostra só o saldo do RotaJá', async () => {
  const e = estadoCom('rotaja', 50, 1, [ROTAJA(50, 1)], 'carrinho');
  const c = await consulta('CA-13 carrinho misto sem add');
  const d = descreverCarrinho(e, { ...c, porSku: { rotaja: c.porSku.rotaja } });
  assert.deepEqual(d.caixa.porGiftCard.map((g) => g.sku), ['rotaja']);
});

// ---------- CA-13: adicionar RotaJá que cabe ----------

test('uow-loja-2026-0209 CA-13: adicionar RotaJá que cabe, o item entra e o carrinho abre com os dois gift cards', async () => {
  const e = estadoCom('rotaja', 200, 1, [HOSPEDA(500, 3)]);
  const r = aposAdicionar(e, await consulta('CA-13 carrinho misto: adicionar'));
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(500, 3), ROTAJA(200, 1)]);
  assert.deepEqual(descreverCarrinho(r, null).itens.map((i) => i.nome), ['HospedaMais', 'RotaJá']);
});

test('uow-loja-2026-0209 CA-13: o mesmo valor em outro gift card não soma no item do outro (sku diferente, item novo)', async () => {
  const e = estadoCom('rotaja', 50, 1, [HOSPEDA(50, 2)]);
  const r = aposAdicionar(e, await consulta('adicionar 1 RotaJá de R$ 50'));
  assert.deepEqual(r.items, [HOSPEDA(50, 2), ROTAJA(50, 1)]);
});

test('uow-loja-2026-0209 CA-13: o mesmo valor do mesmo gift card soma a quantidade no item que já está no carrinho', async () => {
  const e = estadoCom('rotaja', 50, 1, [ROTAJA(50, 1)]);
  const r = aposAdicionar(e, await consulta('adicionar 1 RotaJá de R$ 50'));
  assert.deepEqual(r.items, [ROTAJA(50, 2)]);
});

test('uow-loja-2026-0209 CA-13: o + de um item do RotaJá, com a API aceitando, soma uma unidade só nesse item', async () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(200, 1)], 'carrinho');
  const r = aposMais(e, await consulta('CA-13 carrinho misto: adicionar'), 1);
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(500, 3), ROTAJA(200, 2)]);
});

test('uow-loja-2026-0209 CA-13: o − de um item do RotaJá tira uma unidade dele sem mexer no HospedaMais', () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(200, 2)], 'carrinho');
  assert.deepEqual(diminuir(e, 1).items, [HOSPEDA(500, 3), ROTAJA(200, 1)]);
  const ultimo = diminuir(estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(200, 1)], 'carrinho'), 1);
  assert.deepEqual(ultimo.items, [HOSPEDA(500, 3)]);
  assert.equal(ultimo.visao, 'carrinho');
});

// ---------- CA-14: RotaJá barrado ----------

test('uow-loja-2026-0209 CA-14: RotaJá barrado, o item não entra, a tela segue na escolha e os outros itens não mudam', async () => {
  const items = [HOSPEDA(500, 3), ROTAJA(100, 2)];
  const e = estadoCom('rotaja', 100, 1, items);
  const p = pedidoAdicionar(e, A);
  assert.deepEqual({ customer_id: p.customerId, items: p.items, add: p.add }, exemplo('CA-14').pedido);
  const r = aposAdicionar(e, await consulta('CA-14'));
  assert.equal(r.visao, 'escolha');
  assert.deepEqual(r.items, [HOSPEDA(500, 3), ROTAJA(100, 2)]);
});

test('uow-loja-2026-0209 CA-14: a escolha mostra a mensagem da API, que fala do RotaJá', async () => {
  const ex = exemplo('CA-14');
  const d = descreverEscolha(estadoCom('rotaja', 100, 1, [HOSPEDA(500, 3), ROTAJA(100, 2)]), await consultarEx(ex));
  assert.equal(d.caixa.classe, 'barrado');
  assert.equal(d.caixa.texto, ex.resposta.mensagem);
  assert.ok(d.caixa.texto.includes('RotaJá'));
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-14: nada na tela do bloqueio liga o RotaJá barrado ao HospedaMais', async () => {
  const ex = exemplo('CA-14');
  const c = await consultarEx(ex);
  const e = estadoCom('rotaja', 100, 1, [HOSPEDA(500, 3), ROTAJA(100, 2)]);
  const escolha = descreverEscolha(e, c);
  assert.ok(!escolha.caixa.texto.includes('HospedaMais'));
  assert.equal(escolha.titulo, 'RotaJá');

  const carrinho = descreverCarrinho({ ...e, visao: 'carrinho' }, c);
  assert.equal(carrinho.caixa.classe, 'barrado');
  assert.equal(carrinho.caixa.titulo, null);
  assert.equal(carrinho.caixa.detalhe, ex.resposta.mensagem);
  assert.deepEqual(carrinho.caixa.porGiftCard, []);
  assert.ok(!textos(carrinho.caixa).includes('HospedaMais'));
  semPalavraProibida(textos(carrinho));
});

test('uow-loja-2026-0209 CA-14: o + do RotaJá barrado pela API não muda o carrinho e a mensagem é a da API', async () => {
  const items = [HOSPEDA(500, 3), ROTAJA(100, 2)];
  const e = estadoCom('hospedamais', 100, 1, items, 'carrinho');
  const c = await consulta('CA-14');
  const r = aposMais(e, c, 1);
  assert.equal(r.visao, 'carrinho');
  assert.deepEqual(r.items, [HOSPEDA(500, 3), ROTAJA(100, 2)]);
  assert.equal(descreverCarrinho(r, c).caixa.detalhe, exemplo('CA-14').resposta.mensagem);
});

test('uow-loja-2026-0209 CA-14: RotaJá barrado pelo pedido (R$ 500) também não entra e mostra a mensagem da API', async () => {
  const ex = exemplo('RotaJá barrado pelo pedido');
  const e = estadoCom('rotaja', 300, 1, [ROTAJA(300, 1)]);
  const c = await consultarEx(ex);
  const r = aposAdicionar(e, c);
  assert.deepEqual(r.items, [ROTAJA(300, 1)]);
  assert.equal(r.visao, 'escolha');
  assert.equal(descreverEscolha(e, c).caixa.texto, ex.resposta.mensagem);
});

// ---------- API antiga: sem por_sku ----------

test('uow-loja-2026-0209 3b API antiga: resposta sem sku e sem por_sku continua válida e a tela se comporta como hoje', async () => {
  const c = await consultarEx(exemploApiAntiga('CA-02'));
  assert.equal(c.ok, true);
  assert.equal(c.porSku ?? null, null);

  const e = estadoCom('hospedamais', 500, 1, [HOSPEDA(500, 2)], 'carrinho');
  const d = descreverCarrinho(e, c);
  assert.equal(d.caixa.classe, '');
  assert.equal(d.caixa.titulo, 'Você ainda pode adicionar R$ 1.000 e 3 gift cards');
  assert.equal(d.caixa.detalhe, 'Neste pedido, restam R$ 1.000. No mês, restam R$ 2.000.');
  assert.deepEqual(d.caixa.porGiftCard, []);
  assert.deepEqual(d.itens.map((i) => i.nome), ['HospedaMais']);
});

test('uow-loja-2026-0209 3b API antiga: a escolha do HospedaMais mostra o saldo do mês como hoje', async () => {
  const c = await consultarEx(exemploApiAntiga('CA-01'));
  const d = descreverEscolha(estadoCom('hospedamais', 500, 3), c);
  assert.equal(d.caixa.classe, '');
  assert.equal(d.caixa.texto, 'Neste mês você ainda pode comprar R$ 2.000 em HospedaMais');
});

test('uow-loja-2026-0209 3b API antiga: adicionar e barrar do HospedaMais seguem como hoje', async () => {
  const entra = aposAdicionar(estadoCom('hospedamais', 100, 1), await consultarEx(exemploApiAntiga('adicionar que cabe')));
  assert.equal(entra.visao, 'carrinho');
  assert.deepEqual(entra.items, [HOSPEDA(100, 1)]);

  const ex = exemploApiAntiga('CA-07');
  const barra = aposAdicionar(estadoCom('hospedamais', 500, 2, [HOSPEDA(500, 3)]), await consultarEx(ex));
  assert.equal(barra.visao, 'escolha');
  assert.deepEqual(barra.items, [HOSPEDA(500, 3)]);
  assert.equal(descreverEscolha(estadoCom('hospedamais', 500, 2), await consultarEx(ex)).caixa.texto, ex.resposta.mensagem);
});

// ---------- falha da API e flag desligada, com o RotaJá ----------

test('uow-loja-2026-0209 3b falha da API: com o RotaJá, a consulta com falha não adiciona e nunca aparece como limite', async () => {
  const c = await consulta('cliente desconhecido');
  assert.equal(c.ok, false);
  const e = estadoCom('rotaja', 100, 1, [HOSPEDA(500, 3)]);
  assert.deepEqual(aposAdicionar(e, c).items, [HOSPEDA(500, 3)]);
  assert.equal(aposAdicionar(e, c).visao, 'escolha');

  const escolha = descreverEscolha(e, c);
  assert.equal(escolha.caixa.classe, 'falha');
  assert.equal(escolha.caixa.texto, 'não foi possível consultar o saldo agora');

  const carrinho = descreverCarrinho({ ...e, items: [HOSPEDA(500, 3), ROTAJA(100, 1)], visao: 'carrinho' }, c);
  assert.equal(carrinho.caixa.classe, 'falha');
  assert.equal(carrinho.caixa.detalhe, 'não foi possível consultar o saldo agora');
  assert.deepEqual(carrinho.caixa.porGiftCard, []);
  assert.ok(!/limite/i.test(textos(carrinho.caixa)));
});

test('uow-loja-2026-0209 3b falha da API: erro de rede e resposta sem os campos do contrato são falha, não limite', async () => {
  const rede = await consultarLimites({
    fetch: async () => {
      throw new Error('rede');
    },
    config: CONFIG_LIGADA,
    apiUrl: API,
    customerId: A,
    items: [HOSPEDA(500, 3)],
    add: ROTAJA(200, 1),
  });
  assert.equal(rede.ok, false);
  assert.equal(rede.barrado, false);

  const ex = structuredClone(exemplo('CA-13 carrinho misto: adicionar'));
  delete ex.resposta.ainda_cabe;
  const quebrada = await consultarEx(ex);
  assert.equal(quebrada.ok, false);
  assert.equal(quebrada.barrado, false);
  assert.deepEqual(aposAdicionar(estadoCom('rotaja', 200, 1, [HOSPEDA(500, 3)]), quebrada).items, [HOSPEDA(500, 3)]);
});

test('uow-loja-2026-0209 3b flag desligada: com o RotaJá, não chama a API, não adiciona e a caixa de limite some', async () => {
  const ex = exemplo('CA-13 carrinho misto: adicionar');
  const f = fetchFalso(ex);
  const c = await consultarLimites({
    fetch: f,
    config: CONFIG_DESLIGADA,
    apiUrl: API,
    customerId: A,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
  assert.equal(c.ativo, false);
  assert.equal(f.chamadas.length, 0);

  const e = estadoCom('rotaja', 200, 1, [HOSPEDA(500, 3)]);
  assert.deepEqual(aposAdicionar(e, c).items, [HOSPEDA(500, 3)]);
  assert.equal(descreverEscolha(e, c).caixa.texto, null);
  const d = descreverCarrinho({ ...e, items: [HOSPEDA(500, 3), ROTAJA(200, 1)], visao: 'carrinho' }, c);
  assert.equal(d.caixa.titulo, null);
  assert.equal(d.caixa.detalhe, null);
  assert.deepEqual(d.caixa.porGiftCard, []);
});

// ---------- clique duplo e resposta velha, com o RotaJá ----------

test('uow-loja-2026-0209 CA-13: clique duplo no Adicionar do RotaJá começa uma consulta só e soma o item uma vez', async () => {
  const e = estadoCom('rotaja', 200, 1, [HOSPEDA(500, 3)]);
  const primeiro = comecarAdicao(sessaoInicial(A));
  const segundo = comecarAdicao(primeiro.sessao);
  assert.ok(primeiro.ticket);
  assert.equal(segundo.ticket, null);
  const fim = concluirAdicao(primeiro.sessao, primeiro.ticket, e, await consulta('CA-13 carrinho misto: adicionar'));
  assert.equal(fim.descartada, false);
  assert.deepEqual(fim.estado.items, [HOSPEDA(500, 3), ROTAJA(200, 1)]);
  assert.equal(fim.estado.visao, 'carrinho');
  assert.equal(controlesDisponiveis(fim.sessao).adicionar, true);
});

test('uow-loja-2026-0209 CA-14: com a API barrando o RotaJá, os controles voltam e o carrinho fica como estava', async () => {
  const e = estadoCom('rotaja', 100, 1, [HOSPEDA(500, 3), ROTAJA(100, 2)]);
  const { sessao, ticket } = comecarAdicao(sessaoInicial(A));
  assert.equal(controlesDisponiveis(sessao).adicionar, false);
  const fim = concluirAdicao(sessao, ticket, e, await consulta('CA-14'));
  assert.deepEqual(fim.estado.items, [HOSPEDA(500, 3), ROTAJA(100, 2)]);
  assert.equal(fim.estado.visao, 'escolha');
  assert.equal(controlesDisponiveis(fim.sessao).adicionar, true);
  assert.equal(controlesDisponiveis(fim.sessao).mais, true);
});

test('uow-loja-2026-0209 CA-13: resposta velha do RotaJá, de um cliente já trocado, é descartada e não muda o carrinho novo', async () => {
  const antigo = comecarAdicao(sessaoInicial(A));
  const trocada = trocarCliente(antigo.sessao, B);
  const estadoNovo = estadoCom('hospedamais', 100, 1, [HOSPEDA(100, 1)]);
  const fim = concluirAdicao(trocada, antigo.ticket, estadoNovo, await consulta('CA-13 carrinho misto: adicionar'));
  assert.equal(fim.descartada, true);
  assert.deepEqual(fim.estado, estadoNovo);
  assert.deepEqual(fim.estado.items, [HOSPEDA(100, 1)]);
});

test('uow-loja-2026-0209 CA-14: resposta velha de bloqueio do RotaJá, de um cliente trocado, também é descartada (no + do carrinho)', async () => {
  const antigo = comecarAdicao(sessaoInicial(A));
  const trocada = trocarCliente(antigo.sessao, B);
  const estadoNovo = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 1), ROTAJA(100, 1)], 'carrinho');
  const fim = concluirAdicao(trocada, antigo.ticket, estadoNovo, await consulta('CA-14'), 1);
  assert.equal(fim.descartada, true);
  assert.deepEqual(fim.estado.items, [HOSPEDA(500, 1), ROTAJA(100, 1)]);
});

// ---------- textos ----------

test('uow-loja-2026-0209 CA-13 CA-14: nenhum rótulo da vitrine nem do carrinho misto tem palavra proibida', async () => {
  for (const prefixo of ['CA-13 carrinho misto: adicionar', 'CA-13 carrinho misto sem add', 'CA-14', 'RotaJá barrado pelo pedido', 'cliente desconhecido']) {
    const c = await consulta(prefixo);
    const itens = [HOSPEDA(500, 3), ROTAJA(100, 2)];
    semPalavraProibida(textos(descreverEscolha(estadoCom('rotaja', 100, 1, itens), c)));
    semPalavraProibida(textos(descreverEscolha(estadoCom('hospedamais', 100, 1, itens), c)));
    semPalavraProibida(textos(descreverCarrinho(estadoCom('rotaja', 100, 1, itens, 'carrinho'), c)));
  }
  semPalavraProibida(textos(descreverEscolha(estadoCom('rotaja', 100, 1), null)));
});

// ---------- decisão do PO no G3 (loja-web#7): título do bloco sem unidades ----------

// O caso de CA-14 consultado sem add, depois de 2 RotaJá no carrinho: a API aceita (barrado false) e o
// por_sku do RotaJá fica com 0 unidades. Só `barrado`, `limite_atingido` e `mensagem` mudam em relação à fixture.
function ca14SemAdd() {
  const ex = structuredClone(exemplo('CA-14'));
  delete ex.pedido.add;
  ex.resposta.barrado = false;
  ex.resposta.limite_atingido = null;
  ex.resposta.mensagem = 'Não cabem mais unidades neste pedido. O valor que ainda cabe é R$ 200.';
  return ex;
}

test('uow-loja-2026-0209 CA-14 decisão do PO no G3 (loja-web#7): RotaJá sem unidades no carrinho, o título do bloco é "Não cabe mais nenhum RotaJá neste pedido" e o detalhe não muda', async () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(100, 2)], 'carrinho');
  const d = descreverCarrinho(e, await consultarEx(ca14SemAdd()));
  assert.equal(d.caixa.classe, '');
  assert.deepEqual(
    d.caixa.porGiftCard.map((g) => [g.sku, g.nome, g.titulo, g.detalhe]),
    [
      ['hospedamais', 'HospedaMais', 'Você ainda pode adicionar R$ 500 e 2 gift cards', 'Neste pedido, restam R$ 500. No mês, restam R$ 1.500.'],
      ['rotaja', 'RotaJá', 'Não cabe mais nenhum RotaJá neste pedido', 'Neste pedido, restam R$ 200. No mês, restam R$ 700.'],
    ],
  );
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-13 decisão do PO no G3 (loja-web#7): com 1 ou mais unidades o título continua "Você ainda pode adicionar R$ X e N gift card(s)"', async () => {
  const e = estadoCom('hospedamais', 100, 1, [HOSPEDA(500, 3), ROTAJA(200, 1)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-13 carrinho misto sem add'));
  assert.deepEqual(d.caixa.porGiftCard.map((g) => g.titulo), [
    'Você ainda pode adicionar R$ 500 e 2 gift cards',
    'Você ainda pode adicionar R$ 300 e 1 gift card',
  ]);
  assert.ok(!textos(d.caixa).includes('Não cabe mais nenhum'));
});

test('uow-loja-2026-0209 CA-04 decisão do PO no G3 (loja-web#7): carrinho só de HospedaMais sem unidades não muda, sem bloco por gift card e com título e detalhe da 2c', async () => {
  const e = estadoCom('hospedamais', 50, 1, [HOSPEDA(50, 5)], 'carrinho');
  const d = descreverCarrinho(e, await consulta('CA-04'));
  assert.deepEqual(d.caixa.porGiftCard, []);
  assert.equal(d.caixa.titulo, null);
  assert.equal(d.caixa.detalhe, exemplo('CA-04').resposta.mensagem);
  semPalavraProibida(textos(d));
});

test('uow-loja-2026-0209 CA-04 decisão do PO no G3 (loja-web#7): carrinho misto com HospedaMais sem unidades usa o nome dele no título "Não cabe mais nenhum HospedaMais neste pedido"', async () => {
  const ex = structuredClone(exemplo('CA-13 carrinho misto sem add'));
  ex.pedido.items = [
    { sku: 'hospedamais', unit_cents: 5000, quantity: 5 },
    { sku: 'rotaja', unit_cents: 20000, quantity: 1 },
  ];
  ex.resposta.por_sku.hospedamais = {
    ainda_cabe: { valor_cents: 0, unidades: 0 },
    saldo_pedido_cents: 175000,
    saldo_mes_cents: 275000,
    limite_que_restringe: 'unidades',
  };
  const e = estadoCom('hospedamais', 50, 1, [HOSPEDA(50, 5), ROTAJA(200, 1)], 'carrinho');
  const d = descreverCarrinho(e, await consultarEx(ex));
  const hospeda = d.caixa.porGiftCard.find((g) => g.sku === 'hospedamais');
  assert.equal(hospeda.titulo, 'Não cabe mais nenhum HospedaMais neste pedido');
  assert.equal(hospeda.detalhe, 'Neste pedido, restam R$ 1.750. No mês, restam R$ 2.750.');
  const rotaja = d.caixa.porGiftCard.find((g) => g.sku === 'rotaja');
  assert.equal(rotaja.titulo, 'Você ainda pode adicionar R$ 300 e 1 gift card');
  semPalavraProibida(textos(d));
});
