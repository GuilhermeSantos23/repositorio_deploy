import { useEffect, useState, type ReactNode } from 'react';
import { UserContext, type ProfileData } from './userContext';
import type { AuthResult, RegisterData, User } from '../types/user';
import type { ContaAtual } from '../services/authService';
import {
  alterarSenhaCidadao,
  cancelarDoisFatoresCidadao,
  configurarDoisFatores,
  loginCidadao,
  obterContaAtual,
  obterDadosCidadao,
  possuiSessaoCidadao,
  reenviarDoisFatoresCidadao,
  sairCidadao,
  verificarDoisFatoresCidadao,
} from '../services/authService';
import {
  atualizarAvatarCidadao,
  atualizarDadosCidadao,
  cadastrarCidadaoApi,
  obterContaCidadao,
  type ContaCidadaoApi,
  type DadosCidadaoApi,
} from '../services/citizenService';
import { clearSession } from '../services/sessionStore';

interface UserProviderProps {
  children: ReactNode;
}

interface ExtendedUser extends User {
  birthDate: string;
}

const USUARIO_VAZIO: ExtendedUser = {
  firstName: '',
  lastName: '',
  fullName: '',
  cpf: '',
  birthDate: '',
  password: '',
  region: 'Não informada',
  avatarId: null,
};

function apenasDigitos(value: string): string {
  return value.replace(/\D/g, '');
}

function mapearUsuario(
  conta: ContaAtual,
  dados: DadosCidadaoApi | null,
  contaCidadao: ContaCidadaoApi | null,
): ExtendedUser {
  const nome = (dados?.nome ?? conta.nome ?? '').trim();
  const partes = nome.split(/\s+/).filter(Boolean);
  const regiao =
    dados?.regiao ??
    dados?.regiao_nome ??
    dados?.cidade ??
    dados?.municipio ??
    contaCidadao?.regiao ??
    contaCidadao?.regiao_nome ??
    conta.regiao_nome ??
    'Não informada';
  const avatarId =
    dados?.avatar_id ??
    dados?.avatar ??
    contaCidadao?.avatar_id ??
    contaCidadao?.avatar ??
    null;

  return {
    ...USUARIO_VAZIO,
    firstName: partes[0] ?? '',
    lastName: partes.slice(1).join(' '),
    fullName: nome,
    cpf: dados?.cpf ?? '',
    birthDate: dados?.data_nascimento ?? '',
    email: dados?.email ?? conta.email ?? '',
    phone: dados?.telefone ?? '',
    susCard: dados?.cartao_sus ?? '',
    region: regiao || 'Não informada',
    avatarId,
  };
}

