import { postJson } from './client';
import type { ApiResponse, LoginDados, Turma } from '../types';

/**
 * Login da coordenação - a mesma conta do site. "cliente: app" pede a
 * sessão de 12 horas (o tablet fica na entrada o turno inteiro); com
 * "manter conectado", 30 dias, renovados pelo app enquanto é usado.
 */
export function entrar(email: string, senha: string, manterConectado = false): Promise<ApiResponse<LoginDados>> {
  return postJson<LoginDados>(
    'user/selectCoord.php',
    { email: email.trim(), senha, cliente: 'app', ...(manterConectado ? { lembrar: true } : {}) },
    false
  );
}

/**
 * "Manter conectado": mais 30 dias para a mesma sessão, com um token novo.
 * A sessão desconectada pelo site (ou pela troca de senha) não renova.
 */
export function renovarSessao(): Promise<ApiResponse<{ token: string; expira_em: number }>> {
  return postJson<{ token: string; expira_em: number }>('conta/renovarSessao.php');
}

/**
 * "Esqueci minha senha": a API manda ao e-mail o link da página do site
 * onde a pessoa cria a senha nova (a resposta é a mesma com ou sem conta).
 */
export function pedirNovaSenha(email: string): Promise<ApiResponse<null>> {
  return postJson<null>('conta/esqueciSenha.php', { email: email.trim() }, false);
}

/**
 * Dados da conta com o resumo do plano da escola (dados.plano). Continua
 * aberto com a escola bloqueada: é por ele que o tablet confere se já pode
 * voltar a funcionar.
 */
export function buscarPerfil(): Promise<ApiResponse<unknown>> {
  return postJson('conta/perfil.php');
}

/** Encerra na API a sessão do token atual (some de "Dispositivos conectados"). */
export function encerrarSessao(): Promise<ApiResponse<unknown>> {
  return postJson('conta/sair.php');
}

/** Turmas da escola de quem está logado. */
export function listarTurmas(): Promise<ApiResponse<Turma[]>> {
  return postJson<Turma[]>('user/listarSalas.php');
}
