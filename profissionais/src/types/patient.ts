import type { SensitiveCondition } from './vaccine';

export interface Patient {
  id?: number;
  tokenValidacao?: string;
  cpfDigits: string;
  cpfFormatted: string;
  name: string;
  birthDate: string;
  age: number;
  hasCaderneta: boolean;
  hasAccount?: boolean;
  situacao?: string;
  sensitiveCondition?: SensitiveCondition;
  susCard?: string;
  motherName?: string;
  fatherName?: string;
  email?: string;
  gender?: string;
}
