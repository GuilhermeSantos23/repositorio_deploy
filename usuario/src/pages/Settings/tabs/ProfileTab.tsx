import { useEffect, useState, type ChangeEvent } from 'react';
import { EditOutlined } from '@ant-design/icons';
import { Alert, Select } from 'antd';
import { useUser } from '../../../hooks/useUser';
import UserAvatar from '../../../components/common/UserAvatar/UserAvatar';
import AvatarPickerModal from '../../../components/common/AvatarPickerModal/AvatarPickerModal';
import { maskCartaoSus, maskCPF, maskTelefone, somenteDigitos } from '../../../utils/masks';
import {
  atualizarProfissoesCidadao,
  confirmarTrocaEmailCidadao,
  confirmarVinculoCidadao,
  listarProfissoesEspeciais,
  solicitarTrocaEmailCidadao,
} from '../../../services/citizenService';

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  disabled?: boolean;
}

function Field({ label, value, onChange, type = 'text', disabled }: FieldProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(event.target.value);
  }

  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-gray-700">
        {label}
      </span>
      <input
        type={type}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-emerald-500 disabled:bg-gray-100 disabled:text-gray-500"
      />
    </label>
  );
}

function naoFazNada() {
  return;
}

function apenasNumeros(valor: string): string {
  return valor.replace(/\D/g, '');
}

function apenasDigitosSus(val: string): string {
  return apenasNumeros(val).slice(0, 15);
}

interface ProfissaoOpcao {
  id: number;
  nome: string;
}

function ProfileTab() {
  const { cpf, email } = useUser();
  return <ProfileForm key={`${cpf}|${email}`} />;
}

