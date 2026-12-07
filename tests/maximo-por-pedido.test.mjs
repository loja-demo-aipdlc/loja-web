import { test } from 'node:test';
import assert from 'node:assert/strict';

import { estadoInicial, escolherGiftCard, descreverEscolha } from '../site/tela.js';

// uow-loja-2026-0211: a vitrine mostra o máximo por pedido abaixo da quantidade.

test('uow-loja-2026-0211 CA-01: RotaJá mostra "até 2 unidades por pedido"', () => {
  const estado = escolherGiftCard(estadoInicial(), 'rotaja');
  assert.equal(descreverEscolha(estado, null).maximo, 'até 2 unidades por pedido');
});

test('uow-loja-2026-0211 CA-02: HospedaMais mostra "até 5 unidades por pedido"', () => {
  assert.equal(descreverEscolha(estadoInicial(), null).maximo, 'até 5 unidades por pedido');
});

test('uow-loja-2026-0211 CA-03: ao trocar de gift card, o texto mostra o máximo do novo', () => {
  let estado = estadoInicial();
  estado = escolherGiftCard(estado, 'rotaja');
  assert.equal(descreverEscolha(estado, null).maximo, 'até 2 unidades por pedido');
  estado = escolherGiftCard(estado, 'hospedamais');
  assert.equal(descreverEscolha(estado, null).maximo, 'até 5 unidades por pedido');
});
