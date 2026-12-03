import { fetchHistoryEvents } from './historyService';
import { fetchAvailableShipments } from './lotService';
import { MOCK_APPLICATIONS } from '../data/mockApplications';
import { LAST_APPLICATIONS, type LastApplication } from '../data/mockDashboard';
import { MOCK_HISTORY } from '../data/mockHistory';
import { MOCK_LOTS } from '../data/mockLots';
import { getVaccineStock, STOCK_CRITICAL_THRESHOLD } from '../utils/stockRules';

export interface DashboardApplicationRow {
  id: string;
  patientName: string;
  vaccine: string;
  dose: string;
  professional: string;
}

export interface DashboardData {
  vacinasHoje: number | null;
  cadernetasSemana: number | null;
  vacinasMes: number | null;
  lastApplications: DashboardApplicationRow[];
  criticalStock: { vaccine: string; currentStock: number }[];
  errorMessage?: string;
}

function getWeekBounds(today: Date): { start: string; end: string } {
  const start = new Date(today);
  const day = start.getDay();
  const distanceFromMonday = day === 0 ? 6 : day - 1;
  start.setDate(start.getDate() - distanceFromMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export async function fetchDashboardData(today = new Date()): Promise<DashboardData> {
  const [eventsResult, shipmentsResult] = await Promise.allSettled([
    fetchHistoryEvents(),
    fetchAvailableShipments(),
  ]);

  const todayKey = today.toISOString().slice(0, 10);
  const monthKey = todayKey.slice(0, 7);
  const weekBounds = getWeekBounds(today);

  let vacinasHoje: number | null = null;
  let cadernetasSemana: number | null = null;
  let vacinasMes: number | null = null;
  let lastApplications: DashboardApplicationRow[] = [];

  if (eventsResult.status === 'fulfilled') {
    const events = eventsResult.value;
    const applications = events.filter((e) => e.action === 'aplicou-dose');
    const booklets = events.filter((e) => e.action === 'cadastrou-caderneta');

    const hasDates = events.length === 0 || events.some((e) => Boolean(e.isoDate));
    if (hasDates) {
      vacinasHoje = applications.filter((e) => e.isoDate === todayKey).length;
      vacinasMes = applications.filter((e) => e.isoDate.startsWith(monthKey)).length;
      cadernetasSemana = booklets.filter(
        (e) => e.isoDate >= weekBounds.start && e.isoDate <= weekBounds.end,
      ).length;
    }

    lastApplications = applications.slice(0, 5).map((e) => ({
      id: e.id,
      patientName: e.patientName,
      vaccine: e.vaccineName,
      dose: e.doseLabel,
      professional: e.professionalName,
    }));
  }

  let criticalStock: { vaccine: string; currentStock: number }[] = [];
  if (shipmentsResult.status === 'fulfilled') {
    const stockByVaccine = new Map<string, { vaccine: string; currentStock: number }>();
    for (const lot of shipmentsResult.value) {
      const existing = stockByVaccine.get(lot.vaccineName);
      stockByVaccine.set(lot.vaccineName, {
        vaccine: lot.vaccineName,
        currentStock: (existing?.currentStock ?? 0) + lot.quantity,
      });
    }
    criticalStock = Array.from(stockByVaccine.values()).filter(
      (item) => item.currentStock < STOCK_CRITICAL_THRESHOLD,
    );
  }

  const errorMessage =
    eventsResult.status === 'rejected' && shipmentsResult.status === 'rejected'
      ? 'Não foi possível carregar os dados da unidade.'
      : undefined;

  return {
    vacinasHoje,
    cadernetasSemana,
    vacinasMes,
    lastApplications,
    criticalStock,
    errorMessage,
  };
}

export interface LegacyDashboardData {
  vacinasHoje: number;
  cadernetasSemana: number;
  vacinasMes: number;
  lastApplications: LastApplication[];
  criticalStock: { vaccine: string; currentStock: number }[];
}

export function getDashboardData(today = new Date()): LegacyDashboardData {
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  const todayKey = `${year}-${month}-${day}`;
  const monthKey = `${year}-${month}`;

  const vacinasHoje = MOCK_APPLICATIONS.filter(
    (application) => application.applicationDate === todayKey,
  ).length;

  const vacinasMes = MOCK_APPLICATIONS.filter(
    (application) => application.applicationDate.startsWith(monthKey),
  ).length;

  // O registro mockado de caderneta foi deslocado de "Hoje" para "Ontem"
  // para não exibir uma atividade do próprio dia na apresentação.
  const cadernetasSemana = MOCK_HISTORY.filter(
    (entry) => entry.action === 'cadastrou-caderneta' && entry.timestamp.startsWith('Ontem'),
  ).length;

  const dynamicApplications: LastApplication[] = MOCK_APPLICATIONS.map((application) => {
    const [y, m, d] = application.applicationDate.split('-');
    return {
      id: application.id,
      dateTime: `${d}/${m}/${y}`,
      patientName: application.patientName,
      vaccine: application.vaccineName,
      dose: application.doseLabel,
      professional: application.professionalName,
    };
  });

  const lastApplications = [...dynamicApplications, ...LAST_APPLICATIONS]
    .filter((item, index, list) => list.findIndex((other) => other.id === item.id) === index)
    .slice(0, 5);

  const stockByVaccine = new Map<string, { vaccine: string; currentStock: number }>();
  MOCK_LOTS.forEach((lot) => {
    stockByVaccine.set(lot.vaccineId, {
      vaccine: lot.vaccineName,
      currentStock: getVaccineStock(MOCK_LOTS, lot.vaccineId),
    });
  });

  const criticalStock = Array.from(stockByVaccine.values()).filter(
    (item) => item.currentStock < STOCK_CRITICAL_THRESHOLD,
  );

  return {
    vacinasHoje,
    cadernetasSemana,
    vacinasMes,
    lastApplications,
    criticalStock,
  };
}
