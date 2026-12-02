import { apiRequest } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { Patient } from '../types/patient';
import { brazilianDateToIso } from '../utils/formatDate';

export type CitizenRegistration = Pick<
  Patient,
  'email' | 'gender' | 'susCard' | 'motherName' | 'fatherName' | 'sensitiveCondition'
>;

type AnyObj = Record<string, unknown>;

function extractCitizenId(res: unknown): number | undefined {
  if (!res || typeof res !== 'object') return undefined;
  const obj = res as AnyObj;
  const raw =
    obj.cidadao_id ??
    obj.id ??
    (obj.cidadao && typeof obj.cidadao === 'object'
      ? (obj.cidadao as AnyObj).id
      : undefined);
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

/**
 * Cadastra (via /cidadaos/cadastro-simplificado ou /cidadaos) ou atualiza
 * (via PATCH /cidadaos/{cidadao_id}) os dados do cidadão e sua condição sensível.
 */
export async function saveCitizenRegistration(
  patient: Patient,
  registration: CitizenRegistration,
): Promise<number> {
  const basePayload: Record<string, unknown> = {
    cpf: patient.cpfDigits,
    nome: patient.name,
    data_nascimento: brazilianDateToIso(patient.birthDate),
    email: registration.email || undefined,
    genero: registration.gender || undefined,
    cartao_sus: registration.susCard ? registration.susCard.replace(/\D/g, '') : undefined,
    nome_mae: registration.motherName || undefined,
    nome_pai: registration.fatherName || undefined,
  };

  let citizenId = patient.id;

  if (citizenId) {
    await apiRequest(ENDPOINTS.citizens.update(citizenId), {
      method: 'PATCH',
      body: basePayload,
    });
  } else if (patient.tokenValidacao) {
    const created = await apiRequest<unknown>(ENDPOINTS.citizens.createSimplified, {
      method: 'POST',
      body: { ...basePayload, token_validacao: patient.tokenValidacao },
    });
    citizenId = extractCitizenId(created);
  } else {
    const created = await apiRequest<unknown>(ENDPOINTS.citizens.createWithBooklet, {
      method: 'POST',
      body: basePayload,
    });
    citizenId = extractCitizenId(created);
  }

  if (!citizenId) {
    throw new Error('O servidor não retornou o identificador do cidadão.');
  }

  if (registration.sensitiveCondition) {
    await apiRequest(ENDPOINTS.citizenConditions.create(citizenId), {
      method: 'POST',
      body: {
        nome: registration.sensitiveCondition,
        descricao: registration.sensitiveCondition,
      },
    });
  }

  return citizenId;
}
