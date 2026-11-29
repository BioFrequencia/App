/**
 * Regras da sessão da coordenação (funções puras, sem React Native -
 * testadas em test/sessao.test.ts).
 */
import type { LoginDados, Sessao } from './types';

/**
 * A sessão é descartada um pouco antes de o token vencer: um token que
 * vence no meio de uma identificação faria a presença do aluno falhar.
 */
export const MARGEM_EXPIRACAO_MS = 5 * 60 * 1000;

/**
 * Com "manter conectado", a sessão dura 30 dias e o app a renova no máximo
 * uma vez por dia de uso (quando faltam menos de 29 dias): os 30 dias contam
 * sempre a partir do último uso, então o tablet usado nunca pede a senha, e
 * um tablet esquecido na gaveta sai da conta sozinho depois de 30 dias sem uso.
 */
export const RENOVAR_QUANDO_FALTAR_MS = 29 * 24 * 60 * 60 * 1000;

export function sessaoDoLogin(dados: LoginDados, manterConectado = false): Sessao {
  return {
    token: dados.token,
    expiraEm: dados.expira_em,
    nomeCoordenacao: dados.nome_coordenacao,
    emailCoordenacao: dados.email_coordenacao,
    nomeEscola: dados.nome_escola,
    ...(manterConectado ? { manterConectado: true } : {}),
  };
}

/** A sessão "manter conectado" já está na hora de ser renovada? */
export function precisaRenovar(sessao: Sessao, agoraMs: number = Date.now()): boolean {
  return sessao.manterConectado === true && sessao.expiraEm * 1000 - agoraMs < RENOVAR_QUANDO_FALTAR_MS;
}

/**
 * "Sair" encerra a sessão também na API (some de "Dispositivos conectados"
 * no site), antes de apagar o token do tablet. Sem rede, ou com a sessão já
 * desconectada pelo site, a falha é ignorada e o tablet sai do mesmo jeito.
 */
export async function sairDaConta(encerrarNaApi: () => Promise<unknown>, limparTablet: () => Promise<void>): Promise<void> {
  try {
    await encerrarNaApi();
  } catch {
    // O tablet sai mesmo assim.
  }
  await limparTablet();
}

/** A mesma sessão com o token novo da renovação. */
export function sessaoRenovada(sessao: Sessao, renovacao: { token: string; expira_em: number }): Sessao {
  return { ...sessao, token: renovacao.token, expiraEm: renovacao.expira_em };
}

/**
 * A conta da equipe do sistema fica separada das escolas: ela só usa a
 * Administração do site e não registra presença em tablet nenhum. null:
 * a conta pode usar o app.
 */
export function recusaDaContaNoApp(dados: LoginDados): string | null {
  return dados.administrador
    ? 'Esta é a conta da equipe do sistema, que só usa a Administração do site. No tablet, entre com a conta da coordenação de uma escola.'
    : null;
}

export function sessaoValida(sessao: unknown, agoraMs: number = Date.now()): sessao is Sessao {
  if (!sessao || typeof sessao !== 'object') return false;
  const s = sessao as Partial<Sessao>;
  return typeof s.token === 'string' && s.token !== ''
    && typeof s.expiraEm === 'number'
    && s.expiraEm * 1000 - agoraMs > MARGEM_EXPIRACAO_MS
    && typeof s.nomeEscola === 'string';
}

/** Sessão guardada no aparelho (texto JSON), ou null se ausente, corrompida ou vencida. */
export function lerSessaoGuardada(texto: string | null, agoraMs: number = Date.now()): Sessao | null {
  if (!texto) return null;
  try {
    const sessao: unknown = JSON.parse(texto);
    return sessaoValida(sessao, agoraMs) ? sessao : null;
  } catch {
    return null;
  }
}
