/**
 * Ollama 本地大模型文字识别和提取处理
 * 完全免费、完全离线、完全隐私
 */

export type LlmProvider = 'ollama';

export interface LlmConfig {
  provider: LlmProvider;
  apiKey?: string;
  model?: string;
}

export interface OcrResult {
  text: string;
  confidence: number;
}

export interface KeyValuePair {
  key: string;
  value: string;
}

export interface ExtractionResult {
  rawText: string;
  keyValuePairs: KeyValuePair[];
  confidence: number;
}

// Ollama 本地 API 配置 (通过 Vite 代理)
const OLLAMA_API_URL = '/api/ollama/generate';
const OLLAMA_HEALTH_URL = '/api/ollama/tags';

let currentConfig: LlmConfig | null = null;

/**
 * 设置 LLM 配置
 */
export function setLlmConfig(config: LlmConfig) {
  currentConfig = config;
  console.log('✅ Ollama 配置已设置');
}

/**
 * 获取当前 LLM 配置
 */
export function getLlmConfig(): LlmConfig | null {
  return currentConfig;
}

/**
 * 调用 Ollama 本地 Vision API
 * 需要先运行: ollama run llava
 */
async function callOllamaVision(
  imageBase64: string,
  prompt: string,
  onProgress?: (text: string) => void
): Promise<string> {
  try {
    // 先检查 Ollama 服务是否在线
    try {
      onProgress?.('检查 Ollama 服务...');
      const healthCheck = await fetch(OLLAMA_HEALTH_URL, {
        signal: AbortSignal.timeout(5000),
      });
      if (!healthCheck.ok) {
        throw new Error('Ollama 服务无响应');
      }
    } catch {
      throw new Error('Ollama 服务未运行。请执行: ollama run llava');
    }

    const ollamaPrompt = `识别这张图片中的所有文字内容。\n${prompt}`;

    console.log('📸 发送 Ollama Vision 请求...');
    console.log('📊 Base64 长度:', imageBase64.length);
    onProgress?.('LLaVA 模型处理中... (首次可能需要 30-60 秒)');

    // Ollama llava 模型需要特殊的请求格式
    const imageData = imageBase64.split(',')[1] || imageBase64;
    const requestBody = {
      model: 'llava',
      prompt: ollamaPrompt,
      stream: false,
      images: [imageData], // 移除 data:image/jpeg;base64, 前缀
    };

    console.log('📤 请求详情:', {
      url: OLLAMA_API_URL,
      method: 'POST',
      model: requestBody.model,
      promptLength: requestBody.prompt.length,
      imageSize: imageData.length,
    });

    const response = await fetch(OLLAMA_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(300000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Ollama API 错误响应:', {
        status: response.status,
        statusText: response.statusText,
        body: errorText,
        requestSize: JSON.stringify(requestBody).length,
      });
      throw new Error(`Ollama 错误 (${response.status}): ${errorText || response.statusText}`);
    }

    const data = await response.json() as { response: string };
    const result = data.response || '';

    if (!result) {
      console.warn('⚠️ Ollama 返回空结果');
      throw new Error('Ollama 未返回结果');
    }

    console.log('✅ Ollama Vision 响应成功，文本长度:', result.length);
    onProgress?.(result);
    return result;
  } catch (error) {
    console.error('❌ Ollama 调用失败:', error);
    throw error;
  }
}

/**
 * 识别图片中的文字
 */
export async function recognizeImageWithLlm(
  imageBase64: string,
  onProgress?: (text: string) => void
): Promise<OcrResult> {
  if (!currentConfig) {
    throw new Error('LLM 配置未设置，请先配置 Ollama');
  }

  const ocrPrompt = `请仔细识别图片中的所有文字，包括：
1. 标题和正文
2. 表格中的内容
3. 页脚和页头
4. 任何其他文字元素

请完整准确地输出所有识别到的文字内容，保持原有的格式和结构。`;

  try {
    const recognizedText = await callOllamaVision(imageBase64, ocrPrompt, onProgress);

    return {
      text: recognizedText,
      confidence: 0.95,
    };
  } catch (error) {
    console.error('文字识别失败:', error);
    throw error;
  }
}

/**
 * 从文字中提取键值对
 */
