import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  TextField,
  Typography,
  Alert,
  Stepper,
  Step,
  StepLabel,
  CircularProgress,
  StepConnector,
  stepConnectorClasses,
  styled,
  Grid,
  Switch,
  FormControlLabel,
  Chip,
  IconButton,
  Paper,
  Divider,
  Container,
} from '@mui/material';
import {
  Upload as UploadIcon,
  CloudUpload as CloudUploadIcon,
  Check as CheckIcon,
  Description as DescriptionIcon,
  Settings as SettingsIcon,
  CloudDone as CloudDoneIcon,
  Tune as TuneIcon,
  Delete as DeleteIcon,
  ContentCopy as ContentCopyIcon,
  SpaceBar as SpaceBarIcon,
  LinkOff as LinkOffIcon,
  Email as EmailIcon,
} from '@mui/icons-material';
import axios from 'axios';

const ColorlibConnector = styled(StepConnector)(({ theme }) => ({
  [`&.${stepConnectorClasses.alternativeLabel}`]: {
    top: 22,
  },
  [`&.${stepConnectorClasses.active}`]: {
    [`& .${stepConnectorClasses.line}`]: {
      backgroundColor: theme.palette.primary.main,
    },
  },
  [`&.${stepConnectorClasses.completed}`]: {
    [`& .${stepConnectorClasses.line}`]: {
      backgroundColor: theme.palette.primary.main,
    },
  },
  [`& .${stepConnectorClasses.line}`]: {
    height: 3,
    border: 0,
    backgroundColor: theme.palette.grey[300],
    borderRadius: 1,
  },
}));

const ColorlibStepIconRoot = styled('div')(({ theme, ownerState }) => ({
  backgroundColor: theme.palette.grey[300],
  zIndex: 1,
  color: '#fff',
  width: 50,
  height: 50,
  display: 'flex',
  borderRadius: '50%',
  justifyContent: 'center',
  alignItems: 'center',
  ...(ownerState.active && {
    backgroundColor: theme.palette.primary.main,
    boxShadow: '0 4px 10px 0 rgba(0,0,0,.25)',
  }),
  ...(ownerState.completed && {
    backgroundColor: theme.palette.primary.main,
  }),
}));

function ColorlibStepIcon(props) {
  const { active, completed, className, icon } = props;

  const icons = {
    1: <SettingsIcon />,
    2: <DescriptionIcon />,
    3: <TuneIcon />,
    4: <CloudUploadIcon />,
  };

  return (
    <ColorlibStepIconRoot ownerState={{ completed, active }} className={className}>
      {completed ? <CheckIcon /> : icons[String(icon)]}
    </ColorlibStepIconRoot>
  );
}

// 分段配置组件

