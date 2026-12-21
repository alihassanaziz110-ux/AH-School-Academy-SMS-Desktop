import { EntityType, LocalStorageAdapter, OfflineSyncEngine, OutboxItem } from '../../sync-engine/src';

const PREFIX = 'ah_sms_kacha_khuh_';
const API_URL_KEY = `${PREFIX}api_url`;

function getDefaultApiUrl(): string {
  // Inside Android/iOS Capacitor shell, localhost refers to the phone itself, so default to the campus LAN server IP
  const isCapacitor =
    typeof window !== 'undefined' &&
    (Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) ||
      window.location.protocol === 'capacitor:');
  return isCapacitor ? 'http://192.168.100.150:4000' : 'http://localhost:4000';
}

export function getSavedApiUrl(): string {
  return localStorage.getItem(API_URL_KEY) || getDefaultApiUrl();
}

export function saveApiUrl(url: string): void {
  const clean = url.trim().replace(/\/+$/, '') || getDefaultApiUrl();
  localStorage.setItem(API_URL_KEY, clean);
  syncEngine.setApiBaseUrl(clean);
}

export class BrowserLocalAdapter implements LocalStorageAdapter {
  getOutbox(): OutboxItem[] {
    const raw = localStorage.getItem(`${PREFIX}outbox`);
    return raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  }

  saveOutbox(items: OutboxItem[]): void {
    localStorage.setItem(`${PREFIX}outbox`, JSON.stringify(items));
  }

  getLastSyncedAt(): string {
    return localStorage.getItem(`${PREFIX}last_synced_at`) || '';
  }

  setLastSyncedAt(iso: string): void {
    localStorage.setItem(`${PREFIX}last_synced_at`, iso);
  }

  getEntityCollection<T>(entity: EntityType): T[] {
    const raw = localStorage.getItem(`${PREFIX}entity_${entity}`);
    return raw ? (JSON.parse(raw) as T[]) : [];
  }

  setEntityCollection<T>(entity: EntityType, items: T[]): void {
    localStorage.setItem(`${PREFIX}entity_${entity}`, JSON.stringify(items));
  }
}

export const localAdapter = new BrowserLocalAdapter();
export const syncEngine = new OfflineSyncEngine(localAdapter, getSavedApiUrl());
