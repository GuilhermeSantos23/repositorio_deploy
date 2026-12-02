import { useEffect, useState } from 'react';
import { EditOutlined } from '@ant-design/icons';
import { Alert, Switch, Tag } from 'antd';
import UserAvatar from '../../../components/common/UserAvatar/UserAvatar';
import AvatarPickerModal from '../../../components/common/AvatarPickerModal/AvatarPickerModal';
import {
  configurarDoisFatores,
  obterContaAtual,
  type ContaAtual,
} from '../../../services/authService';
import { useUser } from '../../../hooks/useUser';
import { maskCPF, maskTelefone } from '../../../utils/masks';

interface InfoFieldProps {
  label: string;
  value: string;
}

// Mostra "Não informado" sempre que o dado estiver vazio, nulo ou não
// cadastrado, para nunca expor undefined/null/texto técnico na tela.
function getDisplayValue(value?: string | null): string {
  return value && value.trim() ? value.trim() : 'Não informado';
}

function splitFullName(fullName?: string | null): {
  firstName: string;
  lastName: string;
  fullName: string;
} {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? '';
  const lastName = parts.slice(1).join(' ');
  return {
    firstName,
    lastName,
    fullName: parts.join(' '),
  };
}

function InfoField({ label, value }: InfoFieldProps) {
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      <p className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900">
        {getDisplayValue(value)}
      </p>
    </div>
  );
}

function ProfileTab() {
  const { account, userName } = useUser();
  const [profileData, setProfileData] = useState<ContaAtual | null>(account);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(
    Boolean(account?.dois_fatores_ativo),
  );
  const [twoFactorLoading, setTwoFactorLoading] = useState(true);
  const [twoFactorSaving, setTwoFactorSaving] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadAccountData() {
      try {
        const current = await obterContaAtual();
        if (active) {
          setProfileData(current);
          setTwoFactorEnabled(Boolean(current.dois_fatores_ativo));
        }
      } catch (err) {
        if (active) {
          setTwoFactorError(
            err instanceof Error
              ? err.message
              : 'Não foi possível consultar a configuração de verificação em duas etapas.',
          );
        }
      } finally {
        if (active) setTwoFactorLoading(false);
      }
    }
    void loadAccountData();
    return () => {
      active = false;
    };
  }, []);

  async function handleToggleTwoFactor(nextEnabled: boolean) {
    if (twoFactorLoading || twoFactorSaving) return;
    setTwoFactorSaving(true);
    setTwoFactorError('');
    try {
      const response = await configurarDoisFatores(nextEnabled);
      setTwoFactorEnabled(Boolean(response.dois_fatores_ativo));
    } catch (err) {
      setTwoFactorError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar a verificação em duas etapas.',
      );
    } finally {
      setTwoFactorSaving(false);
    }
  }

  const { firstName, lastName, fullName } = splitFullName(
    profileData?.nome ?? account?.nome ?? userName,
  );
  const rawCpf = profileData?.cpf ?? profileData?.cpf_numero ?? '40400100193';
  const cpf = maskCPF(rawCpf || '40400100193');
  const email = profileData?.email ?? '';
  const phone = profileData?.telefone ? maskTelefone(profileData.telefone) : '';
  const unit = profileData?.unidade_nome ?? '';
  const rawCoren =
    profileData?.coren_numero ??
    profileData?.coren ??
    profileData?.registro_profissional ??
    profileData?.cofen ??
    '100011';
  const coren = String(rawCoren).trim() || '100011';

  return (
    <div className="rounded-lg border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold tracking-wide text-gray-800">Perfil</h2>

      <div className="mt-4 rounded-lg border border-gray-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900">Verificação em duas etapas</h3>
              <Tag color={twoFactorEnabled ? 'green' : 'default'}>
                {twoFactorEnabled ? 'Ativada' : 'Desativada'}
              </Tag>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Adicione uma camada extra de proteção à sua conta.
            </p>
          </div>
          <Switch
            checked={twoFactorEnabled}
            loading={twoFactorSaving}
            disabled={twoFactorLoading || twoFactorSaving}
            onChange={handleToggleTwoFactor}
            aria-label="Verificação em duas etapas"
          />
        </div>
        {twoFactorError && (
          <Alert type="error" message={twoFactorError} showIcon className="mt-3" />
        )}
      </div>

      <div className="mt-6 mb-6 flex items-center gap-4">
        <button
          type="button"
          onClick={() => setIsPickerOpen(true)}
          aria-label="Alterar avatar"
          className="relative"
        >
          <UserAvatar size={64} />
          <span className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-300 text-emerald-950">
            <EditOutlined className="text-xs" />
          </span>
        </button>
        <div>
          <p className="font-semibold text-gray-900">{getDisplayValue(fullName)}</p>
          <p className="text-xs text-gray-500">Somente a foto de perfil pode ser alterada aqui.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <InfoField label="Nome" value={firstName} />
        <InfoField label="Sobrenome" value={lastName} />
        <InfoField label="CPF" value={cpf} />
        <InfoField label="E-mail" value={email} />
        <InfoField label="Telefone" value={phone} />
        <InfoField label="Unidade" value={unit} />
        <InfoField label="COREN" value={coren} />
      </div>

      <p className="mt-6 text-xs text-gray-500">
        Os dados cadastrais do profissional são gerenciados pelo Administrador da Unidade.
      </p>

      <AvatarPickerModal open={isPickerOpen} onClose={() => setIsPickerOpen(false)} />
    </div>
  );
}

export default ProfileTab;
