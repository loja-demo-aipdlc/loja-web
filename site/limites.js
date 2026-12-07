// Lógica da tela de limites do HospedaMais (uow-loja-2026-0209, fatia 2a).
// Sem DOM: recebe dados e devolve dados. Os textos de limite vêm da API.

export const FLAG = 'limite-proprio-hospedamais';
export const SKU = 'hospedamais';

// Clientes fictícios, os mesmos da tabela de uso do mês da API.
export const CLIENTES_DEMO = ['c-mes-0', 'c-mes-1000', 'c-mes-1200', 'c-mes-1500', 'c-mes-2000', 'c-mes-2500'];

export const ROTULOS = {
  titulo: 'Gift card HospedaMais',
  cliente: 'Cliente',
  clienteDemo: 'Cliente de demonstração: não há login.',
  saldoMes: 'Saldo do mês',
  aindaCabe: 'Ainda cabe',
  aindaCabePedido: 'Ainda cabe neste pedido',
  aindaCabeMes: 'Ainda cabe neste mês',
  unidades: 'unidades',
  valorUnitario: 'Valor de cada unidade (R$)',
  quantidade: 'Quantidade',
  adicionar: 'Adicionar ao carrinho',
  carrinho: 'Carrinho',
  carrinhoVazio: 'Carrinho vazio',
  item: 'unidade(s) de',
  erroConsulta: 'não foi possível consultar o saldo agora',
  consultando: 'Consultando o saldo...',
};

export function flagLigada(config) {
  return config?.flags?.[FLAG] === true;
}

// Centavos em reais do pt-BR, sem centavos quando o valor é inteiro.
export function formatarReais(cents) {
  const negativo = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const reais = Math.floor(abs / 100);
  const resto = abs % 100;
  const milhar = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavos = resto ? `,${String(resto).padStart(2, '0')}` : '';
  return `${negativo ? '-' : ''}R$ ${milhar}${centavos}`;
}

const FALHA = Object.freeze({
  ok: false,
  ativo: true,
  erro: ROTULOS.erroConsulta,
  barrado: false,
  limiteAtingido: null,
});

const TIPOS = ['pedido', 'mes', 'unidades'];

function inteiro(n) {
  return Number.isInteger(n) && n >= 0;
}

function valida(r) {
  return (
    r &&
    typeof r === 'object' &&
    r.ainda_cabe &&
    inteiro(r.ainda_cabe.valor_cents) &&
    inteiro(r.ainda_cabe.unidades) &&
    inteiro(r.saldo_pedido_cents) &&
    inteiro(r.saldo_mes_cents) &&
    TIPOS.includes(r.limite_que_restringe) &&
    typeof r.barrado === 'boolean' &&
    typeof r.mensagem === 'string' &&
    (r.barrado ? r.limite_atingido && TIPOS.includes(r.limite_atingido.tipo) : true)
  );
}

// Saldo de cada gift card do carrinho (`por_sku`). Entrada fora do contrato é ignorada.
function lerPorSku(bruto) {
  const saida = {};
  for (const [sku, v] of Object.entries(bruto)) {
    if (!v || !v.ainda_cabe || !inteiro(v.ainda_cabe.valor_cents) || !inteiro(v.ainda_cabe.unidades)) continue;
    if (!inteiro(v.saldo_pedido_cents) || !inteiro(v.saldo_mes_cents) || !TIPOS.includes(v.limite_que_restringe)) continue;
    saida[sku] = {
      aindaCabe: { valor: formatarReais(v.ainda_cabe.valor_cents), unidades: v.ainda_cabe.unidades },
      saldoPedido: formatarReais(v.saldo_pedido_cents),
      saldoMes: formatarReais(v.saldo_mes_cents),
      limiteQueRestringe: v.limite_que_restringe,
    };
  }
  return saida;
}

// Pergunta à API o que ainda cabe (e, com `add`, se o item entra).
export async function consultarLimites({ fetch, config, apiUrl, customerId, items, add }) {
  if (!flagLigada(config)) return { ativo: false };
  try {
    const pedido = { customer_id: customerId, items };
    if (add) pedido.add = add;
    const resposta = await fetch(`${apiUrl}/carrinho/limites`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(pedido),
    });
    if (!resposta.ok) return { ...FALHA };
    const r = await resposta.json();
    if (!valida(r)) return { ...FALHA };
    const porSku = r.por_sku && typeof r.por_sku === 'object' ? lerPorSku(r.por_sku) : null;
    const atingido = r.barrado
      ? { tipo: r.limite_atingido.tipo, limite: r.limite_atingido.limite, disponivel: r.limite_atingido.disponivel }
      : null;
    return {
      ok: true,
      ativo: true,
      barrado: r.barrado,
      aindaCabe: { valor: formatarReais(r.ainda_cabe.valor_cents), unidades: r.ainda_cabe.unidades },
      saldoPedido: formatarReais(r.saldo_pedido_cents),
      saldoMes: formatarReais(r.saldo_mes_cents),
      limiteQueRestringe: r.limite_que_restringe,
      limiteAtingido: atingido,
      mensagem: r.mensagem,
      sku: typeof r.sku === 'string' ? r.sku : null,
      porSku,
    };
  } catch {
    return { ...FALHA };
  }
}

// Carrinho depois de tentar adicionar `add`: se a API barrou ou a consulta falhou, o item não entra.
export function carrinhoDepoisDeAdicionar(items, add, tela) {
  if (!add || !tela || tela.ok !== true || tela.barrado) return items;
  const existente = items.find((i) => i.sku === add.sku && i.unit_cents === add.unit_cents);
  if (!existente) return [...items, add];
  return items.map((i) => (i === existente ? { ...i, quantity: i.quantity + add.quantity } : i));
}

function textoSaldo(t) {
  return `${ROTULOS.saldoMes}: ${t.saldoMes}`;
}

function textoAindaCabe(t) {
  const rotulo =
    t.limiteQueRestringe === 'pedido'
      ? ROTULOS.aindaCabePedido
      : t.limiteQueRestringe === 'mes'
        ? ROTULOS.aindaCabeMes
        : ROTULOS.aindaCabe;
  return `${rotulo}: ${t.aindaCabe.valor} e ${t.aindaCabe.unidades} ${ROTULOS.unidades}`;
}

// O que a tela mostra, sem DOM. `atual` é a consulta que acabou de voltar; `anterior`, a última consulta sem `add`.
// classe: '' (normal), 'barrado' (a API barrou o item) ou 'falha' (a consulta não deu certo).
// Em bloqueio, os saldos vêm de `anterior` (a resposta barrada traz saldos de um carrinho que não existe).
export function descreverTela(atual, anterior) {
  const vazio = { classe: '', saldoMes: null, aindaCabe: null, aviso: null, restringe: null };
  if (!atual || atual.ativo === false) return vazio;
  if (atual.ok !== true) return { ...vazio, classe: 'falha', aviso: ROTULOS.erroConsulta };
  if (atual.barrado) {
    const base = anterior && anterior.ok === true && !anterior.barrado ? anterior : null;
    return {
      classe: 'barrado',
      saldoMes: base ? textoSaldo(base) : null,
      aindaCabe: base ? textoAindaCabe(base) : null,
      aviso: atual.mensagem,
      restringe: base ? base.limiteQueRestringe : null,
    };
  }
  return {
    classe: '',
    saldoMes: textoSaldo(atual),
    aindaCabe: textoAindaCabe(atual),
    aviso: atual.mensagem,
    restringe: atual.limiteQueRestringe,
  };
}
