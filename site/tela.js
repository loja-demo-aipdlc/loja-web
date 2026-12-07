// Lógica da escolha e do carrinho do HospedaMais (uow-loja-2026-0209, fatia 2c). Sem DOM.
// Recebe o estado e a última consulta à API e devolve o que mostrar. Textos de limite vêm da API.
import { formatarReais, carrinhoDepoisDeAdicionar } from './limites.js';

export const QUANTIDADE_MIN = 1;

// Gift cards da vitrine. Os limites de verdade são da API; aqui só o que a escolha oferece.
export const GIFT_CARDS = {
  hospedamais: { nome: 'HospedaMais', valores: [50, 100, 200, 500], quantidadeMax: 5 },
  rotaja: { nome: 'RotaJá', valores: [50, 100, 200, 250], quantidadeMax: 2 },
};
export const SKUS = Object.keys(GIFT_CARDS);
// Os do HospedaMais, o gift card de antes da fatia 3b.
export const VALORES = GIFT_CARDS.hospedamais.valores;
export const QUANTIDADE_MAX = GIFT_CARDS.hospedamais.quantidadeMax;
const SKU_PADRAO = 'hospedamais';
const ERRO_CONSULTA = 'não foi possível consultar o saldo agora';

export function estadoInicial() {
  return { visao: 'escolha', sku: SKU_PADRAO, valor: 100, quantidade: QUANTIDADE_MIN, items: [] };
}

const gift = (estado) => GIFT_CARDS[estado.sku] ?? GIFT_CARDS[SKU_PADRAO];

// Troca o gift card. Mantém valor e quantidade que valem no novo; o que não vale vira o maior valor
// que cabe (ou o primeiro) e a quantidade máxima do novo.
export function escolherGiftCard(estado, sku) {
  if (!Object.hasOwn(GIFT_CARDS, sku)) return { ...estado };
  const novo = GIFT_CARDS[sku];
  const menores = novo.valores.filter((v) => v <= estado.valor);
  const valor = novo.valores.includes(estado.valor) ? estado.valor : (menores.at(-1) ?? novo.valores[0]);
  return { ...estado, sku, valor, quantidade: Math.min(estado.quantidade, novo.quantidadeMax) };
}

export function escolherValor(estado, valor) {
  return gift(estado).valores.includes(valor) ? { ...estado, valor } : { ...estado };
}

export function alterarQuantidade(estado, delta) {
  const q = Math.min(gift(estado).quantidadeMax, Math.max(QUANTIDADE_MIN, estado.quantidade + delta));
  return { ...estado, quantidade: q };
}

const item = (sku, reais, quantity) => ({ sku, unit_cents: reais * 100, quantity });

// ---------- Adicionar (escolha) ----------

export function pedidoAdicionar(estado, customerId) {
  return {
    customerId,
    items: estado.items.map((i) => ({ ...i })),
    add: item(estado.sku, estado.valor, estado.quantidade),
  };
}

function aceito(consulta) {
  return Boolean(consulta) && consulta.ativo !== false && consulta.ok === true && !consulta.barrado;
}

export function aposAdicionar(estado, consulta) {
  const add = item(estado.sku, estado.valor, estado.quantidade);
  const items = carrinhoDepoisDeAdicionar(estado.items, add, consulta);
  if (!aceito(consulta)) return { ...estado, items };
  return { ...estado, items, visao: 'carrinho' };
}

// ---------- Carrinho ----------

export function pedidoMais(estado, customerId, indice) {
  const alvo = estado.items[indice];
  return {
    customerId,
    items: estado.items.map((i) => ({ ...i })),
    add: { sku: alvo.sku, unit_cents: alvo.unit_cents, quantity: 1 },
  };
}

export function aposMais(estado, consulta, indice) {
  const alvo = estado.items[indice];
  const add = { sku: alvo.sku, unit_cents: alvo.unit_cents, quantity: 1 };
  return { ...estado, items: carrinhoDepoisDeAdicionar(estado.items, add, consulta) };
}

export function diminuir(estado, indice) {
  const items = [];
  estado.items.forEach((i, n) => {
    if (n !== indice) items.push({ ...i });
    else if (i.quantity > 1) items.push({ ...i, quantity: i.quantity - 1 });
  });
  return { ...estado, items, visao: items.length ? estado.visao : 'escolha' };
}

export function voltarVitrine(estado) {
  return { ...estado, visao: 'escolha' };
}

// ---------- Sessão: clique duplo e resposta velha (fatia 2e) ----------
// A sessão guarda o cliente, uma geração (muda quando o cliente muda) e a adição em andamento.
// Cada consulta recebe um ticket com a geração em que começou; se a geração mudou, a resposta é descartada.

export function sessaoInicial(cliente) {
  return { cliente, geracao: 0, adicionando: null };
}

export function trocarCliente(sessao, cliente) {
  return { cliente, geracao: sessao.geracao + 1, adicionando: null };
}

export function comecarAdicao(sessao) {
  if (sessao.adicionando !== null) return { sessao, ticket: null };
  const ticket = { geracao: sessao.geracao, tipo: 'adicao' };
  return { sessao: { ...sessao, adicionando: ticket }, ticket };
}

export function comecarConsulta(sessao) {
  return { sessao, ticket: { geracao: sessao.geracao, tipo: 'saldo' } };
}

// `indice` presente: foi o + do carrinho; ausente: foi o Adicionar da escolha.
export function concluirAdicao(sessao, ticket, estado, consulta, indice) {
  if (!ticket || ticket.geracao !== sessao.geracao) return { sessao, estado, descartada: true };
  const livre = { ...sessao, adicionando: null };
  const novo = indice === undefined ? aposAdicionar(estado, consulta) : aposMais(estado, consulta, indice);
  return { sessao: livre, estado: novo, descartada: false };
}

