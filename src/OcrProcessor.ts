import Tesseract from 'tesseract.js';
import type { OcrResult } from './types';

/**
 * OCR处理模块 - 使用Tesseract.js识别文字
 */

let worker: Tesseract.Worker | null = null;

/**
 * 压缩图片以减少内存占用
 */
export function compressImage(
  canvas: HTMLCanvasElement,
  maxWidth: number = 1200,
  maxHeight: number = 1200
): HTMLCanvasElement {
  let width = canvas.width;
  let height = canvas.height;

  // 计算缩放比例
  if (width > maxWidth || height > maxHeight) {
    const ratio = Math.min(maxWidth / width, maxHeight / height);
    width = Math.floor(width * ratio);
    height = Math.floor(height * ratio);
  }

  const compressedCanvas = document.createElement('canvas');
  compressedCanvas.width = width;
  compressedCanvas.height = height;

  const ctx = compressedCanvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  ctx.drawImage(canvas, 0, 0, width, height);

  // 降低质量进一步压缩
  const imageData = ctx.getImageData(0, 0, width, height);
  ctx.putImageData(imageData, 0, 0);

  return compressedCanvas;
}

/**
 * 高分辨率版本 - 用于表格等复杂内容
 */
export function compressImageHighRes(
  canvas: HTMLCanvasElement,
  maxWidth: number = 2400,
  maxHeight: number = 2400
): HTMLCanvasElement {
  let width = canvas.width;
  let height = canvas.height;

  // 计算缩放比例，保持更高分辨率
  if (width > maxWidth || height > maxHeight) {
    const ratio = Math.min(maxWidth / width, maxHeight / height);
    width = Math.floor(width * ratio);
    height = Math.floor(height * ratio);
  }

  const compressedCanvas = document.createElement('canvas');
  compressedCanvas.width = width;
  compressedCanvas.height = height;

  const ctx = compressedCanvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  ctx.drawImage(canvas, 0, 0, width, height);
  return compressedCanvas;
}

/**
 * 图片预处理 - 增强对比度和清晰度
 */
export function preprocessImage(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const processedCanvas = document.createElement('canvas');
  processedCanvas.width = canvas.width;
  processedCanvas.height = canvas.height;

  const ctx = processedCanvas.getContext('2d');
  if (!ctx) {
    return canvas;
  }

  // 绘制原始图片
  ctx.drawImage(canvas, 0, 0);

  // 获取图像数据
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  // 计算图片直方图以自动调整对比度
  const histogram = new Array(256).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    histogram[gray]++;
  }

  // 找到最小和最大使用的灰度值
  let minGray = 0, maxGray = 255;
  let count = 0;
  for (let i = 0; i < 256; i++) {
    count += histogram[i];
    if (count > data.length * 0.01) {
      minGray = i;
      break;
    }
  }
  count = 0;
  for (let i = 255; i >= 0; i--) {
    count += histogram[i];
    if (count > data.length * 0.01) {
      maxGray = i;
      break;
    }
  }

  // 应用自适应对比度拉伸和增强
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // 计算灰度值
    let gray = r * 0.299 + g * 0.587 + b * 0.114;

    // 直方图均衡化
    if (maxGray > minGray) {
      gray = ((gray - minGray) / (maxGray - minGray)) * 255;
    }

    // gamma 校正强化（特别是对表格的文字和线条）
    gray = Math.pow(gray / 255, 0.75) * 255;

    // 进一步增强对比度
    const enhanced = (gray - 128) * 1.5 + 128;
    gray = Math.max(0, Math.min(255, enhanced));

    // 更激进的二值化
    if (gray < 100) {
      gray = 0; // 黑
    } else if (gray > 180) {
      gray = 255; // 白
    } else {
      // 中间值也做适度的二值化
      gray = gray < 140 ? Math.max(0, gray - 40) : Math.min(255, gray + 40);
    }

    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    // data[i + 3] 是 alpha，保持不变
  }

  ctx.putImageData(imageData, 0, 0);
  return processedCanvas;
}

