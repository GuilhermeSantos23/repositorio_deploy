import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertContext,
  type AlertData,
  type NotificationItem,
} from './alertContext';
import { useUser } from '../hooks/useUser';
import {
  marcarNotificacaoLida,
  marcarTodasNotificacoesLidas,
  obterAlertasSurtos,
  obterCampanhasAtivas,
  obterContagemNotificacoes,
  obterNotificacoes,
} from '../services/citizenService';
import { mapCampanhasAtivas, type CampanhaAtiva } from '../utils/campaignMapper';

interface AlertProviderProps {
  children: ReactNode;
}

type AnyObj = Record<string, unknown>;

function parseDateOrNull(raw: unknown): Date | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const dt = new Date(raw);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function parseNumericId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function mapFirstAlert(payload: unknown): AlertData | null {
  let items: AnyObj[] = [];
  if (Array.isArray(payload)) {
    items = payload.filter((i) => i && typeof i === 'object') as AnyObj[];
  } else if (payload && typeof payload === 'object') {
    const obj = payload as AnyObj;
    const arr = obj.alertas ?? obj.items ?? obj.surtos;
    if (Array.isArray(arr)) {
      items = arr.filter((i) => i && typeof i === 'object') as AnyObj[];
    }
  }

  if (items.length === 0) return null;
  const first = items[0];

  const type =
    (typeof first.tipo === 'string' && first.tipo.trim()) ||
    (typeof first.categoria === 'string' && first.categoria.trim()) ||
    '';
  const title =
    (typeof first.titulo === 'string' && first.titulo.trim()) ||
    (typeof first.doenca === 'string' && first.doenca.trim()) ||
    (typeof first.nome === 'string' && first.nome.trim()) ||
    '';
  const description =
    (typeof first.descricao === 'string' && first.descricao.trim()) ||
    (typeof first.mensagem === 'string' && first.mensagem.trim()) ||
    '';
  if (!title && !description) return null;

  return {
    type,
    title,
    description,
    issuedAt: parseDateOrNull(first.emitido_em ?? first.criado_em ?? first.data),
  };
}

function mapNotifications(
  payload: unknown,
  campaignsById: Map<number, CampanhaAtiva>,
): NotificationItem[] {
  const arr = Array.isArray(payload)
    ? payload
    : ((payload as AnyObj)?.notificacoes as unknown[]) ??
      ((payload as AnyObj)?.items as unknown[]) ??
      [];

  return arr
    .filter((i): i is AnyObj => Boolean(i && typeof i === 'object'))
    .map((item, idx) => {
      const refTipo = typeof item.referencia_tipo === 'string' ? item.referencia_tipo.toLowerCase() : '';
      const campaignId =
        parseNumericId(item.campanha_id ?? item.campaign_id) ??
        (refTipo === 'campanha' ? parseNumericId(item.referencia_id) : null);

      const campaign =
        campaignId !== null ? (campaignsById.get(campaignId) ?? null) : null;

      return {
        id: parseNumericId(item.id) ?? idx + 1,
        title: typeof item.titulo === 'string' ? item.titulo.trim() : typeof item.title === 'string' ? item.title.trim() : '',
        message:
          typeof item.mensagem === 'string'
            ? item.mensagem.trim()
            : typeof item.descricao === 'string'
              ? item.descricao.trim()
              : typeof item.message === 'string'
                ? item.message.trim()
                : '',
        read: Boolean(item.lida ?? item.read ?? false),
        createdAt: parseDateOrNull(item.criado_em ?? item.data ?? item.created_at),
        campaignId,
        campaign,
      };
    });
}

function AlertProvider({ children }: AlertProviderProps) {
  const { isAuthenticated } = useUser();
  const [alert, setAlert] = useState<AlertData | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isAlertVisible, setIsAlertVisible] = useState(false);
  const [hasUnreadNotification, setHasUnreadNotification] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let active = true;
    async function loadAlerts() {
      const [alertRes, countRes, listRes, campaignsRes] = await Promise.allSettled([
        obterAlertasSurtos(),
        obterContagemNotificacoes(),
        obterNotificacoes(),
        obterCampanhasAtivas(),
      ]);

      if (!active) return;

      const campaignsById = new Map<number, CampanhaAtiva>();
      if (campaignsRes.status === 'fulfilled') {
        for (const c of mapCampanhasAtivas(campaignsRes.value)) {
          if (c.id !== null) campaignsById.set(c.id, c);
        }
      }

      if (alertRes.status === 'fulfilled') {
        const mapped = mapFirstAlert(alertRes.value);
        setAlert(mapped);
        setIsAlertVisible(Boolean(mapped));
      } else {
        setAlert(null);
        setIsAlertVisible(false);
      }

      if (listRes.status === 'fulfilled') {
        setNotifications(mapNotifications(listRes.value, campaignsById));
      }

      if (countRes.status === 'fulfilled') {
        setHasUnreadNotification(countRes.value > 0);
      }
    }

    void loadAlerts();
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  function closeAlert() {
    setIsAlertVisible(false);
  }

  function markAlertAsRead() {
    setIsAlertVisible(false);
    setHasUnreadNotification(false);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (isAuthenticated) {
      void marcarTodasNotificacoesLidas().catch(() => {
        /* silencia falha eventual ao marcar como lida no sino */
      });
    }
  }

  function markNotificationAsRead(id: number) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
    );
    if (isAuthenticated) {
      void marcarNotificacaoLida(id).catch(() => {
        /* silencia falha eventual */
      });
    }
  }

  return (
    <AlertContext.Provider
      value={{
        alert: isAuthenticated ? alert : null,
        notifications: isAuthenticated ? notifications : [],
        isAlertVisible: isAuthenticated && isAlertVisible,
        hasUnreadNotification: isAuthenticated && hasUnreadNotification,
        closeAlert,
        markAlertAsRead,
        markNotificationAsRead,
      }}
    >
      {children}
    </AlertContext.Provider>
  );
}

export default AlertProvider;
