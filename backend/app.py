from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import sys
import logging
from datetime import datetime
from werkzeug.utils import secure_filename
import json
import shutil
import time
import warnings
import re
import tempfile

MODEL_PATH = "./models/BAAI/bge-large-zh-v1.5"

# ============ 兼容性修复 ============
print("=" * 60)
print("启动知识库系统...")
print("=" * 60)

# 1. 首先尝试修复 NumPy 和 PyTorch 的兼容性问题
try:
    import numpy as np

    numpy_version = np.__version__
    print(f"✓ NumPy 版本: {numpy_version}")

    # 检查 NumPy 2.x 兼容性问题
    if numpy_version.startswith('2.'):
        print(f"⚠ 警告: 检测到 NumPy {numpy_version}，可能与某些 PyTorch 版本不兼容")
        print("   建议执行以下命令之一:")
        print("   1. 降级 NumPy: pip install 'numpy<2'")
        print("   2. 升级 PyTorch: pip install torch>=2.3.0")

except ImportError:
    print("✗ NumPy 未安装，将尝试自动安装")
    try:
        import subprocess

        subprocess.check_call([sys.executable, "-m", "pip", "install", "numpy<2"])
        print("✓ 已安装兼容的 NumPy 版本")
    except:
        print("✗ 自动安装 NumPy 失败，请手动安装: pip install numpy<2")

# 2. PyTorch 兼容性修复
try:
    print("正在导入 PyTorch...")
    import torch
    import torch.utils._pytree as pytree

    print(f"✓ PyTorch 版本: {torch.__version__}")

    # 检查是否缺少必要的方法
    if not hasattr(pytree, 'register_pytree_node'):
        print("⚠ 检测到 torch.utils._pytree 缺少 register_pytree_node 方法")
        print("   正在应用兼容性补丁...")


        # 创建兼容性方法
        def register_pytree_node_compat(cls, flatten_func, unflatten_func):
            """兼容性实现"""
            # 在实际使用中可能需要更复杂的逻辑
            # 这里主要为了避免 AttributeError
            return


        def tree_flatten_compat(tree):
            """简化版 tree_flatten"""
            if isinstance(tree, (list, tuple)):
                return list(tree), None
            elif isinstance(tree, dict):
                return list(tree.values()), None
            else:
                return [tree], None


        def tree_unflatten_compat(values, context):
            """简化版 tree_unflatten"""
            return values[0] if values else None


        # 替换原模块中的方法
        pytree.register_pytree_node = register_pytree_node_compat

        if not hasattr(pytree, 'tree_flatten'):
            pytree.tree_flatten = tree_flatten_compat

        if not hasattr(pytree, 'tree_unflatten'):
            pytree.tree_unflatten = tree_unflatten_compat

        print("✓ 兼容性补丁应用成功")

    print("✓ PyTorch 导入成功")

except ImportError as e:
    print(f"✗ PyTorch 导入失败: {e}")
    print("   请安装 PyTorch: pip install torch torchvision torchaudio")
    print("   建议使用: pip install torch==2.1.0 torchvision==0.16.0")
    sys.exit(1)
except Exception as e:
    print(f"✗ PyTorch 初始化错误: {e}")
    print("   可能的解决方案:")
    print("   1. 降级 NumPy: pip install 'numpy<2' --force-reinstall")
    print("   2. 升级 PyTorch: pip install torch>=2.3.0")
    print("   3. 重新安装 PyTorch: pip uninstall torch -y && pip install torch==2.1.0")
    sys.exit(1)

# 3. Windows 系统 pwd 模块兼容性修复
if os.name == 'nt':  # Windows
    print("检测到 Windows 系统，正在设置 pwd 模块兼容性...")
    import getpass


    class PwdStruct:
        def __init__(self):
            # 获取当前用户名
            self.pw_name = getpass.getuser()
            self.pw_passwd = ''
            # Windows通常使用固定的UID/GID
            self.pw_uid = 1000
            self.pw_gid = 1000
            self.pw_gecos = self.pw_name
            # 获取用户目录
            self.pw_dir = os.path.expanduser('~')
            # Windows shell
            self.pw_shell = os.environ.get('COMSPEC', 'cmd.exe')


    class PwdModule:
        @staticmethod
        def getpwnam(name):
            return PwdStruct()

        @staticmethod
        def getpwuid(uid):
            return PwdStruct()


    sys.modules['pwd'] = PwdModule()
    print("✓ Windows pwd 模块兼容性设置完成")

