// DOM fino da tela do HospedaMais (escolha e carrinho). Sem regra: a lógica está em limites.js e tela.js.
import { CLIENTES_DEMO, flagLigada, consultarLimites } from './limites.js';
import {
  estadoInicial,
  escolherValor,
  alterarQuantidade,
  pedidoAdicionar,
  pedidoMais,
  diminuir,
  voltarVitrine,
  descreverEscolha,
  descreverCarrinho,
  escolherGiftCard,
  sessaoInicial,
  trocarCliente,
  comecarAdicao,
  comecarConsulta,
  concluirAdicao,
  concluirConsulta,
  controlesDisponiveis,
} from './tela.js';
import { descreverTema } from './tema.js';
import { entrarDemoLigado, descreverEntrar, telaInicial, proximaTela } from './entrar.js';

// API do ambiente de produção (URL da função). Não há segredo no site.
const API_URL = 'https://7wlimzniga5q5z5rjvaket5vsm0djgyw.lambda-url.us-east-1.on.aws';
const FONTE = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800&display=swap';

// Ilustração do cartão HospedaMais, desenhada aqui (ADR-0001). Conteúdo fixo, sem dado do usuário.
const CARTAO_SVG = `<svg viewBox="0 0 260 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cartão HospedaMais">
<rect x="4" y="4" width="252" height="342" rx="28" fill="#0e5c47" stroke="#1d8a6c" stroke-width="8"/>
<rect x="86" y="24" width="88" height="14" rx="7" fill="#fff"/>
<text x="24" y="86" fill="#fbe9c9" font-family="inherit" font-weight="800" font-size="25">HospedaMais</text>
<circle cx="172" cy="148" r="50" fill="#fbae8a"/>
<path d="M8 252C70 200 160 206 252 238V300H8Z" fill="#1a8566"/>
<path d="M8 296H252V318Q252 342 228 342H32Q8 342 8 318Z" fill="#0a4535"/>
<rect x="152" y="180" width="12" height="36" fill="#b5412a"/>
<rect x="92" y="242" width="84" height="38" fill="#fbf3e3"/>
<rect x="152" y="242" width="24" height="38" fill="#efd9b4"/>
<polygon points="78,240 132,186 186,240 186,246 78,246" fill="#f2452d"/>
<path d="M102 280V266a9 9 0 0 1 18 0V280Z" fill="#0a4535"/>
<rect x="157" y="254" width="12" height="12" fill="#fcc419"/>
<text class="preco" x="24" y="330" fill="#fbe9c9" font-family="inherit" font-weight="800" font-size="30" ></text>
</svg>`;

// Ilustração do cartão RotaJá (estrada e carro), no mesmo estilo e tamanho do HospedaMais. Conteúdo fixo.
const CARTAO_ROTAJA_SVG = `<svg viewBox="0 0 260 350" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cartão RotaJá">
<rect x="4" y="4" width="252" height="342" rx="28" fill="#1c3f78" stroke="#3a74c8" stroke-width="8"/>
<rect x="86" y="24" width="88" height="14" rx="7" fill="#fff"/>
<text x="24" y="86" fill="#fbe9c9" font-family="inherit" font-weight="800" font-size="25">RotaJá</text>
<circle cx="172" cy="148" r="50" fill="#fbc46a"/>
<path d="M8 252C70 200 160 206 252 238V300H8Z" fill="#2b5fae"/>
<path d="M8 296H252V318Q252 342 228 342H32Q8 342 8 318Z" fill="#12274a"/>
<polygon points="118,226 142,226 214,300 46,300" fill="#3b3f4e"/>
<polygon points="128,230 132,230 134,300 124,300" fill="#fbf3e3"/>
<rect x="104" y="262" width="62" height="20" rx="6" fill="#f2452d"/>
<path d="M114 262L122 249H148L156 262Z" fill="#f2452d"/>
<path d="M124 261L128 252H144L148 261Z" fill="#cfe6ff"/>
<circle cx="120" cy="283" r="7" fill="#12274a"/>
<circle cx="152" cy="283" r="7" fill="#12274a"/>
<rect x="158" y="268" width="8" height="6" fill="#fcc419"/>
<text class="preco" x="24" y="330" fill="#fbe9c9" font-family="inherit" font-weight="800" font-size="30" ></text>
</svg>`;
const CARTOES = { hospedamais: CARTAO_SVG, rotaja: CARTAO_ROTAJA_SVG };

// Só na exibição: o espaço depois de R$ não separa o símbolo do número na quebra de linha.
const nb = (t) => (typeof t === 'string' ? t.replace(/R\$ /g, 'R$\u00a0') : t);

