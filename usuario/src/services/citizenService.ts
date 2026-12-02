import { ApiError, apiRequest } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { AuthResult, RegisterData } from '../types/user';

const VERSAO_TERMOS_ATUAL = '1.0';

function apenasDigitos(value: string): string {
  return value.replace(/\D/g, '');
}

export interface DadosCidadaoApi {
  id?: number;
  nome: string;
  cpf: string;
  email: string;
  telefone?: string | null;
  cartao_sus?: string | null;
  data_nascimento?: string | null;
  nome_mae?: string | null;
  nome_pai?: string | null;
  cep?: string | null;
  regiao?: string | null;
  regiao_nome?: string | null;
  cidade?: string | null;
  municipio?: string | null;
  avatar?: string | null;
  avatar_id?: string | null;
  grupo_prioritario?: string | null;
  condicao_sensivel?: string | null;
}

export interface ContaCidadaoApi {
  vinculo_confirmado?: boolean;
  vinculo_pendente?: boolean;
  avatar?: string | null;
  avatar_id?: string | null;
  dois_fatores_ativo?: boolean;
  regiao?: string | null;
  regiao_nome?: string | null;
}

export async function cadastrarCidadaoApi(dados: RegisterData): Promise<AuthResult> {
  if (!dados.acceptedTerms) {
    return {
      success: false,
      message: 'É necessário aceitar os Termos de Uso para se cadastrar.',
    };
  }

  try {
    const payload: Record<string, unknown> = {
      cpf: apenasDigitos(dados.cpf),
      nome: `${dados.firstName} ${dados.lastName}`.trim(),
      data_nascimento: dados.birthDate,
      cep: apenasDigitos(dados.cep),
      email: dados.email.trim(),
      senha: dados.password,
      aceite_termos: dados.acceptedTerms,
      aceite_termos_versao: VERSAO_TERMOS_ATUAL,
    };

    const tel = dados.phone ? apenasDigitos(dados.phone) : '';
    if (tel) payload.telefone = tel;

    const sus = dados.susCard ? apenasDigitos(dados.susCard) : '';
    if (sus) payload.cartao_sus = sus;

    const res = await apiRequest<{ mensagem?: string }>(ENDPOINTS.citizen.register, {
      method: 'POST',
      auth: false,
      body: payload,
    });

    return {
      success: true,
      message: res?.mensagem ?? 'Cadastro efetuado com sucesso.',
    };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) {
        return { success: false, message: error.message, code: 'erro_conexao' };
      }
      const lower = error.message.toLowerCase();
      if (error.status === 409 || (lower.includes('cpf') && (lower.includes('já') || lower.includes('cadastrad') || lower.includes('exist')))) {
        return { success: false, message: error.message, code: 'cpf_duplicado' };
      }
      return { success: false, message: error.message };
    }
    return {
      success: false,
      message: 'Não foi possível concluir o cadastro. Tente novamente.',
    };
  }
}

export async function obterContaCidadao(): Promise<ContaCidadaoApi> {
  return apiRequest<ContaCidadaoApi>(ENDPOINTS.citizen.account);
}

export async function atualizarDadosCidadao(payload: {
  nome?: string;
  telefone?: string | null;
  cartao_sus?: string | null;
  regiao?: string | null;
}): Promise<DadosCidadaoApi> {
  return apiRequest<DadosCidadaoApi>(ENDPOINTS.citizen.updateMe, {
    method: 'PATCH',
    body: payload,
  });
}

export async function atualizarAvatarCidadao(avatarId: string | null): Promise<void> {
  await apiRequest(ENDPOINTS.citizen.avatar, {
    method: 'PUT',
    body: { avatar: avatarId, avatar_id: avatarId },
  });
}

export async function solicitarTrocaEmailCidadao(
  novoEmail: string,
  senhaAtual: string,
): Promise<{ mensagem?: string }> {
  return apiRequest<{ mensagem?: string }>(ENDPOINTS.citizen.requestEmailChange, {
    method: 'POST',
    body: { novo_email: novoEmail.trim(), email: novoEmail.trim(), senha_atual: senhaAtual },
  });
}

export async function confirmarTrocaEmailCidadao(codigo: string): Promise<{ mensagem?: string }> {
  return apiRequest<{ mensagem?: string }>(ENDPOINTS.citizen.confirmEmailChange, {
    method: 'POST',
    body: { codigo: apenasDigitos(codigo) },
  });
}

