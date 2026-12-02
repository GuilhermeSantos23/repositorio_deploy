import { ApiError, apiRequest } from './apiClient';
import { ENDPOINTS } from './endpoints';
import {
  concluirAutenticacao,
  type RespostaLogin,
  type ResultadoAutenticacao,
} from './authService';

export type SolicitacaoCodigoResultado =
  | { status: 'enviado'; mensagem?: string }
  | { status: 'aguardar'; segundos: number }
  | { status: 'erro_conexao' }
  | { status: 'erro'; mensagem: string };

export type ValidacaoCodigoResultado =
  | { status: 'ok'; recuperacaoToken: string }
  | { status: 'invalido'; mensagem?: string }
  | { status: 'expirado' }
  | { status: 'tentativas_excedidas' }
  | { status: 'erro_conexao' }
  | { status: 'erro'; mensagem: string };

function apenasDigitos(value: string): string {
  return value.replace(/\D/g, '');
}

function extrairSegundosAguardar(payload: unknown): number {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.segundos === 'number' && obj.segundos > 0) return obj.segundos;
    if (typeof obj.retry_after === 'number' && obj.retry_after > 0) return obj.retry_after;
  }
  return 60;
}

export async function solicitarCodigoRecuperacao(
  cpf: string,
): Promise<SolicitacaoCodigoResultado> {
  try {
    const res = await apiRequest<{ mensagem?: string }>(
      ENDPOINTS.auth.requestPasswordRecovery,
      {
        method: 'POST',
        auth: false,
        body: { cpf: apenasDigitos(cpf) },
      },
    );
    return { status: 'enviado', mensagem: res?.mensagem };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) return { status: 'erro_conexao' };
      if (error.status === 429) {
        return { status: 'aguardar', segundos: extrairSegundosAguardar(error.payload) };
      }
      return { status: 'erro', mensagem: error.message };
    }
    return { status: 'erro_conexao' };
  }
}

export async function validarCodigoRecuperacao(
  cpf: string,
  codigo: string,
): Promise<ValidacaoCodigoResultado> {
  try {
    const res = await apiRequest<{ recuperacao_token?: string }>(
      ENDPOINTS.auth.validatePasswordRecovery,
      {
        method: 'POST',
        auth: false,
        body: { cpf: apenasDigitos(cpf), codigo: apenasDigitos(codigo) },
      },
    );
    if (!res?.recuperacao_token) {
      return {
        status: 'erro',
        mensagem: 'O servidor não retornou o token de recuperação.',
      };
    }
    return { status: 'ok', recuperacaoToken: res.recuperacao_token };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) return { status: 'erro_conexao' };
      const msg = error.message.toLowerCase();
      if (error.status === 429 || msg.includes('tentativas')) {
        return { status: 'tentativas_excedidas' };
      }
      if (msg.includes('expir')) {
        return { status: 'expirado' };
      }
      if (error.status === 400 || error.status === 401 || error.status === 422) {
        return { status: 'invalido', mensagem: error.message };
      }
      return { status: 'erro', mensagem: error.message };
    }
    return { status: 'erro_conexao' };
  }
}

export async function definirNovaSenhaRecuperacao(
  recuperacaoToken: string,
  senhaNova: string,
  confirmacao: string,
): Promise<{ success: boolean; message: string }> {
  const res = await apiRequest<{ mensagem?: string }>(
    ENDPOINTS.auth.setNewPasswordFromRecovery,
    {
      method: 'POST',
      auth: false,
      body: {
        recuperacao_token: recuperacaoToken,
        senha_nova: senhaNova,
        confirmacao,
      },
    },
  );
  return {
    success: true,
    message: res?.mensagem ?? 'Senha redefinida com sucesso.',
  };
}

export async function entrarSemTrocarSenhaRecuperacao(
  recuperacaoToken: string,
): Promise<ResultadoAutenticacao> {
  const response = await apiRequest<RespostaLogin>(
    ENDPOINTS.auth.enterWithoutChangingPassword,
    {
      method: 'POST',
      auth: false,
      body: { recuperacao_token: recuperacaoToken },
    },
  );
  return concluirAutenticacao(response);
}
