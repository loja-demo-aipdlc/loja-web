// Lógica da escolha e do carrinho do HospedaMais (uow-loja-2026-0209, fatia 2c). Sem DOM.
// Recebe o estado e a última consulta à API e devolve o que mostrar. Textos de limite vêm da API.
import { SKU, formatarReais, carrinhoDepoisDeAdicionar } from './limites.js';

export const VALORES = [50, 100, 200, 500];
export const QUANTIDADE_MIN = 1;
export const QUANTIDADE_MAX = 5;

const NOME = 'HospedaMais';
const ERRO_CONSULTA = 'não foi possível consultar o saldo agora';

export function estadoInicial() {
  return { visao: 'escolha', valor: 100, quantidade: QUANTIDADE_MIN, items: [] };
}

export function escolherValor(estado, valor) {
  return VALORES.includes(valor) ? { ...estado, valor } : { ...estado };
}

export function alterarQuantidade(estado, delta) {
  const q = Math.min(QUANTIDADE_MAX, Math.max(QUANTIDADE_MIN, estado.quantidade + delta));
  return { ...estado, quantidade: q };
}

const item = (reais, quantity) => ({ sku: SKU, unit_cents: reais * 100, quantity });

// ---------- Adicionar (escolha) ----------

export function pedidoAdicionar(estado, customerId) {
  return {
    customerId,
    items: estado.items.map((i) => ({ ...i })),
    add: item(estado.valor, estado.quantidade),
  };
}

function aceito(consulta) {
  return Boolean(consulta) && consulta.ativo !== false && consulta.ok === true && !consulta.barrado;
}

export function aposAdicionar(estado, consulta) {
  const add = item(estado.valor, estado.quantidade);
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
  // quantidade: − e + da escolha.
  return { adicionar: livre, mais: livre, menos: livre, valor: livre, quantidade: livre };
}

// ---------- O que mostrar ----------

const reais = (n) => formatarReais(n * 100);

export function descreverEscolha(estado, consulta) {
  let caixa = { classe: '', texto: null };
  if (consulta && consulta.ativo !== false) {
    if (consulta.ok !== true) caixa = { classe: 'falha', texto: ERRO_CONSULTA };
    else if (consulta.barrado) caixa = { classe: 'barrado', texto: consulta.mensagem };
    else caixa = { classe: '', texto: `Neste mês você ainda pode comprar ${consulta.saldoMes} em ${NOME}` };
  }
  return {
    titulo: NOME,
    valores: VALORES.map((v) => ({ valor: v, rotulo: reais(v), selecionado: v === estado.valor })),
    quantidade: estado.quantidade,
    podeMenos: estado.quantidade > QUANTIDADE_MIN,
    podeMais: estado.quantidade < QUANTIDADE_MAX,
    caixa,
    botao: 'Adicionar',
    total: reais(estado.valor * estado.quantidade),
  };
}

export function descreverCarrinho(estado, consulta) {
  let caixa = { classe: '', titulo: null, detalhe: null };
  if (consulta && consulta.ativo !== false) {
    if (consulta.ok !== true) {
      caixa = { classe: 'falha', titulo: null, detalhe: ERRO_CONSULTA };
    } else if (consulta.barrado) {
      caixa = { classe: 'barrado', titulo: null, detalhe: consulta.mensagem };
    } else if (consulta.aindaCabe.unidades === 0 || consulta.aindaCabe.valor === reais(0)) {
      caixa = { classe: '', titulo: null, detalhe: consulta.mensagem };
    } else {
      const n = consulta.aindaCabe.unidades;
      caixa = {
        classe: '',
        titulo: `Você ainda pode adicionar ${consulta.aindaCabe.valor} e ${n} ${n === 1 ? 'gift card' : 'gift cards'}`,
        detalhe: `Neste pedido, restam ${consulta.saldoPedido}. No mês, restam ${consulta.saldoMes}.`,
      };
    }
  }
  const total = estado.items.reduce((s, i) => s + (i.unit_cents / 100) * i.quantity, 0);
  return {
    voltar: 'Voltar à vitrine',
    titulo: 'Seu carrinho',
    itens: estado.items.map((i) => ({
      nome: NOME,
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
