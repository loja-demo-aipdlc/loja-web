import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  FLAG,
  ROTULOS,
  CLIENTES_DEMO,
  flagLigada,
  formatarReais,
  consultarLimites,
  carrinhoDepoisDeAdicionar,
} from '../site/limites.js';

const UOW = 'uow-loja-2026-0209';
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

// fetch falso: responde o que o contrato diz e guarda as chamadas.
function fetchFalso(status, corpo) {
  const chamadas = [];
  const fn = async (url, opcoes) => {
    chamadas.push({ url, opcoes });
    return { ok: status >= 200 && status < 300, status, json: async () => corpo };
  };
  fn.chamadas = chamadas;
  return fn;
}

// Sem o 2º argumento usa a config ligada; um undefined passado de propósito chega ao código ('sem config.json').
async function consultarComo(ex, ...resto) {
  const config = resto.length ? resto[0] : CONFIG_LIGADA;
  const f = fetchFalso(ex.status, ex.resposta);
  const tela = await consultarLimites({
    fetch: f,
    config,
    apiUrl: API,
    customerId: ex.pedido.customer_id,
    items: ex.pedido.items,
    add: ex.pedido.add,
  });
  return { tela, f };
}

function textoVisivel(tela) {
  return JSON.stringify(tela).toLowerCase();
}

function semPalavraProibida(texto) {
  for (const p of PALAVRAS_PROIBIDAS) {
    assert.ok(!texto.toLowerCase().includes(p), `texto tem a palavra proibida "${p}": ${texto}`);
  }
}

test(`uow-loja-2026-0209 CA-01: escolha mostra o saldo do mês (R$ 2.000 para quem já comprou R$ 1.000)`, async () => {
  const ex = exemplo('CA-01');
  const { tela, f } = await consultarComo(ex);
  assert.equal(f.chamadas.length, 1);
  assert.equal(f.chamadas[0].url, `${API}/carrinho/limites`);
  assert.equal(f.chamadas[0].opcoes.method, 'POST');
  assert.deepEqual(JSON.parse(f.chamadas[0].opcoes.body), ex.pedido);
  assert.equal(tela.ok, true);
  assert.equal(tela.saldoMes, 'R$ 2.000');
});

test(`uow-loja-2026-0209 CA-02: carrinho mostra quanto cabe, limitado pelo pedido`, async () => {
  const { tela } = await consultarComo(exemplo('CA-02'));
  assert.equal(tela.ok, true);
  assert.equal(tela.barrado, false);
  assert.equal(tela.aindaCabe.valor, 'R$ 1.000');
  assert.equal(tela.aindaCabe.unidades, 3);
  assert.equal(tela.saldoMes, 'R$ 2.000');
  assert.equal(tela.limiteQueRestringe, 'pedido');
});

test(`uow-loja-2026-0209 CA-03: carrinho mostra quanto cabe, limitado pelo mês`, async () => {
  const { tela } = await consultarComo(exemplo('CA-03'));
  assert.equal(tela.ok, true);
  assert.equal(tela.aindaCabe.valor, 'R$ 500');
  assert.equal(tela.aindaCabe.unidades, 3);
  assert.equal(tela.limiteQueRestringe, 'mes');
});

test(`uow-loja-2026-0209 CA-04: carrinho mostra que não cabem mais unidades`, async () => {
  const { tela } = await consultarComo(exemplo('CA-04'));
  assert.equal(tela.ok, true);
  assert.equal(tela.aindaCabe.unidades, 0);
  assert.equal(tela.saldoPedido, 'R$ 1.750');
  assert.equal(tela.limiteQueRestringe, 'unidades');
  assert.equal(tela.mensagem, exemplo('CA-04').resposta.mensagem);
});

test(`uow-loja-2026-0209 CA-05: nem a mensagem de saldo nem os rótulos mostram risco ou análise antifraude`, async () => {
  for (const ex of contrato.exemplos.filter((e) => e.status === 200)) {
    const { tela } = await consultarComo(ex);
    semPalavraProibida(textoVisivel(tela));
  }
  semPalavraProibida(JSON.stringify(ROTULOS));
});

test(`uow-loja-2026-0209 CA-06: saldo disponível não promete a compra`, async () => {
  for (const prefixo of ['CA-01', 'CA-02', 'CA-03', 'adicionar que cabe']) {
    const { tela } = await consultarComo(exemplo(prefixo));
    assert.equal(tela.barrado, false);
    assert.equal(tela.mensagem, exemplo(prefixo).resposta.mensagem);
    assert.ok(!/garantid|concluíd|concluid/i.test(textoVisivel(tela)));
  }
  assert.ok(!/garantid|concluíd|concluid/i.test(JSON.stringify(ROTULOS)));
});

test(`uow-loja-2026-0209 CA-07: bloqueio pelo pedido diz qual limite, o valor e quanto resta; o item não entra`, async () => {
  const ex = exemplo('CA-07');
  const { tela, f } = await consultarComo(ex);
  assert.deepEqual(JSON.parse(f.chamadas[0].opcoes.body), ex.pedido);
  assert.equal(tela.ok, true);
  assert.equal(tela.barrado, true);
  assert.equal(tela.limiteAtingido.tipo, 'pedido');
  assert.equal(tela.mensagem, ex.resposta.mensagem);
  assert.match(tela.mensagem, /R\$ 2\.000/);
  assert.match(tela.mensagem, /R\$ 500/);
  assert.deepEqual(carrinhoDepoisDeAdicionar(ex.pedido.items, ex.pedido.add, tela), ex.pedido.items);
  semPalavraProibida(textoVisivel(tela));
});

