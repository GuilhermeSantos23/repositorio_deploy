import { useEffect, useState } from 'react';
import { EditOutlined } from '@ant-design/icons';
import UserAvatar from '../../../components/common/UserAvatar/UserAvatar';
import AvatarPickerModal from '../../../components/common/AvatarPickerModal/AvatarPickerModal';
import { obterContaAtual, type ContaAtual } from '../../../services/authService';
import { useUser } from '../../../hooks/useUser';
import { CURRENT_REGIONAL_ADMIN } from '../../../mocks/session';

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
  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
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

  useEffect(() => {
    let active = true;
    obterContaAtual()
      .then((current) => {
        if (active) setProfileData(current);
      })
      .catch(() => {
        // Mantém os dados da sessão atual caso a atualização falhe.
      });
    return () => {
      active = false;
    };
  }, []);

  const { firstName, lastName, fullName } = splitFullName(
    profileData?.nome ?? account?.nome ?? userName,
  );
  const email = profileData?.email ?? '';
  const role = 'Admin. Regional';
  const regional = profileData?.regiao_nome ?? '';

  return (
    <div className="rounded-lg border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold tracking-wide text-gray-800">Perfil</h2>

      <div className="mt-4 mb-6 flex items-center gap-4">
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
        <InfoField label="CPF" value={CURRENT_REGIONAL_ADMIN.cpf} />
        <InfoField label="E-mail" value={email} />
        <InfoField label="Cargo" value={role} />
        <InfoField label="Regional" value={regional} />
      </div>

      <p className="mt-6 text-xs text-gray-500">
        Os dados cadastrais são somente para consulta.
      </p>

      <AvatarPickerModal open={isPickerOpen} onClose={() => setIsPickerOpen(false)} />
    </div>
  );
}

export default ProfileTab;
