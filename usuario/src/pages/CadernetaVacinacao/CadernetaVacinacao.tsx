import { useEffect, useMemo, useState } from 'react';
import { UserOutlined } from '@ant-design/icons';
import { Alert, Spin } from 'antd';
import { formatIsoDate } from '../../utils/formatDate';
import { calculateAge } from '../../utils/ageRules';
import { maskCPF, maskCartaoSus } from '../../utils/masks';
import { useUser } from '../../hooks/useUser';
import { ApiError } from '../../services/apiClient';
import {
  obterCadernetaCompleta,
  obterCondicoesCidadao,
} from '../../services/citizenService';
import { hasRealBooklet, mapBookletRecords } from '../../utils/bookletMapper';
import SemCadernetaCard from '../../components/booklet/SemCadernetaCard';
import VaccinationBookletView from '../../components/booklet/VaccinationBookletView';
import type { CadernetaCitizen, VaccinationRecord } from '../../types/caderneta';

type Tab = 'capa' | 'identificacao' | 'vacinas' | 'caderneta';

interface CitizenViewData extends CadernetaCitizen {
  age: string;
  priorityGroup: string;
}

const tabs: { id: Tab; label: string }[] = [
  { id: 'capa', label: 'Capa' },
  { id: 'identificacao', label: 'Identificação' },
  { id: 'vacinas', label: 'Vacinas aplicadas' },
  { id: 'caderneta', label: 'Caderneta' },
];

interface TabButtonProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
}