export async function registrarLocalizacaoSessao(
  latitude: number,
  longitude: number,
): Promise<void> {
  await apiRequest(ENDPOINTS.citizen.sessionLocation, {
    method: 'POST',
    body: { latitude, longitude, consentimento: true },
  });
}

export async function obterCadernetaCompleta(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.citizen.completeBooklet);
}

export async function obterSituacaoCaderneta(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.citizen.bookletStatus);
}

export async function obterCondicoesCidadao(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.citizen.conditions);
}

export async function obterUnidadesProximas(params: {
  latitude: number;
  longitude: number;
  raioKm?: number;
  limite?: number;
}): Promise<unknown> {
  const query = new URLSearchParams({
    latitude: String(params.latitude),
    longitude: String(params.longitude),
  });
  if (params.raioKm !== undefined) query.set('raio_km', String(params.raioKm));
  if (params.limite !== undefined) query.set('limite', String(params.limite));
  return apiRequest<unknown>(`${ENDPOINTS.catalogs.nearbyUnits}?${query.toString()}`);
}

export async function obterCalendarioVacinal(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.calendar);
}

export async function obterInformativos(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.healthInformation);
}

export async function obterCampanhasAtivas(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.campaigns.active);
}

export async function obterAlertasSurtos(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.outbreaks.alerts);
}

export async function obterNotificacoes(naoLidas?: boolean): Promise<unknown> {
  const qs = naoLidas !== undefined ? `?nao_lidas=${String(naoLidas)}` : '';
  return apiRequest<unknown>(`${ENDPOINTS.notifications.list}${qs}`);
}

export async function obterContagemNotificacoes(): Promise<number> {
  const res = await apiRequest<number | { count?: number; total?: number; nao_lidas?: number }>(
    ENDPOINTS.notifications.count,
  );
  if (typeof res === 'number') return res;
  return res?.nao_lidas ?? res?.count ?? res?.total ?? 0;
}

export async function marcarTodasNotificacoesLidas(): Promise<void> {
  await apiRequest(ENDPOINTS.notifications.markAllRead, { method: 'POST' });
}

export async function marcarNotificacaoLida(notificationId: number): Promise<void> {
  await apiRequest(ENDPOINTS.notifications.markRead(notificationId), { method: 'POST' });
}

export async function confirmarVinculoCidadao(payload: {
  cpf: string;
  nome_mae_ou_pai: string;
}): Promise<{ mensagem?: string }> {
  return apiRequest<{ mensagem?: string }>(ENDPOINTS.citizen.confirmLink, {
    method: 'POST',
    body: {
      cpf: apenasDigitos(payload.cpf),
      nome_mae_ou_pai: payload.nome_mae_ou_pai.trim(),
      nome_responsavel: payload.nome_mae_ou_pai.trim(),
    },
  });
}

export async function listarProfissoesEspeciais(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.specialProfessions);
}

export async function atualizarProfissoesCidadao(profissaoIds: number[]): Promise<void> {
  await apiRequest(ENDPOINTS.citizen.professions, {
    method: 'PUT',
    body: { profissoes_ids: profissaoIds, profissoes: profissaoIds },
  });
}

export async function registrarDoseHistorico(payload: {
  vacina_nome: string;
  dose: string;
  data_aplicacao: string;
  lote?: string;
  unidade?: string;
}): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.citizen.addHistory, {
    method: 'POST',
    body: payload,
  });
}

export async function corrigirRegistroCaderneta(
  registroId: number,
  payload: {
    dose?: string;
    data_aplicacao?: string;
    lote?: string;
    unidade?: string;
  },
): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.citizen.updateRecord(registroId), {
    method: 'PATCH',
    body: payload,
  });
}

export async function anularRegistroCaderneta(
  registroId: number,
  motivo?: string,
): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.citizen.cancelRecord(registroId), {
    method: 'POST',
    body: motivo ? { motivo } : {},
  });
}

export async function obterVacinasCatalogo(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.vaccines);
}

export async function obterDoencasVacina(vacinaId: number): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.vaccineDiseases(vacinaId));
}

export async function obterDoencasCatalogo(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.diseases);
}

export async function obterCondicoesCatalogo(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.conditions);
}

export async function obterRestricoesCondicoes(): Promise<unknown> {
  return apiRequest<unknown>(ENDPOINTS.catalogs.vaccineRestrictions);
}