const ChunkingConfigStep = ({
  config,
  onConfigChange,
  files,
  onGeneratePreview,
  previewData,
  previewLoading
}) => {
  // 处理配置变更
  const handleConfigChange = (key, value) => {
    onConfigChange(key, value);
  };

  return (
    <Box sx={{ mt: 3 }}>
      <Grid container spacing={3}>
        {/* 左侧配置面板 */}
        <Grid item xs={12} lg={4}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 3 }}>
                <TuneIcon />
                分段参数配置
              </Typography>

              <Box sx={{ mb: 3 }}>
                <TextField
                  fullWidth
                  label="分隔符"
                  value={config.separators}
                  onChange={(e) => handleConfigChange('separators', e.target.value)}
                  placeholder="例如：\n\n,\n, ,.,,,，,。"
                  helperText="base1.py默认分隔符：\n\n,\n, ,.,,,，,。（用逗号分隔）"
                  sx={{ mb: 3 }}
                />

                <TextField
                  fullWidth
                  label="最大分段大小"
                  type="number"
                  value={config.maxChunkSize}
                  onChange={(e) => handleConfigChange('maxChunkSize', parseInt(e.target.value) || 300)}
                  helperText="base1.py默认：300字符"
                  sx={{ mb: 3 }}
                  InputProps={{
                    inputProps: { min: 50, max: 1000 }  // 调整范围适应base1.py
                  }}
                />

                <TextField
                  fullWidth
                  label="重叠长度"
                  type="number"
                  value={config.chunkOverlap}
                  onChange={(e) => handleConfigChange('chunkOverlap', parseInt(e.target.value) || 50)}
                  helperText={`base1.py默认：50字符（建议为分块大小的 10%-20%）`}
                  sx={{ mb: 3 }}
                  InputProps={{
                    inputProps: { min: 0, max: config.maxChunkSize * 0.3 }
                  }}
                />
              </Box>

              <Divider sx={{ my: 3 }} />

              <Typography variant="subtitle1" gutterBottom sx={{ mb: 2 }}>
                文本清洗选项
              </Typography>

              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={config.replaceSpaces}
                      onChange={(e) => handleConfigChange('replaceSpaces', e.target.checked)}
                    />
                  }
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <SpaceBarIcon fontSize="small" />
                      替换连续空格为单个空格
                    </Box>
                  }
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={config.replaceNewlines}
                      onChange={(e) => handleConfigChange('replaceNewlines', e.target.checked)}
                    />
                  }
                  label="替换换行符为空格"
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={config.replaceTabs}
                      onChange={(e) => handleConfigChange('replaceTabs', e.target.checked)}
                    />
                  }
                  label="替换制表符为空格"
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={config.removeUrls}
                      onChange={(e) => handleConfigChange('removeUrls', e.target.checked)}
                    />
                  }
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <LinkOffIcon fontSize="small" />
                      删除所有URL链接
                    </Box>
                  }
                />

                <FormControlLabel
                  control={
                    <Switch
                      checked={config.removeEmails}
                      onChange={(e) => handleConfigChange('removeEmails', e.target.checked)}
                    />
                  }
                  label={
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <EmailIcon fontSize="small" />
                      删除所有电子邮件地址
                    </Box>
                  }
                />
              </Box>

              <Button
                variant="contained"
                onClick={() => onGeneratePreview(config)}
                disabled={previewLoading || files.length === 0}
                fullWidth
                sx={{ mt: 4 }}
                startIcon={previewLoading ? <CircularProgress size={20} /> : null}
                size="large"
              >
                {previewLoading ? '生成预览中...' : '生成预览'}
              </Button>
            </CardContent>
          </Card>
        </Grid>

        {/* 右侧预览面板 */}
        <Grid item xs={12} lg={8}>
          <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: 0 }}>
              {!previewData ? (
                <Box sx={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  alignItems: 'center',
                  p: 4
                }}>
                  <DescriptionIcon sx={{ fontSize: 80, color: 'text.secondary', mb: 2, opacity: 0.5 }} />
                  <Typography variant="body1" color="text.secondary" sx={{ mb: 1 }}>
                    配置参数后点击"生成预览"查看分段效果
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    支持预览所有文本块
                  </Typography>
                </Box>
              ) : (
                <>
                  {/* 统计信息 */}
                  <Box sx={{ p: 3, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Grid container spacing={2}>
                      <Grid item xs={6} sm={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="h4" color="primary">
                            {previewData.totalChunks}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            总分段数
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="h4" color="primary">
                            {previewData.statistics?.avgChunkSize || previewData.avgChunkSize}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            平均长度
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="h4" color="primary">
                            {config.maxChunkSize}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            最大长度
                          </Typography>
                        </Box>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Box sx={{ textAlign: 'center' }}>
                          <Typography variant="h4" color="primary">
                            {config.chunkOverlap}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            重叠长度
                          </Typography>
                        </Box>
                      </Grid>
                    </Grid>
                  </Box>

                  {/* 文本块列表 */}
                  <Box sx={{
                    flex: 1,
                    overflow: 'auto',
                    p: 3
                  }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                      <Typography variant="h6">
                        所有文本块（共 {previewData.chunks.length} 个）
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        实际将生成 {previewData.totalChunks} 个文本块
                      </Typography>
                    </Box>

                    {previewData.chunks.map((chunk) => (
                      <Paper
                        key={chunk.id}
                        sx={{
                          mb: 3,
                          p: 3,
                          border: '1px solid',
                          borderColor: 'divider',
                          '&:hover': {
                            borderColor: 'primary.main',
                            bgcolor: 'action.hover',
                            boxShadow: 1
                          }
                        }}
                      >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Chip
                              label={`#${chunk.id}`}
                              color="primary"
                              size="medium"
                            />
                            <Chip
                              label={`${chunk.size} 字符`}
                              variant="outlined"
                              size="medium"
                            />
                            {chunk.tokens && (
                              <Chip
                                label={`${chunk.tokens} tokens`}
                                variant="outlined"
                                size="medium"
                              />
                            )}
                          </Box>
                          <IconButton
                            onClick={() => {
                              navigator.clipboard.writeText(chunk.text);
                              // 可以添加Toast通知
                            }}
                            title="复制文本"
                            sx={{
                              bgcolor: 'action.hover',
                              '&:hover': {
                                bgcolor: 'action.selected'
                              }
                            }}
                          >
                            <ContentCopyIcon />
                          </IconButton>
                        </Box>
                        <Typography
                          variant="body1"
                          sx={{
                            whiteSpace: 'pre-wrap',
                            lineHeight: 1.7,
                            color: 'text.primary',
                            fontFamily: 'monospace',
                            fontSize: '0.95rem'
                          }}
                        >
                          {chunk.text}
                        </Typography>
                        {chunk.source && (
                          <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
                            <Typography variant="caption" color="text.secondary">
                              来源: {chunk.source}
                              {chunk.page && ` · 第 ${chunk.page} 页`}
                            </Typography>
                          </Box>
                        )}
                      </Paper>
                    ))}
                  </Box>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

const CreateKnowledgeBase = () => {
  const navigate = useNavigate();
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // 表单数据
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });

  // 文件上传
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);

  // 分段配置
  const [chunkingConfig, setChunkingConfig] = useState({
  separators: '\\n\\n,\\n, ,.,,,，,。',  // 添加base1.py的默认分隔符
  chunkOverlap: 50,  // base1.py默认值
  maxChunkSize: 1000,  // base1.py默认值
  replaceSpaces: true,
  replaceNewlines: true,
  replaceTabs: true,
  removeUrls: true,
  removeEmails: true,
});

  // 预览数据
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // 创建结果
  const [createdKbId, setCreatedKbId] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [processResult, setProcessResult] = useState(null);
  const [success, setSuccess] = useState(false);

  const steps = [
    { label: '基本信息', description: '填写知识库基本信息' },
    { label: '上传文档', description: '上传PDF文档到知识库' },
    { label: '分段配置', description: '配置文本分段参数' },
    { label: '创建处理', description: '创建知识库并处理文档' },
  ];

  const handleNext = () => {
    if (activeStep === steps.length - 1) {
      // 确保有有效的kbId才跳转
      if (createdKbId && createdKbId !== 'null') {
        navigate(`/knowledge-bases/${createdKbId}`);
      } else {
        console.error('没有有效的知识库ID，无法跳转');
        setError('创建成功但无法跳转，请从知识库列表访问');
        // 或者跳转到知识库列表页
        navigate('/knowledge-bases');
      }
    } else {
      setActiveStep((prevStep) => prevStep + 1);
    }
  };

  const handleBack = () => {
    if (activeStep === 0) {
      navigate('/knowledge-bases');
    } else {
      setActiveStep((prevStep) => prevStep - 1);
    }
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleFileChange = (e) => {
    const selectedFiles = Array.from(e.target.files);
    setFiles(selectedFiles);
    setPreviewData(null); // 清除之前的预览
  };

  const handleConfigChange = (key, value) => {
    setChunkingConfig((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  // 生成预览
  // 修改处理分隔符的函数
  const handleGeneratePreview = async (config) => {
    if (files.length === 0) {
      setError('请先上传PDF文件');
      return;
    }

    try {
      setPreviewLoading(true);
      setError(null);

      // 创建FormData发送文件
      const formData = new FormData();
      files.forEach((file, index) => {
        formData.append(`file${index}`, file);
      });

      // 处理分隔符配置 - 保持base1.py的格式
      const backendConfig = {
        ...config,
        // 使用base1.py的默认分隔符，但允许用户自定义
        separators: config.separators
          .split(',')
          .map(s => {
            const trimmed = s.trim();
            // 处理转义字符
            switch(trimmed) {
              case '\\n\\n': return '\n\n';
              case '\\n': return '\n';
              case '\\t': return '\t';
              case ' ': return ' ';
              case '.': return '.';
              case ',': return ',';
              case '，': return '，';
              case '。': return '。';
              default: return trimmed;
            }
          })
          .filter(s => s)
      };

      console.log('发送到后端的配置:', backendConfig);

      formData.append('config', JSON.stringify(backendConfig));

      // 发送到后端进行预览
      const response = await axios.post('/api/preview-chunking', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.data.success) {
        setPreviewData(response.data.data);
        console.log('预览数据:', response.data.data);
      } else {
        setError(response.data.error || '生成预览失败');
      }
    } catch (err) {
      console.error('生成预览失败:', err);
      setError(err.response?.data?.error || '生成预览失败');
    } finally {
      setPreviewLoading(false);
    }
  };

  // 创建知识库并处理文档
  const handleCreateAndProcess = async () => {
    if (!formData.name.trim()) {
      setError('请输入知识库名称');
      return;
    }

    if (files.length === 0) {
      setError('请至少选择一个PDF文件');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      // 1. 创建知识库
      const kbResponse = await axios.post('/api/knowledge-bases', {
        name: formData.name,
        description: formData.description,
        chunkingConfig: chunkingConfig,
      });

      if (!kbResponse.data.success) {
        throw new Error(kbResponse.data.error || '创建知识库失败');
      }

      const kbId = kbResponse.data.data.id;
      console.log('创建的知识库ID:', kbId); // 添加日志
      setCreatedKbId(kbId); // 立即设置ID

      // 2. 上传所有文件
      setUploading(true);
      const uploadPromises = files.map(file => {
        const uploadFormData = new FormData();
        uploadFormData.append('file', file);
        return axios.post(`/api/knowledge-bases/${kbId}/documents`, uploadFormData, {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
        });
      });

      // 等待所有文件上传完成
      await Promise.all(uploadPromises);
      setUploading(false);

      // 3. 立即处理文档
      setProcessing(true);
      const processResponse = await axios.post(`/api/knowledge-bases/${kbId}/process`, {
        chunkingConfig: chunkingConfig,
      });

      if (!processResponse.data.success) {
        throw new Error(processResponse.data.error || '处理文档失败');
      }

      setProcessResult(processResponse.data);
      setSuccess(true);

      // 等待一下确保状态更新后再跳转
      setTimeout(() => {
        handleNext();
      }, 500);

    } catch (err) {
      console.error('创建失败:', err);
      // 提供更详细的错误信息
      let errorMessage = '创建知识库失败';
      if (err.response?.data?.error) {
        errorMessage = err.response.data.error;
      } else if (err.message) {
        errorMessage = err.message;
      }
      setError(errorMessage);

      // 如果已创建知识库但后续步骤失败，显示知识库ID
      if (createdKbId) {
        console.warn(`已创建的知识库ID: ${createdKbId}，但后续步骤失败`);
      }
    } finally {
      setLoading(false);
      setProcessing(false);
    }
  };

  const renderStepContent = (step) => {
    switch (step) {
      case 0:
        return (
          <Box sx={{ mt: 4, maxWidth: 800, mx: 'auto' }}>
            <Grid container spacing={3}>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="知识库名称"
                  name="name"
                  value={formData.name}
                  onChange={handleFormChange}
                  required
                  sx={{ mb: 3 }}
                  helperText="请输入一个简洁明了的名称，如：产品文档、技术规范等"
                  placeholder="例如：产品使用手册"
                  size="medium"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="描述（可选）"
                  name="description"
                  value={formData.description}
                  onChange={handleFormChange}
                  multiline
                  rows={4}
                  helperText="描述知识库的内容和用途，帮助您更好地管理"
                  placeholder="例如：包含所有产品的使用说明和常见问题解答"
                  size="medium"
                />
              </Grid>
            </Grid>
          </Box>
        );

      case 1:
        return (
          <Box sx={{ mt: 4 }}>
            <input
              accept=".pdf"
              style={{ display: 'none' }}
              id="file-upload-multiple"
              type="file"
              multiple
              onChange={handleFileChange}
            />
            <Box sx={{ maxWidth: 800, mx: 'auto', mb: 4 }}>
              <label htmlFor="file-upload-multiple">
                <Button
                  variant="outlined"
                  component="span"
                  startIcon={<UploadIcon />}
                  sx={{ py: 3, width: '100%', mb: 3 }}
                  size="large"
                >
                  <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <UploadIcon sx={{ fontSize: 48, mb: 1 }} />
                    <Typography variant="h6">点击选择PDF文件</Typography>
                    <Typography variant="caption" color="text.secondary">
                      支持批量上传多个PDF文件
                    </Typography>
                  </Box>
                </Button>
              </label>
            </Box>

            {files.length > 0 && (
              <Box sx={{ maxWidth: 1000, mx: 'auto', mb: 4 }}>
                <Typography variant="h6" gutterBottom>
                  已选择 {files.length} 个文件：
                </Typography>
                <Paper
                  sx={{
                    maxHeight: 400,
                    overflow: 'auto',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 1,
                    p: 2,
                  }}
                >
                  {files.map((file, index) => (
                    <Paper
                      key={index}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        py: 2,
                        px: 3,
                        mb: 1,
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        '&:hover': {
                          bgcolor: 'action.hover'
                        }
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
                        <DescriptionIcon color="primary" />
                        <Box sx={{ minWidth: 0 }}>
                          <Typography
                            variant="subtitle1"
                            sx={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {file.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {(file.size / 1024 / 1024).toFixed(2)} MB
                          </Typography>
                        </Box>
                      </Box>
                      <IconButton
                        onClick={() => {
                          const newFiles = [...files];
                          newFiles.splice(index, 1);
                          setFiles(newFiles);
                        }}
                        title="删除文件"
                        sx={{ color: 'error.main' }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Paper>
                  ))}
                </Paper>
              </Box>
            )}

            {files.length === 0 && (
              <Box sx={{ textAlign: 'center', maxWidth: 600, mx: 'auto', mt: 4 }}>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 2 }}>
                  请选择要上传的PDF文档
                </Typography>
              </Box>
            )}
          </Box>
        );

      case 2:
        return (
          <ChunkingConfigStep
            config={chunkingConfig}
            onConfigChange={handleConfigChange}
            files={files}
            onGeneratePreview={handleGeneratePreview}
            previewData={previewData}
            previewLoading={previewLoading}
          />
        );

      case 3:
        return (
          <Box sx={{ mt: 4, textAlign: 'center', maxWidth: 800, mx: 'auto' }}>
            {success ? (
              <>
                <CloudDoneIcon sx={{ fontSize: 80, color: 'success.main', mb: 3 }} />
                <Typography variant="h4" gutterBottom>
                  创建成功！
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
                  知识库已成功创建并完成处理
                  {createdKbId && (
                    <Typography variant="body2" component="span" sx={{ display: 'block', mt: 1 }}>
                      知识库ID: {createdKbId}
                    </Typography>
                  )}
                </Typography>
                {processResult && (
                  <Alert severity="success" sx={{ mb: 4 }}>
                    <Typography variant="body1">
                      {processResult.message}
                    </Typography>
                    {processResult.data && (
                      <Box sx={{ mt: 2 }}>
                        <Typography variant="body2">
                          文档数量: {processResult.data.document_count} 个
                        </Typography>
                        <Typography variant="body2">
                          处理时间: {new Date(processResult.data.processed_at).toLocaleString('zh-CN')}
                        </Typography>
                      </Box>
                    )}
                  </Alert>
                )}
                <Button
                  variant="contained"
                  onClick={handleNext}
                  sx={{ mt: 2, px: 4, py: 1.5 }}
                  size="large"
                >
                  查看知识库
                </Button>

                {/* 添加一个备用的查看按钮 */}
                {createdKbId && (
                  <Button
                    variant="outlined"
                    onClick={() => navigate(`/knowledge-bases/${createdKbId}`)}
                    sx={{ mt: 2, ml: 2, px: 4, py: 1.5 }}
                    size="large"
                  >
                    直接查看
                  </Button>
                )}
              </>
            ) : (
              <>
                <CloudUploadIcon sx={{ fontSize: 80, color: 'primary.main', mb: 3 }} />
                <Typography variant="h4" gutterBottom>
                  准备创建知识库
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 5 }}>
                  即将创建知识库并处理 {files.length} 个PDF文档
                </Typography>

                <Box sx={{ mb: 5, textAlign: 'left' }}>
                  <Paper variant="outlined" sx={{ p: 4 }}>
                    <Grid container spacing={3}>
                      <Grid item xs={12}>
                        <Typography variant="h6" gutterBottom>
                          配置概览
                        </Typography>
                        <Divider sx={{ mb: 3 }} />
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          知识库名称
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          {formData.name}
                        </Typography>
                      </Grid>
                      {formData.description && (
                        <Grid item xs={12} sm={6}>
                          <Typography variant="body2" color="text.secondary" gutterBottom>
                            描述
                          </Typography>
                          <Typography variant="body1" sx={{ fontWeight: 500 }}>
                            {formData.description}
                          </Typography>
                        </Grid>
                      )}
                      <Grid item xs={12}>
                        <Divider sx={{ my: 2 }} />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          文档数量
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          {files.length} 个
                        </Typography>
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          最大分段大小
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          {chunkingConfig.maxChunkSize} 字符
                        </Typography>
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          重叠长度
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500 }}>
                          {chunkingConfig.chunkOverlap} 字符
                        </Typography>
                      </Grid>
                      <Grid item xs={12}>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                          分隔符
                        </Typography>
                        <Typography variant="body1" sx={{ fontWeight: 500, fontFamily: 'monospace' }}>
                          {chunkingConfig.separators}
                        </Typography>
                      </Grid>
                    </Grid>
                  </Paper>
                </Box>

                <Button
                  variant="contained"
                  onClick={handleCreateAndProcess}
                  disabled={loading || uploading || processing}
                  sx={{ mb: 5, px: 6, py: 2 }}
                  size="large"
                >
                  {processing ? (
                    <>
                      <CircularProgress size={24} sx={{ mr: 2 }} />
                      处理中...
                    </>
                  ) : uploading ? (
                    '上传中...'
                  ) : loading ? (
                    '创建中...'
                  ) : (
                    '创建知识库并处理文档'
                  )}
                </Button>
              </>
            )}
          </Box>
        );

      default:
        return null;
    }
  };

  const isStepComplete = (step) => {
    switch (step) {
      case 0:
        return formData.name.trim() !== '';
      case 1:
        return files.length > 0;
      case 2:
        return previewData !== null;
      case 3:
        return success;
      default:
        return false;
    }
  };

  const getStepButton = () => {
    if (activeStep === 0) {
      return (
        <Button
          variant="contained"
          onClick={handleNext}
          disabled={!formData.name.trim()}
          fullWidth
          size="large"
        >
          下一步：上传文档
        </Button>
      );
    } else if (activeStep === 1) {
      return (
        <Button
          variant="contained"
          onClick={handleNext}
          disabled={files.length === 0}
          fullWidth
          size="large"
        >
          下一步：分段配置
        </Button>
      );
    } else if (activeStep === 2) {
      return (
        <Button
          variant="contained"
          onClick={handleNext}
          disabled={!isStepComplete(2)}
          fullWidth
          size="large"
        >
          下一步：创建处理
        </Button>
      );
    }
    return null;
  };

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ mb: 6 }}>
        <Typography variant="h3" component="h1" fontWeight={700} gutterBottom>
          创建知识库
        </Typography>
        <Typography variant="h6" color="text.secondary">
          四步创建您的专属知识库
        </Typography>
      </Box>

      <Card sx={{ mb: 4 }}>
        <CardContent>
          <Stepper
            activeStep={activeStep}
            alternativeLabel
            connector={<ColorlibConnector />}
            sx={{ mb: 6 }}
          >
            {steps.map((step, index) => (
              <Step key={step.label} completed={isStepComplete(index)}>
                <StepLabel
                  StepIconComponent={ColorlibStepIcon}
                  sx={{
                    '& .MuiStepLabel-label': {
                      fontSize: '1.1rem',
                      fontWeight: 500,
                    }
                  }}
                >
                  {step.label}
                </StepLabel>
              </Step>
            ))}
          </Stepper>

          {error && (
            <Alert
              severity="error"
              sx={{ mb: 4, maxWidth: 800, mx: 'auto' }}
              onClose={() => setError(null)}
            >
              <Typography variant="body1">{error}</Typography>
            </Alert>
          )}

          {renderStepContent(activeStep)}
        </CardContent>
      </Card>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', maxWidth: 800, mx: 'auto' }}>
        <Button
          onClick={handleBack}
          sx={{ minWidth: 150, py: 1.5 }}
          size="large"
        >
          {activeStep === 0 ? '返回列表' : '上一步'}
        </Button>

        <Box sx={{ flex: 1, maxWidth: 400, mx: 3 }}>
          {getStepButton()}
        </Box>

        {activeStep === 3 && success && (
          <Button
            variant="contained"
            onClick={handleNext}
            sx={{ minWidth: 150, py: 1.5 }}
            size="large"
          >
            完成
          </Button>
        )}
      </Box>
    </Container>
  );
};

export default CreateKnowledgeBase;