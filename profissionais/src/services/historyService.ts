import { apiRequest } from './apiClient';
import { ENDPOINTS } from './endpoints';

type AnyObj = Record<string, unknown>;

export type HistoryActionType =
  | 'aplicou-dose'
  | 'cadastrou-caderneta'
  | 'alterou-caderneta'
  | 'alterou-aplicacao'
  | 'consultou-lote'
  | 'visualizou-paciente'
  | 'outro';

export interface HistoryEventRecord {
  id: string;
  action: HistoryActionType;
  actionLabel: string;
  detail: string;
  timestamp: string;
  isoDate: string;
  sortTime: number;
  patientName: string;
  patientCpf: string;
  vaccineName: string;
  doseLabel: string;
  professionalName: string;
  lotCode: string;
}

export interface HistoryPatientRecord {
  cpf: string;
  name: string;
  lastActionLabel: string;
  lastTimestamp: string;
}

function asArray(val: unknown): AnyObj[] {
  if (Array.isArray(val)) return val.filter((i): i is AnyObj => Boolean(i && typeof i === 'object'));
  if (val && typeof val === 'object') {
    const obj = val as AnyObj;
    const nested = obj.items ?? obj.eventos ?? obj.registros ?? obj.pacientes ?? obj.dados ?? obj.data;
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

function classifyAction(rawType: string): { action: HistoryActionType; label: string } {
  const lower = rawType.toLowerCase();
  if (lower.includes('anular') || lower.includes('alter') || lower.includes('corrig')) {
    if (lower.includes('caderneta')) return { action: 'alterou-caderneta', label: 'Alterou caderneta' };
    return { action: 'alterou-aplicacao', label: 'Alterou aplicação' };
  }
  if (lower.includes('caderneta')) {
    return { action: 'cadastrou-caderneta', label: 'Cadastrou caderneta' };
  }
  if (lower.includes('aplic')) {
    return { action: 'aplicou-dose', label: 'Aplicou dose' };
  }
  if (lower.includes('lote')) {
    return { action: 'consultou-lote', label: 'Consultou lote' };
  }
  if (lower.includes('paciente') || lower.includes('cidadao')) {
    return { action: 'visualizou-paciente', label: 'Visualizou paciente' };
  }
  return { action: 'outro', label: rawType || 'Evento' };
}

function formatDateTimePtBr(rawDate: string): { display: string; isoDate: string; sortTime: number } {
  if (!rawDate) return { display: '—', isoDate: '', sortTime: 0 };
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return { display: rawDate, isoDate: rawDate.slice(0, 10), sortTime: 0 };
  }
  const isoDate = parsed.toISOString().slice(0, 10);
  const datePart = parsed.toLocaleDateString('pt-BR');
  const hasTime = rawDate.includes('T') || rawDate.includes(':');
  const display = hasTime
    ? `${datePart} ${parsed.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : datePart;
  return { display, isoDate, sortTime: parsed.getTime() };
}

export async function fetchHistoryEvents(): Promise<HistoryEventRecord[]> {
  const raw = await apiRequest<unknown>(ENDPOINTS.history.events);
  return asArray(raw)
    .map((item, idx) => {
      const rawType = str(item, 'tipo', 'acao', 'evento', 'action', 'tipo_evento');
      const { action, label } = classifyAction(rawType);
      const vaccineName = str(item, 'vacina_nome', 'vacina', 'nome_vacina');
      const doseLabel = str(item, 'dose_label', 'dose', 'numero_dose');
      const detail =
        str(item, 'detalhes', 'descricao', 'detail') ||
        [vaccineName, doseLabel].filter(Boolean).join(' · ') ||
        '—';
      const rawDate = str(item, 'criado_em', 'data_evento', 'data_aplicacao', 'created_at', 'data');
      const { display, isoDate, sortTime } = formatDateTimePtBr(rawDate);

      return {
        id: str(item, 'id', 'evento_id', 'registro_id') || `evt-${idx}`,
        action,
        actionLabel: str(item, 'acao_label') || label,
        detail,
        timestamp: display,
        isoDate,
        sortTime,
        patientName: str(item, 'paciente_nome', 'cidadao_nome', 'nome_paciente', 'paciente') || '—',
        patientCpf: str(item, 'paciente_cpf', 'cidadao_cpf', 'cpf') || '—',
        vaccineName: vaccineName || '—',
        doseLabel: doseLabel || '—',
        professionalName: str(item, 'profissional_nome', 'profissional', 'usuario_nome') || '—',
        lotCode: str(item, 'lote_codigo', 'lote', 'codigo_lote'),
      };
    })
    .sort((a, b) => b.sortTime - a.sortTime);
}

export async function fetchHistoryPatients(): Promise<HistoryPatientRecord[]> {
  const raw = await apiRequest<unknown>(ENDPOINTS.history.patients);
  return asArray(raw).map((item) => {
    const rawDate = str(item, 'ultimo_evento_em', 'ultima_atualizacao', 'criado_em', 'data');
    const { display } = formatDateTimePtBr(rawDate);
    return {
      cpf: str(item, 'cpf', 'paciente_cpf', 'cidadao_cpf') || '—',
      name: str(item, 'nome', 'paciente_nome', 'cidadao_nome') || '—',
      lastActionLabel: str(item, 'ultima_acao', 'ultimo_evento', 'acao_label') || 'Registro',
      lastTimestamp: display,
    };
  });
}
