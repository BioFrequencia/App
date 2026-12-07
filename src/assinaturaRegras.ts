/**
 * Escola sem plano pago (cobrança da API ligada): todo endpoint da escola
 * responde 403 com dados.codigo "assinatura_necessaria" e o tablet mostra a
 * tela de "BioFrequência pausado" em vez de um erro solto. Funções puras,
 * sem React Native - testadas em test/assinatura.test.ts.
 */

export const CODIGO_ASSINATURA_NECESSARIA = 'assinatura_necessaria';

/** O que aparece para quem está no tablet (o detalhe da API vem abaixo). */
export const MENSAGEM_ESCOLA_PAUSADA =
  'O BioFrequência está pausado nesta escola: a assinatura está pendente. Avise a gestão da escola.';

export interface BloqueioDaEscola {
  /** Ex.: "teste_encerrado", "pagamento_em_atraso"; null se a API não disse. */
  motivo: string | null;
  /** O texto pronto da API (diferente para a gestão e para o resto da equipe). */
  detalhe: string | null;
  /** A conta é da gestão, que escolhe o plano e paga no site. */
  podeGerenciar: boolean;
}

function objeto(valor: unknown): Record<string, unknown> | null {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function textoOuNull(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor.trim() : null;
}

/**
 * O bloqueio da escola, se a resposta da API for o 403
 * "assinatura_necessaria"; null para qualquer outra resposta (inclusive os
 * outros 403, como a conta ainda não aprovada pela gestão no login).
 */
export function bloqueioDaResposta(corpo: unknown): BloqueioDaEscola | null {
  const envelope = objeto(corpo);
  const dados = objeto(envelope?.dados);
  if (!envelope || envelope.sucesso !== false || !dados || dados.codigo !== CODIGO_ASSINATURA_NECESSARIA) {
    return null;
  }
  return {
    motivo: textoOuNull(dados.motivo_acesso),
    detalhe: textoOuNull(envelope.mensagem),
    podeGerenciar: dados.pode_gerenciar === true,
  };
}

/**
 * O bloqueio pelo resumo do plano em conta/perfil.php (dados.plano), que
 * continua aberto para a escola bloqueada. null quando a escola está
 * liberada ou a API é antiga e não manda o plano.
 */
export function bloqueioDoPerfil(dadosDoPerfil: unknown): BloqueioDaEscola | null {
  const plano = objeto(objeto(dadosDoPerfil)?.plano);
  if (!plano || plano.acesso !== 'bloqueado') {
    return null;
  }
  return {
    motivo: textoOuNull(plano.motivo_acesso),
    detalhe: textoOuNull(plano.mensagem_acesso),
    podeGerenciar: plano.pode_gerenciar === true,
  };
}
