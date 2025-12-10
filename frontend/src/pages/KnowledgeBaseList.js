import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  Typography,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  CircularProgress,
  Alert,
  Stack,
  TextField,
  InputAdornment,
  Paper,
  LinearProgress,
  Divider,
  ListItemIcon,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import {
  Add as AddIcon,
  MoreVert as MoreVertIcon,
  Search as SearchIcon,
  Folder as FolderIcon,
  Description as DescriptionIcon,
  Refresh as RefreshIcon,
  CloudUpload as CloudUploadIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  HourglassEmpty as HourglassEmptyIcon,
  Delete as DeleteIcon,
  FolderOpen as FolderOpenIcon,
} from '@mui/icons-material';
import axios from 'axios';

const KnowledgeBaseList = () => {
  const [knowledgeBases, setKnowledgeBases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [anchorEl, setAnchorEl] = useState(null);
  const [selectedKb, setSelectedKb] = useState(null);
  const [processingKb, setProcessingKb] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    fetchKnowledgeBases();
    // 每30秒刷新一次状态
    const interval = setInterval(fetchKnowledgeBases, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchKnowledgeBases = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/knowledge-bases');
      setKnowledgeBases(response.data.data || []);
      setError(null);
    } catch (err) {
      setError('获取知识库列表失败');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleMenuOpen = (event, kb) => {
    setAnchorEl(event.currentTarget);
    setSelectedKb(kb);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedKb(null);
  };

  const handleDeleteClick = () => {
    console.log('handleDeleteClick - selectedKb:', selectedKb);
    console.log('名称:', selectedKb?.name);
    console.log('ID:', selectedKb?.id);
    console.log('完整对象:', JSON.stringify(selectedKb, null, 2));

    if (selectedKb) {
      setDeleteConfirmOpen(true);
      // 只关闭菜单，不清空 selectedKb
      setAnchorEl(null);
    }
  };

  // 修改 handleDeleteConfirm 函数
  const handleDeleteConfirm = async () => {
    console.log('handleDeleteConfirm 函数被调用', selectedKb);

    if (!selectedKb) {
      console.log('selectedKb 为空，无法删除');
      return;
    }

    try {
      setDeleting(true);
      console.log('正在删除知识库:', selectedKb.id);

      // 调用删除 API
      const response = await axios.delete(`/api/knowledge-bases/${selectedKb.id}`);
      console.log('删除响应:', response.data);

      // 刷新列表
      await fetchKnowledgeBases();

      // 显示成功消息
      setError(null);

      // 关闭对话框并清空 selectedKb
      setDeleteConfirmOpen(false);
      setSelectedKb(null);

    } catch (err) {
      console.error('删除失败:', err);
      const errorMsg = err.response?.data?.error || err.message || '删除知识库失败';
      setError(`删除失败: ${errorMsg}`);

      // 确保关闭对话框
      setDeleteConfirmOpen(false);
      setSelectedKb(null); // 出错时也要清空
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteCancel = () => {
    setDeleteConfirmOpen(false);
    setSelectedKb(null); // 在这里清空 selectedKb
  };


  const handleProcess = async (kb) => {
    try {
      setProcessingKb(kb.id);
      await axios.post(`/api/knowledge-bases/${kb.id}/process`);
      fetchKnowledgeBases();
    } catch (err) {
      console.error('处理失败:', err);
      setError(err.response?.data?.error || '处理知识库失败');
    } finally {
      setProcessingKb(null);
    }
  };

  const getStatusConfig = (status) => {
    switch (status) {
      case 'ready':
        return {
          color: 'success',
          text: '就绪',
          icon: <CheckCircleIcon fontSize="small" />,
        };
      case 'processing':
        return {
          color: 'warning',
          text: '处理中',
          icon: <HourglassEmptyIcon fontSize="small" />,
        };
      case 'error':
        return {
          color: 'error',
          text: '错误',
          icon: <ErrorIcon fontSize="small" />,
        };
      case 'has_documents':
        return {
          color: 'info',
          text: '待处理',
          icon: <CloudUploadIcon fontSize="small" />,
        };
      default:
        return {
          color: 'default',
          text: '空',
          icon: <FolderOpenIcon fontSize="small" />,
        };
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const filteredKbs = knowledgeBases.filter(kb =>
    kb.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    kb.description?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading && knowledgeBases.length === 0) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h4" component="h1" fontWeight={700} gutterBottom>
          知识库管理
        </Typography>
        <Typography variant="body1" color="text.secondary">
          创建和管理您的知识库，上传文档并生成向量索引
        </Typography>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
            <TextField
              placeholder="搜索知识库..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              sx={{ flex: 1 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              }}
            />
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => navigate('/knowledge-bases/create')}
            >
              创建知识库
            </Button>
            <IconButton onClick={fetchKnowledgeBases}>
              <RefreshIcon />
            </IconButton>
          </Box>
        </CardContent>
      </Card>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          onClose={() => setError(null)}
          action={
            <Button color="inherit" size="small" onClick={fetchKnowledgeBases}>
              重试
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        {filteredKbs.map((kb) => {
          const statusConfig = getStatusConfig(kb.status);
          return (
            <Grid item xs={12} md={6} lg={4} key={kb.id}>
              <Card sx={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                transition: 'transform 0.2s, box-shadow 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: '0 10px 25px 0 rgb(0 0 0 / 0.1)',
                }
              }}>
                <CardContent sx={{ flexGrow: 1 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, maxWidth: '70%' }}>
                      <FolderIcon color="primary" />
                      <Typography variant="h6" component="h2" noWrap>
                        {kb.name}
                      </Typography>
                    </Box>
                    <IconButton size="small" onClick={(e) => handleMenuOpen(e, kb)}>
                      <MoreVertIcon />
                    </IconButton>
                  </Box>

                  <Typography color="text.secondary" sx={{
                    mb: 2,
                    fontSize: '0.875rem',
                    minHeight: '40px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                  }}>
                    {kb.description || '暂无描述'}
                  </Typography>

                  <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', gap: 1 }}>
                    <Chip
                      icon={statusConfig.icon}
                      label={statusConfig.text}
                      color={statusConfig.color}
                      size="small"
                    />
                    <Chip
                      icon={<DescriptionIcon />}
                      label={`${kb.document_count || 0} 个文档`}
                      variant="outlined"
                      size="small"
                    />
                  </Stack>

                  {kb.status === 'processing' && (
                    <Box sx={{ mb: 2 }}>
                      <LinearProgress sx={{ mb: 1 }} />
                      <Typography variant="caption" color="text.secondary">
                        正在处理中...
                      </Typography>
                    </Box>
                  )}

                  <Stack spacing={0.5}>
                    <Typography variant="caption" color="text.secondary" display="flex" alignItems="center">
                      创建: {formatDate(kb.created_at)}
                    </Typography>
                    {kb.updated_at && (
                      <Typography variant="caption" color="text.secondary" display="flex" alignItems="center">
                        更新: {formatDate(kb.updated_at)}
                      </Typography>
                    )}
                    {kb.processed_at && (
                      <Typography variant="caption" color="text.secondary" display="flex" alignItems="center">
                        处理: {formatDate(kb.processed_at)}
                      </Typography>
                    )}
                  </Stack>
                </CardContent>

                <Box sx={{ p: 2, pt: 0, display: 'flex', gap: 1 }}>
                  <Button
                    fullWidth
                    variant="outlined"
                    onClick={() => navigate(`/knowledge-bases/${kb.id}`)}
                    disabled={kb.status === 'processing'}
                  >
                    查看详情
                  </Button>
                  {(kb.status === 'has_documents' || kb.status === 'error') && (
                    <Button
                      fullWidth
                      variant="contained"
                      onClick={() => handleProcess(kb)}
                      disabled={processingKb === kb.id}
                      startIcon={processingKb === kb.id ? <CircularProgress size={20} /> : null}
                    >
                      {processingKb === kb.id ? '处理中' : '开始处理'}
                    </Button>
                  )}
                </Box>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      {filteredKbs.length === 0 && !loading && (
        <Paper sx={{ p: 6, textAlign: 'center', mt: 4 }}>
          <FolderIcon sx={{ fontSize: 60, color: 'text.secondary', mb: 2, opacity: 0.5 }} />
          <Typography variant="h6" color="text.secondary" gutterBottom>
            {searchTerm ? '未找到匹配的知识库' : '暂无知识库'}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 3 }}>
            {searchTerm ? '尝试使用其他关键词搜索' : '开始创建您的第一个知识库'}
          </Typography>
          {!searchTerm && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => navigate('/knowledge-bases/create')}
            >
              创建知识库
            </Button>
          )}
        </Paper>
      )}

      {/* 操作菜单 */}
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <MenuItem onClick={() => {
          navigate(`/knowledge-bases/${selectedKb?.id}`);
          handleMenuClose();
        }}>
          查看详情
        </MenuItem>
        <MenuItem onClick={() => {
          handleProcess(selectedKb);
          handleMenuClose();
        }}>
          重新处理
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={handleDeleteClick} // 直接调用 handleDeleteClick
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon>
            <DeleteIcon fontSize="small" color="error" />
          </ListItemIcon>
          删除知识库
        </MenuItem>
      </Menu>

      {/* 删除确认对话框 */}
      <Dialog
        open={deleteConfirmOpen}
        onClose={handleDeleteCancel}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          确认删除
        </DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ mt: 2 }}>
            确定要删除知识库 <strong>"{selectedKb?.name}"</strong> 吗？
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            此操作不可恢复，所有文档和向量数据将被永久删除。
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={handleDeleteCancel}
            disabled={deleting}
          >
            取消
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteConfirm}
            disabled={deleting}
            startIcon={deleting ? <CircularProgress size={20} /> : <DeleteIcon />}
          >
            {deleting ? '删除中...' : '确认删除'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default KnowledgeBaseList;