export async function extractKeyValuePairs(
  text: string,
  template?: string,
  onProgress?: (pairs: KeyValuePair[]) => void
): Promise<KeyValuePair[]> {
  if (!currentConfig) {
    throw new Error('LLM 配置未设置');
  }

  let extractionPrompt: string;

  if (template) {
    extractionPrompt = `根据以下模板从文本中提取信息：\n${template}\n\n原文本：\n${text}\n\n请以 JSON 数组格式返回键值对，例如: [{"key": "字段名", "value": "值"}]`;
  } else {
    extractionPrompt = `从以下文本中自动提取所有的键值对信息：\n${text}\n\n请分析文本内容，识别出所有的字段和对应的值。以 JSON 数组格式返回，例如: [{"key": "字段名", "value": "值"}]`;
  }

  try {
    const result = await callTextExtraction(extractionPrompt);

    // 从响应中提取 JSON 数组
    const jsonMatch = result.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      console.warn('未找到 JSON 数组，返回空数组');
      return [];
    }

    const pairs = JSON.parse(jsonMatch[0]);
    if (Array.isArray(pairs)) {
      onProgress?.(pairs);
      return pairs;
    }

    return [];
  } catch (error) {
    console.error('键值对提取失败:', error);
    throw error;
  }
}

/**
 * 通用文本处理方法 (使用 Ollama)
 */
async function callTextExtraction(
  prompt: string
): Promise<string> {
  if (!currentConfig) {
    throw new Error('LLM 配置未设置');
  }

  try {
    console.log('📝 开始文本提取...');
    const response = await fetch(OLLAMA_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama2',
        prompt,
        stream: false,
      }),
      signal: AbortSignal.timeout(180000),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Ollama API 错误响应 (文本提取):', {
        status: response.status,
        statusText: response.statusText,
        body: errorText,
      });
      throw new Error(`Ollama 文本提取失败 (${response.status}): ${errorText || response.statusText}`);
    }

    const data = await response.json() as { response: string };
    console.log('✅ 文本提取成功');
    return data.response;
  } catch (error) {
    console.error('文本提取调用失败:', error);
    throw error;
  }
}

/**
 * 完整的 OCR 和提取流程
 */
export async function processImageWithLlm(
  imageBase64: string,
  template?: string,
  onProgress?: (status: string) => void
): Promise<ExtractionResult> {
  try {
    onProgress?.('🔍 正在识别文字...');
    const ocrResult = await recognizeImageWithLlm(imageBase64, (text) => {
      onProgress?.(`📊 已识别 ${text.length} 个字符`);
    });

    onProgress?.('🔎 正在提取键值对...');
    const keyValuePairs = await extractKeyValuePairs(ocrResult.text, template, () => {
      onProgress?.('✅ 提取完成');
    });

    return {
      rawText: ocrResult.text,
      keyValuePairs,
      confidence: ocrResult.confidence,
    };
  } catch (error) {
    console.error('处理失败:', error);
    throw error;
  }
}

/**
 * 验证 Ollama 服务是否可用
 */
export async function validateApiKey(): Promise<boolean> {
  try {
    // Ollama 不需要 API 密钥，只需检查服务状态
    console.log('🔍 验证 Ollama 服务...');
    const response = await fetch(OLLAMA_HEALTH_URL, {
      signal: AbortSignal.timeout(5000),
    });
    
    if (!response.ok) {
      console.error('❌ Ollama 服务不可用，状态码:', response.status);
      throw new Error(`Ollama 服务返回错误: ${response.status}`);
    }

    // 检查响应内容
    const data = await response.json() as { models?: Array<{ name?: string }> };
    console.log('✅ Ollama 服务正常，可用模型:', data.models?.map((m) => m.name).join(', ') || 'N/A');
    
    // 检查 llava 模型是否可用
    const hasLlava = Array.isArray(data.models) && data.models.some((m) => m.name?.includes('llava'));
    if (!hasLlava) {
      console.warn('⚠️ llava 模型未找到，请执行: ollama pull llava');
      throw new Error('llava 模型未安装，请执行: ollama pull llava');
    }

    return true;
  } catch (error) {
    console.error('❌ Ollama 验证失败:', error);
    return false;
  }
}
