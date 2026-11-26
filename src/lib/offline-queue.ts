// Sistema de fila offline para manter registros no dispositivo quando a conexão oscilar

export interface OfflineRecord {
  tempId: string;
  inventoryId: string;
  assetNumber: string;
  description: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  location?: string;
  status: "IDENTIFICADO" | "MANUAL" | "PENDENTE" | "REVISADO";
  notes?: string;
  updateHistoricalBase?: boolean;
  timestamp: number;
  synced: boolean;
  error?: string;
}

const STORAGE_KEY = "patrimonio_offline_records_queue";

export function getOfflineQueue(): OfflineRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    console.error("Erro ao ler fila offline:", err);
    return [];
  }
}

export function saveToOfflineQueue(record: Omit<OfflineRecord, "tempId" | "timestamp" | "synced">): OfflineRecord {
  const current = getOfflineQueue();
  const newRecord: OfflineRecord = {
    ...record,
    tempId: `off_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: Date.now(),
    synced: false,
  };
  current.push(newRecord);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch (err) {
    console.error("Erro ao salvar na fila offline:", err);
  }
  return newRecord;
}

export function removeOfflineRecord(tempId: string) {
  const current = getOfflineQueue();
  const filtered = current.filter((item) => item.tempId !== tempId);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch (err) {
    console.error("Erro ao atualizar fila offline:", err);
  }
}

export function clearOfflineQueueForInventory(inventoryId: string) {
  const current = getOfflineQueue();
  const filtered = current.filter((item) => item.inventoryId !== inventoryId);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch (err) {
    console.error("Erro ao limpar fila offline:", err);
  }
}

export async function syncOfflineQueue(inventoryId: string): Promise<{ synced: number; failed: number }> {
  const queue = getOfflineQueue().filter((item) => item.inventoryId === inventoryId && !item.synced);
  if (queue.length === 0) return { synced: 0, failed: 0 };

  let synced = 0;
  let failed = 0;

  for (const item of queue) {
    try {
      const res = await fetch(`/api/inventarios/${item.inventoryId}/records`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetNumber: item.assetNumber,
          description: item.description,
          brand: item.brand,
          model: item.model,
          serialNumber: item.serialNumber,
          location: item.location,
          status: item.status,
          notes: item.notes,
          updateHistoricalBase: item.updateHistoricalBase,
        }),
      });

      if (res.ok) {
        removeOfflineRecord(item.tempId);
        synced++;
      } else {
        const errorData = await res.json().catch(() => ({}));
        // Se for erro de já registrado, podemos remover da fila para não travar
        if (res.status === 409) {
          removeOfflineRecord(item.tempId);
        }
        failed++;
      }
    } catch {
      failed++;
    }
  }

  return { synced, failed };
}
