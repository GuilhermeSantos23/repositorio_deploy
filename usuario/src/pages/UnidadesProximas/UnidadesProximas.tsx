import { useEffect, useState } from 'react';
import { Slider, Segmented, Alert, Spin, Modal } from 'antd';
import {
  EnvironmentOutlined,
  ClockCircleOutlined,
  AimOutlined,
} from '@ant-design/icons';
import LeafletMap from '../../components/common/LeafletMap/LeafletMap';
import {
  obterUnidadesProximas,
  registrarLocalizacaoSessao,
} from '../../services/citizenService';

type UnitNetwork = 'publica' | 'privada';
type NetworkFilter = 'todas' | UnitNetwork;

interface Unit {
  id: string;
  name: string;
  network: UnitNetwork;
  distanceKm: number | null;
  latitude: number | null;
  longitude: number | null;
  address: string;
  hours: string;
  unavailableVaccines: string[];
}

const networkLabel: Record<UnitNetwork, string> = {
  publica: 'Pública',
  privada: 'Privada',
};

function formatAddress(item: Record<string, unknown>): string {
  const logradouro = typeof item.logradouro === 'string' ? item.logradouro.trim() : '';
  const numero =
    item.numero !== undefined && item.numero !== null ? String(item.numero).trim() : '';
  const bairro = typeof item.bairro === 'string' ? item.bairro.trim() : '';

  const streetPart = [logradouro, numero].filter(Boolean).join(', ');
  const full = [streetPart, bairro].filter(Boolean).join(' - ');
  if (full) return full;

  if (typeof item.endereco === 'string' && item.endereco.trim()) return item.endereco.trim();
  return 'Endereço não informado';
}

function extractVaccineTerms(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .split(/,|\s+e\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function deduplicateVaccines(vaccines: string[]): string[] {
  const seen = new Set<string>();
  const unique: { label: string; terms: string[] }[] = [];

  for (const raw of vaccines) {
    const trimmed = raw.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const key = trimmed
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ label: trimmed, terms: extractVaccineTerms(trimmed) });
  }

  return unique
    .filter(
      (item) =>
        !unique.some(
          (other) =>
            other !== item &&
            other.terms.length > item.terms.length &&
            item.terms.every((term) => other.terms.includes(term)),
        ),
    )
    .map((item) => item.label);
}

function parseCoordinate(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function mapUnits(payload: unknown): Unit[] {
  const rawList = Array.isArray(payload)
    ? payload
    : ((payload as Record<string, unknown>)?.unidades as unknown[]) ??
      ((payload as Record<string, unknown>)?.items as unknown[]) ??
      [];

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const rawNetwork = String(item.rede ?? '').toLowerCase();
      const network: UnitNetwork = rawNetwork.includes('priv') ? 'privada' : 'publica';

      const distRaw = item.distancia_km;
      const parsedDist =
        typeof distRaw === 'number'
          ? distRaw
          : typeof distRaw === 'string' && distRaw.trim() !== ''
            ? Number(distRaw)
            : NaN;
      const distanceKm = Number.isFinite(parsedDist) ? parsedDist : null;

      const indispRaw = item.estoque_indisponivel;
      const rawVaccines = Array.isArray(indispRaw)
        ? indispRaw
            .map((v) =>
              typeof v === 'string'
                ? v
                : String((v as Record<string, unknown>)?.nome ?? (v as Record<string, unknown>)?.vacina ?? ''),
            )
            .filter(Boolean)
        : [];
      const unavailableVaccines = deduplicateVaccines(rawVaccines);

      return {
        id: String(item.id ?? item.unidade_id ?? idx),
        name: String(item.nome ?? 'Unidade de Saúde'),
        network,
        distanceKm,
        latitude: parseCoordinate(item.latitude),
        longitude: parseCoordinate(item.longitude),
        address: formatAddress(item),
        hours:
          typeof item.horario_funcionamento === 'string' && item.horario_funcionamento.trim()
            ? item.horario_funcionamento.trim()
            : 'Horário não informado',
        unavailableVaccines,
      };
    });
}

