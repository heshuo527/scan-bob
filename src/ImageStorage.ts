/**
 * IndexedDB 存储管理
 * 用于存储大型图片数据，避免 localStorage 大小限制
 */

const DB_NAME = 'scan-bob-db';
const DB_VERSION = 1;
const IMAGES_STORE = 'images';

let db: IDBDatabase | null = null;

/**
 * 初始化 IndexedDB
 */
async function initDB(): Promise<IDBDatabase> {
  if (db) {
    return db;
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      console.error('IndexedDB 打开失败');
      reject(new Error('无法打开数据库'));
    };

    request.onsuccess = () => {
      db = request.result;
      console.log('IndexedDB 已连接');
      resolve(db);
    };

    request.onupgradeneeded = (event) => {
      const database = (event.target as IDBOpenDBRequest).result;

      // 创建存储图片数据的对象存储
      if (!database.objectStoreNames.contains(IMAGES_STORE)) {
        const store = database.createObjectStore(IMAGES_STORE, { keyPath: 'id' });
        store.createIndex('scanId', 'scanId', { unique: false });
        console.log('创建 Images 存储');
      }
    };
  });
}

/**
 * 保存图片到 IndexedDB
 */
export async function saveImage(id: string, scanId: string, imageUrl: string): Promise<void> {
  try {
    const database = await initDB();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction([IMAGES_STORE], 'readwrite');
      const store = transaction.objectStore(IMAGES_STORE);

      const imageData = {
        id,
        scanId,
        imageUrl,
        savedAt: Date.now(),
      };

      const request = store.put(imageData);

      request.onerror = () => {
        console.error('保存图片失败');
        reject(new Error('无法保存图片'));
      };

      request.onsuccess = () => {
        console.log('图片已保存到 IndexedDB:', id);
        resolve();
      };
    });
  } catch (error) {
    console.error('保存图片异常:', error);
    throw error;
  }
}

/**
 * 从 IndexedDB 读取图片
 */
export async function getImage(id: string): Promise<string | null> {
  try {
    const database = await initDB();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction([IMAGES_STORE], 'readonly');
      const store = transaction.objectStore(IMAGES_STORE);

      const request = store.get(id);

      request.onerror = () => {
        console.error('读取图片失败');
        reject(new Error('无法读取图片'));
      };

      request.onsuccess = () => {
        const result = request.result;
        resolve(result ? result.imageUrl : null);
      };
    });
  } catch (error) {
    console.error('读取图片异常:', error);
    return null;
  }
}

/**
 * 删除图片
 */
export async function deleteImage(id: string): Promise<void> {
  try {
    const database = await initDB();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction([IMAGES_STORE], 'readwrite');
      const store = transaction.objectStore(IMAGES_STORE);

      const request = store.delete(id);

      request.onerror = () => {
        console.error('删除图片失败');
        reject(new Error('无法删除图片'));
      };

      request.onsuccess = () => {
        console.log('图片已删除:', id);
        resolve();
      };
    });
  } catch (error) {
    console.error('删除图片异常:', error);
    throw error;
  }
}

/**
 * 删除某个扫描的所有图片
 */
export async function deleteImagesByScanId(scanId: string): Promise<void> {
  try {
    const database = await initDB();

    return new Promise((resolve, reject) => {
      const transaction = database.transaction([IMAGES_STORE], 'readwrite');
      const store = transaction.objectStore(IMAGES_STORE);
      const index = store.index('scanId');

      const request = index.openCursor(IDBKeyRange.only(scanId));
      const toDelete: IDBValidKey[] = [];

      request.onsuccess = (event) => {
        const cursor = (event.target as IDBRequest).result;
        if (cursor) {
          toDelete.push(cursor.primaryKey);
          cursor.continue();
        } else {
          // 删除所有找到的项
          toDelete.forEach((key) => {
            store.delete(key);
          });
          resolve();
        }
      };

      request.onerror = () => {
        reject(new Error('无法删除图片'));
      };
    });
  } catch (error) {
    console.error('批量删除图片异常:', error);
    throw error;
  }
}

/**
 * 获取数据库大小估计
 */
export async function getStorageInfo(): Promise<{ usage: number; quota: number }> {
  try {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      const estimate = await navigator.storage.estimate();
      return {
        usage: estimate.usage || 0,
        quota: estimate.quota || 0,
      };
    }
  } catch (error) {
    console.error('获取存储信息失败:', error);
  }

  return { usage: 0, quota: 0 };
}
