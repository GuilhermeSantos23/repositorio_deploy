import { ENDPOINTS } from './endpoints';
import { ApiError, apiRequest } from './apiClient';
import {
  clearSession,
  clearTwoFactorChallenge,
  getAccessToken,
  getTwoFactorChallenge,
  saveAccount,
  setAccessToken,
  setMustChangePassword,
  setTwoFactorChallenge,
} from './sessionStore';

export type PerfilVacMais = 'cidadao' | 'profissional' | 'admin_unidade' | 'admin_regional';
const PERFIL_ATUAL: PerfilVacMais = 'profissional';

export interface ContaAtual {
  perfil: PerfilVacMais;
  id: number;
  nome: string;
  email: string;
  cpf?: string | null;
  cpf_numero?: string | null;
  telefone?: string | null;
  coren_numero?: string | number | null;
  coren?: string | null;
  cofen?: string | null;
  registro_profissional?: string | null;
  unidade_id: number | null;
  unidade_codigo: string | null;
  unidade_nome: string | null;
  regiao_id: number | null;
  regiao_codigo: string | null;
  regiao_nome: string | null;
  deve_trocar_senha: boolean;
  dois_fatores_ativo: boolean;
}

export interface ResultadoAutenticacao {
  success: boolean;
  requiresTwoFactor: boolean;
  message: string;
  account?: ContaAtual;
  mustChangePassword?: boolean;
}

interface RespostaLogin {
  dois_fatores_necessario: boolean;
  access_token?: string | null;
  token_type?: string;
  desafio_token?: string | null;
  mensagem?: string | null;
  deve_trocar_senha?: boolean;
}

function apenasDigitos(value: string): string {
  return value.replace(/\D/g, '');
}

async function concluirAutenticacao(resposta: RespostaLogin): Promise<ResultadoAutenticacao> {
  if (resposta.dois_fatores_necessario) {
    if (!resposta.desafio_token) {
      throw new Error('O servidor não retornou o token da verificação em duas etapas.');
    }
    setTwoFactorChallenge(resposta.desafio_token);
    return {
      success: true,
      requiresTwoFactor: true,
      message: resposta.mensagem ?? 'Informe o código enviado para seu e-mail.',
    };
  }

  if (!resposta.access_token) {
    clearSession();
    throw new Error('O servidor não retornou o token de acesso.');
  }

  setAccessToken(resposta.access_token);
  clearTwoFactorChallenge();

  try {
    const account = await getCurrentAccount();
    if (account.perfil !== PERFIL_ATUAL) {
      clearSession();
      throw new Error('Esta conta não pertence a este perfil do Vac+.');
    }
    const mustChange = Boolean(resposta.deve_trocar_senha || account.deve_trocar_senha);
    setMustChangePassword(mustChange);
    return {
      success: true,
      requiresTwoFactor: false,
      message: 'Login realizado com sucesso.',
      account,
      mustChangePassword: mustChange,
    };
  } catch (error) {
    clearSession();
    throw error;
  }
}

export async function login(cpf: string, senha: string, codigoAcesso?: string): Promise<ResultadoAutenticacao> {
  const payload: Record<string, string> = {
    perfil: PERFIL_ATUAL,
    cpf: apenasDigitos(cpf),
    senha,
  };

  payload.codigo_unidade = apenasDigitos(codigoAcesso ?? '');

  const response = await apiRequest<RespostaLogin>(ENDPOINTS.auth.login, {
    method: 'POST',
    auth: false,
    body: payload,
  });
  return concluirAutenticacao(response);
}

export async function verificarDoisFatores(codigo: string): Promise<ResultadoAutenticacao> {
  const desafioToken = getTwoFactorChallenge();
  if (!desafioToken) throw new Error('A verificação expirou. Faça login novamente.');

  const response = await apiRequest<RespostaLogin>(ENDPOINTS.auth.verifyTwoFactor, {
    method: 'POST',
    auth: false,
    body: { desafio_token: desafioToken, codigo: apenasDigitos(codigo) },
  });
  return concluirAutenticacao(response);
}

