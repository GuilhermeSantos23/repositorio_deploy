import { apiRequest, ApiError } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { Patient } from '../types/patient';
import type { SensitiveCondition } from '../types/vaccine';
import { calculateAge } from '../utils/ageRules';
import { formatAnyDate } from '../utils/formatDate';
import { maskCPF } from '../utils/masks';

export type CitizenSearchResult =
  | { status: 'found'; patient: Patient }
  | { status: 'not-found' }
  | { status: 'birth-date-mismatch' };

type AnyObj = Record<string, unknown>;

function asObj(val: unknown): AnyObj | undefined {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as AnyObj) : undefined;
}

function strFrom(sources: (AnyObj | undefined)[], ...keys: string[]): string {
  for (const obj of sources) {
    if (!obj) continue;
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
    }
  }
  return '';
}

function boolFrom(sources: (AnyObj | undefined)[], ...keys: string[]): boolean | undefined {
  for (const obj of sources) {
    if (!obj) continue;
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'boolean') return v;
    }
  }
  return undefined;
}

function numOrUndefined(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function hasBookletPayload(raw: unknown): boolean {
  if (Array.isArray(raw)) return raw.length > 0;
  const obj = asObj(raw);
  if (!obj) return false;
  if (typeof obj.possui_caderneta === 'boolean') return obj.possui_caderneta;
  if (typeof obj.has_caderneta === 'boolean') return obj.has_caderneta;
  if (typeof obj.caderneta_cadastrada === 'boolean') return obj.caderneta_cadastrada;
  if (obj.caderneta_id !== undefined && obj.caderneta_id !== null && String(obj.caderneta_id).trim() !== '') {
    return true;
  }
  if (asObj(obj.caderneta)) return true;
  const list = obj.registros ?? obj.aplicacoes ?? obj.vacinas ?? obj.items;
  return Array.isArray(list) && list.length > 0;
}

function mapCitizenResponse(payload: AnyObj, cpfDigits: string, fallbackBirthDate: string): Patient {
  const citizen = asObj(payload.cidadao) ?? asObj(payload.paciente);
  const validated = asObj(payload.dados_validados) ?? asObj(payload.dados);
  const sources = [citizen, validated, payload];

  const rawBirth = strFrom(sources, 'data_nascimento', 'dataNascimento', 'birthDate') || fallbackBirthDate;
  const formattedBirth = formatAnyDate(rawBirth) || fallbackBirthDate;

  const rawAge = citizen?.idade ?? validated?.idade ?? payload.idade;
  const age =
    typeof rawAge === 'number' && Number.isFinite(rawAge)
      ? rawAge
      : calculateAge(rawBirth);

  const situacaoRaw = strFrom([payload, citizen, validated], 'situacao', 'status');
  const situacaoLower = situacaoRaw.toLowerCase();

  const explicitBooklet = boolFrom(
    [payload, citizen, validated],
    'possui_caderneta',
    'has_caderneta',
    'caderneta_cadastrada',
    'tem_caderneta',
    'caderneta_ativa',
  );
  const hasBookletId = Boolean(
    strFrom([payload, citizen, validated], 'caderneta_id') ||
      asObj(payload.caderneta) ||
      asObj(citizen?.caderneta),
  );
  const hasCaderneta =
    explicitBooklet ??
    (hasBookletId ||
      (situacaoLower.includes('caderneta') &&
        !situacaoLower.includes('sem_caderneta') &&
        !situacaoLower.includes('nao_possui')));

  const explicitAccount = boolFrom(
    [payload, citizen, validated],
    'possui_conta',
    'tem_conta',
    'has_account',
    'conta_ativa',
    'possui_usuario',
  );
  const hasAccount =
    explicitAccount ??
    (situacaoLower.includes('com_conta') || situacaoLower.includes('conta_existente')
      ? true
      : situacaoLower.includes('sem_conta')
        ? false
        : undefined);

  const rawCondition = strFrom(sources, 'condicao_sensivel', 'condicaoSensivel');

  const id = numOrUndefined(
    citizen?.id ??
      citizen?.cidadao_id ??
      payload.cidadao_id ??
      payload.id ??
      validated?.cidadao_id ??
      validated?.id,
  );

  return {
    id,
    tokenValidacao: strFrom([payload, citizen, validated], 'token_validacao') || undefined,
    cpfDigits,
    cpfFormatted: maskCPF(cpfDigits),
    name:
      strFrom(
        sources,
        'nome',
        'nome_completo',
        'nomeCompleto',
        'nome_cidadao',
        'name',
      ) || 'Não informado',
    birthDate: formattedBirth,
    age,
    hasCaderneta,
    hasAccount,
    situacao: situacaoRaw || undefined,
    sensitiveCondition: (rawCondition || undefined) as SensitiveCondition | undefined,
    susCard: strFrom(sources, 'cartao_sus', 'cns', 'sus_card') || undefined,
    motherName: strFrom(sources, 'nome_mae', 'mother_name') || undefined,
    fatherName: strFrom(sources, 'nome_pai', 'father_name') || undefined,
    email: strFrom(sources, 'email') || undefined,
    gender: strFrom(sources, 'genero', 'sexo', 'gender') || undefined,
  };
}

/**
 * Identificação do cidadão por CPF e data de nascimento (AAAA-MM-DD)
 * via POST /cidadaos/pesquisa.
 */
export async function searchCitizen(cpf: string, birthDate: string): Promise<CitizenSearchResult> {
  const digits = cpf.replace(/\D/g, '');
  try {
    const raw = await apiRequest<AnyObj>(ENDPOINTS.citizens.validateSearch, {
      method: 'POST',
      body: { cpf: digits, data_nascimento: birthDate },
    });

    const situacao = strFrom([raw], 'situacao', 'status').toLowerCase();
    if (situacao.includes('nao_encontrado') || situacao === 'not_found') {
      return { status: 'not-found' };
    }
    if (situacao.includes('divergen') || situacao.includes('mismatch')) {
      return { status: 'birth-date-mismatch' };
    }

    const patient = mapCitizenResponse(raw, digits, birthDate);

    // Se o cidadão já possui ID no backend mas a resposta de /pesquisa não trouxe
    // explicitamente a flag de caderneta, confirma na rota real da caderneta.
    if (patient.id && !patient.hasCaderneta) {
      try {
        const bookletRaw = await apiRequest<unknown>(ENDPOINTS.citizens.completeBooklet(patient.id));
        if (hasBookletPayload(bookletRaw)) {
          patient.hasCaderneta = true;
        }
      } catch {
        // 404 ou indisponibilidade mantém hasCaderneta conforme retornado pela pesquisa.
      }
    }

    return { status: 'found', patient };
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) return { status: 'not-found' };
      const msg = err.message.toLowerCase();
      if (msg.includes('nascimento') || msg.includes('divergen')) {
        return { status: 'birth-date-mismatch' };
      }
      if (msg.includes('não encontrado') || msg.includes('nao encontrado')) {
        return { status: 'not-found' };
      }
    }
    throw err;
  }
}
