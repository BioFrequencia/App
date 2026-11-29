import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  lerSessaoGuardada,
  MARGEM_EXPIRACAO_MS,
  precisaRenovar,
  recusaDaContaNoApp,
  RENOVAR_QUANDO_FALTAR_MS,
  sairDaConta,
  sessaoDoLogin,
  sessaoRenovada,
  sessaoValida,
} from '../src/sessaoRegras.ts';

const agora = Date.UTC(2026, 9, 30, 12, 0, 0);
const login = {
  id_coordenacao: 7,
  nome_coordenacao: 'Coordenação Teste',
  email_coordenacao: 'coord@escola.test',
  nome_escola: 'Escola Teste',
  token: 'abc.def.ghi',
  expira_em: agora / 1000 + 12 * 3600,
};

test('a sessão guarda o token, a validade e a escola do login', () => {
  const sessao = sessaoDoLogin(login);
  assert.deepEqual(sessao, {
    token: 'abc.def.ghi',
    expiraEm: login.expira_em,
    nomeCoordenacao: 'Coordenação Teste',
    emailCoordenacao: 'coord@escola.test',
    nomeEscola: 'Escola Teste',
  });
  assert.equal(sessaoValida(sessao, agora), true);
});

test('sessão perto de vencer é descartada antes (não falha no meio de uma identificação)', () => {
  const sessao = sessaoDoLogin({ ...login, expira_em: (agora + MARGEM_EXPIRACAO_MS - 1000) / 1000 });
  assert.equal(sessaoValida(sessao, agora), false);
});

test('sessão guardada corrompida, vencida ou da versão antiga do app é ignorada', () => {
  assert.equal(lerSessaoGuardada(null, agora), null);
  assert.equal(lerSessaoGuardada('{nao e json', agora), null);
  assert.equal(lerSessaoGuardada(JSON.stringify({ deviceUuid: 'x', deviceSecret: 'y' }), agora), null);
  assert.equal(lerSessaoGuardada(JSON.stringify(sessaoDoLogin({ ...login, expira_em: agora / 1000 - 1 })), agora), null);
  assert.deepEqual(lerSessaoGuardada(JSON.stringify(sessaoDoLogin(login)), agora), sessaoDoLogin(login));
});

test('a conta da equipe do sistema não entra no app do tablet; a da escola entra', () => {
  const base = { id_coordenacao: 1, nome_coordenacao: 'Equipe', email_coordenacao: 'equipe@escola.test', nome_escola: 'X', token: 't', expira_em: 0 };
  assert.match(recusaDaContaNoApp({ ...base, administrador: true }) ?? '', /equipe do sistema/);
  assert.equal(recusaDaContaNoApp({ ...base, administrador: false }), null);
  assert.equal(recusaDaContaNoApp(base), null);
});

test('"manter conectado": a sessão guarda a escolha e renova no máximo uma vez por dia de uso', () => {
  const trintaDias = { ...login, expira_em: agora / 1000 + 30 * 86400 };
  const mantida = sessaoDoLogin(trintaDias, true);
  assert.equal(mantida.manterConectado, true);
  assert.equal(RENOVAR_QUANDO_FALTAR_MS, 29 * 86400 * 1000);
  assert.equal(precisaRenovar(mantida, agora), false);
  assert.equal(precisaRenovar(mantida, agora + 23 * 3600 * 1000), false);
  assert.equal(precisaRenovar(mantida, agora + 86400 * 1000 + 1000), true);
  // Renovada, volta a ter 30 dias: só renova de novo no dia seguinte.
  const amanha = agora + 86400 * 1000 + 1000;
  const renovada = sessaoRenovada(mantida, { token: 'novo.token.x', expira_em: amanha / 1000 + 30 * 86400 });
  assert.equal(precisaRenovar(renovada, amanha + 3600 * 1000), false);
  // Sem "manter conectado" (12 horas), nunca renova: no fim do turno pede a senha.
  assert.equal(precisaRenovar(sessaoDoLogin(login), agora + 12 * 3600 * 1000), false);
  assert.equal('manterConectado' in sessaoDoLogin(login), false);
});

test('a renovação troca só o token e a validade', () => {
  const mantida = sessaoDoLogin(login, true);
  const renovada = sessaoRenovada(mantida, { token: 'novo.token.x', expira_em: login.expira_em + 30 * 86400 });
  assert.deepEqual(renovada, { ...mantida, token: 'novo.token.x', expiraEm: login.expira_em + 30 * 86400 });
  assert.equal(sessaoValida(renovada, agora), true);
});

test('"Sair" encerra a sessão na API antes de limpar o tablet', async () => {
  const passos: string[] = [];
  await sairDaConta(
    async () => {
      passos.push('api');
    },
    async () => {
      passos.push('tablet');
    }
  );
  assert.deepEqual(passos, ['api', 'tablet']);
});

test('"Sair" sem rede (ou com a sessão já desconectada) limpa o tablet do mesmo jeito', async () => {
  let limpou = false;
  await sairDaConta(
    () => Promise.reject(new Error('Sem conexão com o servidor.')),
    async () => {
      limpou = true;
    }
  );
  assert.equal(limpou, true);
});