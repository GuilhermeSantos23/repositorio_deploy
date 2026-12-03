import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExclamationCircleFilled, CalendarOutlined } from '@ant-design/icons';
import { Alert } from 'antd';
import { useAlert } from '../../hooks/useAlert';
import { useUser } from '../../hooks/useUser';
import { ApiError } from '../../services/apiClient';
import {
  obterCadernetaCompleta,
  obterCampanhasAtivas,
  obterSituacaoCaderneta,
} from '../../services/citizenService';
import {
  hasRealBooklet,
  mapBookletRecords,
  mapSituacaoVacinal,
} from '../../utils/bookletMapper';
import { mapCampanhasAtivas, type CampanhaAtiva } from '../../utils/campaignMapper';
import mascote from '../../assets/mascote.png';

interface SummaryState {
  dosesRecebidas: number;
  dosesPendentes: number;
  proximaDoseRecomendada: string;
  statusImunizacao: string;
}

function Home() {
  const { userName, linkPending } = useUser();
  const { alert } = useAlert();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [campanhas, setCampanhas] = useState<CampanhaAtiva[]>([]);
  const [summary, setSummary] = useState<SummaryState>({
    dosesRecebidas: 0,
    dosesPendentes: 0,
    proximaDoseRecomendada: '-------',
    statusImunizacao: '-------',
  });

  useEffect(() => {
    let active = true;
    async function loadSummary() {
      setLoading(true);
      setError('');
      try {
        const allowNotFound = (err: unknown) => {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        };

        const [cadernetaRaw, situacaoRaw, campanhasRes] = await Promise.all([
          obterCadernetaCompleta().catch(allowNotFound),
          obterSituacaoCaderneta().catch(allowNotFound),
          obterCampanhasAtivas().catch(() => null),
        ]);
        if (!active) return;

        const records = mapBookletRecords(cadernetaRaw);
        const situacao = mapSituacaoVacinal(situacaoRaw);
        const hasBooklet = hasRealBooklet(cadernetaRaw, situacaoRaw);

        if (campanhasRes) {
          setCampanhas(mapCampanhasAtivas(campanhasRes));
        }

        if (!hasBooklet) {
          setSummary({
            dosesRecebidas: 0,
            dosesPendentes: 0,
            proximaDoseRecomendada: '-------',
            statusImunizacao: '-------',
          });
          return;
        }

        const dosesRecebidas =
          situacao.dosesRecebidas ??
          records.filter((r) => r.status === 'aplicada').length;
        const totalPendentes =
          situacao.dosesPendentes ??
          situacao.pendentes.length + situacao.atrasadas.length;
        const proximaDoseRecomendada =
          situacao.proximaDoseRecomendada ??
          situacao.atrasadas[0]?.nome ??
          situacao.pendentes[0]?.nome ??
          situacao.proximas[0]?.nome ??
          'Nenhuma';

        const hasSufficientData =
          records.length > 0 ||
          (situacao.dosesRecebidas ?? 0) > 0 ||
          situacao.proximas.length > 0 ||
          situacao.pendentes.length > 0 ||
          situacao.atrasadas.length > 0;

        let statusImunizacao = '-------';
        if (situacao.atrasadas.length > 0 || situacao.pendentes.length > 0) {
          statusImunizacao = 'Em atraso';
        } else if (situacao.statusImunizacao) {
          const normalized = situacao.statusImunizacao.toLowerCase();
          if (normalized.includes('atras') || normalized.includes('pend')) {
            statusImunizacao = 'Em atraso';
          } else if (hasSufficientData) {
            statusImunizacao = situacao.statusImunizacao;
          }
        } else if (hasSufficientData) {
          statusImunizacao = 'Em dia';
        }

        setSummary({
          dosesRecebidas,
          dosesPendentes: totalPendentes,
          proximaDoseRecomendada,
          statusImunizacao,
        });
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar o resumo vacinal.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSummary();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <p className="text-sm text-gray-500">Sua área Vac+</p>
      <h1 className="text-2xl font-bold text-gray-800">Olá, {userName}!</h1>
      <p className="mt-1 text-sm text-gray-500">
        Acompanhe sua caderneta, próximas doses, alertas de surtos e atalhos
        rápidos.
      </p>

         {error &&
        error !==
          'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.' && (
          <Alert
            type="error"
            message={error}
            showIcon
            className="mt-4"
          />
        )}

      {linkPending && (
        <Alert
          type="warning"
          showIcon
          className="mt-4"
          message="Seu vínculo cadastral está pendente de confirmação."
          description={
            <Link to="/configuracoes" className="font-medium text-emerald-700 underline">
              Confirmar vínculo em Configurações
            </Link>
          }
        />
      )}

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Link
          to="/caderneta-vacinacao"
          className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
        >
          <p className="text-xs font-medium text-gray-500">Doses recebidas</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">
            {loading ? '...' : summary.dosesRecebidas}
          </p>
        </Link>

        <Link
          to="/historico-vacinal"
          className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
        >
          <p className="text-xs font-medium text-gray-500">Doses pendentes</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">
            {loading ? '...' : summary.dosesPendentes}
          </p>
        </Link>

        <Link
          to="/historico-vacinal"
          className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
        >
          <p className="text-xs font-medium text-gray-500">
            Próxima dose recomendada
          </p>
          <p className="mt-2 text-lg font-bold text-red-600">
            {loading ? '...' : summary.proximaDoseRecomendada}
          </p>
        </Link>

        <Link
          to="/historico-vacinal"
          className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
        >
          <p className="text-xs font-medium text-gray-500">
            Status da imunização
          </p>
          <p
            className={`mt-2 text-lg font-bold ${summary.statusImunizacao === 'Em atraso'
              ? 'text-red-600'
              : summary.statusImunizacao === '-------'
                ? 'text-gray-500'
                : 'text-emerald-600'
              }`}
          >
            {loading ? '...' : summary.statusImunizacao}
          </p>
        </Link>
      </div>

      <div className="mt-6 flex flex-col items-center gap-5 sm:flex-row">
        <img src={mascote} alt="Mascote Vac+" className="h-32 w-auto" />

        {alert ? (
          <div className="flex-1 rounded-lg border border-orange-300 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-bold text-gray-900">
                <ExclamationCircleFilled className="text-orange-500" />
                ALERTA
              </span>
              {alert.issuedAt && (
                <span className="flex items-center gap-1 text-xs text-gray-400">
                  <CalendarOutlined />
                  Emitido em {alert.issuedAt.toLocaleDateString('pt-BR')}
                </span>
              )}
            </div>

            <p className="mt-1 text-sm text-gray-700">
              {alert.type} ·{' '}
              <span className="font-semibold">{alert.title}</span>
            </p>

            <p className="mt-2 text-sm text-gray-600">{alert.description}</p>
          </div>
        ) : (
          <div className="flex-1 rounded-lg border border-gray-100 bg-white p-5 text-center text-sm text-gray-500 shadow-sm">
            Nenhum alerta de surtos até o momento
          </div>
        )}
      </div>

      {campanhas.length > 0 && (
        <div className="mt-6 flex flex-col gap-4">
          {campanhas.map((campanha, idx) => (
            <div
              key={campanha.id ?? idx}
              className="flex items-start justify-between gap-4 rounded-lg border border-gray-100 bg-white p-5 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                {campanha.titulo && (
                  <h2 className="text-sm font-bold text-gray-900">
                    {campanha.titulo}
                  </h2>
                )}
                {campanha.publicoAlvo && (
                  <p className="mt-1 text-sm text-gray-700">
                    <span className="font-medium">Público-alvo:</span> {campanha.publicoAlvo}
                  </p>
                )}
                {campanha.unidade && (
                  <p className="mt-0.5 text-sm text-gray-700">
                    <span className="font-medium">Unidade responsável:</span> {campanha.unidade}
                  </p>
                )}
                {campanha.descricao && (
                  <p className="mt-2 text-sm text-gray-600">{campanha.descricao}</p>
                )}
              </div>

              {(campanha.dataInicio || campanha.dataFim) && (
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-gray-500">
                  {campanha.dataInicio && (
                    <span className="flex items-center gap-1">
                      <CalendarOutlined />
                      Data início: {campanha.dataInicio}
                    </span>
                  )}
                  {campanha.dataFim && (
                    <span className="flex items-center gap-1">
                      <CalendarOutlined />
                      Data fim: {campanha.dataFim}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Home;