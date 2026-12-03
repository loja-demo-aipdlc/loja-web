// DOM fino da tela de limites do HospedaMais. Sem regra: a lógica está em limites.js.
import {
  ROTULOS,
  SKU,
  CLIENTES_DEMO,
  flagLigada,
  consultarLimites,
  carrinhoDepoisDeAdicionar,
  descreverTela,
} from './limites.js';

// API do ambiente de produção (URL da função). Não há segredo no site.
const API_URL = 'https://7wlimzniga5q5z5rjvaket5vsm0djgyw.lambda-url.us-east-1.on.aws';

function el(tag, texto, atributos = {}) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

async function carregarConfig() {
  try {
    const r = await fetch('/config.json', { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

function montar(raiz, config) {
  let items = [];

  const clienteSel = el('select', undefined, { id: 'cliente' });
  for (const id of CLIENTES_DEMO) clienteSel.append(el('option', id, { value: id }));
  const valor = el('input', undefined, { id: 'valor', type: 'number', min: '1', step: '1', value: '100' });
  const qtd = el('input', undefined, { id: 'quantidade', type: 'number', min: '1', step: '1', value: '1' });
  const botao = el('button', ROTULOS.adicionar, { type: 'button' });
  const saldo = el('p', '', { id: 'saldo', 'aria-live': 'polite' });
  const cabe = el('p', '', { id: 'cabe', 'aria-live': 'polite' });
  const aviso = el('p', '', { id: 'aviso', role: 'status' });
  const lista = el('ul', undefined, { id: 'carrinho' });

  function rotulado(texto, campo) {
    const l = el('label', texto + ' ');
    l.append(campo);
    return l;
  }

  function desenharCarrinho() {
    lista.replaceChildren();
    if (!items.length) lista.append(el('li', ROTULOS.carrinhoVazio));
    for (const i of items) {
      lista.append(el('li', `${i.quantity} ${ROTULOS.item} ${i.sku} (R$ ${i.unit_cents / 100} cada)`));
    }
  }

  // Última consulta sem `add`: base dos saldos mostrados quando a API barra um item.
  let anterior;

  function mostrar(atual) {
    const d = descreverTela(atual, anterior);
    saldo.textContent = d.saldoMes ?? '';
    cabe.textContent = d.aindaCabe ?? '';
    aviso.textContent = d.aviso ?? '';
    aviso.className = d.classe;
  }

  function atualizar(add) {
    return consultarLimites({
      fetch: window.fetch.bind(window),
      config,
      apiUrl: API_URL,
      customerId: clienteSel.value,
      items,
      add,
    });
  }

  async function consultar(add) {
    aviso.textContent = ROTULOS.consultando;
    aviso.className = '';
    let tela = await atualizar(add);
    if (!add) {
      anterior = tela;
    } else {
      items = carrinhoDepoisDeAdicionar(items, add, tela);
      desenharCarrinho();
      if (tela.ok && !tela.barrado) {
        // o saldo mostrado deve refletir o carrinho já com o item
        tela = await atualizar(undefined);
        anterior = tela;
      }
    }
    mostrar(tela);
  }

  clienteSel.addEventListener('change', () => {
    items = [];
    anterior = undefined;
    desenharCarrinho();
    consultar();
  });
  botao.addEventListener('click', () => {
    const cents = Math.round(Number(valor.value) * 100);
    const quantity = Math.floor(Number(qtd.value));
    if (!(cents > 0) || !(quantity > 0)) return;
    consultar({ sku: SKU, unit_cents: cents, quantity });
  });

  raiz.append(
    el('h2', ROTULOS.titulo),
    rotulado(ROTULOS.cliente, clienteSel),
    el('p', ROTULOS.clienteDemo, { class: 'nota' }),
    saldo,
    cabe,
    rotulado(ROTULOS.valorUnitario, valor),
    rotulado(ROTULOS.quantidade, qtd),
    botao,
    aviso,
    el('h3', ROTULOS.carrinho),
    lista,
  );
  desenharCarrinho();

  return consultar;
}

const config = await carregarConfig();
if (flagLigada(config)) {
  const secao = document.getElementById('limites');
  secao.hidden = false;
  montar(secao, config)();
}
