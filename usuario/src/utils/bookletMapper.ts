import type { VaccinationRecord } from '../types/caderneta';
import type { VacinaPrevista } from '../types/vaccine';

type AnyObj = Record<string, unknown>;

function asArray(val: unknown): AnyObj[] {
  return Array.isArray(val) ? (val.filter((i) => i && typeof i === 'object') as AnyObj[]) : [];
}

function str(obj: AnyObj, ...keys: string[]): string {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
}

export function mapBookletRecords(payload: unknown): VaccinationRecord[] {
  let list: AnyObj[] = [];
  if (Array.isArray(payload)) {
    list = asArray(payload);
  } else if (payload && typeof payload === 'object') {
    const obj = payload as AnyObj;
    list = asArray(obj.registros ?? obj.aplicacoes ?? obj.vacinas ?? obj.items ?? obj.caderneta);
  }

  return list.map((item, idx) => {
    const rawStatus = str(item, 'status', 'situacao').toLowerCase();
    const status: VaccinationRecord['status'] =
      rawStatus === 'nao-realizada' || rawStatus === 'nao_realizada' || rawStatus === 'anulada'
        ? 'nao-realizada'
        : 'aplicada';

    return {
      id: str(item, 'id', 'registro_id') || `reg-${idx}`,
      vacinaNome: str(item, 'vacina_nome', 'vacinaNome', 'vacina', 'nome_vacina', 'nome') || 'Vacina',
      doseLabel: str(item, 'dose_label', 'doseLabel', 'dose', 'numero_dose') || 'Dose',
      momentoLabel: str(item, 'momento_label', 'momentoLabel', 'momento', 'faixa_etaria') || 'Conforme calendário',
      status,
      data: str(item, 'data_aplicacao', 'data', 'aplicada_em').slice(0, 10) || undefined,
      lote: str(item, 'lote', 'numero_lote') || undefined,
      unidade: str(item, 'unidade_nome', 'unidade', 'local') || undefined,
      profissional: str(item, 'profissional_nome', 'profissional', 'aplicador') || undefined,
      cofen: str(item, 'cofen', 'coren') || undefined,
      condicaoSensivel: str(item, 'condicao_sensivel', 'condicaoSensivel') || undefined,
    };
  });
}

export interface SituacaoVacinalMapeada {
  proximas: VacinaPrevista[];
  pendentes: VacinaPrevista[];
  atrasadas: VacinaPrevista[];
  dosesRecebidas?: number;
  dosesPendentes?: number;
  proximaDoseRecomendada?: string;
  statusImunizacao?: string;
}

export function hasRealBooklet(
  cadernetaRaw: unknown,
  situacaoRaw?: unknown,
): boolean {
  const checkExplicitFlag = (val: unknown): boolean | null => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
    const obj = val as AnyObj;
    const flag = obj.possui_caderneta ?? obj.has_caderneta ?? obj.caderneta_cadastrada;
    if (typeof flag === 'boolean') return flag;
    return null;
  };

  const cadFlag = checkExplicitFlag(cadernetaRaw);
  if (cadFlag !== null) return cadFlag;
  const sitFlag = checkExplicitFlag(situacaoRaw);
  if (sitFlag !== null) return sitFlag;

  if (Array.isArray(cadernetaRaw)) {
    return cadernetaRaw.length > 0;
  }

  if (cadernetaRaw && typeof cadernetaRaw === 'object') {
    const obj = cadernetaRaw as AnyObj;
    if (
      obj.caderneta_id !== undefined &&
      obj.caderneta_id !== null &&
      String(obj.caderneta_id).trim() !== ''
    ) {
      return true;
    }
    if (obj.id !== undefined && obj.id !== null && String(obj.id).trim() !== '') {
      return true;
    }
    if (obj.caderneta && typeof obj.caderneta === 'object' && !Array.isArray(obj.caderneta)) {
      return true;
    }
    if (mapBookletRecords(cadernetaRaw).length > 0) {
      return true;
    }
  }

  if (situacaoRaw && typeof situacaoRaw === 'object' && !Array.isArray(situacaoRaw)) {
    const obj = situacaoRaw as AnyObj;
    if (
      obj.caderneta_id !== undefined &&
      obj.caderneta_id !== null &&
      String(obj.caderneta_id).trim() !== ''
    ) {
      return true;
    }
    const situacao = mapSituacaoVacinal(situacaoRaw);
    if (
      situacao.atrasadas.length > 0 ||
      situacao.pendentes.length > 0 ||
      situacao.proximas.length > 0 ||
      (situacao.dosesRecebidas ?? 0) > 0
    ) {
      return true;
    }
  }

  return false;
}

function toDateOrDefault(val: unknown, fallback: Date): Date {
  if (typeof val === 'string' && val.trim()) {
    const dt = new Date(val);
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return fallback;
}

function mapVacinaItem(item: AnyObj, idx: number, fallbackDate: Date): VacinaPrevista {
  const nome =
    str(item, 'vacina_nome', 'vacina', 'nome', 'titulo') ||
    'Vacina';
  const dose = str(item, 'dose_label', 'dose');
  const fullName = dose && !nome.includes(dose) ? `${nome} (${dose})` : nome;

  return {
    id: str(item, 'id', 'vacina_id') || `vac-${idx}`,
    nome: fullName,
    dataPrevista: toDateOrDefault(item.data_prevista ?? item.dataPrevista ?? item.inicio, fallbackDate),
    dataLimite: toDateOrDefault(item.data_limite ?? item.dataLimite ?? item.fim, fallbackDate),
  };
}

export function mapSituacaoVacinal(payload: unknown): SituacaoVacinalMapeada {
  const hoje = new Date();
  const past = new Date(hoje.getFullYear(), hoje.getMonth() - 1, hoje.getDate());
  const future = new Date(hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate());

  if (Array.isArray(payload)) {
    const items = asArray(payload);
    const proximas: VacinaPrevista[] = [];
    const pendentes: VacinaPrevista[] = [];
    const atrasadas: VacinaPrevista[] = [];
    items.forEach((item, idx) => {
      const s = str(item, 'status', 'situacao').toLowerCase();
      if (s.includes('atras')) atrasadas.push(mapVacinaItem(item, idx, past));
      else if (s.includes('pend')) pendentes.push(mapVacinaItem(item, idx, hoje));
      else proximas.push(mapVacinaItem(item, idx, future));
    });
    return { proximas, pendentes, atrasadas };
  }

  if (!payload || typeof payload !== 'object') {
    return { proximas: [], pendentes: [], atrasadas: [] };
  }

  const obj = payload as AnyObj;
  const proximasRaw = asArray(obj.proximas ?? obj.proximas_doses);
  const pendentesRaw = asArray(obj.pendentes ?? obj.doses_pendentes_lista);
  const atrasadasRaw = asArray(obj.atrasadas ?? obj.doses_atrasadas);

  return {
    proximas: proximasRaw.map((i, idx) => mapVacinaItem(i, idx, future)),
    pendentes: pendentesRaw.map((i, idx) => mapVacinaItem(i, idx, hoje)),
    atrasadas: atrasadasRaw.map((i, idx) => mapVacinaItem(i, idx, past)),
    dosesRecebidas: typeof obj.doses_recebidas === 'number' ? obj.doses_recebidas : undefined,
    dosesPendentes: typeof obj.doses_pendentes === 'number' ? obj.doses_pendentes : undefined,
    proximaDoseRecomendada: str(obj, 'proxima_dose_recomendada', 'proxima_dose') || undefined,
    statusImunizacao: str(obj, 'status_imunizacao', 'status') || undefined,
  };
}