function UserProvider({ children }: UserProviderProps) {
  const [usuarioLogado, setUsuarioLogado] = useState<ExtendedUser>(USUARIO_VAZIO);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [twoFactorPending, setTwoFactorPending] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [linkPending, setLinkPending] = useState(false);

  async function carregarDadosDaConta(conta: ContaAtual): Promise<void> {
    if (conta.perfil !== 'cidadao') {
      throw new Error('Esta conta não pertence ao perfil Cidadão.');
    }
    setMustChangePassword(Boolean(conta.deve_trocar_senha));

    let dados: DadosCidadaoApi | null = null;
    let contaCidadao: ContaCidadaoApi | null = null;
    let vinculoPendente = false;

    const [dadosRes, contaRes] = await Promise.allSettled([
      obterDadosCidadao<DadosCidadaoApi>(),
      obterContaCidadao(),
    ]);

    if (dadosRes.status === 'fulfilled') {
      dados = dadosRes.value;
    } else {
      vinculoPendente = true;
    }

    if (contaRes.status === 'fulfilled') {
      contaCidadao = contaRes.value;
      if (contaCidadao.vinculo_pendente) vinculoPendente = true;
    }

    setLinkPending(vinculoPendente);
    setTwoFactorEnabled(
      Boolean(contaCidadao?.dois_fatores_ativo ?? conta.dois_fatores_ativo),
    );
    setUsuarioLogado(mapearUsuario(conta, dados, contaCidadao));
    setIsAuthenticated(true);
  }

  async function refreshSession(): Promise<void> {
    if (!possuiSessaoCidadao()) {
      setUsuarioLogado(USUARIO_VAZIO);
      setIsAuthenticated(false);
      setMustChangePassword(false);
      setTwoFactorEnabled(false);
      setLinkPending(false);
      return;
    }
    const conta = await obterContaAtual();
    await carregarDadosDaConta(conta);
  }

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      if (!possuiSessaoCidadao()) {
        if (active) setIsAuthLoading(false);
        return;
      }
      try {
        const conta = await obterContaAtual();
        if (conta.perfil !== 'cidadao') {
          throw new Error('Perfil de sessão incompatível.');
        }

        const [dadosRes, contaRes] = await Promise.allSettled([
          obterDadosCidadao<DadosCidadaoApi>(),
          obterContaCidadao(),
        ]);

        const dados = dadosRes.status === 'fulfilled' ? dadosRes.value : null;
        const contaCidadao = contaRes.status === 'fulfilled' ? contaRes.value : null;
        const vinculoPendente =
          dadosRes.status === 'rejected' || Boolean(contaCidadao?.vinculo_pendente);

        if (active) {
          setMustChangePassword(Boolean(conta.deve_trocar_senha));
          setLinkPending(vinculoPendente);
          setTwoFactorEnabled(
            Boolean(contaCidadao?.dois_fatores_ativo ?? conta.dois_fatores_ativo),
          );
          setUsuarioLogado(mapearUsuario(conta, dados, contaCidadao));
          setIsAuthenticated(true);
        }
      } catch {
        clearSession();
        if (active) {
          setUsuarioLogado(USUARIO_VAZIO);
          setIsAuthenticated(false);
          setMustChangePassword(false);
          setTwoFactorEnabled(false);
          setLinkPending(false);
        }
      } finally {
        if (active) setIsAuthLoading(false);
      }
    }
    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  async function login(cpf: string, senha: string): Promise<AuthResult> {
    const result = await loginCidadao(cpf, senha);
    setTwoFactorPending(result.requiresTwoFactor);
    if (result.success && !result.requiresTwoFactor && result.account) {
      await carregarDadosDaConta(result.account);
    }
    return result;
  }

  async function verifyTwoFactor(codigo: string): Promise<AuthResult> {
    const result = await verificarDoisFatoresCidadao(codigo);
    setTwoFactorPending(result.requiresTwoFactor);
    if (result.success && !result.requiresTwoFactor && result.account) {
      await carregarDadosDaConta(result.account);
    }
    return result;
  }

  async function resendTwoFactor(): Promise<string> {
    return reenviarDoisFatoresCidadao();
  }

  function cancelTwoFactor(): void {
    cancelarDoisFatoresCidadao();
    setTwoFactorPending(false);
  }

  async function register(dados: RegisterData): Promise<AuthResult> {
    return cadastrarCidadaoApi(dados);
  }

  async function logout(): Promise<void> {
    try {
      await sairCidadao();
    } finally {
      setUsuarioLogado(USUARIO_VAZIO);
      setIsAuthenticated(false);
      setMustChangePassword(false);
      setTwoFactorPending(false);
      setTwoFactorEnabled(false);
      setLinkPending(false);
    }
  }

  async function setAvatarId(novoAvatarId: string | null): Promise<void> {
    await atualizarAvatarCidadao(novoAvatarId);
    setUsuarioLogado((current) => ({ ...current, avatarId: novoAvatarId }));
  }

  async function updateProfile(dados: ProfileData): Promise<void> {
    const firstName = dados.firstName.trim();
    const lastName = dados.lastName.trim();
    const nomeCompleto = `${firstName} ${lastName}`.trim();
    const region = dados.region.trim() || 'Não informada';
    const telefoneDigitos = apenasDigitos(dados.phone);
    const susDigitos = apenasDigitos(dados.susCard);

    await atualizarDadosCidadao({
      nome: nomeCompleto,
      telefone: telefoneDigitos || null,
      cartao_sus: susDigitos || null,
      regiao: region === 'Não informada' ? null : region,
    });

    setUsuarioLogado((current) => ({
      ...current,
      firstName,
      lastName,
      fullName: nomeCompleto,
      phone: dados.phone,
      susCard: susDigitos,
      region,
    }));
  }

  async function toggleTwoFactor(ativo: boolean): Promise<boolean> {
    const res = await configurarDoisFatores(ativo);
    const nextValue = Boolean(res?.dois_fatores_ativo ?? ativo);
    setTwoFactorEnabled(nextValue);
    return nextValue;
  }

  async function changePassword(
    senhaAtual: string,
    novaSenha: string,
    confirmacaoNovaSenha: string,
  ): Promise<AuthResult> {
    if (!novaSenha.trim() || novaSenha !== confirmacaoNovaSenha) {
      return { success: false, message: 'A nova senha e a confirmação não coincidem.' };
    }
    const result = await alterarSenhaCidadao(senhaAtual, novaSenha, confirmacaoNovaSenha);
    setMustChangePassword(Boolean(result.mustChangePassword));
    return { success: result.success, message: result.message };
  }

  return (
    <UserContext.Provider
      value={{
        isAuthenticated,
        isAuthLoading,
        mustChangePassword,
        twoFactorPending,
        twoFactorEnabled,
        linkPending,
        login,
        verifyTwoFactor,
        resendTwoFactor,
        cancelTwoFactor,
        register,
        logout,
        refreshSession,
        userName: usuarioLogado.firstName || 'Usuário',
        firstName: usuarioLogado.firstName,
        lastName: usuarioLogado.lastName,
        fullName: usuarioLogado.fullName,
        cpf: usuarioLogado.cpf,
        birthDate: usuarioLogado.birthDate,
        region: usuarioLogado.region,
        avatarId: usuarioLogado.avatarId,
        email: usuarioLogado.email ?? '',
        phone: usuarioLogado.phone ?? '',
        susCard: usuarioLogado.susCard ?? '',
        setAvatarId,
        updateProfile,
        toggleTwoFactor,
        changePassword,
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export default UserProvider;
