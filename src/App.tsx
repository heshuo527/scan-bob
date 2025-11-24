import { useState, useEffect } from 'react'
import './App.css'
import { Camera } from './Camera'
import { ScanViewer } from './ScanViewer'
import { LlmConfig } from './LlmConfig'
import { processImageWithLlm, getLlmConfig, setLlmConfig } from './LlmProcessor'
import * as DataManager from './DataManager'
import type { Dataset, ScanRecord } from './types'

function App() {
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string>('')
  const [newDatasetName, setNewDatasetName] = useState('')
  const [extractionTemplate, setExtractionTemplate] = useState('')
  const [templateEditing, setTemplateEditing] = useState(false)
  const [llmConfigured, setLlmConfigured] = useState(false)
  const [showLlmConfig, setShowLlmConfig] = useState(false)
  const [processingStatus, setProcessingStatus] = useState('')

  // 加载数据集和 LLM 配置
  useEffect(() => {
    const saved = DataManager.getAllDatasets()
    setDatasets(saved)
    if (saved.length > 0) {
      setActiveDatasetId(saved[0].id)
    }

    // 检查 LLM 配置
    const config = getLlmConfig()
    if (config) {
      setLlmConfigured(true)
    } else {
      // 尝试从 localStorage 恢复配置
      try {
        const isConfigured = localStorage.getItem('ollama_configured') === 'true'
        if (isConfigured) {
          setLlmConfig({ provider: 'ollama' })
          setLlmConfigured(true)
        } else {
          setShowLlmConfig(true)
        }
      } catch {
        setShowLlmConfig(true)
      }
    }
  }, [])

  const activeDataset = datasets.find((ds) => ds.id === activeDatasetId)

  // 创建新数据集
  const handleCreateDataset = () => {
    if (!newDatasetName.trim()) {
      setError('请输入数据集名称')
      return
    }
    const newDataset = DataManager.createDataset(newDatasetName)
    setDatasets([...datasets, newDataset])
    setActiveDatasetId(newDataset.id)
    setNewDatasetName('')
  }

  // 删除数据集
  const handleDeleteDataset = async (id: string) => {
    if (confirm('确认删除此数据集及所有扫描记录吗?')) {
      try {
        await DataManager.deleteDataset(id)
        const updated = datasets.filter((ds) => ds.id !== id)
        setDatasets(updated)
        if (activeDatasetId === id) {
          setActiveDatasetId(updated[0]?.id || null)
        }
      } catch (err) {
        const error = err as Error
        console.error('删除数据集失败:', error)
        setError(`删除失败: ${error.message}`)
      }
    }
  }

  // 拍照/上传图片后处理
  const handleCapture = async (imageUrl: string) => {
    if (!activeDataset) {
      setError('请先创建数据集')
      return
    }

    if (!llmConfigured) {
      setError('请先配置大模型 API')
      setShowLlmConfig(true)
      return
    }

    setIsProcessing(true)
    setError('')
    setProcessingStatus('')

    try {
      console.log('开始大模型处理...')

      // 提取 Base64 部分
      const base64Data = imageUrl.split(',')[1] || imageUrl

      // 使用大模型处理
      const result = await processImageWithLlm(
        base64Data,
        extractionTemplate || undefined,
        (status) => setProcessingStatus(status)
      )

      console.log('大模型处理完成:', {
        textLength: result.rawText.length,
        pairsCount: result.keyValuePairs.length,
      })

      if (!result.rawText || result.rawText.length === 0) {
        throw new Error('无法识别图片中的文字，请确保：\n1. 图片清晰可见\n2. 包含文字内容\n3. 文字方向正确')
      }

      console.log('添加到数据集...')

      // 添加到数据管理器
      await DataManager.addScanToDataset(
        activeDataset.id,
        imageUrl,
        result.rawText,
        extractionTemplate || undefined
      )

      // 更新UI
      const updated = DataManager.getAllDatasets()
      setDatasets(updated)

      console.log('扫描成功！')
    } catch (err) {
      const error = err as Error
      console.error('处理失败:', error)
      setError(error.message || '处理失败')
    } finally {
      setIsProcessing(false)
      setProcessingStatus('')
    }
  }

  // 更新键值对
  const handleUpdateKeyValue = (
    scanId: string,
    pairId: string,
    newKey: string,
    newValue: string
  ) => {
    if (activeDataset) {
      DataManager.updateKeyValuePair(activeDataset.id, scanId, pairId, newKey, newValue)
      const updated = DataManager.getAllDatasets()
      setDatasets(updated)
    }
  }

  // 删除键值对
  const handleDeleteKeyValue = (scanId: string, pairId: string) => {
    if (activeDataset) {
      DataManager.deleteKeyValuePair(activeDataset.id, scanId, pairId)
      const updated = DataManager.getAllDatasets()
      setDatasets(updated)
    }
  }

  // 添加键值对
  const handleAddKeyValue = (scanId: string, key: string, value: string) => {
    if (activeDataset) {
      DataManager.addKeyValuePair(activeDataset.id, scanId, key, value)
      const updated = DataManager.getAllDatasets()
      setDatasets(updated)
    }
  }

  // 删除扫描记录
  const handleDeleteScan = async (scanId: string) => {
    if (activeDataset && confirm('确认删除此扫描记录吗?')) {
      try {
        await DataManager.deleteScanRecord(activeDataset.id, scanId)
        const updated = DataManager.getAllDatasets()
        setDatasets(updated)
      } catch (err) {
        const error = err as Error
        console.error('删除扫描记录失败:', error)
        setError(`删除失败: ${error.message}`)
      }
    }
  }

  // 导出数据
  const handleExport = (format: 'json' | 'csv' | 'grouped-csv') => {
    if (!activeDataset) return

    try {
      let content = ''
      let filename = ''

      if (format === 'json') {
        content = DataManager.exportDatasetAsJson(activeDataset.id)
        filename = `${activeDataset.name}_${Date.now()}.json`
      } else if (format === 'csv') {
        content = DataManager.exportDatasetAsCsv(activeDataset.id)
        filename = `${activeDataset.name}_${Date.now()}.csv`
      } else if (format === 'grouped-csv') {
        content = DataManager.exportDatasetAsGroupedCsv(activeDataset.id)
        filename = `${activeDataset.name}_grouped_${Date.now()}.csv`
      }

      const blob = new Blob([content], {
        type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8;',
      })
      const link = document.createElement('a')
      const url = URL.createObjectURL(blob)
      link.href = url
      link.download = filename
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      const error = err as Error
      setError(`导出失败: ${error.message}`)
    }
  }

  // 更新提取模板
  const handleUpdateTemplate = () => {
    if (activeDataset) {
      DataManager.setExtractionTemplate(activeDataset.id, extractionTemplate)
      const updated = DataManager.getAllDatasets()
      setDatasets(updated)
      setTemplateEditing(false)
    }
  }

  if (showLlmConfig) {
    return (
      <div className="app">
        <header className="app-header">
          <h1>🤖 大模型配置</h1>
          <p className="subtitle">请先配置大模型 API 以使用扫描功能</p>
        </header>
        <div className="container">
          <LlmConfig
            onConfigured={(configured) => {
              if (configured) {
                setLlmConfigured(true)
                setShowLlmConfig(false)
              }
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-top">
          <h1>📋 纸质文件扫描识别系统</h1>
          <div className="api-status">
            {llmConfigured ? (
              <span className="status-badge configured">
                ✅ API 已配置
              </span>
            ) : (
              <span className="status-badge unconfigured">
                ⚠️ 需要配置 API
              </span>
            )}
          </div>
        </div>
        <p className="subtitle">
          使用大模型识别纸质文件，自动提取键值对数据
        </p>
        <button
          className="btn btn-secondary"
          onClick={() => setShowLlmConfig(true)}
          title="重新配置大模型 API"
        >
          🔧 配置 API
        </button>
      </header>

      <div className="container">
        {/* 左侧 - 数据集管理 */}
        <aside className="sidebar">
          <div className="dataset-manager">
            <h3>数据集管理</h3>

            <div className="new-dataset-form">
              <input
                type="text"
                value={newDatasetName}
                onChange={(e) => setNewDatasetName(e.target.value)}
                placeholder="输入数据集名称"
                className="input-field"
                onKeyPress={(e) => {
                  if (e.key === 'Enter') handleCreateDataset()
                }}
              />
              <button className="btn btn-primary" onClick={handleCreateDataset}>
                创建数据集
              </button>
            </div>

            <div className="dataset-list">
              {datasets.length === 0 ? (
                <p className="empty-tip">还未创建任何数据集</p>
              ) : (
                datasets.map((ds) => (
                  <div
                    key={ds.id}
                    className={`dataset-item ${
                      activeDatasetId === ds.id ? 'active' : ''
                    }`}
                  >
                    <div
                      className="dataset-item-content"
                      onClick={() => setActiveDatasetId(ds.id)}
                    >
                      <h4>{ds.name}</h4>
                      <p>{ds.scans.length} 份扫描</p>
                    </div>
                    <button
                      className="btn-delete"
                      onClick={() => handleDeleteDataset(ds.id)}
                      title="删除数据集"
                    >
                      ✕
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>

        {/* 右侧 - 主要内容 */}
        <main className="main-content">
          {!activeDataset ? (
            <div className="empty-state">
              <p>👈 请从左侧创建或选择一个数据集来开始</p>
            </div>
          ) : (
            <>
              {/* 工具栏 */}
              <div className="toolbar">
                <div className="toolbar-left">
                  <h2>{activeDataset.name}</h2>
                  <span className="badge">{activeDataset.scans.length} 份记录</span>
                </div>

                <div className="toolbar-right">
                  <button
                    className="btn btn-secondary"
                    onClick={() => setTemplateEditing(!templateEditing)}
                  >
                    {templateEditing ? '✕ 取消编辑' : '⚙️ 编辑提取规则'}
                  </button>

                  <div className="export-menu">
                    <button className="btn btn-secondary">📥 导出</button>
                    <div className="export-options">
                      <button onClick={() => handleExport('json')}>
                        导出为 JSON
                      </button>
                      <button onClick={() => handleExport('csv')}>
                        导出为 CSV (合并)
                      </button>
                      <button onClick={() => handleExport('grouped-csv')}>
                        导出为 CSV (分组)
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* 错误提示 */}
              {error && <div className="error-box">{error}</div>}

              {/* 处理状态 */}
              {processingStatus && (
                <div className="status-box">
                  <div className="spinner"></div>
                  {processingStatus}
                </div>
              )}

              {/* 提取规则编辑 */}
              {templateEditing && (
                <div className="template-editor">
                  <h3>编辑提取规则</h3>
                  <p className="template-help">
                    输入自然语言描述来指导大模型如何提取键值对。
                    <br />
                    示例: "提取订单号、客户名称、金额和日期"
                  </p>
                  <textarea
                    value={extractionTemplate}
                    onChange={(e) => setExtractionTemplate(e.target.value)}
                    placeholder="输入提取规则或留空使用默认规则"
                    className="textarea-field"
                    rows={4}
                  />
                  <div className="template-actions">
                    <button
                      className="btn btn-primary"
                      onClick={handleUpdateTemplate}
                    >
                      保存规则
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={() => setTemplateEditing(false)}
                    >
                      取消
                    </button>
                  </div>
                </div>
              )}

              {/* 相机组件 */}
              <Camera onCapture={handleCapture} isProcessing={isProcessing} />

              {/* 扫描记录列表 */}
              {activeDataset.scans.length === 0 ? (
                <div className="empty-state">
                  <p>📸 还未进行任何扫描，请使用上方的相机功能扫描纸质文件</p>
                </div>
              ) : (
                <div className="scans-section">
                  <h3>扫描记录列表</h3>
                  <div className="scans-list">
                    {activeDataset.scans.map((scan: ScanRecord) => (
                      <ScanViewer
                        key={scan.id}
                        scan={scan}
                        onUpdateKeyValue={(pairId, newKey, newValue) =>
                          handleUpdateKeyValue(scan.id, pairId, newKey, newValue)
                        }
                        onDeleteKeyValue={(pairId) =>
                          handleDeleteKeyValue(scan.id, pairId)
                        }
                        onAddKeyValue={(key, value) =>
                          handleAddKeyValue(scan.id, key, value)
                        }
                        onDelete={() => handleDeleteScan(scan.id)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

export default App
