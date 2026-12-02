import { createContext } from 'react';
import type { AuthResult, RegisterData } from '../types/user';

export interface ProfileData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  susCard: string;
  region: string;
}

export interface UserContextValue {
  isAuthenticated: boolean;
  isAuthLoading: boolean;
  mustChangePassword: boolean;
  twoFactorPending: boolean;
  twoFactorEnabled: boolean;
  linkPending: boolean;
  login: (cpf: string, senha: string) => Promise<AuthResult>;
  verifyTwoFactor: (codigo: string) => Promise<AuthResult>;
  resendTwoFactor: () => Promise<string>;
  cancelTwoFactor: () => void;
  register: (dados: RegisterData) => Promise<AuthResult>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  userName: string;
  firstName: string;
  lastName: string;
  fullName: string;
  cpf: string;
  birthDate: string;
  region: string;
  avatarId: string | null;
  email: string;
  phone: string;
  susCard: string;
  setAvatarId: (id: string | null) => Promise<void>;
  updateProfile: (dados: ProfileData) => Promise<void>;
  toggleTwoFactor: (ativo: boolean) => Promise<boolean>;
  changePassword: (
    senhaAtual: string,
    novaSenha: string,
    confirmacaoNovaSenha: string,
  ) => Promise<AuthResult>;
}

export const UserContext = createContext<UserContextValue | undefined>(undefined);