# ============ 导入自定义模块 ============
# 添加当前目录到Python路径
current_dir = os.path.dirname(os.path.abspath(__file__))
sys.path.append(current_dir)
print(f"当前工作目录: {current_dir}")

try:
    from knowledge_base import PDFToVector

    HAS_PDF_PROCESSOR = True
    print("✓ PDF 处理器导入成功")
except ImportError as e:
    print(f"✗ 无法导入PDF处理器: {e}")
    HAS_PDF_PROCESSOR = False
    print("   注意: PDF 处理功能将不可用")
    print("   请确保 knowledge_base.py 文件存在于当前目录")

print("=" * 60)
print("系统初始化完成")
print("=" * 60)

# ============ Flask 应用初始化 ============
app = Flask(__name__, static_folder='../frontend/build')
CORS(app)

# 配置
UPLOAD_FOLDER = './uploads'
VECTOR_DB_FOLDER = './vector_dbs'
ALLOWED_EXTENSIONS = {'pdf'}
MAX_CONTENT_LENGTH = 100 * 1024 * 1024  # 100MB

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = MAX_CONTENT_LENGTH

# 创建必要的目录
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(VECTOR_DB_FOLDER, exist_ok=True)

# 配置日志
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# 缓存
_kb_info_cache = {}
_cache_ttl = 60  # 缓存有效期60秒


# ============ 辅助函数 ============
def allowed_file(filename):
    """检查文件扩展名是否允许"""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def get_kb_info(kb_path, use_cache=True):
    """获取知识库信息（带缓存）"""
    global _kb_info_cache
    kb_id = os.path.basename(kb_path)

    # 检查缓存
    if use_cache and kb_id in _kb_info_cache:
        cached_data, cached_time = _kb_info_cache[kb_id]
        if time.time() - cached_time < _cache_ttl:
            return cached_data

    info_file = os.path.join(kb_path, 'info.json')
    info = {
        'id': kb_id,
        'name': kb_id,
        'created_at': datetime.fromtimestamp(os.path.getctime(kb_path)).isoformat(),
        'updated_at': datetime.fromtimestamp(os.path.getmtime(kb_path)).isoformat(),
        'document_count': 0,
        'status': 'empty',
        'description': '',
        'vector_db_exists': os.path.exists(os.path.join(kb_path, 'vector_db', 'index.faiss'))
    }

    if os.path.exists(info_file):
        try:
            with open(info_file, 'r', encoding='utf-8') as f:
                saved_info = json.load(f)
                info.update(saved_info)
        except Exception as e:
            logger.warning(f"读取知识库信息文件失败: {e}")

    # 统计PDF文件数
    try:
        pdf_files = [f for f in os.listdir(kb_path) if f.lower().endswith('.pdf')]
        info['document_count'] = len(pdf_files)
    except Exception as e:
        logger.warning(f"统计PDF文件失败: {e}")
        info['document_count'] = 0

    # 确定状态
    if info['vector_db_exists']:
        info['status'] = 'ready'
    elif info['document_count'] > 0:
        info['status'] = 'has_documents'

    # 更新缓存
    _kb_info_cache[kb_id] = (info, time.time())
    return info


def invalidate_cache(kb_id=None):
    """失效缓存"""
    global _kb_info_cache
    if kb_id:
        _kb_info_cache.pop(kb_id, None)
    else:
        _kb_info_cache.clear()