export async function reenviarDoisFatores(): Promise<string> {
  const desafioToken = getTwoFactorChallenge();
  if (!desafioToken) throw new Error('A verificação expirou. Faça login novamente.');

  const response = await apiRequest<{ mensagem: string }>(ENDPOINTS.auth.resendTwoFactor, {
    method: 'POST',
    auth: false,
    body: { desafio_token: desafioToken },
  });
  return response.mensagem;
}

type AnyObj = Record<string, unknown>;

function pickString(sources: (AnyObj | undefined)[], ...keys: string[]): string | undefined {
  for (const src of sources) {
    if (!src) continue;
    for (const k of keys) {
      const val = src[k];
      if (typeof val === 'string' && val.trim()) return val.trim();
      if (typeof val === 'number' && Number.isFinite(val)) return String(val);
    }
  }
  return undefined;
}

function asObj(val: unknown): AnyObj | undefined {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as AnyObj) : undefined;
}

function normalizeAccount(raw: ContaAtual & AnyObj): ContaAtual {
  const sources = [
    raw,
    asObj(raw.profissional),
    asObj(raw.dados_profissionais),
    asObj(raw.dados),
    asObj(raw.conta),
    asObj(raw.usuario),
    asObj(raw.perfil_dados),
  ];

  const cpf = pickString(sources, 'cpf', 'cpf_numero', 'documento', 'cpf_profissional');
  const telefone = pickString(sources, 'telefone', 'celular', 'phone', 'telefone_contato');
  const corenNumero = pickString(
    sources,
    'coren_numero',
    'coren',
    'numero_coren',
    'registro_profissional',
    'cofen',
  );
  const unidadeNome = pickString(sources, 'unidade_nome', 'unidade') ?? raw.unidade_nome;

  return {
    ...raw,
    cpf: cpf ?? raw.cpf ?? null,
    telefone: telefone ?? raw.telefone ?? null,
    coren_numero: corenNumero ?? raw.coren_numero ?? null,
    unidade_nome: unidadeNome,
  };
}

export async function obterContaAtual(): Promise<ContaAtual> {
  const raw = await apiRequest<ContaAtual & AnyObj>(ENDPOINTS.account.me);
  const account = normalizeAccount(raw);
  saveAccount(account);
  return account;
}

export const getCurrentAccount = obterContaAtual;

export async function sair(): Promise<void> {
  try {
    if (getAccessToken()) {
      await apiRequest<{ mensagem: string }>(ENDPOINTS.auth.logout, { method: 'POST' });
    }
  } catch {
    // Se o token expirou ou o servidor está indisponível, ainda assim encerra localmente.
  } finally {
    clearSession();
  }
}

export async function alterarSenha(
  senhaAtual: string,
  senhaNova: string,
  confirmacao: string,
): Promise<ResultadoAutenticacao> {
  await apiRequest<{ mensagem: string }>(ENDPOINTS.account.changePassword, {
    method: 'POST',
    body: { senha_atual: senhaAtual, senha_nova: senhaNova, confirmacao },
  });

  const account = await obterContaAtual();
  const mustChange = Boolean(account.deve_trocar_senha);
  setMustChangePassword(mustChange);
  return {
    success: !mustChange,
    requiresTwoFactor: false,
    message: mustChange ? 'A conta ainda exige a troca da senha.' : 'Senha alterada com sucesso.',
    account,
    mustChangePassword: mustChange,
  };
}

export function cancelarDesafioDoisFatores(): void {
  clearTwoFactorChallenge();
}

export interface DispositivoConectadoApi {
  id?: number | string;
  nome?: string | null;
  dispositivo?: string | null;
  tipo?: string | null;
  tipo_dispositivo?: string | null;
  navegador?: string | null;
  browser?: string | null;
  sistema_operacional?: string | null;
  os?: string | null;
  ip?: string | null;
  localizacao?: string | null;
  cidade?: string | null;
  criado_em?: string | null;
  primeiro_registro?: string | null;
  ultimo_acesso?: string | null;
  atual?: boolean;
  dispositivo_atual?: boolean;
  revogado?: boolean;
  revogado_em?: string | null;
  ativo?: boolean;
  status?: string | null;
}

