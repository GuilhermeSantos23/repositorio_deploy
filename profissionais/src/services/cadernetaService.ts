import { apiRequest, ApiError } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { Patient } from '../types/patient';
import type { VaccinationRecord } from '../types/vaccinationRecord';
import type { RecorteId, SensitiveCondition } from '../types/vaccine';
import { RECORTES } from '../data/vaccinesData';

type AnyObj = Record<string, unknown>;

function asArray(val: unknown): AnyObj[] {
  if (Array.isArray(val)) return val.filter((i): i is AnyObj => Boolean(i && typeof i === 'object'));
  if (val && typeof val === 'object') {
    const obj = val as AnyObj;
    const nested = obj.registros ?? obj.aplicacoes ?? obj.vacinas ?? obj.items ?? obj.caderneta;
    if (Array.isArray(nested)) {
      return nested.filter((i): i is AnyObj => Boolean(i && typeof i === 'object'));
    }
  }
  return [];
}

function str(obj: AnyObj, ...keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return '';
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const ALL_VACCINES = RECORTES.flatMap((r) => r.moments.flatMap((m) => m.vaccines));
const KNOWN_DOSE_IDS = new Set([
  'dose-1',
  'dose-2',
  'dose-3',
  'unica',
  'unica-excepcional',
  'reforco',
  'reforco-1',
  'reforco-2',
  'anual',
  'semestral',
]);

function resolveVaccineId(rawId: string, rawName: string): string {
  const idLower = rawId.trim().toLowerCase();
  const byId = ALL_VACCINES.find((v) => v.id === idLower);
  if (byId) return byId.id;

  const normName = normalizeText(rawName);
  if (normName) {
    const exact = ALL_VACCINES.find((v) => normalizeText(v.name) === normName);
    if (exact) return exact.id;
    const partial = ALL_VACCINES.find((v) => {
      const candidate = normalizeText(v.name);
      return candidate.includes(normName) || normName.includes(candidate);
    });
    if (partial) return partial.id;
  }

  return rawId || rawName;
}

function resolveDoseId(rawId: string, rawLabel: string): string {
  const idLower = rawId.trim().toLowerCase();
  if (KNOWN_DOSE_IDS.has(idLower)) return idLower;

  const label = normalizeText(rawLabel);
  if (/1[aoºª]?\s*reforco/.test(label)) return 'reforco-1';
  if (/2[aoºª]?\s*reforco/.test(label)) return 'reforco-2';
  if (label.includes('reforco')) return 'reforco';
  if (label.includes('semestral')) return 'semestral';
  if (label.includes('anual')) return 'anual';
  if (label.includes('excepcional')) return 'unica-excepcional';
  if (label.includes('unica')) return 'unica';
  if (/1[aoºª]?\s*dose|primeira/.test(label)) return 'dose-1';
  if (/2[aoºª]?\s*dose|segunda/.test(label)) return 'dose-2';
  if (/3[aoºª]?\s*dose|terceira/.test(label)) return 'dose-3';

  return rawId || rawLabel;
}

function normalizeRecorteId(raw: string): RecorteId | undefined {
  const lower = raw.trim().toLowerCase();
  const valid: RecorteId[] = ['crianca', 'adolescente', 'jovem', 'adulto', 'idoso', 'anual'];
  if (valid.includes(lower as RecorteId)) return lower as RecorteId;
  if (lower.includes('crian')) return 'crianca';
  if (lower.includes('adolesc')) return 'adolescente';
  if (lower.includes('jovem')) return 'jovem';
  if (lower.includes('adult')) return 'adulto';
  if (lower.includes('idos')) return 'idoso';
  if (lower.includes('anual')) return 'anual';
  return undefined;
}

function mapBookletRecords(payload: unknown, patientCpf: string): VaccinationRecord[] {
  return asArray(payload).map((item, idx) => {
    const rawStatus = str(item, 'status', 'situacao').toLowerCase();
    const status: VaccinationRecord['status'] =
      rawStatus === 'nao-realizada' || rawStatus === 'nao_realizada' || rawStatus === 'anulada'
        ? 'nao-realizada'
        : 'aplicada';

    const recorteId = normalizeRecorteId(str(item, 'recorte_id', 'recorteId', 'faixa_etaria')) ?? 'crianca';
    const condicao = str(item, 'condicao_sensivel', 'condicaoSensivel');

    const rawVacinaId = str(item, 'vacina_id', 'vacinaId');
    const vacinaNome = str(item, 'vacina_nome', 'vacinaNome', 'vacina', 'nome_vacina') || 'Vacina';
    const rawDoseId = str(item, 'dose_id', 'doseId');
    const doseLabel = str(item, 'dose_label', 'doseLabel', 'dose', 'numero_dose') || 'Dose';

    return {
      id: str(item, 'id', 'registro_id') || `reg-${idx}`,
      patientCpf,
      recorteId,
      momentoId: str(item, 'momento_id', 'momentoId') || 'momento',
      momentoLabel: str(item, 'momento_label', 'momentoLabel', 'momento') || 'Conforme calendário',
      vacinaId: resolveVaccineId(rawVacinaId, vacinaNome) || `vac-${idx}`,
      vacinaNome,
      doseId: resolveDoseId(rawDoseId, doseLabel) || `dose-${idx}`,
      doseLabel,
      status,
      data: str(item, 'data_aplicacao', 'data', 'aplicada_em').slice(0, 10) || undefined,
      lote: str(item, 'lote', 'lote_codigo', 'numero_lote') || undefined,
      unidade: str(item, 'unidade_nome', 'unidade', 'local') || undefined,
      profissional: str(item, 'profissional_nome', 'profissional', 'aplicador') || undefined,
      cofen: str(item, 'cofen', 'coren') || undefined,
      justificativa: str(item, 'justificativa', 'motivo') || undefined,
      condicaoSensivel: (condicao || undefined) as SensitiveCondition | undefined,
    };
  });
}

export async function getPatientBooklet(patient: Patient): Promise<VaccinationRecord[]> {
  if (!patient.id) return [];
  try {
    const raw = await apiRequest<unknown>(ENDPOINTS.citizens.completeBooklet(patient.id));
    return mapBookletRecords(raw, patient.cpfFormatted);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return [];
    throw err;
  }
}

export interface BookletCardsMetadata {
  faixaAtual?: RecorteId;
  gruposPermitidos?: RecorteId[];
}

export async function getBookletCardsMetadata(citizenId: number): Promise<BookletCardsMetadata> {
  try {
    const raw = await apiRequest<AnyObj>(ENDPOINTS.citizens.bookletCards(citizenId));
    const faixaRaw = str(raw, 'faixa_atual', 'faixaAtual');
    const faixaAtual = faixaRaw ? normalizeRecorteId(faixaRaw) : undefined;

    const gruposRaw = raw.grupos_permitidos ?? raw.grupos_disponiveis ?? raw.grupos ?? raw.cards;
    let gruposPermitidos: RecorteId[] | undefined;

    if (Array.isArray(gruposRaw)) {
      const mapped = gruposRaw
        .map((g) => {
          if (typeof g === 'string') return normalizeRecorteId(g);
          if (g && typeof g === 'object') {
            const gObj = g as AnyObj;
            if (gObj.disponivel === false || gObj.bloqueado === true) return undefined;
            return normalizeRecorteId(str(gObj, 'id', 'recorte_id', 'grupo', 'faixa'));
          }
          return undefined;
        })
        .filter((id): id is RecorteId => Boolean(id));

      if (mapped.length > 0) {
        gruposPermitidos = mapped;
      }
    }

    // Garante que "anual" não fique bloqueado caso o backend retorne apenas faixas etárias.
    if (gruposPermitidos && RECORTES.some((r) => r.id === 'anual') && !gruposPermitidos.includes('anual')) {
      gruposPermitidos = [...gruposPermitidos, 'anual'];
    }

    return { faixaAtual, gruposPermitidos };
  } catch {
    return {};
  }
}

export async function saveBooklet(
  citizenId: number,
  records: VaccinationRecord[],
): Promise<VaccinationRecord[]> {
  await apiRequest(ENDPOINTS.citizens.confirmBooklet(citizenId), {
    method: 'POST',
    body: {
      registros: records.map((r) => ({
        recorte_id: r.recorteId,
        momento_id: r.momentoId,
        momento_label: r.momentoLabel,
        vacina_id: r.vacinaId,
        vacina_nome: r.vacinaNome,
        dose_id: r.doseId,
        dose_label: r.doseLabel,
        status: r.status,
        data_aplicacao: r.data || undefined,
        lote: r.lote || undefined,
        unidade_nome: r.unidade || undefined,
        profissional_nome: r.profissional || undefined,
        cofen: r.cofen || undefined,
        justificativa: r.justificativa || undefined,
      })),
    },
  });
  return records;
}

export interface DoseEligibility {
  podeSerAplicadaAgora: boolean;
  motivo?: string;
}

export async function getCitizenDoseEligibility(
  citizenId: number,
): Promise<Map<string, DoseEligibility>> {
  const result = new Map<string, DoseEligibility>();
  try {
    const raw = await apiRequest<unknown>(ENDPOINTS.citizens.vaccinationStatus(citizenId));
    const lists: AnyObj[] = [];
    if (Array.isArray(raw)) {
      lists.push(...asArray(raw));
    } else if (raw && typeof raw === 'object') {
      const obj = raw as AnyObj;
      ['proximas', 'pendentes', 'atrasadas', 'doses', 'vacinas', 'elegibilidade'].forEach((key) => {
        if (Array.isArray(obj[key])) {
          lists.push(...asArray(obj[key]));
        }
      });
    }

    for (const item of lists) {
      if (typeof item.pode_ser_aplicada_agora !== 'boolean') continue;
      const vacinaKey = str(item, 'vacina_id', 'vacina_nome', 'vacina').toLowerCase();
      const vacinaNomeItem = str(item, 'vacina_nome', 'vacina');
      const resolvedVacinaId = resolveVaccineId(vacinaKey, vacinaNomeItem).toLowerCase();
      const doseKey = str(item, 'dose_id', 'dose_label', 'dose').toLowerCase();
      const doseLabelItem = str(item, 'dose_label', 'dose');
      const resolvedDoseId = resolveDoseId(doseKey, doseLabelItem).toLowerCase();
      const motivo = str(item, 'motivo_bloqueio', 'motivo', 'mensagem') || undefined;
      const entry: DoseEligibility = {
        podeSerAplicadaAgora: item.pode_ser_aplicada_agora,
        motivo,
      };
      if (vacinaKey && doseKey) {
        result.set(`${vacinaKey}::${doseKey}`, entry);
      }
      if (resolvedVacinaId && resolvedDoseId) {
        result.set(`${resolvedVacinaId}::${resolvedDoseId}`, entry);
      }
      if (vacinaKey) {
        result.set(vacinaKey, entry);
      }
    }
  } catch {
    // Se /situacao falhar, o fluxo continua com a validação local e a validação final do backend no POST.
  }
  return result;
}
