import AsyncStorage from '@react-native-async-storage/async-storage';
import { AxiosInstance } from 'axios';

const QUEUE_KEY = '@offline_api_queue';

type QueuedRequest = {
  id: string;
  method: string;
  url: string;
  data: any;
  timestamp: number;
};

export async function queueRequest(method: string, url: string, data: any) {
  try {
    const existing = await AsyncStorage.getItem(QUEUE_KEY);
    const queue: QueuedRequest[] = existing ? JSON.parse(existing) : [];
    
    queue.push({
      id: Math.random().toString(36).substring(7) + Date.now(),
      method,
      url,
      data,
      timestamp: Date.now()
    });
    
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    console.log(`[OfflineSync] Queued request to ${url}`);
  } catch (error) {
    console.error('[OfflineSync] Failed to queue request:', error);
  }
}

export async function syncQueue(api: AxiosInstance) {
  try {
    const existing = await AsyncStorage.getItem(QUEUE_KEY);
    if (!existing) return;
    
    const queue: QueuedRequest[] = JSON.parse(existing);
    if (queue.length === 0) return;
    
    console.log(`[OfflineSync] Attempting to sync ${queue.length} items...`);
    
    const failedItems: QueuedRequest[] = [];
    
    for (const item of queue) {
      try {
        await api.request({
          method: item.method,
          url: item.url,
          data: item.data,
          headers: { 'X-Offline-Sync': 'true' }
        });
        console.log(`[OfflineSync] Synced item ${item.url}`);
      } catch (error: any) {
        if (!error.response || (error.response.status >= 500)) {
          failedItems.push(item);
        }
      }
    }
    
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(failedItems));
    console.log(`[OfflineSync] Sync complete. ${failedItems.length} items remaining.`);
  } catch (error) {
    console.error('[OfflineSync] Failed to process sync queue:', error);
  }
}
