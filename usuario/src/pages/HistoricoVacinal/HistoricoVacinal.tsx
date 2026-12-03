import { useEffect, useMemo, useState } from 'react';
import { Alert, Spin } from 'antd';
import CartaoVacinas from '../../components/Historico/CartaoVacinas';
import SemCadernetaCard from '../../components/booklet/SemCadernetaCard';
import { textoAtraso } from '../../utils/prazosVacinais';
import { formatMonthYear } from '../../utils/formatDate';
import { useUser } from '../../hooks/useUser';
import { ApiError } from '../../services/apiClient';
import {
  obterCadernetaCompleta,
  obterSituacaoCaderneta,
} from '../../services/citizenService';
import {
  hasRealBooklet,
  mapSituacaoVacinal,
  type SituacaoVacinalMapeada,
} from '../../utils/bookletMapper';

function HistoricoVacinal() {
  const { userName } = useUser();
  const [hasBooklet, setHasBooklet] = useState(false);
  const [situacao, setSituacao] = useState<SituacaoVacinalMapeada>({
    proximas: [],
    pendentes: [],
    atrasadas: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const allowNotFound = (err: unknown) => {
          if (err instanceof ApiError && err.status === 404) return null;
          throw err;
        };

        const [cadernetaRaw, situacaoRaw] = await Promise.all([
          obterCadernetaCompleta().catch(allowNotFound),
          obterSituacaoCaderneta().catch(allowNotFound),
        ]);
        if (!active) return;

        const bookletExists = hasRealBooklet(cadernetaRaw, situacaoRaw);
        setHasBooklet(bookletExists);
        setSituacao(
          bookletExists
            ? mapSituacaoVacinal(situacaoRaw)
            : { proximas: [], pendentes: [], atrasadas: [] },
        );
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar o histórico vacinal.',
          );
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

  const { proximas, pendentes, atrasadas } = useMemo(() => {
    const hoje = new Date();
    return {
      proximas: situacao.proximas.slice(0, 3).map((v) => ({
        id: v.id,
        nome: v.nome,
        info: `Prevista para ${formatMonthYear(v.dataPrevista)}`,
      })),
      pendentes: situacao.pendentes.map((v) => ({
        id: v.id,
        nome: v.nome,
        info: `Campanha até ${formatMonthYear(v.dataLimite)}`,
      })),
      atrasadas: situacao.atrasadas.map((v) => ({
        id: v.id,
        nome: v.nome,
        info: textoAtraso(v.dataLimite, hoje),
      })),
    };
  }, [situacao]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800">Olá, {userName}!</h1>
      <p className="mt-1 text-sm text-gray-500">
        Aqui estão suas próximas vacinas, as pendentes e as que estão em atraso
      </p>

      {error &&
  error !==
    'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.' && (
    <Alert type="error" message={error} showIcon />
  )}

      {loading ? (
        <div className="mt-8 flex justify-center py-8">
          <Spin />
        </div>
      ) : !hasBooklet && !error ? (
        <SemCadernetaCard />
      ) : (
        <div className="mt-6 flex flex-col gap-5">
          <CartaoVacinas
            titulo="PRÓXIMAS VACINAS"
            itens={proximas}
            textoVazio="Nenhuma vacina prevista por enquanto."
            atrasoAnimacao={0}
          />

          <CartaoVacinas
            titulo="VACINAS PENDENTES"
            itens={pendentes}
            comVerMais
            textoVazio="Você não tem vacinas pendentes."
            atrasoAnimacao={100}
          />

          <CartaoVacinas
            titulo="VACINAS EM ATRASO"
            itens={atrasadas}
            variante="atraso"
            comVerMais
            textoVazio="Você não tem vacinas em atraso."
            atrasoAnimacao={200}
          />
        </div>
      )}
    </div>
  );
}

export default HistoricoVacinal;
