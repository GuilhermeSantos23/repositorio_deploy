import { useEffect, useState } from 'react';
import { DesktopOutlined, MobileOutlined } from '@ant-design/icons';
import { Alert, Spin, Tag } from 'antd';
import {
  listarDispositivosConectados,
  type DispositivoConectadoApi,
} from '../../../services/authService';

interface ConnectedDevice {
  id: string;
  deviceType: string;
  browser: string;
  operatingSystem: string;
  firstSeenAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
  revocationStatus: 'Ativo' | 'Revogado' | 'Não informado';
  isMobile: boolean;
}

function formatDateTime(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'Não informado';
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime())
    ? raw
    : dt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function getRevocationStatus(item: DispositivoConectadoApi): ConnectedDevice['revocationStatus'] {
  const normalizedStatus = item.status?.trim().toLowerCase();
  if (item.revogado === true || Boolean(item.revogado_em) || item.ativo === false || normalizedStatus === 'revogado') {
    return 'Revogado';
  }
  if (item.revogado === false || item.ativo === true || normalizedStatus === 'ativo') {
    return 'Ativo';
  }
  return 'Não informado';
}

function mapDevice(item: DispositivoConectadoApi, index: number): ConnectedDevice {
  const deviceType = item.tipo_dispositivo ?? item.tipo ?? item.dispositivo ?? item.nome ?? 'Não informado';
  const rawHint = `${deviceType} ${item.sistema_operacional ?? item.os ?? ''}`.toLowerCase();
  const isMobile =
    rawHint.includes('mobile') ||
    rawHint.includes('celular') ||
    rawHint.includes('smartphone') ||
    rawHint.includes('android') ||
    rawHint.includes('iphone') ||
    rawHint.includes('ipad');

  return {
    id: String(item.id ?? index),
    deviceType,
    browser: item.navegador ?? item.browser ?? 'Não informado',
    operatingSystem: item.sistema_operacional ?? item.os ?? 'Não informado',
    firstSeenAt: formatDateTime(item.primeiro_registro ?? item.criado_em),
    lastActiveAt: formatDateTime(item.ultimo_acesso),
    isCurrent: Boolean(item.atual ?? item.dispositivo_atual),
    revocationStatus: getRevocationStatus(item),
    isMobile,
  };
}

function DeviceTab() {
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
      <h2 className="text-sm font-bold tracking-wide text-gray-800">Dispositivos Conectados</h2>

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
              className="flex flex-col gap-3 rounded-lg border border-gray-100 p-4 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                  {device.isMobile ? <MobileOutlined /> : <DesktopOutlined />}
                </span>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-gray-900">
                      {device.deviceType} · {device.browser}
                    </p>
                    {device.isCurrent && <Tag color="green">Dispositivo atual</Tag>}
                    {device.revocationStatus !== 'Não informado' && (
                      <Tag color={device.revocationStatus === 'Revogado' ? 'red' : 'default'}>
                        {device.revocationStatus}
                      </Tag>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    Sistema operacional: {device.operatingSystem}
                  </p>
                  <p className="text-xs text-gray-500">
                    Primeiro registro: {device.firstSeenAt} · Último acesso: {device.lastActiveAt}
                  </p>
                  {device.revocationStatus === 'Não informado' && (
                    <p className="text-xs text-gray-500">
                      Situação de revogação: Não informado
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default DeviceTab;
