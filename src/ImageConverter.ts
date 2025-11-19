/**
 * 图片格式转换工具
 */

/**
 * Blob转DataURL
 */
function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * 转换HEIC格式为JPEG
 */
async function convertHeicToJpeg(file: File): Promise<string> {
  try {
    // 动态导入heic2any以减少包体积
    const heic2any = (await import('heic2any')).default;

    console.log('开始HEIC转换...');

    const blobs = await heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.8,
    });

    console.log('HEIC转换返回结果类型:', typeof blobs, Array.isArray(blobs) ? '数组' : '单个');

    // heic2any 返回的可能是单个Blob或Blob数组
    const blob = Array.isArray(blobs) ? blobs[0] : blobs;

    if (!blob) {
      throw new Error('转换结果为空');
    }

    console.log('HEIC转换成功，大小:', blob.size, 'bytes');

    // 直接转换为 DataURL，避免 File 对象的问题
    const dataUrl = await blobToDataURL(blob);
    console.log('转换成DataURL，长度:', dataUrl.length);

    return dataUrl;
  } catch (error) {
    console.error('HEIC转换失败详情:', error);
    throw error;
  }
}

/**
 * 处理上传的文件，自动转换不支持的格式
 */
export async function processUploadedFile(file: File): Promise<string> {
  const fileName = file.name.toLowerCase();

  // 如果是HEIC格式，转换为JPEG
  if (fileName.endsWith('.heic') || fileName.endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif') {
    console.log('检测到HEIC格式，开始转换...');
    try {
      const dataUrl = await convertHeicToJpeg(file);
      console.log('HEIC转换完成');
      return dataUrl;
    } catch (error) {
      console.error('HEIC转换失败:', error);
      const errorMsg = error instanceof Error ? error.message : String(error);
      throw new Error(`HEIC格式转换失败: ${errorMsg}`);
    }
  }

  // 其他格式直接返回 DataURL
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * 验证图片格式
 */
export function validateImageFormat(file: File): { valid: boolean; message?: string } {
  const supportedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif',
  ];

  const fileName = file.name.toLowerCase();
  const isHeic = fileName.endsWith('.heic') || fileName.endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif';

  if (!supportedTypes.includes(file.type) && !isHeic) {
    return {
      valid: false,
      message: '不支持的图片格式，请上传 JPG、PNG、WebP 或 HEIC 格式',
    };
  }

  return { valid: true };
}