function UnidadesProximas() {
  const [maxDistance, setMaxDistance] = useState(50);
  const [networkFilter, setNetworkFilter] = useState<NetworkFilter>('todas');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [locationMessage, setLocationMessage] = useState('');
  const [selectedUnitForStock, setSelectedUnitForStock] = useState<Unit | null>(null);

  useEffect(() => {
    if (!coords) return;
    const currentCoords = coords;

    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const raw = await obterUnidadesProximas({
          latitude: currentCoords.latitude,
          longitude: currentCoords.longitude,
          raioKm: maxDistance,
        });
        if (active) setUnits(mapUnits(raw));
      } catch (err) {
        if (active) {
          setUnits([]);
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível buscar as unidades próximas.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [coords, maxDistance]);

  const filteredUnits = units.filter((unit) => {
    const withinDistance = unit.distanceKm === null || unit.distanceKm <= maxDistance;
    const matchesNetwork = networkFilter === 'todas' || unit.network === networkFilter;
    return withinDistance && matchesNetwork;
  });

  function handleUseLocation() {
    if (!navigator.geolocation) {
      setLocationMessage('Seu navegador não suporta localização.');
      return;
    }

    setError('');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setCoords({ latitude, longitude });
        setLocationMessage(
          `Localização capturada (${latitude.toFixed(4)}, ${longitude.toFixed(4)}).`,
        );
        void registrarLocalizacaoSessao(latitude, longitude).catch(() => {
          /* falha no registro opcional não impede a consulta de unidades próximas */
        });
      },
      () => {
        setLocationMessage(
          'Para acessar esta funcionalidade, permita o acesso à sua localização.',
        );
      },
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800">
        Encontre vacinas perto de você
      </h1>
      <p className="mt-1 text-sm text-gray-500">
        Veja em tempo real quais vacinas estão disponíveis nas unidades
        próximas.
      </p>

      <div className="mt-6 rounded-lg border border-gray-100 bg-white p-5 shadow-sm">
        <button
          type="button"
          onClick={handleUseLocation}
          className="flex items-center gap-2 rounded-lg bg-emerald-300 px-4 py-2 text-sm font-semibold text-emerald-950 transition-colors hover:bg-emerald-400"
        >
          <AimOutlined />
          Usar minha localização
        </button>

        {locationMessage && (
          <Alert
            type="info"
            message={locationMessage}
            showIcon
            className="mt-3"
          />
        )}

        {error && (
          <Alert
            type="error"
            message={error}
            showIcon
            className="mt-3"
          />
        )}

        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">
              Distância máxima: {maxDistance} km
            </p>
            <Slider
              min={1}
              max={50}
              value={maxDistance}
              onChange={setMaxDistance}
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-gray-700">
              Tipo de unidade
            </p>
            <Segmented
              value={networkFilter}
              onChange={(value) => setNetworkFilter(value as NetworkFilter)}
              options={[
                { label: 'Todas', value: 'todas' },
                { label: 'Pública', value: 'publica' },
                { label: 'Privada', value: 'privada' },
              ]}
            />
          </div>
        </div>
      </div>

      {coords && (
        <div className="mt-6 rounded-lg border border-gray-100 bg-white p-3 shadow-sm">
          <LeafletMap userCoords={coords} units={filteredUnits} />
        </div>
      )}

      {loading ? (
        <div className="mt-8 flex justify-center py-8">
          <Spin />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredUnits.map((unit) => {
            const previewVaccines = unit.unavailableVaccines.slice(0, 3);
            const remainingCount = unit.unavailableVaccines.length - 3;

            return (
              <div
                key={unit.id}
                className="rounded-lg border border-gray-100 bg-white p-5 shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-500">
                      {networkLabel[unit.network]}
                    </span>
                    <span className="text-xs font-semibold text-gray-500">
                      {unit.distanceKm !== null
                        ? `${unit.distanceKm.toFixed(1)}km`
                        : 'Distância não informada'}
                    </span>
                  </div>

                  <h2 className="mt-2 text-base font-bold text-gray-900">
                    {unit.name}
                  </h2>

                  <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
                    <EnvironmentOutlined />
                    {unit.address}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
                    <ClockCircleOutlined />
                    {unit.hours}
                  </p>

                  <p className="mt-3 text-xs font-medium text-gray-500">
                    Estoque indisponível
                  </p>
                  <div className="mt-1 text-xs font-medium text-red-500">
                    {previewVaccines.length > 0 ? (
                      <span>
                        {previewVaccines.join(' · ')}
                        {remainingCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedUnitForStock(unit)}
                            className="ml-1.5 inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100"
                            aria-label={`Ver todas as ${unit.unavailableVaccines.length} vacinas indisponíveis`}
                          >
                            +{remainingCount}
                          </button>
                        )}
                      </span>
                    ) : (
                      'Nenhuma vacina em falta'
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {!coords && !error && (
            <p className="text-sm text-gray-500 sm:col-span-2">
              Clique em &quot;Usar minha localização&quot; para buscar unidades próximas.
            </p>
          )}

          {coords && filteredUnits.length === 0 && !error && (
            <p className="text-sm text-gray-500 sm:col-span-2">
              Nenhuma unidade encontrada com os filtros selecionados.
            </p>
          )}
        </div>
      )}

      <Modal
        open={Boolean(selectedUnitForStock)}
        onCancel={() => setSelectedUnitForStock(null)}
        footer={null}
        title={
          selectedUnitForStock
            ? `Estoque indisponível — ${selectedUnitForStock.name}`
            : 'Estoque indisponível'
        }
        centered
      >
        <ul className="mt-2 space-y-1.5 text-sm text-gray-700">
          {selectedUnitForStock?.unavailableVaccines.map((vaccine) => (
            <li key={vaccine}>{vaccine}</li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}

export default UnidadesProximas;
