export type Role =
  | 'SUPER_ADMIN'
  | 'ADMIN_CLERK'
  | 'TEACHER'
  | 'STUDENT_PARENT'
  | 'ACCOUNTANT';

export type SyncStatus = 'PENDING' | 'SYNCED' | 'CONFLICT';
export type SyncOperation = 'CREATE' | 'UPDATE' | 'DELETE';

export type EntityType =
  | 'classes'
  | 'students'
  | 'staff'
  | 'timetable'
  | 'payroll_records'
  | 'families'
  | 'fee_structures'
  | 'fee_vouchers'
  | 'fee_payments'
  | 'expenses'
  | 'attendance_records'
  | 'notifications'
  | 'events'
  | 'campus_about_leadership'
  | 'homework'
  | 'exam_marks';

export interface OutboxItem<T = Record<string, unknown>> {
  idempotency_key: string;
  entity_type: EntityType;
  entity_id: string;
  operation: SyncOperation;
  payload: T;
  base_version: number;
  client_timestamp: string;
  sync_status: SyncStatus;
  conflict_reason?: string;
}

export interface SyncPushResult {
  idempotency_key: string;
  status: 'SYNCED' | 'CONFLICT' | 'REJECTED';
  server_version?: number;
  reason?: string;
}

export interface SyncPullResponse {
  server_time: string;
  changes: Record<EntityType, Array<Record<string, unknown> & { id: string; version: number; updated_at: string }>>;
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function generateOfflineCode(prefix: string, seqHint: number, isOnline: boolean): string {
  const padded = String(seqHint).padStart(3, '0');
  return isOnline ? `${prefix}-${padded}` : `${prefix}-OFF-${padded}`;
}

export interface LocalStorageAdapter {
  getOutbox(): OutboxItem[];
  saveOutbox(items: OutboxItem[]): void;
  getLastSyncedAt(): string;
  setLastSyncedAt(iso: string): void;
  getEntityCollection<T>(entity: EntityType): T[];
  setEntityCollection<T>(entity: EntityType, items: T[]): void;
}

export class OfflineSyncEngine {
  constructor(private adapter: LocalStorageAdapter, private apiBaseUrl: string) {}

  setApiBaseUrl(url: string): void {
    this.apiBaseUrl = url.replace(/\/+$/, '');
  }

  getApiBaseUrl(): string {
    return this.apiBaseUrl;
  }

  enqueue(
    entity_type: EntityType,
    entity_id: string,
    operation: SyncOperation,
    payload: Record<string, unknown>,
    base_version = 1
  ): OutboxItem {
    const item: OutboxItem = {
      idempotency_key: generateUUID(),
      entity_type,
      entity_id,
      operation,
      payload,
      base_version,
      client_timestamp: new Date().toISOString(),
      sync_status: 'PENDING',
    };
    const outbox = this.adapter.getOutbox();
    outbox.push(item);
    this.adapter.saveOutbox(outbox);
    return item;
  }

  getPendingCount(): number {
    return this.adapter.getOutbox().filter((i) => i.sync_status === 'PENDING').length;
  }

  getConflictCount(): number {
    return this.adapter.getOutbox().filter((i) => i.sync_status === 'CONFLICT').length;
  }

  async syncNow(token: string): Promise<{ pushed: number; conflicts: number; pulled: number }> {
    const outbox = this.adapter.getOutbox();
    const pending = outbox.filter((i) => i.sync_status === 'PENDING');
    let pushed = 0;
    let conflicts = 0;

    if (pending.length > 0) {
      const res = await fetch(`${this.apiBaseUrl}/api/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ items: pending }),
      });
      if (!res.ok) {
        throw new Error(`Sync push failed: ${res.status}`);
      }
      const data = (await res.json()) as { results: SyncPushResult[] };
      const resultMap = new Map(data.results.map((r) => [r.idempotency_key, r]));

      const updatedOutbox = outbox.map((item) => {
        const r = resultMap.get(item.idempotency_key);
        if (!r) return item;
        if (r.status === 'SYNCED') {
          pushed++;
          return { ...item, sync_status: 'SYNCED' as SyncStatus };
        }
        conflicts++;
        return { ...item, sync_status: 'CONFLICT' as SyncStatus, conflict_reason: r.reason };
      });
      this.adapter.saveOutbox(updatedOutbox.filter((i) => i.sync_status !== 'SYNCED'));
    }

    const since = this.adapter.getLastSyncedAt();
    const pullRes = await fetch(`${this.apiBaseUrl}/api/sync/pull?since=${encodeURIComponent(since)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!pullRes.ok) {
      throw new Error(`Sync pull failed: ${pullRes.status}`);
    }
    const pullData = (await pullRes.json()) as SyncPullResponse;
    let pulled = 0;
    const pendingIds = new Set(
      this.adapter
        .getOutbox()
        .filter((i) => i.sync_status !== 'SYNCED')
        .map((i) => `${i.entity_type}:${i.entity_id}`)
    );

    (Object.keys(pullData.changes) as EntityType[]).forEach((entity) => {
      const remoteItems = pullData.changes[entity] || [];
      if (remoteItems.length === 0) return;
      const localItems = this.adapter.getEntityCollection<Record<string, unknown> & { id: string }>(entity);
      const localMap = new Map(localItems.map((l) => [l.id, l]));
      for (const remote of remoteItems) {
        if (!pendingIds.has(`${entity}:${remote.id}`)) {
          localMap.set(remote.id, remote);
          pulled++;
        }
      }
      this.adapter.setEntityCollection(entity, Array.from(localMap.values()));
    });

    this.adapter.setLastSyncedAt(pullData.server_time);
    return { pushed, conflicts, pulled };
  }
}