def clean_text(text, config):
    """根据配置清洗文本"""
    if config.get('replaceSpaces', True):
        # 替换连续空格为单个空格
        text = re.sub(r'\s+', ' ', text)

    if config.get('replaceNewlines', True):
        # 替换换行符为空格
        text = text.replace('\n', ' ')

    if config.get('replaceTabs', True):
        # 替换制表符为空格
        text = text.replace('\t', ' ')

    if config.get('removeUrls', True):
        # 删除URL链接
        text = re.sub(r'http[s]?://(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+', '', text)

    if config.get('removeEmails', True):
        # 删除电子邮件地址
        text = re.sub(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', '', text)

    if config.get('stripWhitespace', True):
        # 移除首尾空白字符
        text = text.strip()

    if config.get('removeExtraSpaces', True):
        # 删除多余空格
        text = re.sub(r'\s+', ' ', text)
        text = text.strip()

    return text


def extract_text_from_pdf(pdf_path):
    """从PDF提取文本"""
    try:
        import pypdf
        text = ""
        with open(pdf_path, 'rb') as file:
            pdf_reader = pypdf.PdfReader(file)
            for page_num in range(len(pdf_reader.pages)):
                page = pdf_reader.pages[page_num]
                text += page.extract_text() + "\n"

        return text

    except ImportError:
        # 回退到 PyPDF2
        try:
            import PyPDF2
            text = ""
            with open(pdf_path, 'rb') as file:
                pdf_reader = PyPDF2.PdfReader(file)
                for page_num in range(len(pdf_reader.pages)):
                    page = pdf_reader.pages[page_num]
                    text += page.extract_text() + "\n"

            return text

        except Exception as e:
            logger.error(f"提取PDF文本失败 {pdf_path}: {e}")
            return ""


def chunk_text(text, config):
    """根据配置分段文本"""
    try:
        from langchain_text_splitters import RecursiveCharacterTextSplitter

        # 获取配置参数
        max_chunk_size = config.get('maxChunkSize', 2000)
        chunk_overlap = config.get('chunkOverlap', 200)

        # 获取分隔符列表
        separators = config.get('separators', ['\n\n', '\n'])

        # 如果separators是字符串，转换为列表
        if isinstance(separators, str):
            separators = separators.split(',')

        # 清理分隔符，处理转义字符
        cleaned_separators = []
        for sep in separators:
            sep = sep.strip()
            if sep == '\\n\\n':
                cleaned_separators.append('\n\n')
            elif sep == '\\n':
                cleaned_separators.append('\n')
            elif sep == '\\t':
                cleaned_separators.append('\t')
            else:
                cleaned_separators.append(sep)

        # 确保分隔符列表不为空
        if not cleaned_separators:
            cleaned_separators = ['\n\n', '\n']

        logger.info(f"使用分隔符: {cleaned_separators}")
        logger.info(f"最大分段大小: {max_chunk_size}")
        logger.info(f"重叠长度: {chunk_overlap}")

        # 创建文本分割器
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=max_chunk_size,
            chunk_overlap=chunk_overlap,
            length_function=len,
            separators=cleaned_separators,
            keep_separator=False
        )

        # 分割文本
        chunks = text_splitter.split_text(text)
        return chunks

    except ImportError as e:
        logger.error(f"导入langchain失败: {e}")
        # 简单的回退实现
        max_chunk_size = config.get('maxChunkSize', 2000)
        chunk_overlap = config.get('chunkOverlap', 200)

        chunks = []
        start = 0
        text_length = len(text)

        while start < text_length:
            end = min(start + max_chunk_size, text_length)

            # 如果不在文本末尾，尝试在分隔符处分割
            if end < text_length:
                # 查找最近的段落分隔符（空行）
                last_paragraph = text.rfind('\n\n', start, end)
                if last_paragraph != -1 and last_paragraph > start + max_chunk_size * 0.5:
                    end = last_paragraph + 2  # +2 是为了包含 \n\n

            chunk = text[start:end]
            chunks.append(chunk)

            # 移动起始位置，考虑重叠
            start = end - chunk_overlap

        return chunks


