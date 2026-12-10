// Tela de entrar do modo demo (uow-loja-2026-0213, design B), atrás da flag "signin-demo".
// Só a tela: não há backend, então nada é enviado. Sem a flag, a tela de hoje não muda.
// Modo demo: não há "Criar conta" nem "Continuar com Google"; só entra quem recebeu convite.

export const FLAG_SIGNIN_DEMO = 'signin-demo';

export function entrarDemoLigado(config) {
  return config?.flags?.[FLAG_SIGNIN_DEMO] === true;
}

export function descreverEntrar(config) {
  if (!entrarDemoLigado(config)) return null;
  return {
    marca: 'Loja Demo',
    titulo: 'Oi! Vamos começar?',
    etiqueta: 'Modo demo · só com convite',
    email: 'E-mail',
    senha: 'Senha',
    esqueci: 'Esqueci a senha',
    entrar: 'Entrar',
    abrir: 'Entrar',
    voltar: 'Voltar para a loja',
    semConvite: 'Ainda não tem convite?\nPeça para a pessoa que administra a demo.',
  };
}

// uow-loja-2026-0214: com a flag ligada a vitrine continua sendo a tela inicial; "Entrar" abre a tela de
// entrar e "Voltar para a loja" volta. Só alterna telas: nada é enviado.
export function telaInicial() {
  return 'vitrine';
}

export function proximaTela(tela, acao) {
  if (tela === 'vitrine' && acao === 'abrir') return 'entrar';
  if (tela === 'entrar' && acao === 'voltar') return 'vitrine';
  return tela;
}