export function concluirConsulta(sessao, ticket) {
  return { sessao, descartada: !ticket || ticket.geracao !== sessao.geracao };
}

export function controlesDisponiveis(sessao) {
  const livre = sessao.adicionando === null;
  // adicionar: Adicionar da escolha; mais e menos: + e − do carrinho; valor: botões de valor;
  // quantidade: − e + da escolha; o seletor de gift card trava junto com valor.
  return { adicionar: livre, mais: livre, menos: livre, valor: livre, quantidade: livre };
}

// ---------- O que mostrar ----------

const reais = (n) => formatarReais(n * 100);

// Sem `sku` na resposta (API de antes da 3a), os campos de topo são do HospedaMais.
const skuDaConsulta = (c) => c.sku ?? SKU_PADRAO;

export function descreverEscolha(estado, consulta) {
  const g = gift(estado);
  let caixa = { classe: '', texto: null };
  if (consulta && consulta.ativo !== false) {
    if (consulta.ok !== true) {
      caixa = { classe: 'falha', texto: ERRO_CONSULTA };
    } else if (consulta.barrado) {
      if (skuDaConsulta(consulta) === estado.sku) caixa = { classe: 'barrado', texto: consulta.mensagem };
    } else {
      const saldo = consulta.porSku?.[estado.sku]?.saldoMes ?? (skuDaConsulta(consulta) === estado.sku ? consulta.saldoMes : null);
      if (saldo != null) caixa = { classe: '', texto: `Neste mês você ainda pode comprar ${saldo} em ${g.nome}` };
    }
  }
  return {
    titulo: g.nome,
    giftCards: SKUS.map((sku) => ({ sku, nome: GIFT_CARDS[sku].nome, selecionado: sku === estado.sku })),
    valores: g.valores.map((v) => ({ valor: v, rotulo: reais(v), selecionado: v === estado.valor })),
    quantidade: estado.quantidade,
    podeMenos: estado.quantidade > QUANTIDADE_MIN,
    podeMais: estado.quantidade < g.quantidadeMax,
    caixa,
    botao: 'Adicionar',
    total: reais(estado.valor * estado.quantidade),
  };
}

const plural = (n) => (n === 1 ? 'gift card' : 'gift cards');
const tituloSaldo = (s) => `Você ainda pode adicionar ${s.aindaCabe.valor} e ${s.aindaCabe.unidades} ${plural(s.aindaCabe.unidades)}`;
const detalheSaldo = (s) => `Neste pedido, restam ${s.saldoPedido}. No mês, restam ${s.saldoMes}.`;
const blocoSaldo = (sku, s) => ({
  sku,
  nome: GIFT_CARDS[sku].nome,
  titulo: s.aindaCabe.unidades === 0 ? `Não cabe mais nenhum ${GIFT_CARDS[sku].nome} neste pedido` : tituloSaldo(s),
  detalhe: detalheSaldo(s),
});

export function descreverCarrinho(estado, consulta) {
  let caixa = { classe: '', titulo: null, detalhe: null, porGiftCard: [] };
  if (consulta && consulta.ativo !== false) {
    const chaves = consulta.porSku ? Object.keys(consulta.porSku).filter((k) => k in GIFT_CARDS) : [];
    if (consulta.ok !== true) {
      caixa = { classe: 'falha', titulo: null, detalhe: ERRO_CONSULTA, porGiftCard: [] };
    } else if (consulta.barrado) {
      caixa = { classe: 'barrado', titulo: null, detalhe: consulta.mensagem, porGiftCard: [] };
    } else if (chaves.length > 0 && !(chaves.length === 1 && chaves[0] === SKU_PADRAO)) {
      // Carrinho com RotaJá: o saldo de cada gift card vem de por_sku.
      const porGiftCard = SKUS.filter((k) => chaves.includes(k)).map((k) => blocoSaldo(k, consulta.porSku[k]));
      caixa = { classe: '', titulo: null, detalhe: null, porGiftCard };
    } else if (consulta.aindaCabe.unidades === 0 || consulta.aindaCabe.valor === reais(0)) {
      // Decisão do PO no G3 (loja-web#7): sem unidades, o bloco do gift card diz que não cabe mais nenhum.
      const semUnidades = chaves.length === 1 && consulta.porSku[SKU_PADRAO].aindaCabe.unidades === 0;
      const porGiftCard = semUnidades ? [blocoSaldo(SKU_PADRAO, consulta.porSku[SKU_PADRAO])] : [];
      caixa = { classe: '', titulo: null, detalhe: consulta.mensagem, porGiftCard };
    } else {
      caixa = { classe: '', titulo: tituloSaldo(consulta), detalhe: detalheSaldo(consulta), porGiftCard: [] };
    }
  }
  const total = estado.items.reduce((s, i) => s + (i.unit_cents / 100) * i.quantity, 0);
  return {
    voltar: 'Voltar à vitrine',
    titulo: 'Seu carrinho',
    itens: estado.items.map((i) => ({
      sku: i.sku,
      nome: GIFT_CARDS[i.sku]?.nome ?? GIFT_CARDS[SKU_PADRAO].nome,
      preco: `${reais(i.unit_cents / 100)} cada`,
      valor: i.unit_cents / 100,
      quantidade: i.quantity,
    })),
    caixa,
    total: reais(total),
    pagamento: {
      rotulo: 'Ir para o pagamento',
      desabilitado: true,
      nota: 'Demonstração: o pagamento não está nesta versão',
    },
  };
}