test(`uow-loja-2026-0209 CA-08: bloqueio pelo mês diz qual limite, o valor e quanto resta; o item não entra`, async () => {
  const ex = exemplo('CA-08');
  const { tela } = await consultarComo(ex);
  assert.equal(tela.barrado, true);
  assert.equal(tela.limiteAtingido.tipo, 'mes');
  assert.equal(tela.mensagem, ex.resposta.mensagem);
  assert.match(tela.mensagem, /R\$ 3\.000/);
  assert.match(tela.mensagem, /R\$ 500/);
  assert.deepEqual(carrinhoDepoisDeAdicionar(ex.pedido.items, ex.pedido.add, tela), ex.pedido.items);
  semPalavraProibida(textoVisivel(tela));
});

test(`uow-loja-2026-0209 CA-09: bloqueio por unidades diz qual limite, o valor e quanto resta; o item não entra`, async () => {
  const ex = exemplo('CA-09');
  const { tela } = await consultarComo(ex);
  assert.equal(tela.barrado, true);
  assert.equal(tela.limiteAtingido.tipo, 'unidades');
  assert.equal(tela.mensagem, ex.resposta.mensagem);
  assert.match(tela.mensagem, /5 unidades/);
  assert.match(tela.mensagem, /1 unidade/);
  assert.deepEqual(carrinhoDepoisDeAdicionar(ex.pedido.items, ex.pedido.add, tela), ex.pedido.items);
  semPalavraProibida(textoVisivel(tela));
});

test(`uow-loja-2026-0209 CA-07 a CA-09: adicionar que cabe entra no carrinho`, async () => {
  const ex = exemplo('adicionar que cabe');
  const { tela } = await consultarComo(ex);
  assert.equal(tela.barrado, false);
  assert.deepEqual(carrinhoDepoisDeAdicionar(ex.pedido.items, ex.pedido.add, tela), [ex.pedido.add]);
});

test(`uow-loja-2026-0209 flag desligada: não chama a API e a tela fica como hoje`, async () => {
  const ex = exemplo('CA-02');
  for (const config of [null, undefined, {}, { flags: {} }, { flags: { [FLAG]: false } }]) {
    const { tela, f } = await consultarComo(ex, config);
    assert.equal(f.chamadas.length, 0);
    assert.equal(tela.ativo, false);
  }
  assert.equal(flagLigada(null), false);
  assert.equal(flagLigada(undefined), false);
  assert.equal(flagLigada({ flags: { [FLAG]: false } }), false);
  assert.equal(flagLigada({ flags: { outra: true } }), false);
  assert.equal(flagLigada(CONFIG_LIGADA), true);
});

test(`uow-loja-2026-0209 falha da API nunca aparece como limite atingido`, async () => {
  const falhas = [
    fetchFalso(503, { detail: 'indisponível' }),
    fetchFalso(500, null),
    fetchFalso(404, { detail: 'Not Found' }),
    fetchFalso(200, { inesperado: true }),
    fetchFalso(200, null),
    Object.assign(async () => { throw new TypeError('rede'); }, { chamadas: [] }),
  ];
  const { pedido } = exemplo('CA-02');
  for (const f of falhas) {
    const tela = await consultarLimites({
      fetch: f, config: CONFIG_LIGADA, apiUrl: API, customerId: pedido.customer_id, items: pedido.items,
    });
    assert.equal(tela.ok, false);
    assert.equal(tela.erro, 'não foi possível consultar o saldo agora');
    assert.equal(tela.barrado, false);
    assert.equal(tela.limiteAtingido ?? null, null);
    assert.ok(!/limite/i.test(tela.erro));
  }
});

test(`uow-loja-2026-0209 cliente desconhecido (422) mostra falha de consulta, não limite`, async () => {
  const { tela } = await consultarComo(exemplo('cliente desconhecido'));
  assert.equal(tela.ok, false);
  assert.equal(tela.erro, 'não foi possível consultar o saldo agora');
  assert.equal(tela.barrado, false);
});

test(`uow-loja-2026-0209 rótulos da tela: sem palavras proibidas e com o aviso de cliente de demonstração`, () => {
  semPalavraProibida(JSON.stringify(ROTULOS));
  assert.equal(ROTULOS.erroConsulta, 'não foi possível consultar o saldo agora');
  assert.match(ROTULOS.clienteDemo, /cliente de demonstração/i);
});

test(`uow-loja-2026-0209 clientes de demonstração são os da tabela do contrato`, () => {
  assert.deepEqual([...CLIENTES_DEMO].sort(), Object.keys(contrato.clientes_simulados).sort());
});

test(`uow-loja-2026-0209 formatarReais mostra centavos como reais inteiros do pt-BR`, () => {
  assert.equal(formatarReais(200000), 'R$ 2.000');
  assert.equal(formatarReais(50000), 'R$ 500');
  assert.equal(formatarReais(175000), 'R$ 1.750');
  assert.equal(formatarReais(0), 'R$ 0');
});
