import type { Dataset, ScanRecord, KeyValuePair } from './types';
import { extractKeyValuePairs } from './OcrProcessor';
import * as ImageStorage from './ImageStorage';

/**
 * 数据管理模块 - 处理扫描数据的存储、检索、修改、导出
 */

const STORAGE_KEY = 'scan_bob_datasets';

/**
 * 生成唯一ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 从localStorage获取所有数据集
 */
export function getAllDatasets(): Dataset[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('读取数据集失败:', error);
    return [];
  }
}

/**
 * 获取单个数据集
 */
export function getDataset(datasetId: string): Dataset | null {
  const datasets = getAllDatasets();
  return datasets.find((ds) => ds.id === datasetId) || null;
}

/**
 * 创建新数据集
 */
export function createDataset(name: string): Dataset {
  const now = Date.now();
  const dataset: Dataset = {
    id: generateId(),
    name,
    createdAt: now,
    updatedAt: now,
    scans: [],
  };

  const datasets = getAllDatasets();
  datasets.push(dataset);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));

  return dataset;
}

/**
 * 删除数据集
 */
export async function deleteDataset(datasetId: string): Promise<boolean> {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (dataset) {
    // 删除所有关联的图片
    for (const scan of dataset.scans) {
      await ImageStorage.deleteImage(scan.imageId);
    }
  }

  const updated = datasets.filter((ds) => ds.id !== datasetId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return true;
}

/**
 * 添加扫描记录到数据集
 */
export async function addScanToDataset(
  datasetId: string,
  imageUrl: string,
  rawText: string,
  extractionTemplate?: string
): Promise<ScanRecord> {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  // 提取键值对
  const pairs = extractKeyValuePairs(rawText, extractionTemplate || dataset.extractionTemplate);
  const keyValuePairs: KeyValuePair[] = pairs.map((pair) => ({
    id: generateId(),
    key: pair.key,
    value: pair.value,
  }));

  const now = Date.now();
  const scanId = generateId();
  const imageId = `img-${scanId}`;

  // 将图片保存到 IndexedDB
  await ImageStorage.saveImage(imageId, scanId, imageUrl);

  const scanRecord: ScanRecord = {
    id: scanId,
    timestamp: now,
    imageId,
    rawText,
    keyValuePairs,
  };

  dataset.scans.push(scanRecord);
  dataset.updatedAt = now;

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));

  return scanRecord;
}

/**
 * 删除扫描记录
 */
export async function deleteScanRecord(datasetId: string, scanId: string): Promise<boolean> {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  const scan = dataset.scans.find((s) => s.id === scanId);
  if (scan) {
    // 从IndexedDB删除关联的图片
    await ImageStorage.deleteImage(scan.imageId);
  }

  dataset.scans = dataset.scans.filter((scan) => scan.id !== scanId);
  dataset.updatedAt = Date.now();

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  return true;
}

/**
 * 更新单个键值对
 */
export function updateKeyValuePair(
  datasetId: string,
  scanId: string,
  pairId: string,
  newKey: string,
  newValue: string
): boolean {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  const scan = dataset.scans.find((s) => s.id === scanId);
  if (!scan) {
    throw new Error(`扫描记录不存在: ${scanId}`);
  }

  const pair = scan.keyValuePairs.find((p) => p.id === pairId);
  if (!pair) {
    throw new Error(`键值对不存在: ${pairId}`);
  }

  pair.key = newKey;
  pair.value = newValue;
  dataset.updatedAt = Date.now();

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  return true;
}

/**
 * 删除单个键值对
 */
export function deleteKeyValuePair(
  datasetId: string,
  scanId: string,
  pairId: string
): boolean {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  const scan = dataset.scans.find((s) => s.id === scanId);
  if (!scan) {
    throw new Error(`扫描记录不存在: ${scanId}`);
  }

  scan.keyValuePairs = scan.keyValuePairs.filter((p) => p.id !== pairId);
  dataset.updatedAt = Date.now();

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  return true;
}

/**
 * 添加新的键值对
 */
export function addKeyValuePair(
  datasetId: string,
  scanId: string,
  key: string,
  value: string
): KeyValuePair {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  const scan = dataset.scans.find((s) => s.id === scanId);
  if (!scan) {
    throw new Error(`扫描记录不存在: ${scanId}`);
  }

  const pair: KeyValuePair = {
    id: generateId(),
    key,
    value,
  };

  scan.keyValuePairs.push(pair);
  dataset.updatedAt = Date.now();

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  return pair;
}

/**
 * 导出数据集为JSON
 */
export function exportDatasetAsJson(datasetId: string): string {
  const dataset = getDataset(datasetId);
  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  return JSON.stringify(dataset, null, 2);
}

/**
 * 导出数据集为CSV (所有键值对合并)
 */
export function exportDatasetAsCsv(datasetId: string): string {
  const dataset = getDataset(datasetId);
  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  const rows: string[] = ['Key,Value'];

  dataset.scans.forEach((scan) => {
    scan.keyValuePairs.forEach((pair) => {
      const key = `"${pair.key.replace(/"/g, '""')}"`;
      const value = `"${pair.value.replace(/"/g, '""')}"`;
      rows.push(`${key},${value}`);
    });
  });

  return rows.join('\n');
}

/**
 * 导出数据集为按扫描分组的CSV
 */
export function exportDatasetAsGroupedCsv(datasetId: string): string {
  const dataset = getDataset(datasetId);
  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  const rows: string[] = ['ScanID,Timestamp,Key,Value'];

  dataset.scans.forEach((scan) => {
    const scanId = scan.id.substring(0, 8);
    const timestamp = new Date(scan.timestamp).toISOString();

    scan.keyValuePairs.forEach((pair) => {
      const key = `"${pair.key.replace(/"/g, '""')}"`;
      const value = `"${pair.value.replace(/"/g, '""')}"`;
      rows.push(`${scanId},${timestamp},${key},${value}`);
    });
  });

  return rows.join('\n');
}

/**
 * 设置数据集的提取模板
 */
export function setExtractionTemplate(datasetId: string, template: string): boolean {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  dataset.extractionTemplate = template;
  dataset.updatedAt = Date.now();

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  return true;
}

/**
 * 更新数据集名称
 */
export function updateDatasetName(datasetId: string, newName: string): boolean {
  const datasets = getAllDatasets();
  const dataset = datasets.find((ds) => ds.id === datasetId);

  if (!dataset) {
    throw new Error(`数据集不存在: ${datasetId}`);
  }

  dataset.name = newName;
  dataset.updatedAt = Date.now();

  localStorage.setItem(STORAGE_KEY, JSON.stringify(datasets));
  return true;
}
