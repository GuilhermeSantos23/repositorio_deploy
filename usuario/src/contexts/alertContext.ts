import { createContext } from 'react';
import type { CampanhaAtiva } from '../utils/campaignMapper';

export interface AlertData {
  type: string;
  title: string;
  description: string;
  issuedAt: Date | null;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  read: boolean;
  createdAt: Date | null;
  campaignId: number | null;
  campaign: CampanhaAtiva | null;
}

export interface AlertContextValue {
  alert: AlertData | null;
  notifications: NotificationItem[];
  isAlertVisible: boolean;
  hasUnreadNotification: boolean;
  closeAlert: () => void;
  markAlertAsRead: () => void;
  markNotificationAsRead: (id: number) => void;
}

export const AlertContext = createContext<AlertContextValue | undefined>(
  undefined,
);
