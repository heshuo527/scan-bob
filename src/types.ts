/**
 * 数据类型定义
 */

// 单个键值对项
export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
}

// 单份扫描记录（对应一张纸质文件）
export interface ScanRecord {
  id: string;
  timestamp: number;
  imageId: string; // 图片在 IndexedDB 中的 ID，不直接存储 base64
  rawText: string;
  keyValuePairs: KeyValuePair[];
  notes?: string;
}

// 一整份数据集（多份扫描的集合）
export interface Dataset {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  scans: ScanRecord[];
  extractionTemplate?: string; // 用户配置的提取模板
}

// OCR识别结果
export interface OcrResult {
  text: string;
  confidence: number;
}