function ProfileForm() {
  const {
    firstName,
    lastName,
    fullName,
    cpf,
    email,
    phone,
    susCard,
    region,
    linkPending,
    updateProfile,
    refreshSession,
  } = useUser();

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [mensagemDeSucesso, setMensagemDeSucesso] = useState('');
  const [mensagemDeErro, setMensagemDeErro] = useState('');
  const [saving, setSaving] = useState(false);

  const [firstNameField, setFirstNameField] = useState(firstName);
  const [lastNameField, setLastNameField] = useState(lastName);
  const [emailField, setEmailField] = useState(email);
  const [phoneField, setPhoneField] = useState(phone ? maskTelefone(phone) : '');
  const [susCardField, setSusCardField] = useState(apenasDigitosSus(susCard));
  const [regionField, setRegionField] = useState(region);

  // Profissões especiais (GET /profissoes-especiais + PUT /cidadao/profissoes)
  const [profissoesDisponiveis, setProfissoesDisponiveis] = useState<ProfissaoOpcao[]>([]);
  const [profissoesSelecionadas, setProfissoesSelecionadas] = useState<number[]>([]);

  // Confirmação de vínculo pendente (POST /cidadao/vinculo/confirmar)
  const [vinculoCpf, setVinculoCpf] = useState(cpf ? maskCPF(cpf) : '');
  const [vinculoResponsavel, setVinculoResponsavel] = useState('');

  // Fluxo de troca de e-mail (/cidadao/email/solicitar + /cidadao/email/confirmar)
  const [emailPassword, setEmailPassword] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [awaitingEmailCode, setAwaitingEmailCode] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProfessions() {
      try {
        const raw = await listarProfissoesEspeciais();
        if (!active) return;
        const arr = Array.isArray(raw)
          ? raw
          : ((raw as Record<string, unknown>)?.profissoes as unknown[]) ??
            ((raw as Record<string, unknown>)?.items as unknown[]) ??
            [];
        const options = arr
          .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
          .map((i) => ({
            id: Number(i.id),
            nome: String(i.nome ?? i.titulo ?? i.descricao ?? ''),
          }))
          .filter((i) => !Number.isNaN(i.id) && i.nome);
        setProfissoesDisponiveis(options);
      } catch {
        /* catálogo opcional; não bloqueia edição de perfil */
      }
    }
    void loadProfessions();
    return () => {
      active = false;
    };
  }, []);

  function handleAlterarCartaoSus(valorDigitado: string) {
    setSusCardField(apenasDigitosSus(valorDigitado));
  }

  function handleAlterarTelefone(valorDigitado: string) {
    setPhoneField(maskTelefone(valorDigitado));
  }

  const emailChanged = emailField.trim() !== email.trim();

  async function handleConfirmarVinculo() {
    setMensagemDeErro('');
    setMensagemDeSucesso('');
    if (!vinculoCpf.trim() || !vinculoResponsavel.trim()) {
      setMensagemDeErro('Informe o CPF e o nome completo da mãe ou do pai.');
      return;
    }
    setSaving(true);
    try {
      const res = await confirmarVinculoCidadao({
        cpf: vinculoCpf,
        nome_mae_ou_pai: vinculoResponsavel,
      });
      await refreshSession();
      setMensagemDeSucesso(res?.mensagem ?? 'Vínculo confirmado com sucesso.');
    } catch (error) {
      setMensagemDeErro(
        error instanceof Error ? error.message : 'Não foi possível confirmar o vínculo.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSolicitarTrocaEmail() {
    setMensagemDeErro('');
    setMensagemDeSucesso('');
    if (!emailPassword) {
      setMensagemDeErro('Informe sua senha atual para alterar o e-mail.');
      return;
    }
    setSaving(true);
    try {
      const res = await solicitarTrocaEmailCidadao(emailField, emailPassword);
      setAwaitingEmailCode(true);
      setMensagemDeSucesso(
        res?.mensagem ?? 'Código de confirmação enviado para o novo e-mail.',
      );
    } catch (error) {
      setMensagemDeErro(
        error instanceof Error ? error.message : 'Não foi possível solicitar a troca de e-mail.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmarTrocaEmail() {
    setMensagemDeErro('');
    setMensagemDeSucesso('');
    if (emailCode.length !== 6) {
      setMensagemDeErro('Informe o código de 6 dígitos enviado para o novo e-mail.');
      return;
    }
    setSaving(true);
    try {
      const res = await confirmarTrocaEmailCidadao(emailCode);
      setAwaitingEmailCode(false);
      setEmailPassword('');
      setEmailCode('');
      await refreshSession();
      setMensagemDeSucesso(res?.mensagem ?? 'E-mail atualizado com sucesso.');
    } catch (error) {
      setMensagemDeErro(
        error instanceof Error ? error.message : 'Não foi possível confirmar o novo e-mail.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSave() {
    setMensagemDeSucesso('');
    setMensagemDeErro('');

    if (!firstNameField.trim()) {
      setMensagemDeErro('O primeiro nome é obrigatório.');
      return;
    }
    const phoneDigits = apenasNumeros(phoneField);
    if (phoneDigits && phoneDigits.length < 10) {
      setMensagemDeErro('Informe o telefone com DDD.');
      return;
    }
    if (susCardField && susCardField.length !== 15) {
      setMensagemDeErro('O Cartão SUS deve conter 15 números.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        firstName: firstNameField,
        lastName: lastNameField,
        email: emailField,
        phone: phoneField,
        susCard: susCardField,
        region: regionField,
      });
      if (profissoesSelecionadas.length > 0) {
        await atualizarProfissoesCidadao(profissoesSelecionadas);
      }
      setMensagemDeSucesso('Dados do perfil atualizados com sucesso.');
    } catch (error) {
      setMensagemDeErro(
        error instanceof Error ? error.message : 'Não foi possível atualizar o perfil.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold tracking-wide text-gray-800">Perfil</h2>

      {linkPending && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-semibold text-amber-900">
            Confirmação de vínculo pendente
          </p>
          <p className="mt-1 text-xs text-amber-800">
            Confirme sua titularidade informando seu CPF e o nome completo da mãe ou do pai.
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label="CPF"
              value={vinculoCpf}
              onChange={(v) => setVinculoCpf(maskCPF(v))}
            />
            <Field
              label="Nome completo da mãe ou do pai"
              value={vinculoResponsavel}
              onChange={setVinculoResponsavel}
            />
          </div>
          <button
            type="button"
            onClick={handleConfirmarVinculo}
            disabled={saving}
            className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
          >
            Confirmar vínculo
          </button>
        </div>
      )}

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
        <p className="font-semibold text-gray-900">{fullName || 'Usuário'}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Primeiro nome" value={firstNameField} onChange={setFirstNameField} />
        <Field label="Sobrenome" value={lastNameField} onChange={setLastNameField} />
        <Field label="CPF" value={cpf ? maskCPF(cpf) : ''} onChange={naoFazNada} disabled />
        <Field label="Email" value={emailField} onChange={setEmailField} type="email" />
        <Field label="Telefone" value={phoneField} onChange={handleAlterarTelefone} />
        <Field
          label="Cartão SUS"
          value={maskCartaoSus(susCardField)}
          onChange={handleAlterarCartaoSus}
        />
        <Field label="Região" value={regionField} onChange={setRegionField} />
        {profissoesDisponiveis.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-gray-700">
              Profissões especiais
            </span>
            <Select
              mode="multiple"
              className="w-full"
              placeholder="Selecione se aplicável"
              value={profissoesSelecionadas}
              onChange={setProfissoesSelecionadas}
              options={profissoesDisponiveis.map((p) => ({
                label: p.nome,
                value: p.id,
              }))}
            />
          </label>
        )}
      </div>

      {(emailChanged || awaitingEmailCode) && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-sm font-medium text-gray-800">Confirmação de alteração de e-mail</p>
          {!awaitingEmailCode ? (
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Field
                  label="Senha atual"
                  type="password"
                  value={emailPassword}
                  onChange={setEmailPassword}
                />
              </div>
              <button
                type="button"
                onClick={handleSolicitarTrocaEmail}
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                Enviar código ao novo e-mail
              </button>
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Field
                  label="Código de confirmação (6 dígitos)"
                  value={emailCode}
                  onChange={(val) => setEmailCode(somenteDigitos(val, 6))}
                />
              </div>
              <button
                type="button"
                onClick={handleConfirmarTrocaEmail}
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
              >
                Confirmar novo e-mail
              </button>
            </div>
          )}
        </div>
      )}

      {mensagemDeErro && (
        <Alert type="error" message={mensagemDeErro} showIcon className="mt-4" />
      )}

      {mensagemDeSucesso && (
        <p className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {mensagemDeSucesso}
        </p>
      )}

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Salvando...' : 'Salvar Alterações'}
        </button>
      </div>

      <AvatarPickerModal open={isPickerOpen} onClose={() => setIsPickerOpen(false)} />
    </div>
  );
}

export default ProfileTab;
