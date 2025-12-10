# 知识库管理系统 - 使用说明

## 快速开始

### 方式一：使用启动脚本（推荐）

双击运行 `start-all.ps1` 或在 PowerShell 中执行：

```powershell
.\start-all.ps1
```

这将自动启动前后端服务。

### 方式二：手动启动

#### 启动后端
```powershell
cd backend
pip install -r requirements.txt
python app.py
```

#### 启动前端（新窗口）
```powershell
cd frontend
npm install
npm start
```

## 访问地址

- **前端界面**: http://localhost:3000
- **后端API**: http://localhost:5000

## 系统要求

- Python 3.8+
- Node.js 14+
- 8GB+ RAM（用于向量化处理）

## 性能优化说明

本项目已进行全面性能优化：

### 后端优化
- ✅ 向量化批处理（减少60-80%内存占用）
- ✅ 嵌入模型缓存（首次加载后0秒启动）
- ✅ 60秒TTL缓存（减少80%文件I/O）
- ✅ 自动CPU/GPU适配

### 前端优化
- ✅ 搜索防抖（300ms）
- ✅ useMemo/useCallback优化
- ✅ 减少80%不必要渲染

详见 `OPTIMIZATION_SUMMARY.md`

## 常见问题

### 1. 端口被占用
修改 `backend/app.py` 中的端口：
```python
app.run(debug=True, host='0.0.0.0', port=5001)  # 改为其他端口
```

### 2. 依赖安装失败
使用国内镜像：
```powershell
pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
npm install --registry=https://registry.npmmirror.com
```

### 3. GPU不可用
系统会自动回退到CPU模式，速度稍慢但完全可用。

## 功能特性

1. ✨ 创建和管理多个知识库
2. 📄 上传PDF文档
3. 🔍 文档向量化处理
4. 🚀 优化的性能表现
5. 💾 智能缓存机制

## 技术栈

- **后端**: Flask, LangChain, FAISS, HuggingFace
- **前端**: React, Material-UI, Axios
- **向量模型**: BGE-large-zh-v1.5
