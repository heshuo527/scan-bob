import { useState } from 'react';
import './LlmConfig.css';
import { setLlmConfig, validateApiKey } from './LlmProcessor';

interface LlmConfigProps {
  onConfigured: (configured: boolean) => void;
}

/**
 * Ollama 配置组件 (Ollama Only)
 */
export function LlmConfig({ onConfigured }: LlmConfigProps) {
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSave = async () => {
    setIsValidating(true);
    setError('');

    try {
      // 验证 Ollama 服务
      const isValid = await validateApiKey();

      if (!isValid) {
        throw new Error('Ollama 服务未运行。请执行: ollama run llava');
      }

      // 设置配置
      setLlmConfig({
        provider: 'ollama',
      });

      localStorage.setItem('ollama_configured', 'true');

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      onConfigured(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : '配置失败';
      setError(message);
    } finally {
      setIsValidating(false);
    }
  };

  const handleClear = () => {
    try {
      localStorage.removeItem('ollama_configured');
    } catch {
      // ignore
    }
    setError('');
    onConfigured(false);
  };

  return (
    <div className="llm-config">
      <div className="config-card">
        <h3>🐳 Ollama 本地配置</h3>

        <div className="config-group ollama-info">
          <h4>🐳 Ollama 本地部署 (完全免费)</h4>
          <p>无需 API 密钥，完全离线，所有数据本地处理！</p>
          <ol>
            <li>安装 Ollama: <a href="https://ollama.ai" target="_blank" rel="noopener noreferrer">ollama.ai</a></li>
            <li>启动模型: <code>ollama run llava</code></li>
            <li>保持 Ollama 服务运行</li>
            <li>点击下方"验证配置"按钮</li>
          </ol>
          <p className="warning">⚠️ 注意: Ollama 服务必须在 http://localhost:11434 运行</p>
          
          <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#e0f2fe', borderRadius: '8px' }}>
            <p style={{ margin: 0, fontSize: '13px', color: '#0c4a6e', lineHeight: '1.6' }}>
              <strong>首次使用:</strong><br/>
              1. 执行 <code style={{ background: '#f0f9ff' }}>brew install ollama</code><br/>
              2. 执行 <code style={{ background: '#f0f9ff' }}>ollama run llava</code> (首次下载 ~4.7GB 模型)<br/>
              3. 返回此页点击"验证配置"<br/>
              4. 开始扫描!
            </p>
          </div>
        </div>

        {error && <div className="error-message">❌ {error}</div>}
        {success && <div className="success-message">✅ 配置成功！Ollama 已就绪</div>}

        <div className="config-actions">
          <button
            className="btn btn-primary"
            onClick={handleSave}
            disabled={isValidating}
          >
            {isValidating ? '验证中...' : '✅ 验证配置'}
          </button>
          <button className="btn btn-secondary" onClick={handleClear}>
            🔄 重置配置
          </button>
        </div>

        <div style={{ marginTop: '16px', padding: '12px', backgroundColor: '#fef3c7', borderRadius: '8px' }}>
          <p style={{ margin: 0, fontSize: '12px', color: '#92400e' }}>
            <strong>💡 提示:</strong> 点击"验证配置"后，系统会检查 Ollama 是否运行。如果失败，请确保已执行 <code style={{ background: '#fef9e7' }}>ollama run llava</code>
          </p>
        </div>
      </div>
    </div>
  );
}
