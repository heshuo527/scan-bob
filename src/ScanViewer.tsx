import React from 'react';
import type { ScanRecord } from './types';
import * as ImageStorage from './ImageStorage';
import './ScanViewer.css';

interface ScanViewerProps {
  scan: ScanRecord;
  onUpdateKeyValue: (pairId: string, newKey: string, newValue: string) => void;
  onDeleteKeyValue: (pairId: string) => void;
  onAddKeyValue: (key: string, value: string) => void;
  onDelete: () => void;
}

/**
 * 扫描记录查看和编辑组件
 */
export function ScanViewer({
  scan,
  onUpdateKeyValue,
  onDeleteKeyValue,
  onAddKeyValue,
  onDelete,
}: ScanViewerProps) {
  const [showRawText, setShowRawText] = React.useState(false);
  const [editingPairId, setEditingPairId] = React.useState<string | null>(null);
  const [editKey, setEditKey] = React.useState('');
  const [editValue, setEditValue] = React.useState('');
  const [showAddForm, setShowAddForm] = React.useState(false);
  const [newKey, setNewKey] = React.useState('');
  const [newValue, setNewValue] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState<string>('');
  const [imageLoading, setImageLoading] = React.useState(true);

  // 从IndexedDB加载图片
  React.useEffect(() => {
    const loadImage = async () => {
      try {
        setImageLoading(true);
        const imageUrl = await ImageStorage.getImage(scan.imageId);
        if (imageUrl) {
          setImageUrl(imageUrl);
        }
      } catch (err) {
        console.error('加载图片失败:', err);
      } finally {
        setImageLoading(false);
      }
    };

    loadImage();
  }, [scan.imageId]);

  const handleEditStart = (pairId: string, key: string, value: string) => {
    setEditingPairId(pairId);
    setEditKey(key);
    setEditValue(value);
  };

  const handleEditSave = () => {
    if (editingPairId && editKey && editValue) {
      onUpdateKeyValue(editingPairId, editKey, editValue);
      setEditingPairId(null);
    }
  };

  const handleAddKeyValue = () => {
    if (newKey && newValue) {
      onAddKeyValue(newKey, newValue);
      setNewKey('');
      setNewValue('');
      setShowAddForm(false);
    }
  };

  return (
    <div className="scan-viewer">
      <div className="scan-header">
        <div className="scan-info">
          {imageLoading ? (
            <div className="scan-thumbnail loading">加载图片中...</div>
          ) : imageUrl ? (
            <img src={imageUrl} alt="扫描图片" className="scan-thumbnail" />
          ) : (
            <div className="scan-thumbnail error">图片加载失败</div>
          )}
          <div className="scan-meta">
            <p>
              <strong>扫描时间:</strong>{' '}
              {new Date(scan.timestamp).toLocaleString('zh-CN')}
            </p>
            <p>
              <strong>识别文字数:</strong> {scan.rawText.length} 个
            </p>
            <p>
              <strong>提取键值对:</strong> {scan.keyValuePairs.length} 个
            </p>
          </div>
        </div>

        <div className="scan-actions">
          <button
            className="btn-small btn-info"
            onClick={() => setShowRawText(!showRawText)}
          >
            {showRawText ? '隐藏' : '查看'}原始文本
          </button>
          <button className="btn-small btn-danger" onClick={onDelete}>
            删除
          </button>
        </div>
      </div>

      {showRawText && (
        <div className="raw-text-section">
          <h4>原始识别文本：</h4>
          <div className="raw-text-info">
            <p className="info-hint">
              ℹ️ 如果识别结果不完整，可以直接添加遗漏的键值对，或删除此扫描记录重新识别
            </p>
          </div>
          <div className="raw-text-content">{scan.rawText}</div>
        </div>
      )}

      <div className="key-value-section">
        <h4>键值对数据 ({scan.keyValuePairs.length})</h4>

        {scan.keyValuePairs.length === 0 ? (
          <p className="empty-message">
            未提取到键值对，请检查原始文本或修改提取规则
          </p>
        ) : (
          <div className="key-value-list">
            {scan.keyValuePairs.map((pair) => (
              <div key={pair.id} className="key-value-item">
                {editingPairId === pair.id ? (
                  <div className="edit-form">
                    <input
                      type="text"
                      value={editKey}
                      onChange={(e) => setEditKey(e.target.value)}
                      placeholder="键"
                      className="input-small"
                    />
                    <input
                      type="text"
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      placeholder="值"
                      className="input-small"
                    />
                    <button
                      className="btn-tiny btn-success"
                      onClick={handleEditSave}
                    >
                      保存
                    </button>
                    <button
                      className="btn-tiny btn-secondary"
                      onClick={() => setEditingPairId(null)}
                    >
                      取消
                    </button>
                  </div>
                ) : (
                  <div className="key-value-display">
                    <div className="kv-content">
                      <strong className="key">{pair.key}:</strong>
                      <span className="value">{pair.value}</span>
                    </div>
                    <div className="kv-actions">
                      <button
                        className="btn-tiny btn-info"
                        onClick={() =>
                          handleEditStart(pair.id, pair.key, pair.value)
                        }
                      >
                        编辑
                      </button>
                      <button
                        className="btn-tiny btn-danger"
                        onClick={() => onDeleteKeyValue(pair.id)}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="add-kv-section">
          {!showAddForm ? (
            <button
              className="btn-small btn-primary"
              onClick={() => setShowAddForm(true)}
            >
              + 添加键值对
            </button>
          ) : (
            <div className="edit-form">
              <input
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="输入键"
                className="input-small"
              />
              <input
                type="text"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="输入值"
                className="input-small"
              />
              <button
                className="btn-small btn-success"
                onClick={handleAddKeyValue}
              >
                确认
              </button>
              <button
                className="btn-small btn-secondary"
                onClick={() => setShowAddForm(false)}
              >
                取消
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
