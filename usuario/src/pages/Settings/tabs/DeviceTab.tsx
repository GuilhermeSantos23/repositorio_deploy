import { useEffect, useState } from 'react';
import { DesktopOutlined, MobileOutlined } from '@ant-design/icons';
import { Alert, Spin } from 'antd';
import {
  listarDispositivosConectados,
  type DispositivoConectadoApi,
} from '../../../services/authService';

interface ConnectedDevice {
  id: string;
  name: string;
  browser: string;
  location: string;
  lastActive: string;
  type: 'desktop' | 'mobile';
}

function mapDevice(item: DispositivoConectadoApi, index: number): ConnectedDevice {
  const rawType = (item.tipo ?? item.dispositivo ?? '').toLowerCase();
  const isMobile =
    rawType.includes('mobile') ||
    rawType.includes('android') ||
    rawType.includes('iphone') ||
    rawType.includes('ipad');

  const lastRaw = item.ultimo_acesso ?? item.criado_em;
  let lastActive = 'Recente';
  if (item.atual) {
    lastActive = 'agora';
  } else if (lastRaw) {
    const dt = new Date(lastRaw);
    lastActive = Number.isNaN(dt.getTime())
      ? lastRaw
      : dt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  return {
    id: String(item.id ?? index),
    name: item.nome ?? item.dispositivo ?? item.sistema_operacional ?? 'Dispositivo',
    browser: item.navegador ?? item.browser ?? 'Navegador',
    location: item.localizacao ?? item.cidade ?? item.ip ?? 'Localização não informada',
    lastActive,
    type: isMobile ? 'mobile' : 'desktop',
  };
}

function DevicesTab() {
  const [devices, setDevices] = useState<ConnectedDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const list = await listarDispositivosConectados();
        if (active) setDevices(list.map(mapDevice));
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os dispositivos conectados.',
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

  return (
    <div className="rounded-lg border border-gray-100 bg-white p-5 shadow-sm">
      <h2 className="text-sm font-bold tracking-wide text-gray-800">
        Dispositivos Conectados
      </h2>

      {loading && (
        <div className="mt-6 flex justify-center py-6">
          <Spin />
        </div>
      )}

      {!loading && error && (
        <Alert type="error" message={error} showIcon className="mt-4" />
      )}

      {!loading && !error && devices.length === 0 && (
        <p className="mt-4 text-sm text-gray-500">
          Nenhum dispositivo conectado encontrado.
        </p>
      )}

      {!loading && !error && devices.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {devices.map((device) => (
            <li
              key={device.id}
              className="flex items-center gap-3 rounded-lg border border-gray-100 p-4"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                {device.type === 'desktop' ? <DesktopOutlined /> : <MobileOutlined />}
              </span>
              <div>
                <p className="text-sm font-medium text-gray-900">
                  {device.name} · {device.browser}
                </p>
                <p className="text-sm text-gray-500">
                  {device.location} · {device.lastActive}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default DevicesTab;
