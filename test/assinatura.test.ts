import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  bloqueioDaResposta,
  bloqueioDoPerfil,
  CODIGO_ASSINATURA_NECESSARIA,
  MENSAGEM_ESCOLA_PAUSADA,
} from '../src/assinaturaRegras.ts';

const mensagemDaApi =
  'O acesso da escola ao BioFrequência está bloqueado porque o período de teste terminou. Peça à gestão da escola para regularizar o plano. Nenhum dado foi apagado.';

const respostaBloqueada = {
  sucesso: false,
  mensagem: mensagemDaApi,
  dados: { codigo: 'assinatura_necessaria', acesso: 'bloqueado', motivo_acesso: 'teste_encerrado', pode_gerenciar: false },
};

test('o 403 "assinatura_necessaria" vira o bloqueio da escola, com o texto pronto da API', () => {
  assert.deepEqual(bloqueioDaResposta(respostaBloqueada), {
    motivo: 'teste_encerrado',
    detalhe: mensagemDaApi,
    podeGerenciar: false,
  });
  assert.equal(CODIGO_ASSINATURA_NECESSARIA, 'assinatura_necessaria');
});

test('a gestão vem marcada (é quem paga no site)', () => {
  const gestao = { ...respostaBloqueada, dados: { ...respostaBloqueada.dados, motivo_acesso: 'pagamento_em_atraso', pode_gerenciar: true } };
  assert.deepEqual(bloqueioDaResposta(gestao), { motivo: 'pagamento_em_atraso', detalhe: mensagemDaApi, podeGerenciar: true });
});

test('vale para qualquer chamada: alunos, identificação, presença e o celular do aluno', () => {
  const doCelular = {
    sucesso: false,
    mensagem: 'O BioFrequência da sua escola está bloqueado no momento. Avise a coordenação da escola.',
    dados: { codigo: 'assinatura_necessaria', acesso: 'bloqueado', motivo_acesso: 'sem_assinatura', pode_gerenciar: false },
  };
  assert.equal(bloqueioDaResposta(doCelular)?.motivo, 'sem_assinatura');
});

test('sem motivo nem mensagem, o bloqueio continua valendo (a tela usa o texto fixo)', () => {
  assert.deepEqual(bloqueioDaResposta({ sucesso: false, mensagem: '  ', dados: { codigo: 'assinatura_necessaria' } }), {
    motivo: null,
    detalhe: null,
    podeGerenciar: false,
  });
  assert.match(MENSAGEM_ESCOLA_PAUSADA, /pausado nesta escola/);
  assert.match(MENSAGEM_ESCOLA_PAUSADA, /Avise a gestão da escola\.$/);
});

test('outras respostas não são bloqueio da escola', () => {
  // Conta ainda não aprovada pela gestão (o outro 403 do login).
  assert.equal(bloqueioDaResposta({ sucesso: false, mensagem: 'Aguardando aprovação.', dados: { situacao: 'pendente' } }), null);
  // O recurso só do Pro não pausa o tablet.
  assert.equal(bloqueioDaResposta({ sucesso: false, mensagem: 'Só no Pro.', dados: { codigo: 'recurso_do_plano_pro' } }), null);
  assert.equal(bloqueioDaResposta({ sucesso: false, mensagem: 'Erro.', dados: null }), null);
  // Sucesso nunca é bloqueio, mesmo com um campo "codigo" nos dados.
  assert.equal(bloqueioDaResposta({ sucesso: true, mensagem: 'Ok.', dados: { codigo: 'assinatura_necessaria' } }), null);
  assert.equal(bloqueioDaResposta(null), null);
  assert.equal(bloqueioDaResposta('texto'), null);
  assert.equal(bloqueioDaResposta([]), null);
});

test('o perfil diz se a escola continua bloqueada ("Tentar de novo")', () => {
  const perfil = {
    nome_coordenacao: 'Ana',
    plano: {
      cobranca_ativa: true,
      acesso: 'bloqueado',
      motivo_acesso: 'pagamento_em_atraso',
      mensagem_acesso: mensagemDaApi,
      pode_gerenciar: true,
    },
  };
  assert.deepEqual(bloqueioDoPerfil(perfil), { motivo: 'pagamento_em_atraso', detalhe: mensagemDaApi, podeGerenciar: true });
});

test('perfil liberado, com a cobrança desligada ou de API antiga não bloqueia', () => {
  assert.equal(bloqueioDoPerfil({ plano: { acesso: 'liberado', motivo_acesso: 'em_dia', mensagem_acesso: null } }), null);
  assert.equal(bloqueioDoPerfil({ plano: { cobranca_ativa: false, acesso: 'liberado', motivo_acesso: 'cobranca_desligada' } }), null);
  assert.equal(bloqueioDoPerfil({ nome_coordenacao: 'Ana' }), null);
  assert.equal(bloqueioDoPerfil(null), null);
});