function el(tag, texto, atributos = {}) {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = nb(texto);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

const $ = (id) => document.getElementById(id);

function cartao(destino, preco, sku = 'hospedamais') {
  destino.innerHTML = CARTOES[sku] ?? CARTAO_SVG;
  destino.querySelector('.preco').textContent = nb(preco ?? '');
}

async function carregarConfig() {
  try {
    const r = await fetch('/config.json', { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

function montar(config) {
  let estado = estadoInicial();
  let base; // última consulta sem `add`, com o carrinho atual
  let aviso; // consulta de um adicionar barrado ou com falha, enquanto nada mudar
  let sequencia = 0;

  const clienteSel = $('cliente');
  for (const id of CLIENTES_DEMO) clienteSel.append(el('option', id, { value: id }));
  let sessao = sessaoInicial(clienteSel.value);

  const consultar = (pedido) =>
    consultarLimites({ fetch: window.fetch.bind(window), config, apiUrl: API_URL, ...pedido });

  function caixa(e, c) {
    e.hidden = c.texto == null;
    e.textContent = nb(c.texto ?? '');
    e.className = `caixa ${c.classe}`.trim();
  }

  function desenharEscolha(consulta) {
    const d = descreverEscolha(estado, consulta);
    $('titulo-escolha').textContent = d.titulo;
    $('botao-adicionar').textContent = d.botao;
    $('total-escolha').textContent = nb(d.total);
    $('qtd').textContent = d.quantidade;
    $('maximo-escolha').textContent = d.maximo;
    const livres = controlesDisponiveis(sessao);
    $('adicionar').disabled = !livres.adicionar;
    $('menos').disabled = !livres.quantidade || !d.podeMenos;
    $('mais').disabled = !livres.quantidade || !d.podeMais;
    cartao($('cartao-escolha'), d.valores.find((v) => v.selecionado)?.rotulo, estado.sku);
    const gifts = $('gift-cards');
    gifts.replaceChildren();
    for (const g of d.giftCards) {
      const b = el('button', g.nome, { type: 'button', 'data-sku': g.sku, 'aria-pressed': String(g.selecionado) });
      b.disabled = !livres.valor;
      gifts.append(b);
    }
    const valores = $('valores');
    valores.replaceChildren();
    for (const v of d.valores) {
      const botao = el('button', v.rotulo, { type: 'button', 'data-valor': String(v.valor), 'aria-pressed': String(v.selecionado) });
      botao.disabled = !livres.valor;
      valores.append(botao);
    }
    caixa($('caixa-escolha'), d.caixa);
  }

  function desenharCarrinho(consulta) {
    const d = descreverCarrinho(estado, consulta);
    $('texto-voltar').textContent = d.voltar;
    $('titulo-carrinho').textContent = d.titulo;
    $('total-carrinho').textContent = nb(d.total);
    $('pagar').textContent = d.pagamento.rotulo;
    $('pagar').disabled = d.pagamento.desabilitado;
    $('nota-pagamento').textContent = d.pagamento.nota;
    const itens = $('itens');
    itens.replaceChildren();
    d.itens.forEach((i, n) => {
      const mini = el('div', undefined, { class: 'miniatura' });
      cartao(mini, undefined, i.sku);
      const menos = el('button', '\u2212', { type: 'button', class: 'redondo', 'aria-label': 'Tirar uma unidade' });
      const mais = el('button', '+', { type: 'button', class: 'redondo', 'aria-label': 'Adicionar uma unidade' });
      const livres = controlesDisponiveis(sessao);
      mais.disabled = !livres.mais;
      menos.disabled = !livres.menos;
      menos.addEventListener('click', () => aoDiminuir(n));
      mais.addEventListener('click', () => aoMais(n));
      const qtd = el('div', undefined, { class: 'qtd' });
      qtd.append(menos, el('span', String(i.quantidade)), mais);
      const info = el('div', undefined, { class: 'item-info' });
      info.append(el('div', i.nome, { class: 'item-nome' }), el('div', i.preco, { class: 'item-preco' }), qtd);
      const linha = el('div', undefined, { class: 'item' });
      linha.append(mini, info);
      itens.append(linha);
    });
    const c = $('caixa-carrinho');
    c.hidden = d.caixa.titulo == null && d.caixa.detalhe == null && d.caixa.porGiftCard.length === 0;
    c.className = `caixa ${d.caixa.classe}`.trim();
    $('caixa-carrinho-titulo').textContent = nb(d.caixa.titulo ?? '');
    $('caixa-carrinho-titulo').hidden = d.caixa.titulo == null;
    $('caixa-carrinho-detalhe').textContent = nb(d.caixa.detalhe ?? '');
    const lista = $('caixa-carrinho-lista');
    lista.replaceChildren();
    for (const g of d.caixa.porGiftCard) {
      const bloco = el('div', undefined, { class: 'saldo', 'data-sku': g.sku });
      bloco.append(el('em', g.nome), el('strong', g.titulo), el('span', g.detalhe));
      lista.append(bloco);
    }
  }

  function desenhar() {
    const consulta = aviso ?? base;
    $('tela-escolha').hidden = estado.visao !== 'escolha';
    $('tela-carrinho').hidden = estado.visao !== 'carrinho';
    if (estado.visao === 'escolha') desenharEscolha(consulta);
    else desenharCarrinho(consulta);
  }

  // Consulta o carrinho atual (sem `add`) e redesenha.
  async function atualizar() {
    const minha = ++sequencia;
    const { ticket } = comecarConsulta(sessao);
    desenhar();
    const r = await consultar({ customerId: sessao.cliente, items: estado.items });
    if (minha !== sequencia || concluirConsulta(sessao, ticket).descartada) return;
    base = r;
    desenhar();
  }

  function mudou(novo) {
    estado = novo;
    aviso = undefined;
    return atualizar();
  }

  // Adicionar (escolha) e + (carrinho): uma consulta por vez; o clique sem ticket é ignorado.
  async function adicionar(pedido, indice) {
    const comeco = comecarAdicao(sessao);
    if (!comeco.ticket) return;
    sessao = comeco.sessao;
    const antes = estado;
    desenhar();
    const r = await consultar(pedido(antes, sessao.cliente));
    const fim = concluirAdicao(sessao, comeco.ticket, antes, r, indice);
    if (fim.descartada) return;
    sessao = fim.sessao;
    if (fim.estado.items !== antes.items || fim.estado.visao !== antes.visao) return mudou(fim.estado);
    aviso = r.ativo === false ? undefined : r;
    desenhar();
  }

  const aoAdicionar = () => adicionar(pedidoAdicionar);
  const aoMais = (indice) => adicionar((e, c) => pedidoMais(e, c, indice), indice);

  // Valor e quantidade não mudam o carrinho: só redesenha, sem consultar de novo.
  function escolheu(novo) {
    estado = novo;
    aviso = undefined;
    desenhar();
  }

  function aoDiminuir(indice) {
    return mudou(diminuir(estado, indice));
  }

  clienteSel.addEventListener('change', () => {
    sessao = trocarCliente(sessao, clienteSel.value);
    base = undefined;
    mudou(estadoInicial());
  });
  $('gift-cards').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-sku]');
    if (b) escolheu(escolherGiftCard(estado, b.dataset.sku));
  });
  $('valores').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-valor]');
    if (b) escolheu(escolherValor(estado, Number(b.dataset.valor)));
  });
  $('menos').addEventListener('click', () => escolheu(alterarQuantidade(estado, -1)));
  $('mais').addEventListener('click', () => escolheu(alterarQuantidade(estado, +1)));
  $('adicionar').addEventListener('click', aoAdicionar);
  $('voltar').addEventListener('click', () => escolheu(voltarVitrine(estado)));

  return atualizar;
}