function TabButton({ label, isActive, onClick }: TabButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors ${
        isActive
          ? 'font-semibold text-emerald-600 underline underline-offset-4'
          : 'text-gray-500 hover:text-gray-700'
      }`}
    >
      {label}
    </button>
  );
}

function CapaContent() {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-3xl bg-emerald-200 px-8 py-14 text-center shadow-sm sm:px-16">
      <h2 className="text-xl font-bold tracking-wide text-gray-900 sm:text-2xl">
        CADERNETA DE VACINAÇÃO
      </h2>
      <p className="mt-4 max-w-md text-sm text-gray-700 sm:text-base">
        Documento digital oficial — registre, consulte e comprove sua imunização
        ao longo da vida.
      </p>
      <p className="mt-8 text-sm font-semibold text-gray-900">
        Vac+ · Plataforma Nacional de Imunização
      </p>
    </div>
  );
}

interface FieldProps {
  label: string;
  value: string;
}

function Field({ label, value }: FieldProps) {
  return (
    <div>
      <p className="text-sm font-semibold text-gray-900">{label}</p>
      <p className="mt-1 text-sm text-gray-500">{value}</p>
    </div>
  );
}

function IdentificacaoContent({ citizen }: { citizen: CitizenViewData }) {
  return (
    <div className="flex items-stretch gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:gap-8 sm:p-6">
      <div className="my-1 w-1.5 shrink-0 rounded-full bg-emerald-200" />

      <div className="flex flex-1 flex-col items-center gap-6 py-2 sm:flex-row sm:gap-10">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 sm:h-28 sm:w-28">
          <UserOutlined className="text-4xl text-emerald-700 sm:text-5xl" />
        </div>

        <div className="grid w-full grid-cols-1 gap-x-12 gap-y-5 sm:grid-cols-2">
          <Field label="Nome completo" value={citizen.name || 'Não informado'} />
          <Field label="CPF" value={citizen.cpf || 'Não informado'} />
          <Field label="Cartão do SUS" value={citizen.susCard || 'Não informado'} />
          <Field label="Data de Nascimento" value={citizen.birthDate || 'Não informado'} />
          <Field label="Idade" value={citizen.age || 'Não informada'} />
          <Field label="Grupo prioritário" value={citizen.priorityGroup} />
        </div>
      </div>
    </div>
  );
}

function VaccineCard({ record }: { record: VaccinationRecord }) {
  return (
    <li className="grid grid-cols-1 gap-3 rounded-xl border border-dashed border-emerald-200 p-4 sm:grid-cols-2 sm:gap-4">
      <div>
        <p className="text-sm font-semibold text-gray-900">{record.vacinaNome}</p>
        <p className="text-sm text-gray-900">{record.doseLabel}</p>
        <p className="mt-1 text-sm text-gray-500">Data: {formatIsoDate(record.data)}</p>
        <p className="text-sm text-gray-500">Lote: {record.lote || 'Não informado'}</p>
      </div>

      <div className="sm:pt-6">
        <p className="text-sm text-gray-500">Local: {record.unidade || 'Não informado'}</p>
        <p className="text-sm text-gray-500">
          Profissional: {record.profissional || 'Não informado'}
        </p>
      </div>
    </li>
  );
}

function VacinasContent({ records }: { records: VaccinationRecord[] }) {
  const applied = records
    .filter((record) => record.status === 'aplicada')
    .sort((a, b) => (b.data ?? '').localeCompare(a.data ?? ''));

  return (
    <div className="flex items-stretch gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:gap-6 sm:p-6">
      <div className="my-1 w-1.5 shrink-0 rounded-full bg-emerald-200" />

      <div className="flex-1">
        <p className="mb-4 text-sm font-semibold text-gray-900">
          {applied.length === 1
            ? '1 vacina aplicada'
            : `${applied.length} vacinas aplicadas`}
        </p>

        {applied.length === 0 ? (
          <p className="text-sm text-gray-500">
            Você ainda não tem vacinas aplicadas registradas.
          </p>
        ) : (
          <ul className="flex flex-col gap-4">
            {applied.map((record) => (
              <VaccineCard key={record.id} record={record} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

type Viewer = 'closed' | 'view' | 'print';

function CadernetaContent({
  citizen,
  records,
}: {
  citizen: CitizenViewData;
  records: VaccinationRecord[];
}) {
  const [viewer, setViewer] = useState<Viewer>('closed');
  const [notice, setNotice] = useState('');

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-stretch gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:gap-6 sm:p-6">
        <div className="my-1 w-1.5 shrink-0 rounded-full bg-emerald-200" />

        <div className="flex flex-1 flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Caderneta</h2>
            <p className="mt-1 text-sm text-gray-500">
              Documento com sua identificação e o histórico de vacinas aplicadas.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setNotice('');
              setViewer('view');
            }}
            className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            Visualizar
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6 px-1">
        <button
          type="button"
          onClick={() => {
            setNotice('Na janela de impressão, escolha “Salvar como PDF” como destino.');
            setViewer('print');
          }}
          className="text-sm font-medium text-emerald-600 underline underline-offset-2 hover:text-emerald-700"
        >
          Baixar PDF
        </button>
        <button
          type="button"
          onClick={() => {
            setNotice('');
            setViewer('print');
          }}
          className="text-sm text-gray-600 hover:text-gray-800"
        >
          Imprimir
        </button>
        <button
          type="button"
          onClick={() =>
            setNotice(
              'O compartilhamento por QR code não possui endpoint disponível nesta versão do servidor.',
            )
          }
          className="text-sm text-gray-600 hover:text-gray-800"
        >
          Compartilhar QR code
        </button>
      </div>

      {notice && (
        <p className="px-1 text-sm text-gray-500" role="status">
          {notice}
        </p>
      )}

      {viewer !== 'closed' && (
        <VaccinationBookletView
          key={viewer}
          citizen={citizen}
          records={records}
          autoPrint={viewer === 'print'}
          onClose={() => setViewer('closed')}
        />
      )}
    </div>
  );
}

function priorityGroupFromAge(ageYears: number): string {
  if (ageYears < 10) return 'Criança';
  if (ageYears < 20) return 'Adolescente';
  if (ageYears < 60) return 'Adulto';
  return 'Idoso';
}

function CadernetaVacinacao() {
  const [activeTab, setActiveTab] = useState<Tab>('capa');
  const [records, setRecords] = useState<VaccinationRecord[]>([]);
  const [hasBooklet, setHasBooklet] = useState(false);
  const [sensitiveCondition, setSensitiveCondition] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const { fullName, cpf, susCard, birthDate } = useUser();

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [cadernetaRaw, condicoesRes] = await Promise.allSettled([
          obterCadernetaCompleta(),
          obterCondicoesCidadao(),
        ]);
        if (!active) return;

        if (cadernetaRaw.status === 'fulfilled') {
          setError('');
          const bookletExists = hasRealBooklet(cadernetaRaw.value);
          setHasBooklet(bookletExists);
          setRecords(bookletExists ? mapBookletRecords(cadernetaRaw.value) : []);
        } else if (
          cadernetaRaw.reason instanceof ApiError &&
          cadernetaRaw.reason.status === 404
        ) {
          setError('');
          setHasBooklet(false);
          setRecords([]);
        } else {
          setError(
            cadernetaRaw.reason instanceof Error
              ? cadernetaRaw.reason.message
              : 'Não foi possível carregar sua caderneta de vacinação.',
          );
        }

        if (condicoesRes.status === 'fulfilled' && Array.isArray(condicoesRes.value)) {
          const labels = condicoesRes.value
            .map((c) =>
              c && typeof c === 'object'
                ? String((c as Record<string, unknown>).nome ?? (c as Record<string, unknown>).descricao ?? '')
                : '',
            )
            .filter(Boolean);
          if (labels.length > 0) setSensitiveCondition(labels.join(', '));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const citizen: CitizenViewData = useMemo(() => {
    const formattedBirth = birthDate
      ? formatIsoDate(birthDate.slice(0, 10), birthDate)
      : 'Não informado';
    const ageYears = formattedBirth.includes('/') ? calculateAge(formattedBirth) : 0;

    return {
      name: fullName || 'Cidadão',
      cpf: cpf ? maskCPF(cpf) : 'Não informado',
      susCard: susCard ? maskCartaoSus(susCard) : undefined,
      birthDate: formattedBirth,
      age: formattedBirth.includes('/') ? `${ageYears} anos` : 'Não informada',
      priorityGroup: sensitiveCondition ?? priorityGroupFromAge(ageYears),
      sensitiveCondition,
    };
  }, [fullName, cpf, susCard, birthDate, sensitiveCondition]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="inline-flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-gray-200 bg-white px-2 py-1 shadow-sm">
        {tabs.map((tab) => (
          <TabButton
            key={tab.id}
            label={tab.label}
            isActive={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          />
        ))}
      </div>

     {error &&
  error !==
    'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.' && (
    <Alert type="error" message={error} showIcon />
  )}

      {loading && activeTab !== 'capa' && activeTab !== 'identificacao' ? (
        <div className="flex justify-center py-8">
          <Spin />
        </div>
      ) : (
        <>
          {activeTab === 'capa' && <CapaContent />}
          {activeTab === 'identificacao' && <IdentificacaoContent citizen={citizen} />}
          {activeTab === 'vacinas' &&
            (!hasBooklet && !error ? (
              <SemCadernetaCard />
            ) : (
              <VacinasContent records={records} />
            ))}
          {activeTab === 'caderneta' &&
            (!hasBooklet && !error ? (
              <SemCadernetaCard />
            ) : (
              <CadernetaContent citizen={citizen} records={records} />
            ))}
        </>
      )}
    </div>
  );
}

export default CadernetaVacinacao;