export function possuiSessao(): boolean {
  return Boolean(getAccessToken());
}

export async function configurarDoisFatores(
  ativo: boolean,
): Promise<{ dois_fatores_ativo: boolean; mensagem?: string }> {
  return apiRequest<{ dois_fatores_ativo: boolean; mensagem?: string }>(ENDPOINTS.account.configureTwoFactor, {
    method: 'PUT',
    body: { ativo },
  });
}

export type SolicitacaoRecuperacaoResultado =
  | { status: 'enviado'; mensagem: string; emailMascarado?: string }
  | { status: 'aguardar'; segundos: number }
  | { status: 'erro_conexao' }
  | { status: 'erro'; mensagem: string };

export type ValidacaoRecuperacaoResultado =
  | { status: 'ok'; auth: ResultadoAutenticacao }
  | { status: 'invalido'; mensagem?: string }
  | { status: 'expirado' }
  | { status: 'tentativas_excedidas' }
  | { status: 'erro_conexao' }
  | { status: 'erro'; mensagem: string };

function extrairSegundosAguardar(payload: unknown): number {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (typeof obj.segundos === 'number' && obj.segundos > 0) return obj.segundos;
    if (typeof obj.retry_after === 'number' && obj.retry_after > 0) return obj.retry_after;
  }
  return 60;
}

export async function solicitarRecuperacaoSenha(
  cpf: string,
  codigoUnidade: string,
): Promise<SolicitacaoRecuperacaoResultado> {
  try {
    const response = await apiRequest<{
      mensagem?: string;
      email_mascarado?: string;
      email?: string;
      destino?: string;
    }>(ENDPOINTS.auth.requestPasswordRecovery, {
      method: 'POST',
      auth: false,
      body: {
        cpf: apenasDigitos(cpf),
        codigo_unidade: apenasDigitos(codigoUnidade),
      },
    });

    const emailMascarado = response?.email_mascarado ?? response?.email ?? response?.destino;
    return {
      status: 'enviado',
      mensagem:
        response?.mensagem ??
        'Se houver uma conta com estes dados, enviamos um código de 6 números para o e-mail cadastrado.',
      emailMascarado: emailMascarado?.trim() || undefined,
    };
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

export async function validarCodigoRecuperacaoSenha(
  cpf: string,
  codigoUnidade: string,
  codigo: string,
): Promise<ValidacaoRecuperacaoResultado> {
  try {
    const response = await apiRequest<RespostaLogin & { mensagem?: string }>(
      ENDPOINTS.auth.validatePasswordRecovery,
      {
        method: 'POST',
        auth: false,
        body: {
          cpf: apenasDigitos(cpf),
          codigo_unidade: apenasDigitos(codigoUnidade),
          codigo: apenasDigitos(codigo),
        },
      },
    );

    if (!response?.access_token && !response?.dois_fatores_necessario) {
      return {
        status: 'erro',
        mensagem:
          response?.mensagem ??
          'O servidor validou a solicitação, mas não retornou os dados de autenticação.',
      };
    }

    const auth = await concluirAutenticacao(response);
    return { status: 'ok', auth };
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
    if (error instanceof Error) {
      return { status: 'erro', mensagem: error.message };
    }
    return { status: 'erro_conexao' };
  }
}

export async function listarDispositivosConectados(): Promise<DispositivoConectadoApi[]> {
  const result = await apiRequest<
    DispositivoConectadoApi[] | { dispositivos?: DispositivoConectadoApi[]; items?: DispositivoConectadoApi[] }
  >(ENDPOINTS.account.devices);
  if (Array.isArray(result)) return result;
  return result.dispositivos ?? result.items ?? [];
}