// Tela de entrar do modo demo (uow-loja-2026-0213), atrás da flag signin-demo. Só a tela: nada é enviado.
// uow-loja-2026-0214: a vitrine continua sendo a tela inicial; o botão "Entrar" abre esta tela.
function mostrarTela(tela) {
  $('limites').hidden = tela !== 'vitrine';
  $('entrar').hidden = tela !== 'entrar';
}

function prepararEntrar(config) {
  const t = descreverEntrar(config);
  $('entrar-marca').textContent = t.marca;
  $('entrar-titulo').textContent = t.titulo;
  $('entrar-etiqueta').textContent = t.etiqueta;
  $('entrar-rotulo-email').textContent = t.email;
  $('entrar-rotulo-senha').textContent = t.senha;
  $('entrar-esqueci').textContent = t.esqueci;
  $('entrar-botao').textContent = t.entrar;
  $('entrar-voltar').textContent = t.voltar;
  $('entrar-sem-convite').textContent = t.semConvite;
  $('entrar-form').addEventListener('submit', (ev) => ev.preventDefault());
  let tela = telaInicial(config);
  $('abrir-entrar-texto').textContent = t.abrir;
  document.querySelector('#tela-escolha .nav').style.alignSelf = 'stretch'; // o botão vai para a ponta direita do topo
  $('abrir-entrar').addEventListener('click', () => { tela = proximaTela(tela, 'abrir'); mostrarTela(tela); });
  $('entrar-voltar').addEventListener('click', () => { tela = proximaTela(tela, 'voltar'); mostrarTela(tela); });
}

const config = await carregarConfig();
if (entrarDemoLigado(config)) {
  prepararEntrar(config);
  $('abrir-entrar').hidden = false;
}
if (flagLigada(config)) {
  document.head.append(el('link', undefined, { rel: 'stylesheet', href: FONTE }));
  $('pagina').hidden = true;
  $('limites').hidden = false;
  const tema = descreverTema(config);
  if (tema.classe) {
    $('limites').classList.add(tema.classe);
    document.querySelector('#tela-escolha .topo').insertAdjacentHTML('afterbegin', tema.enfeite);
  }
  await montar(config)();
}