/**
 * 初始化OCR Worker
 */
async function initWorker(): Promise<Tesseract.Worker> {
  if (worker) {
    return worker;
  }

  worker = await Tesseract.createWorker(['chi_sim', 'eng'], 1, {
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@v6.0.0/tesseract-core.wasm.js',
  });

  return worker;
}

/**
 * 识别图片中的文字
 */
export async function recognizeImage(
  imageSrc: string | HTMLCanvasElement,
  onProgress?: (progress: number) => void,
  useHighRes: boolean = true
): Promise<OcrResult> {
  try {
    // 如果是canvas，先压缩和预处理
    let imageToProcess = imageSrc;
    if (imageSrc instanceof HTMLCanvasElement) {
      console.log(`原始图片尺寸: ${imageSrc.width}x${imageSrc.height}`);

      // 根据图片大小决定是否使用高分辨率
      let compressed;
      if (useHighRes && (imageSrc.width > 1600 || imageSrc.height > 1200)) {
        console.log('检测到大图片，使用高分辨率模式...');
        compressed = compressImageHighRes(imageSrc);
      } else {
        compressed = compressImage(imageSrc);
      }
      console.log(`压缩后尺寸: ${compressed.width}x${compressed.height}`);

      // 再预处理以提高识别率
      console.log('进行图片预处理（自适应对比度增强）...');
      compressed = preprocessImage(compressed);

      imageToProcess = compressed;
    }

    console.log('初始化OCR Worker...');
    const ocrWorker = await initWorker();

    console.log('开始识别...');
    const result = await ocrWorker.recognize(imageToProcess);
    const text = result.data.text || '';
    const confidence = result.data.confidence || 0;

    if (onProgress) {
      onProgress(100);
    }

    console.log(`识别完成: ${text.length}个字符, 置信度: ${confidence}`);

    return {
      text: text.trim(),
      confidence: Math.round(confidence),
    };
  } catch (error) {
    console.error('OCR识别异常:', error);

    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error('错误详情:', errorMsg);

    // 如果是内存超限错误，提供更详细的提示
    if (errorMsg.includes('quota') || errorMsg.includes('memory') || errorMsg.includes('Out of memory')) {
      throw new Error(
        '内存不足！请尝试：\n' +
        '1. 关闭其他浏览器标签页\n' +
        '2. 清理浏览器缓存\n' +
        '3. 使用更小的图片文件'
      );
    }

    if (errorMsg.includes('Invalid argument') || errorMsg.includes('canvas')) {
      throw new Error('图片处理失败，请检查图片是否损坏');
    }

    throw new Error(`OCR识别失败: ${errorMsg}`);
  }
}/**
 * 清理资源
 */
export async function terminateWorker(): Promise<void> {
  if (worker) {
    await worker.terminate();
    worker = null;
  }
}

/**
 * 使用正则表达式或配置模板从文本中提取键值对
 */
export function extractKeyValuePairs(
  text: string,
  template?: string
): Array<{ key: string; value: string }> {
  const pairs: Array<{ key: string; value: string }> = [];

  if (template) {
    // 使用用户提供的模板进行提取
    try {
      const regex = new RegExp(template, 'gm');
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match.length >= 3) {
          pairs.push({
            key: match[1].trim(),
            value: match[2].trim(),
          });
        }
      }
    } catch (error) {
      console.error('模板提取失败:', error);
    }
  }

  // 如果模板提取无结果，使用默认规则
  if (pairs.length === 0) {
    // 匹配 "key: value" 或 "key：value" 的格式
    const defaultPattern = /([^\s：:]+)[\s]*[:：][\s]*([^\n]+)/g;
    let match;
    while ((match = defaultPattern.exec(text)) !== null) {
      const key = match[1].trim();
      const value = match[2].trim();
      if (key && value && key.length > 0 && value.length > 0) {
        pairs.push({ key, value });
      }
    }
  }

  return pairs;
}
