import { apiRequest, ApiError } from './apiClient';
import { ENDPOINTS } from './endpoints';
import type { VaccineApplication } from '../types/application';
import type { Patient } from '../types/patient';
import { isValidApplicationDate } from '../utils/dateRules';

/** Erro com mensagem própria para o profissional (a tela exibe o texto). */
export class ApplicationRegistrationError extends Error {}

function toNumericOrRaw(value: string | undefined, fallback: string): string | number {
  const target = value ?? fallback;
  const numeric = Number(target);
  return Number.isFinite(numeric) && target.trim() !== '' ? numeric : target;
}

export async function registerApplication(
  application: Omit<VaccineApplication, 'id'> & { loteId?: string; remessaId?: string },
  patient: Patient,
): Promise<void> {
  if (patient.cpfFormatted !== application.patientCpf) {
    throw new ApplicationRegistrationError('A aplicação não corresponde ao cidadão identificado.');
  }

  if (!patient.id) {
    throw new ApplicationRegistrationError('Identificador do cidadão não encontrado. Pesquise novamente.');
  }

  if (!isValidApplicationDate(application.applicationDate)) {
    throw new ApplicationRegistrationError('A data da aplicação é inválida ou está no futuro.');
  }

  try {
    await apiRequest(ENDPOINTS.vaccinations.applications(patient.id), {
      method: 'POST',
      body: {
        vacina_id: application.vaccineId,
        vacina_nome: application.vaccineName,
        dose_id: application.doseId,
        dose_label: application.doseLabel,
        lote_id: toNumericOrRaw(application.loteId, application.lotId),
        remessa_id: toNumericOrRaw(application.remessaId, application.lotId),
        lote_codigo: application.lotCode,
        data_aplicacao: application.applicationDate,
        momento_id: application.momentoId,
        recorte_id: application.recorteId,
      },
    });
  } catch (err) {
    if (err instanceof ApiError) {
      throw new ApplicationRegistrationError(err.message);
    }
    throw err;
  }
}