def preview_chunking_for_document(pdf_path, config, max_chunks=50):
    """为单个文档生成分段预览（使用base1.py的方法）"""
    try:
        # 提取文本 - 使用PyPDFLoader而不是pypdf
        try:
            from langchain_community.document_loaders import PyPDFLoader
            loader = PyPDFLoader(pdf_path)
            pages = loader.load()
            raw_text = "\n\n".join([page.page_content for page in pages])
        except ImportError:
            # 回退到pypdf
            import pypdf
            text = ""
            with open(pdf_path, 'rb') as file:
                pdf_reader = pypdf.PdfReader(file)
                for page_num in range(len(pdf_reader.pages)):
                    page = pdf_reader.pages[page_num]
                    text += page.extract_text() + "\n\n"
            raw_text = text

        if not raw_text:
            return None

        logger.info(f"原始文本长度: {len(raw_text)} 字符")
        logger.info(f"配置参数: {config}")

        # 清洗文本（可选）
        cleaned_text = clean_text(raw_text, config)
        logger.info(f"清洗后文本长度: {len(cleaned_text)} 字符")

        # 使用base1.py的分段方法
        try:
            from langchain_text_splitters import RecursiveCharacterTextSplitter

            # 从配置获取参数，如果没有则使用base1.py的默认值
            chunk_size = config.get('maxChunkSize', 300)  # base1.py 默认 300
            chunk_overlap = config.get('chunkOverlap', 50)  # base1.py 默认 50

            # 处理分隔符 - 从配置获取或使用base1.py的默认分隔符
            separators = config.get('separators', ["\n\n", "\n", " ", ".", ",", "，", "。"])

            # 如果separators是字符串，转换为列表
            if isinstance(separators, str):
                separators = separators.split(',')
                # 处理转义字符
                cleaned_separators = []
                for sep in separators:
                    sep = sep.strip()
                    if sep == '\\n\\n':
                        cleaned_separators.append('\n\n')
                    elif sep == '\\n':
                        cleaned_separators.append('\n')
                    elif sep == '\\t':
                        cleaned_separators.append('\t')
                    elif sep == '\\s':
                        cleaned_separators.append(' ')
                    else:
                        cleaned_separators.append(sep)
                separators = cleaned_separators

            logger.info(f"使用base1.py分段方法:")
            logger.info(f"  分块大小: {chunk_size}")
            logger.info(f"  重叠大小: {chunk_overlap}")
            logger.info(f"  分隔符: {separators}")

            # 创建文本分割器（保持与base1.py相同的参数）
            text_splitter = RecursiveCharacterTextSplitter(
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                length_function=len,
                is_separator_regex=False,
                separators=separators
            )

            # 由于我们只有文本，需要先创建文档对象
            from langchain_core.documents import Document
            document = Document(page_content=cleaned_text)

            # 分割文本
            chunks = text_splitter.split_documents([document])
            chunk_texts = [chunk.page_content for chunk in chunks]

            logger.info(f"生成文本块数量: {len(chunk_texts)}")

        except ImportError as e:
            logger.error(f"导入langchain_text_splitters失败: {e}")
            # 简单回退实现
            chunk_size = config.get('maxChunkSize', 300)
            chunk_overlap = config.get('chunkOverlap', 50)

            chunk_texts = []
            start = 0
            text_length = len(cleaned_text)

            while start < text_length:
                end = min(start + chunk_size, text_length)
                chunk = cleaned_text[start:end]
                chunk_texts.append(chunk)
                start = end - chunk_overlap

        # 限制返回的块数
        preview_chunks = chunk_texts[:max_chunks]

        result = {
            'chunks': [],
            'statistics': {
                'raw_text_length': len(raw_text),
                'cleaned_text_length': len(cleaned_text),
                'total_chunks': len(chunk_texts),
                'avg_chunk_size': sum(len(chunk) for chunk in chunk_texts) // len(chunk_texts) if chunk_texts else 0,
                'max_chunk_size': chunk_size,
                'min_chunk_size': min(len(chunk) for chunk in chunk_texts) if chunk_texts else 0,
                'chunk_overlap': chunk_overlap,
            }
        }

        # 准备预览数据
        for i, chunk in enumerate(preview_chunks):
            result['chunks'].append({
                'id': i + 1,
                'text': chunk,
                'size': len(chunk),
                'tokens': len(chunk) // 4,
                'source': os.path.basename(pdf_path),
                'page': (i // 3) + 1
            })

        logger.info(f"返回预览块数量: {len(result['chunks'])}")
        return result

    except Exception as e:
        logger.error(f"生成分段预览失败: {e}")
        import traceback
        logger.error(traceback.format_exc())
        return None


# ============ API 路由 ============
@app.route('/api/health', methods=['GET'])
def health_check():
    """健康检查"""
    return jsonify({
        'status': 'healthy',
        'has_pdf_processor': HAS_PDF_PROCESSOR,
        'timestamp': datetime.now().isoformat(),
        'system': {
            'os': os.name,
            'python_version': sys.version.split()[0],
            'numpy_version': np.__version__ if 'np' in globals() else '未导入',
            'torch_version': torch.__version__ if 'torch' in globals() else '未导入'
        }
    })


@app.route('/api/preview-chunking', methods=['POST'])
def preview_chunking_new():
    """为新建知识库预览分段效果"""
    try:
        # 检查是否有文件上传
        if 'file0' not in request.files:
            return jsonify({
                'success': False,
                'error': '没有文件上传'
            }), 400

        # 获取配置
        config_str = request.form.get('config', '{}')
        config = json.loads(config_str)

        # 收集所有上传的文件
        uploaded_files = []
        i = 0
        while f'file{i}' in request.files:
            file = request.files[f'file{i}']
            if file and allowed_file(file.filename):
                # 保存到临时文件
                temp_dir = tempfile.mkdtemp()
                temp_path = os.path.join(temp_dir, secure_filename(file.filename))
                file.save(temp_path)
                uploaded_files.append(temp_path)
            i += 1

        if not uploaded_files:
            return jsonify({
                'success': False,
                'error': '没有有效的PDF文件'
            }), 400

        all_results = []
        total_chunks = 0
        total_chars = 0

        # 为每个文件生成预览
        for temp_path in uploaded_files:
            result = preview_chunking_for_document(temp_path, config, max_chunks=50)
            if result:
                all_results.append(result)
                total_chunks += result['statistics']['total_chunks']
                total_chars += result['statistics']['cleaned_text_length']

            # 清理临时文件
            try:
                os.remove(temp_path)
                os.rmdir(os.path.dirname(temp_path))
            except:
                pass

        if not all_results:
            return jsonify({
                'success': False,
                'error': '无法生成预览，请检查PDF文件内容'
            }), 400

        # 合并所有预览结果
        combined_chunks = []
        chunk_id = 1

        for result in all_results:
            for chunk in result['chunks']:
                chunk['id'] = chunk_id
                chunk_id += 1
                combined_chunks.append(chunk)

        # 计算总体统计信息
        avg_chunk_size = total_chars // total_chunks if total_chunks > 0 else 0

        return jsonify({
            'success': True,
            'data': {
                'totalChunks': total_chunks,
                'avgChunkSize': avg_chunk_size,
                'chunks': combined_chunks,
                'statistics': {
                    'totalCharacters': total_chars,
                    'totalTokens': total_chars // 4,
                    'avgChunkSize': avg_chunk_size,
                    'chunkCount': total_chunks,
                    'documentCount': len(uploaded_files),
                    'previewChunks': len(combined_chunks),
                }
            }
        })

    except Exception as e:
        logger.error(f"预览分段失败: {str(e)}")
        import traceback
        logger.error(traceback.format_exc())
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases', methods=['GET'])
def get_knowledge_bases():
    """获取所有知识库列表"""
    try:
        knowledge_bases = []
        if os.path.exists(VECTOR_DB_FOLDER):
            for item in os.listdir(VECTOR_DB_FOLDER):
                kb_path = os.path.join(VECTOR_DB_FOLDER, item)
                if os.path.isdir(kb_path):
                    knowledge_bases.append(get_kb_info(kb_path))

        return jsonify({
            'success': True,
            'data': knowledge_bases,
            'count': len(knowledge_bases)
        })
    except Exception as e:
        logger.error(f"获取知识库列表失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases', methods=['POST'])
def create_knowledge_base():
    """创建新的知识库（包含分段配置）"""
    try:
        data = request.json
        if not data:
            return jsonify({
                'success': False,
                'error': '请求数据不能为空'
            }), 400

        name = data.get('name', '').strip()
        description = data.get('description', '').strip()
        chunking_config = data.get('chunkingConfig', {})

        if not name:
            return jsonify({
                'success': False,
                'error': '知识库名称不能为空'
            }), 400

        # 创建安全的ID
        kb_id = ''.join(c for c in name.lower() if c.isalnum() or c in '_-').replace(' ', '_')
        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)

        if os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库已存在'
            }), 400

        os.makedirs(kb_path, exist_ok=True)

        # 创建信息文件
        info = {
            'id': kb_id,
            'name': name,
            'description': description,
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat(),
            'status': 'empty',
            'chunking_config': chunking_config
        }

        with open(os.path.join(kb_path, 'info.json'), 'w', encoding='utf-8') as f:
            json.dump(info, f, ensure_ascii=False, indent=2)

        # 如果提供了分段配置，单独保存一份
        if chunking_config:
            config_file = os.path.join(kb_path, 'chunking_config.json')
            with open(config_file, 'w', encoding='utf-8') as f:
                json.dump(chunking_config, f, ensure_ascii=False, indent=2)

        # 失效缓存
        invalidate_cache()

        return jsonify({
            'success': True,
            'data': info,
            'message': '知识库创建成功'
        })
    except Exception as e:
        logger.error(f"创建知识库失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases/<kb_id>/documents', methods=['POST'])
def upload_document(kb_id):
    """上传文档到知识库"""
    try:
        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)
        if not os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库不存在'
            }), 404

        if 'file' not in request.files:
            return jsonify({
                'success': False,
                'error': '没有文件上传'
            }), 400

        file = request.files['file']
        if file.filename == '':
            return jsonify({
                'success': False,
                'error': '没有选择文件'
            }), 400

        if not allowed_file(file.filename):
            return jsonify({
                'success': False,
                'error': '只支持PDF文件'
            }), 400

        # 保存文件
        filename = secure_filename(file.filename)
        file_path = os.path.join(kb_path, filename)
        file.save(file_path)

        logger.info(f"文件上传成功: {filename} -> {file_path}")

        # 更新知识库信息
        info_file = os.path.join(kb_path, 'info.json')
        info = {}
        if os.path.exists(info_file):
            with open(info_file, 'r', encoding='utf-8') as f:
                info = json.load(f)

        info['updated_at'] = datetime.now().isoformat()
        info['status'] = 'has_documents'

        with open(info_file, 'w', encoding='utf-8') as f:
            json.dump(info, f, ensure_ascii=False, indent=2)

        # 失效缓存
        invalidate_cache(kb_id)

        return jsonify({
            'success': True,
            'message': '文件上传成功',
            'data': {
                'filename': filename,
                'size': os.path.getsize(file_path),
                'uploaded_at': datetime.now().isoformat()
            }
        })
    except Exception as e:
        logger.error(f"上传文件失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases/<kb_id>/process', methods=['POST'])
def process_documents(kb_id):
    """处理知识库中的文档，创建向量数据库（使用分段配置）"""
    try:
        if not HAS_PDF_PROCESSOR:
            return jsonify({
                'success': False,
                'error': 'PDF处理模块不可用'
            }), 500

        # 获取请求数据，支持不同的 Content-Type
        data = {}

        # 检查 Content-Type
        content_type = request.headers.get('Content-Type', '')

        if 'application/json' in content_type:
            # 如果是 application/json，直接获取 JSON 数据
            data = request.json or {}
        elif 'multipart/form-data' in content_type or 'application/x-www-form-urlencoded' in content_type:
            # 如果是表单数据，尝试从表单字段获取 JSON 字符串
            form_data = request.form
            if 'chunkingConfig' in form_data:
                try:
                    data['chunkingConfig'] = json.loads(form_data['chunkingConfig'])
                except (json.JSONDecodeError, TypeError):
                    logger.warning("无法解析表单中的 chunkingConfig 字段")
                    data['chunkingConfig'] = {}
        elif request.data:
            # 如果有原始数据，尝试解析为 JSON
            try:
                data = json.loads(request.data)
            except (json.JSONDecodeError, TypeError):
                logger.warning("无法解析请求体数据")

        chunking_config = data.get('chunkingConfig', {})

        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)
        if not os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库不存在'
            }), 404

        # 如果没有提供配置，尝试从保存的配置中读取
        if not chunking_config:
            config_file = os.path.join(kb_path, 'chunking_config.json')
            if os.path.exists(config_file):
                with open(config_file, 'r', encoding='utf-8') as f:
                    chunking_config = json.load(f)
            else:
                # 尝试从info.json中读取
                info_file = os.path.join(kb_path, 'info.json')
                if os.path.exists(info_file):
                    with open(info_file, 'r', encoding='utf-8') as f:
                        info = json.load(f)
                        chunking_config = info.get('chunking_config', {})

        # 获取PDF文件
        pdf_files = [f for f in os.listdir(kb_path) if f.lower().endswith('.pdf')]
        if not pdf_files:
            return jsonify({
                'success': False,
                'error': '知识库中没有PDF文件'
            }), 400

        logger.info(f"开始处理知识库 {kb_id}，共 {len(pdf_files)} 个PDF文件")
        logger.info(f"使用分段配置: {chunking_config}")

        # 更新状态为处理中
        info_file = os.path.join(kb_path, 'info.json')
        info = {}
        if os.path.exists(info_file):
            with open(info_file, 'r', encoding='utf-8') as f:
                info = json.load(f)

        info['status'] = 'processing'
        info['updated_at'] = datetime.now().isoformat()

        with open(info_file, 'w', encoding='utf-8') as f:
            json.dump(info, f, ensure_ascii=False, indent=2)

        # 创建临时文件夹存放PDF
        temp_pdf_folder = os.path.join(kb_path, 'temp_pdfs')
        os.makedirs(temp_pdf_folder, exist_ok=True)

        # 复制PDF文件到临时文件夹
        for pdf_file in pdf_files:
            src = os.path.join(kb_path, pdf_file)
            dst = os.path.join(temp_pdf_folder, pdf_file)
            try:
                shutil.copy2(src, dst)
                logger.debug(f"复制文件: {pdf_file}")
            except Exception as e:
                logger.error(f"复制文件失败 {pdf_file}: {e}")

        try:
            logger.info("开始创建向量数据库...")

            # 配置向量模型路径 - 优先使用本地模型
            vector_model_path = "BAAI/bge-large-zh-v1.5"  # 默认使用 HuggingFace

            # 检查是否有本地模型
            if os.path.exists(MODEL_PATH):
                vector_model_path = MODEL_PATH
                logger.info(f"使用本地模型: {vector_model_path}")
            else:
                logger.info(f"使用 HuggingFace 模型: {vector_model_path}")
                logger.warning("如果网络连接不稳定，建议下载模型到本地")

            # 创建向量数据库（传递分段配置）
            processor = PDFToVector(
                pdf_folder=temp_pdf_folder,
                vector_model_path=vector_model_path,
                db_directory=os.path.join(kb_path, 'vector_db'),
                chunking_config=chunking_config
            )

            success = processor.process()

            # 更新状态
            if success:
                info['status'] = 'ready'
                info['vector_db_exists'] = True
                logger.info(f"知识库 {kb_id} 处理成功")
            else:
                info['status'] = 'error'
                logger.error(f"知识库 {kb_id} 处理失败")

            info['updated_at'] = datetime.now().isoformat()
            info['processed_at'] = datetime.now().isoformat()
            info['document_count'] = len(pdf_files)

            with open(info_file, 'w', encoding='utf-8') as f:
                json.dump(info, f, ensure_ascii=False, indent=2)

            # 清理临时文件
            if os.path.exists(temp_pdf_folder):
                try:
                    shutil.rmtree(temp_pdf_folder)
                    logger.debug("清理临时文件完成")
                except Exception as e:
                    logger.warning(f"清理临时文件失败: {e}")

            # 失效缓存
            invalidate_cache(kb_id)

            if success:
                return jsonify({
                    'success': True,
                    'message': '知识库处理完成',
                    'data': {
                        'document_count': len(pdf_files),
                        'status': 'ready',
                        'processed_at': datetime.now().isoformat()
                    }
                })
            else:
                return jsonify({
                    'success': False,
                    'error': '处理失败，请检查日志'
                }), 500

        except Exception as e:
            logger.error(f"处理过程出错: {str(e)}")
            info['status'] = 'error'
            info['error'] = str(e)

            with open(info_file, 'w', encoding='utf-8') as f:
                json.dump(info, f, ensure_ascii=False, indent=2)

            # 清理临时文件
            if os.path.exists(temp_pdf_folder):
                try:
                    shutil.rmtree(temp_pdf_folder)
                except:
                    pass

            return jsonify({
                'success': False,
                'error': f'处理失败: {str(e)}'
            }), 500

    except Exception as e:
        logger.error(f"处理文档失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases/<kb_id>', methods=['DELETE'])
def delete_knowledge_base(kb_id):
    """删除知识库"""
    try:
        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)
        if not os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库不存在'
            }), 404

        shutil.rmtree(kb_path)
        logger.info(f"删除知识库: {kb_id}")

        # 失效缓存
        invalidate_cache()

        return jsonify({
            'success': True,
            'message': '知识库删除成功'
        })
    except Exception as e:
        logger.error(f"删除知识库失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases/<kb_id>/documents', methods=['GET'])
def get_documents(kb_id):
    """获取知识库中的文档列表"""
    try:
        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)
        if not os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库不存在'
            }), 404

        documents = []
        pdf_files = [f for f in os.listdir(kb_path) if f.lower().endswith('.pdf')]

        for filename in pdf_files:
            file_path = os.path.join(kb_path, filename)
            try:
                file_stat = os.stat(file_path)
                documents.append({
                    'id': filename,
                    'name': filename,
                    'size': file_stat.st_size,
                    'uploaded_at': datetime.fromtimestamp(file_stat.st_ctime).isoformat(),
                    'modified_at': datetime.fromtimestamp(file_stat.st_mtime).isoformat(),
                    'type': 'pdf'
                })
            except OSError as e:
                logger.warning(f"获取文件信息失败 {filename}: {e}")
                continue

        return jsonify({
            'success': True,
            'data': documents,
            'count': len(documents)
        })
    except Exception as e:
        logger.error(f"获取文档列表失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases/<kb_id>', methods=['GET'])
def get_knowledge_base_detail(kb_id):
    """获取知识库详情"""
    try:
        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)
        if not os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库不存在'
            }), 404

        # 检查是否有分段配置
        kb_info = get_kb_info(kb_path)
        config_file = os.path.join(kb_path, 'chunking_config.json')
        if os.path.exists(config_file):
            kb_info['has_chunking_config'] = True
        else:
            kb_info['has_chunking_config'] = False

        return jsonify({
            'success': True,
            'data': kb_info
        })
    except Exception as e:
        logger.error(f"获取知识库详情失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/knowledge-bases/<kb_id>/documents/<doc_id>', methods=['DELETE'])
def delete_document(kb_id, doc_id):
    """删除知识库中的文档"""
    try:
        kb_path = os.path.join(VECTOR_DB_FOLDER, kb_id)
        if not os.path.exists(kb_path):
            return jsonify({
                'success': False,
                'error': '知识库不存在'
            }), 404

        file_path = os.path.join(kb_path, doc_id)
        if not os.path.exists(file_path):
            return jsonify({
                'success': False,
                'error': '文档不存在'
            }), 404

        os.remove(file_path)
        logger.info(f"删除文档: {kb_id}/{doc_id}")

        # 如果删除了向量数据库相关的文件，也需要删除向量数据库
        vector_db_path = os.path.join(kb_path, 'vector_db')
        if os.path.exists(vector_db_path):
            try:
                shutil.rmtree(vector_db_path)
                logger.info(f"删除向量数据库: {kb_id}/vector_db")
            except Exception as e:
                logger.warning(f"删除向量数据库失败: {e}")

        # 更新状态
        info_file = os.path.join(kb_path, 'info.json')
        if os.path.exists(info_file):
            with open(info_file, 'r', encoding='utf-8') as f:
                info = json.load(f)

            # 检查是否还有PDF文件
            pdf_files = [f for f in os.listdir(kb_path) if f.lower().endswith('.pdf')]
            if len(pdf_files) > 0:
                info['status'] = 'has_documents'
            else:
                info['status'] = 'empty'

            info['updated_at'] = datetime.now().isoformat()
            info['document_count'] = len(pdf_files)

            with open(info_file, 'w', encoding='utf-8') as f:
                json.dump(info, f, ensure_ascii=False, indent=2)

        # 失效缓存
        invalidate_cache(kb_id)

        return jsonify({
            'success': True,
            'message': '文档删除成功'
        })
    except Exception as e:
        logger.error(f"删除文档失败: {str(e)}")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


# ============ 前端服务 ============
@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve_frontend(path):
    """服务前端文件 - 处理所有路由"""
    static_folder = '../frontend/build'

    # 确保静态文件夹存在
    if not os.path.exists(static_folder):
        return jsonify({
            'error': '前端文件未找到',
            'message': '请确保已构建前端文件或检查路径配置'
        }), 404

    # 如果请求的是静态文件（js、css、图片等）
    if path and os.path.exists(os.path.join(static_folder, path)):
        return send_from_directory(static_folder, path)

    # 否则都返回 index.html（让 React Router 处理）
    return send_from_directory(static_folder, 'index.html')


# ============ 错误处理 ============
@app.errorhandler(404)
def not_found(error):
    """处理404错误"""
    return jsonify({
        'success': False,
        'error': '资源未找到',
        'message': str(error)
    }), 404


@app.errorhandler(500)
def internal_error(error):
    """处理500错误"""
    logger.error(f"服务器内部错误: {error}")
    return jsonify({
        'success': False,
        'error': '服务器内部错误',
        'message': '请检查服务器日志'
    }), 500


# ============ 应用启动 ============
if __name__ == '__main__':
    print("\n" + "=" * 60)
    print("Flask 应用启动中...")
    print(f"服务器地址: http://0.0.0.0:5000")
    print(f"前端路径: {app.static_folder}")
    print("=" * 60 + "\n")

    # 显示环境信息
    print("环境信息:")
    print(f"- 操作系统: {os.name}")
    print(f"- Python版本: {sys.version.split()[0]}")
    print(f"- 工作目录: {os.getcwd()}")
    print(f"- 上传目录: {os.path.abspath(UPLOAD_FOLDER)}")
    print(f"- 知识库目录: {os.path.abspath(VECTOR_DB_FOLDER)}")
    print(f"- PDF处理器: {'可用' if HAS_PDF_PROCESSOR else '不可用'}")

    try:
        import torch

        print(f"- PyTorch版本: {torch.__version__}")
        print(f"- CUDA可用: {torch.cuda.is_available()}")
        if torch.cuda.is_available():
            print(f"- GPU设备: {torch.cuda.get_device_name(0)}")
    except:
        pass

    print("\n" + "=" * 60)
    print("按 Ctrl+C 停止服务器")
    print("=" * 60 + "\n")

    app.run(debug=True, host='0.0.0.0', port=5000)