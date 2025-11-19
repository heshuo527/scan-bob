import { useRef, useEffect, useState } from 'react';
import './Camera.css';
import { processUploadedFile, validateImageFormat } from './ImageConverter';

interface CameraProps {
  onCapture: (imageUrl: string, canvas: HTMLCanvasElement) => Promise<void>;
  isProcessing?: boolean;
}

/**
 * 相机拍摄组件
 * 支持实时预览和图片捕获
 */
export function Camera({ onCapture, isProcessing = false }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState<string>('');
  const [permissionDenied, setPermissionDenied] = useState(false);

  // 初始化相机
  const initCamera = async () => {
    try {
      setError('');
      setPermissionDenied(false);

      // 首先检查浏览器支持
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('您的浏览器不支持相机功能');
      }

      // 获取用户权限
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
        audio: false,
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setIsOpen(true);
      }
    } catch (err) {
      const error = err as Error;
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        setPermissionDenied(true);
        setError('未获得相机权限，请在浏览器设置中允许访问相机');
      } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
        setError('未找到相机设备');
      } else {
        setError(error.message || '打开相机失败');
      }
    }
  };

  // 关闭相机
  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsOpen(false);
    setError('');
  };

  // 拍照
  const handleCapture = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');

      if (!context) {
        throw new Error('无法获取canvas上下文');
      }

      // 设置canvas尺寸与视频相同
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;

      // 绘制当前视频帧到canvas
      context.drawImage(video, 0, 0);

      // 转换为图片URL
      const imageUrl = canvas.toDataURL('image/jpeg', 0.9);

      // 调用回调函数处理图片
      await onCapture(imageUrl, canvas);
    } catch (err) {
      const error = err as Error;
      setError(`拍照失败: ${error.message}`);
    }
  };

  // 处理文件上传
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setError('');

      // 验证文件格式
      const validation = validateImageFormat(file);
      if (!validation.valid) {
        throw new Error(validation.message || '不支持的图片格式');
      }

      // 检查文件大小
      if (file.size > 10 * 1024 * 1024) {
        throw new Error('文件过大（超过10MB），请选择更小的图片');
      }

      console.log('处理上传的文件:', file.name, file.type, file.size, 'bytes');

      // 处理文件（转换HEIC等格式）或直接读取
      let imageUrl: string;

      if (
        file.name.toLowerCase().endsWith('.heic') ||
        file.name.toLowerCase().endsWith('.heif') ||
        file.type === 'image/heic' ||
        file.type === 'image/heif'
      ) {
        console.log('检测到HEIC格式，正在转换...');
        setError('正在转换HEIC格式，请稍候...');
        try {
          imageUrl = await processUploadedFile(file);
          console.log('HEIC转换成功，DataURL长度:', imageUrl.length);
        } catch (convertError) {
          const error = convertError as Error;
          console.error('HEIC转换过程中出错:', error);
          throw error;
        }
        setError('');
      } else {
        // 非HEIC文件，直接读取
        console.log('直接读取文件...');
        imageUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error('文件读取失败'));
          reader.readAsDataURL(file);
        });
        console.log('文件读取完成，DataURL长度:', imageUrl.length);
      }

      // 创建canvas用于处理图片
      const canvas = document.createElement('canvas');
      const img = new Image();

      // 设置超时
      const timeoutId = setTimeout(() => {
        setError('图片加载超时，请检查文件');
      }, 30000);

      img.onload = async () => {
        clearTimeout(timeoutId);
        console.log('图片加载成功:', img.width, 'x', img.height);
        try {
          canvas.width = img.width;
          canvas.height = img.height;
          const context = canvas.getContext('2d');
          if (!context) {
            throw new Error('无法获取canvas上下文');
          }
          context.drawImage(img, 0, 0);
          await onCapture(imageUrl, canvas);
        } catch (err) {
          const error = err as Error;
          setError(`处理失败: ${error.message}`);
        }
      };

      img.onerror = () => {
        clearTimeout(timeoutId);
        console.error('图片加载失败');
        setError('图片加载失败，请检查文件');
      };

      img.onabort = () => {
        clearTimeout(timeoutId);
        console.warn('图片加载被中止');
        setError('图片加载被中止');
      };

      console.log('设置img.src开始加载...');
      img.src = imageUrl;
    } catch (err) {
      const error = err as Error;
      console.error('上传处理错误:', error);
      setError(`上传失败: ${error.message}`);
    }
  };

  // 清理资源
  useEffect(() => {
    return () => {
      closeCamera();
    };
  }, []);

  return (
    <div className="camera-container">
      {!isOpen ? (
        <div className="camera-placeholder">
          <div className="camera-actions">
            <button
              className="btn btn-primary"
              onClick={initCamera}
              disabled={isProcessing}
            >
              📷 打开相机
            </button>
            <label className="btn btn-secondary">
              📁 上传图片
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={isProcessing}
                style={{ display: 'none' }}
              />
            </label>
          </div>
          {error && <div className="error-message">{error}</div>}
          {permissionDenied && (
            <div className="permission-help">
              <p>需要相机权限。请检查浏览器设置：</p>
              <ul>
                <li>Chrome/Edge: 地址栏左侧图标 → 站点设置 → 相机</li>
                <li>Firefox: 页面右上角通知 → 始终阻止 → 改为允许</li>
                <li>Safari: 偏好设置 → 网站 → 相机</li>
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="camera-active">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="video-stream"
            muted
          />
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          <div className="camera-controls">
            <button
              className="btn btn-danger"
              onClick={closeCamera}
              disabled={isProcessing}
            >
              关闭
            </button>
            <button
              className="btn btn-success"
              onClick={handleCapture}
              disabled={isProcessing}
            >
              {isProcessing ? '处理中...' : '📸 拍照'}
            </button>
          </div>

          {error && <div className="error-message">{error}</div>}
        </div>
      )}
    </div>
  );
}
