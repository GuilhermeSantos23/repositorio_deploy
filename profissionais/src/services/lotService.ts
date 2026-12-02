import { apiRequest } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { VaccineLot } from '../types/lot';

type AnyObj = Record<string, unknown>;

function asArray(val: unknown): AnyObj[] {
  if (Array.isArray(val)) return val.filter((i): i is AnyObj => Boolean(i && typeof i === 'object'));
  if (val && typeof val === 'object') {
    const obj = val as AnyObj;
    const nested = obj.items ?? obj.remessas ?? obj.lotes ?? obj.dados ?? obj.data;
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

function num(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function mapLot(item: AnyObj, idx: number): VaccineLot {
  const vaccineName = str(item, 'vacina_nome', 'vacina', 'nome_vacina') || '—';
  const vaccineId = str(item, 'vacina_id', 'vacina_codigo') || vaccineName;
  const loteId = str(item, 'lote_id', 'id') || undefined;
  const remessaId = str(item, 'remessa_id', 'id') || undefined;

  return {
    id: str(item, 'remessa_id', 'lote_id', 'id') || `lot-${idx}`,
    loteId,
    remessaId,
    code: str(item, 'lote_codigo', 'codigo_lote', 'codigo', 'lote') || '—',
    vaccineId,
    vaccineName,
    manufacturer: str(item, 'fabricante', 'laboratorio') || '—',
    quantity: num(item.saldo ?? item.quantidade_disponivel ?? item.quantidade ?? item.doses_disponiveis ?? item.estoque_atual),
  };
}

export async function fetchAvailableShipments(): Promise<VaccineLot[]> {
  const raw = await apiRequest<unknown>(ENDPOINTS.stock.availableShipments);
  return asArray(raw).map(mapLot);
}

export async function fetchHistoryLots(): Promise<VaccineLot[]> {
  const raw = await apiRequest<unknown>(ENDPOINTS.history.lots);
  return asArray(raw).map(mapLot);
}

export interface LotApplicationItem {
  id: string;
  patientName: string;
  applicationDate: string;
  professionalName: string;
  professionalCofen: string;
  unit: string;
}

export async function fetchLotApplications(lotId: string | number): Promise<LotApplicationItem[]> {
  const numericId = Number(lotId);
  const path = Number.isFinite(numericId)
    ? ENDPOINTS.history.lotApplications(numericId)
    : `/historico/lotes/${encodeURIComponent(String(lotId))}/aplicacoes`;

  const raw = await apiRequest<unknown>(path);
  return asArray(raw).map((item, idx) => ({
    id: str(item, 'id', 'aplicacao_id', 'registro_id') || `lot-app-${idx}`,
    patientName: str(item, 'paciente_nome', 'cidadao_nome', 'nome_paciente', 'paciente') || '—',
    applicationDate: str(item, 'data_aplicacao', 'aplicada_em', 'criado_em', 'data').slice(0, 10),
    professionalName: str(item, 'profissional_nome', 'profissional', 'aplicador') || '—',
    professionalCofen: str(item, 'cofen', 'coren', 'profissional_cofen'),
    unit: str(item, 'unidade_nome', 'unidade') || '—',
  }));
}
