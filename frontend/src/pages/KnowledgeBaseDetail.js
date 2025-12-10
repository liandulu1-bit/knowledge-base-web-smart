import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  CircularProgress,
  Alert,
  Stack,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Refresh as RefreshIcon,
  MoreVert as MoreVertIcon,
  Upload as UploadIcon,
  Delete as DeleteIcon,
  Description as DescriptionIcon,
  InsertDriveFile as FileIcon,
  Storage as StorageIcon,
  Schedule as ScheduleIcon,
  CheckCircle as CheckCircleIcon,
  Error as ErrorIcon,
  HourglassEmpty as HourglassEmptyIcon,
  FolderOpen as FolderOpenIcon,
} from '@mui/icons-material';
import axios from 'axios';

const KnowledgeBaseDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [knowledgeBase, setKnowledgeBase] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [docMenuAnchor, setDocMenuAnchor] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  const fetchKnowledgeBase = useCallback(async () => {
    try {
      const response = await axios.get(`/api/knowledge-bases/${id}`);
      setKnowledgeBase(response.data.data);
      setError(null);
    } catch (err) {
      setError('获取知识库详情失败');
      console.error(err);
    }
  }, [id]);

  const fetchDocuments = useCallback(async () => {
    try {
      const response = await axios.get(`/api/knowledge-bases/${id}/documents`);
      setDocuments(response.data.data || []);
    } catch (err) {
      console.error('获取文档列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchKnowledgeBase();
      fetchDocuments();
    }
  }, [id, fetchKnowledgeBase, fetchDocuments]);

  const refreshData = useCallback(() => {
    fetchKnowledgeBase();
    fetchDocuments();
  }, [fetchKnowledgeBase, fetchDocuments]);

  const handleProcess = async () => {
    try {
      setProcessing(true);
      await axios.post(`/api/knowledge-bases/${id}/process`);
      refreshData();
    } catch (err) {
      console.error('处理失败:', err);
      setError(err.response?.data?.error || '处理失败');
    } finally {
      setProcessing(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file && file.type === 'application/pdf') {
      setSelectedFile(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    try {
      setUploading(true);
      const formData = new FormData();
      formData.append('file', selectedFile);

      await axios.post(`/api/knowledge-bases/${id}/documents`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setSelectedFile(null);
      setUploadDialogOpen(false);
      refreshData();
    } catch (err) {
      console.error('上传失败:', err);
      setError(err.response?.data?.error || '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!selectedDoc) return;

    try {
      await axios.delete(`/api/knowledge-bases/${id}/documents/${selectedDoc.id}`);
      setDocMenuAnchor(null);
      setSelectedDoc(null);
      refreshData();
    } catch (err) {
      console.error('删除失败:', err);
      setError('删除文档失败');
    }
  };

  const handleDocMenuOpen = (event, doc) => {
    setDocMenuAnchor(event.currentTarget);
    setSelectedDoc(doc);
  };

  const handleDocMenuClose = () => {
    setDocMenuAnchor(null);
    setSelectedDoc(null);
  };

  const getStatusConfig = (status) => {
    switch (status) {
      case 'ready':
        return {
          color: 'success',
          text: '就绪',
          icon: <CheckCircleIcon />,
        };
      case 'processing':
        return {
          color: 'warning',
          text: '处理中',
          icon: <HourglassEmptyIcon />,
        };
      case 'error':
        return {
          color: 'error',
          text: '错误',
          icon: <ErrorIcon />,
        };
      case 'has_documents':
        return {
          color: 'info',
          text: '待处理',
          icon: <FolderOpenIcon />,
        };
      default:
        return {
          color: 'default',
          text: '空',
          icon: <FolderOpenIcon />,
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

  if (loading && !knowledgeBase) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (!knowledgeBase) {
    return (
      <Alert severity="error">
        知识库不存在
        <Button onClick={() => navigate('/knowledge-bases')} sx={{ ml: 2 }}>
          返回列表
        </Button>
      </Alert>
    );
  }

  const statusConfig = getStatusConfig(knowledgeBase.status);

  return (
    <Box>
      {/* 头部 */}
      <Box sx={{ mb: 4, display: 'flex', alignItems: 'center', gap: 2 }}>
        <IconButton onClick={() => navigate('/knowledge-bases')}>
          <ArrowBackIcon />
        </IconButton>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h4" component="h1" fontWeight={700}>
            {knowledgeBase.name}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            {knowledgeBase.description || '暂无描述'}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <IconButton onClick={refreshData}>
            <RefreshIcon />
          </IconButton>
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={() => setUploadDialogOpen(true)}
          >
            上传文档
          </Button>
          {(knowledgeBase.status === 'has_documents' || knowledgeBase.status === 'error') && (
            <Button
              variant="contained"
              onClick={handleProcess}
              disabled={processing}
              startIcon={processing ? <CircularProgress size={20} /> : <StorageIcon />}
            >
              {processing ? '处理中...' : '处理文档'}
            </Button>
          )}
        </Stack>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* 概览卡片 */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Stack alignItems="center" spacing={1}>
                <Chip
                  icon={statusConfig.icon}
                  label={statusConfig.text}
                  color={statusConfig.color}
                  sx={{ mb: 1 }}
                />
                <Typography variant="h6">状态</Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Stack alignItems="center" spacing={1}>
                <Typography variant="h4" color="primary">
                  {knowledgeBase.document_count || 0}
                </Typography>
                <Typography variant="h6">文档数量</Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Stack alignItems="center" spacing={1}>
                <ScheduleIcon color="action" sx={{ fontSize: 40 }} />
                <Typography variant="h6">创建时间</Typography>
                <Typography variant="body2" color="text.secondary">
                  {formatDate(knowledgeBase.created_at)}
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Stack alignItems="center" spacing={1}>
                <ScheduleIcon color="action" sx={{ fontSize: 40 }} />
                <Typography variant="h6">更新时间</Typography>
                <Typography variant="body2" color="text.secondary">
                  {formatDate(knowledgeBase.updated_at)}
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* 文档列表 */}
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
            <Typography variant="h5" component="h2">
              文档列表
            </Typography>
            <Button
              variant="outlined"
              startIcon={<UploadIcon />}
              onClick={() => setUploadDialogOpen(true)}
            >
              上传新文档
            </Button>
          </Box>

          {documents.length === 0 ? (
            <Paper sx={{ p: 6, textAlign: 'center' }}>
              <DescriptionIcon sx={{ fontSize: 60, color: 'text.secondary', mb: 2, opacity: 0.5 }} />
              <Typography variant="h6" color="text.secondary" gutterBottom>
                暂无文档
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                上传PDF文档开始构建知识库
              </Typography>
              <Button
                variant="contained"
                startIcon={<UploadIcon />}
                onClick={() => setUploadDialogOpen(true)}
              >
                上传文档
              </Button>
            </Paper>
          ) : (
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>文件名</TableCell>
                    <TableCell>大小</TableCell>
                    <TableCell>上传时间</TableCell>
                    <TableCell align="right">操作</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {documents.map((doc) => (
                    <TableRow key={doc.id} hover>
                      <TableCell>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <FileIcon color="action" />
                          <Typography variant="body2" sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {doc.name}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {formatFileSize(doc.size)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color="text.secondary">
                          {formatDate(doc.uploaded_at)}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        <IconButton size="small" onClick={(e) => handleDocMenuOpen(e, doc)}>
                          <MoreVertIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* 处理进度 */}
      {knowledgeBase.status === 'processing' && (
        <Card sx={{ mt: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>
              处理进度
            </Typography>
            <LinearProgress sx={{ mb: 1 }} />
            <Typography variant="body2" color="text.secondary">
              正在处理文档并创建向量索引，请稍候...
            </Typography>
          </CardContent>
        </Card>
      )}

      {/* 上传对话框 */}
      <Dialog open={uploadDialogOpen} onClose={() => setUploadDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>上传文档</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2 }}>
            <input
              accept=".pdf"
              style={{ display: 'none' }}
              id="file-upload"
              type="file"
              onChange={handleFileSelect}
            />
            <label htmlFor="file-upload">
              <Button
                variant="outlined"
                component="span"
                fullWidth
                sx={{ mb: 2, py: 2 }}
              >
                {selectedFile ? selectedFile.name : '选择PDF文件'}
              </Button>
            </label>
            <Typography variant="caption" color="text.secondary">
              支持上传单个PDF文件，文件大小不超过50MB
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUploadDialogOpen(false)}>取消</Button>
          <Button
            variant="contained"
            onClick={handleUpload}
            disabled={!selectedFile || uploading}
          >
            {uploading ? <CircularProgress size={20} /> : '上传'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* 文档操作菜单 */}
      <Menu
        anchorEl={docMenuAnchor}
        open={Boolean(docMenuAnchor)}
        onClose={handleDocMenuClose}
      >
        <MenuItem onClick={handleDeleteDoc} sx={{ color: 'error.main' }}>
          <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
          删除文档
        </MenuItem>
      </Menu>
    </Box>
  );
};

export default KnowledgeBaseDetail;