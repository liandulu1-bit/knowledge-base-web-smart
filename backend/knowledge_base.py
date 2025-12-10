import os
import sys
import logging
import numpy as np
from typing import List, Dict, Any, Optional
import shutil
import re
import json
from datetime import datetime

# 配置日志
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

try:
    import torch
    HAS_TORCH = True
    logger.info(f"PyTorch 版本: {torch.__version__}")
except ImportError:
    HAS_TORCH = False
    logger.warning("PyTorch 未安装，将使用 CPU 模式")

# ============ 依赖检查 ============
def check_dependencies():
    """检查所有必要的依赖"""
    dependencies = {
        'PyPDF2': 'pypdf',
        'transformers': 'transformers',
        'sentence_transformers': 'sentence-transformers',
        'langchain': 'langchain',
        'langchain_community': 'langchain-community',
        'faiss': 'faiss-cpu 或 faiss-gpu'
    }

    missing_deps = []

    # 检查 PyPDF2/pypdf
    try:
        import pypdf
        logger.info(f"✓ PyPDF2/pypdf 版本: {pypdf.__version__}")
    except ImportError:
        try:
            import PyPDF2
            logger.info("✓ PyPDF2 已安装")
        except ImportError:
            missing_deps.append('pypdf')

    # 检查 langchain_community
    try:
        from langchain_community.document_loaders import PyPDFLoader
        logger.info("✓ langchain_community.document_loaders 可用")
    except ImportError:
        missing_deps.append('langchain-community')

    # 检查 langchain_text_splitters
    try:
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        logger.info("✓ langchain_text_splitters 可用")
    except ImportError:
        missing_deps.append('langchain-text-splitters')

    # 检查 sentence-transformers
    try:
        import sentence_transformers
        logger.info(f"✓ sentence-transformers 版本: {sentence_transformers.__version__}")
    except ImportError:
        missing_deps.append('sentence-transformers')

    # 检查 FAISS
    try:
        import faiss
        faiss_version = faiss.__version__ if hasattr(faiss, '__version__') else '未知'
        logger.info(f"✓ FAISS 已安装，版本: {faiss_version}")

        # 测试 FAISS 基本功能
        try:
            dimension = 128
            index = faiss.IndexFlatL2(dimension)
            test_vectors = np.random.random((10, dimension)).astype('float32')
            index.add(test_vectors)
            logger.info("✓ FAISS 功能测试通过")
        except Exception as e:
            logger.warning(f"FAISS 功能测试失败: {e}")

    except ImportError as e:
        logger.error("✗ FAISS 未安装！")
        logger.error("安装命令:")
        logger.error("  pip install faiss-cpu   # CPU版本（推荐）")
        logger.error("  pip install faiss-gpu   # GPU版本（需要CUDA）")
        logger.error("  conda install -c conda-forge faiss-cpu   # Conda安装")
        missing_deps.append('faiss-cpu 或 faiss-gpu')

    if missing_deps:
        logger.error(f"缺少以下依赖: {', '.join(missing_deps)}")
        logger.error("请使用以下命令安装:")
        for dep in missing_deps:
            if 'faiss' in dep:
                logger.error(f"  pip install faiss-cpu")
            elif 'langchain' in dep:
                logger.error(f"  pip install {dep}")
            else:
                logger.error(f"  pip install {dep}")
        return False

    return True


# ============ PDF处理类（使用base1.py的方法） ============
class PDFToVector:
    def __init__(self, pdf_folder: str, vector_model_path: str, db_directory: str, chunking_config: dict = None):
        """
        初始化PDF转向量处理器

        Args:
            pdf_folder: PDF文件夹路径
            vector_model_path: 向量模型路径（本地或HuggingFace模型名称）
            db_directory: 向量数据库保存目录
            chunking_config: 分段配置
        """
        self.pdf_folder = pdf_folder
        self.vector_model_path = vector_model_path
        self.db_directory = db_directory
        self.chunking_config = chunking_config or {}
        self.embed_model = None
        self.vectorstore = None
        self.chunks = []

        # 确保输出目录存在
        os.makedirs(db_directory, exist_ok=True)

        logger.info(f"初始化 PDFToVector:")
        logger.info(f"  PDF文件夹: {pdf_folder}")
        logger.info(f"  模型路径: {vector_model_path}")
        logger.info(f"  数据库目录: {db_directory}")
        logger.info(f"  分段配置: {chunking_config}")

    def load_pdfs(self):
        """加载文件夹中的所有PDF文档（使用base1.py的方法）"""
        all_pages = []
        if not os.path.exists(self.pdf_folder):
            logger.error(f"PDF文件夹不存在: {self.pdf_folder}")
            return None

        for filename in os.listdir(self.pdf_folder):
            if filename.lower().endswith('.pdf'):
                file_path = os.path.join(self.pdf_folder, filename)
                try:
                    # 使用 langchain_community 的 PyPDFLoader
                    from langchain_community.document_loaders import PyPDFLoader
                    loader = PyPDFLoader(file_path)
                    pages = loader.load()
                    all_pages.extend(pages)
                    logger.info(f"成功加载: {filename}, 共 {len(pages)} 页")
                except Exception as e:
                    logger.error(f"加载失败 {filename}: {str(e)}")

        if not all_pages:
            logger.error("未找到任何PDF文件或所有文件加载失败")
            return None

        return all_pages

    def split_documents(self, documents):
        """
        文档分块处理（使用base1.py的方法）
        """
        try:
            from langchain_text_splitters import RecursiveCharacterTextSplitter

            # 从配置获取参数，如果没有则使用base1.py的默认值
            chunk_size = self.chunking_config.get('maxChunkSize', 300)  # base1.py 默认 300
            chunk_overlap = self.chunking_config.get('chunkOverlap', 50)  # base1.py 默认 50

            # 处理分隔符配置
            separators = self.chunking_config.get('separators', ["\n\n", "\n", " ", ".", ",", "，", "。"])

            # 如果separators是字符串，转换为列表
            if isinstance(separators, str):
                separators = separators.split(',')

            # 处理转义字符
            cleaned_separators = []
            for sep in separators:
                sep = str(sep).strip()
                if sep == '\\n\\n':
                    cleaned_separators.append('\n\n')
                elif sep == '\\n':
                    cleaned_separators.append('\n')
                elif sep == '\\t':
                    cleaned_separators.append('\t')
                elif sep == ' ':
                    cleaned_separators.append(' ')
                else:
                    cleaned_separators.append(sep)

            logger.info(f"使用base1.py分块方法:")
            logger.info(f"  分块大小: {chunk_size}")
            logger.info(f"  重叠大小: {chunk_overlap}")
            logger.info(f"  分隔符: {cleaned_separators}")

            # 创建文本分割器（保持与base1.py相同的参数）
            text_splitter = RecursiveCharacterTextSplitter(
                chunk_size=chunk_size,
                chunk_overlap=chunk_overlap,
                length_function=len,
                is_separator_regex=False,
                separators=cleaned_separators
            )

            chunks = text_splitter.split_documents(documents)
            logger.info(f"文档分块完成，共 {len(chunks)} 个文本块")
            return chunks

        except ImportError as e:
            logger.error(f"导入langchain_text_splitters失败: {e}")
            # 回退实现...
            return self._simple_split_documents(documents)

    def _simple_split_documents(self, documents):
        """简单的文档分割回退方法"""
        chunks = []
        for doc in documents:
            text = doc.page_content
            chunks.append(doc)
        return chunks

    def init_embedding_model(self):
        """初始化嵌入模型（优先使用 base1.py 的 HuggingFaceBgeEmbeddings）"""
        try:
            # 优先尝试使用 base1.py 的方法：HuggingFaceBgeEmbeddings
            from langchain_community.embeddings import HuggingFaceBgeEmbeddings

            logger.info(f"使用 base1.py 的 HuggingFaceBgeEmbeddings 模型: {self.vector_model_path}")

            # 检查是否有CUDA设备
            device = 'cuda' if torch.cuda.is_available() else 'cpu'
            logger.info(f"使用设备: {device}")

            self.embed_model = HuggingFaceBgeEmbeddings(
                model_name=self.vector_model_path,
                model_kwargs={'device': device},
                encode_kwargs={'normalize_embeddings': True},
                query_instruction="为这个句子生成表示以用于检索相关文章："
            )
            logger.info("嵌入模型初始化完成（使用 HuggingFaceBgeEmbeddings）")
            return True

        except ImportError as e:
            logger.warning(f"无法导入 HuggingFaceBgeEmbeddings: {e}")
            logger.info("回退到 sentence-transformers 方法...")

            # 回退到原代码的 sentence-transformers 方法
            try:
                from sentence_transformers import SentenceTransformer

                # 检查是否为本地路径
                if os.path.exists(self.vector_model_path):
                    logger.info(f"从本地加载模型: {self.vector_model_path}")
                    model = SentenceTransformer(self.vector_model_path)
                else:
                    logger.info(f"从HuggingFace加载模型: {self.vector_model_path}")
                    model = SentenceTransformer(self.vector_model_path)

                self.embed_model = model
                logger.info("嵌入模型初始化完成（使用 SentenceTransformer）")
                return True

            except Exception as e2:
                logger.error(f"两种嵌入模型初始化方法都失败: {str(e2)}")
                return False

    def create_vector_store(self, chunks):
        """创建向量存储（使用 base1.py 的 FAISS 方法）"""
        if not os.path.exists(self.db_directory):
            os.makedirs(self.db_directory)
            logger.info(f"创建向量数据库目录: {self.db_directory}")

        try:
            # 使用 base1.py 的 FAISS 方法
            from langchain_community.vectorstores import FAISS

            logger.info("开始创建 FAISS 向量数据库（使用 base1.py 方法）...")

            # 创建FAISS向量库（与 base1.py 完全相同）
            self.vectorstore = FAISS.from_documents(
                documents=chunks,
                embedding=self.embed_model
            )

            # 保存向量库
            self.vectorstore.save_local(self.db_directory)
            logger.info(f"FAISS向量库创建成功，保存到: {self.db_directory}")

            # 同时保存文本块和元数据以供后续使用
            self._save_chunks_and_metadata(chunks, None)

            return True

        except Exception as e:
            logger.error(f"创建向量数据库失败: {str(e)}")
            import traceback
            logger.error(traceback.format_exc())

            # 尝试回退到原方法
            logger.info("尝试回退到原向量存储方法...")
            return self._fallback_create_vector_store(chunks)

    def _fallback_create_vector_store(self, chunks):
        """回退的向量存储创建方法"""
        try:
            # 提取文本和元数据
            texts = [chunk.page_content for chunk in chunks]
            metadatas = [chunk.metadata for chunk in chunks]

            # 生成嵌入向量
            logger.info(f"开始生成 {len(texts)} 个文本的向量...")
            embeddings = self.embed_model.encode(texts, show_progress_bar=True)
            logger.info(f"向量生成完成，形状: {embeddings.shape}")

            # 创建FAISS索引
            import faiss
            dimension = embeddings.shape[1]
            index = faiss.IndexFlatL2(dimension)
            index.add(embeddings.astype('float32'))

            # 保存FAISS索引
            faiss.write_index(index, os.path.join(self.db_directory, "index.faiss"))
            logger.info(f"FAISS索引保存到: {os.path.join(self.db_directory, 'index.faiss')}")

            # 保存文本块和元数据
            self._save_chunks_and_metadata(chunks, embeddings.shape[1])

            return True

        except Exception as e:
            logger.error(f"回退方法也失败: {str(e)}")
            return False

    def _save_chunks_and_metadata(self, chunks, embedding_dimension):
        """保存文本块和元数据"""
        import json

        # 保存文本块
        chunks_data = []
        for i, chunk in enumerate(chunks):
            chunks_data.append({
                'id': i,
                'text': chunk.page_content,
                'metadata': chunk.metadata,
                'size': len(chunk.page_content)
            })

        chunks_file = os.path.join(self.db_directory, "chunks.json")
        with open(chunks_file, 'w', encoding='utf-8') as f:
            json.dump(chunks_data, f, ensure_ascii=False, indent=2)

        logger.info(f"文本块保存到: {chunks_file}")

        # 保存元数据
        metadata = {
            'chunk_count': len(chunks),
            'embedding_dimension': embedding_dimension,
            'model_path': self.vector_model_path,
            'chunking_config': self.chunking_config,
            'created_at': datetime.now().isoformat(),
            'format': 'base1_method',
            'method': 'base1.py 兼容模式'
        }

        metadata_file = os.path.join(self.db_directory, "metadata.json")
        with open(metadata_file, 'w', encoding='utf-8') as f:
            json.dump(metadata, f, ensure_ascii=False, indent=2)

        logger.info(f"元数据保存到: {metadata_file}")

    def process(self) -> bool:
        """处理PDF文件并创建向量数据库（使用base1.py的流程）"""
        try:
            logger.info("开始处理PDF文件（使用 base1.py 方法）...")

            # 1. 加载PDF文档
            logger.info("开始加载PDF文档...")
            documents = self.load_pdfs()
            if not documents:
                logger.error("未找到PDF文件或加载失败")
                return False

            logger.info(f"成功加载 {len(documents)} 个文档页面")

            # 2. 应用文本清洗配置（如果存在）
            if self.chunking_config:
                documents = self._apply_text_cleaning(documents)

            # 3. 文档分块（使用 base1.py 方法）
            logger.info("开始文档分块处理（base1.py 方法）...")
            chunks = self.split_documents(documents)
            if not chunks:
                logger.error("文档分块失败")
                return False

            logger.info(f"生成了 {len(chunks)} 个文本块")
            self.chunks = chunks

            # 4. 初始化嵌入模型（优先使用 base1.py 的方法）
            logger.info("初始化嵌入模型...")
            if not self.init_embedding_model():
                logger.error("嵌入模型初始化失败")
                return False

            # 5. 创建向量存储（使用 base1.py 的方法）
            logger.info("创建向量数据库...")
            success = self.create_vector_store(chunks)

            if success:
                logger.info("PDF处理并向量化完成！")
                logger.info(f"  生成文本块数: {len(chunks)}")
                logger.info(f"  数据库保存到: {self.db_directory}")
            else:
                logger.error("PDF处理并向量化失败")

            return success

        except Exception as e:
            logger.error(f"PDF处理并向量化失败: {e}")
            import traceback
            logger.error(traceback.format_exc())
            return False

    def _apply_text_cleaning(self, documents):
        """根据配置清洗文本"""
        config = self.chunking_config
        cleaned_documents = []

        for doc in documents:
            text = doc.page_content

            # 只有在配置明确指定时才进行清洗
            # base1.py 没有这些清洗步骤，所以这里保持可选
            if config.get('replaceSpaces', False):
                # 替换连续空格为单个空格
                text = re.sub(r'\s+', ' ', text)

            if config.get('replaceNewlines', False):
                # 替换换行符为空格
                text = text.replace('\n', ' ')

            if config.get('replaceTabs', False):
                # 替换制表符为空格
                text = text.replace('\t', ' ')

            if config.get('removeUrls', False):
                # 删除URL链接
                text = re.sub(r'http[s]?://(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+', '',
                              text)

            if config.get('removeEmails', False):
                # 删除电子邮件地址
                text = re.sub(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', '', text)

            if config.get('stripWhitespace', False):
                # 移除首尾空白字符
                text = text.strip()

            if config.get('removeExtraSpaces', False):
                # 删除多余空格
                text = re.sub(r'\s+', ' ', text)
                text = text.strip()

            # 更新文档内容
            # 尝试多种导入方式以兼容不同版本
            try:
                # 新版本 langchain
                from langchain_core.documents import Document
            except ImportError:
                try:
                    # 旧版本 langchain
                    from langchain.schema import Document
                except ImportError:
                    # 最旧版本
                    from langchain.docstore.document import Document

            cleaned_doc = Document(
                page_content=text,
                metadata=doc.metadata
            )
            cleaned_documents.append(cleaned_doc)

        logger.info(f"文本清洗完成，共处理 {len(cleaned_documents)} 个文档")
        return cleaned_documents


# ============ 向量搜索类（保持原样） ============
class VectorSearch:
    def __init__(self, db_directory: str):
        """
        初始化向量搜索

        Args:
            db_directory: 向量数据库目录
        """
        self.db_directory = db_directory
        self.index = None
        self.chunks = []
        self.metadata = {}
        self.faiss_available = False

        # 检查FAISS是否可用
        try:
            import faiss
            self.faiss_available = True
        except ImportError:
            logger.error("FAISS不可用，无法进行向量搜索")

    def load(self) -> bool:
        """加载向量数据库"""
        try:
            if not self.faiss_available:
                logger.error("FAISS未安装，无法加载向量数据库")
                return False

            import faiss

            # 加载索引
            index_path = os.path.join(self.db_directory, "index.faiss")
            if not os.path.exists(index_path):
                logger.error(f"索引文件不存在: {index_path}")
                return False

            self.index = faiss.read_index(index_path)

            # 加载文本块
            chunks_path = os.path.join(self.db_directory, "chunks.json")
            if os.path.exists(chunks_path):
                with open(chunks_path, 'r', encoding='utf-8') as f:
                    chunks_data = json.load(f)
                    self.chunks = [item['text'] for item in chunks_data]

            # 加载元数据
            metadata_path = os.path.join(self.db_directory, "metadata.json")
            if os.path.exists(metadata_path):
                with open(metadata_path, 'r', encoding='utf-8') as f:
                    self.metadata = json.load(f)

            logger.info(f"向量数据库加载成功:")
            logger.info(f"  向量数: {self.index.ntotal}")
            logger.info(f"  文本块数: {len(self.chunks)}")

            return True

        except Exception as e:
            logger.error(f"加载向量数据库失败: {e}")
            return False

    def search(self, query: str, model_path: str, k: int = 5) -> List[Dict[str, Any]]:
        """搜索相似文本"""
        try:
            if not self.faiss_available:
                return []

            from sentence_transformers import SentenceTransformer

            # 生成查询向量
            model = SentenceTransformer(model_path)
            query_embedding = model.encode([query])

            # 搜索相似向量
            distances, indices = self.index.search(query_embedding.astype('float32'), k)

            # 返回结果
            results = []
            for i, (distance, idx) in enumerate(zip(distances[0], indices[0])):
                if idx < len(self.chunks):
                    results.append({
                        'rank': i + 1,
                        'chunk': self.chunks[idx],
                        'similarity': float(1 / (1 + distance)),  # 转换距离为相似度
                        'distance': float(distance)
                    })

            return results

        except Exception as e:
            logger.error(f"向量搜索失败: {e}")
            return []


# ============ 主程序测试 ============
if __name__ == "__main__":
    # 测试依赖检查
    print("=" * 60)
    print("依赖检查结果:")
    print("=" * 60)
    check_dependencies()

    # 简单测试FAISS
    try:
        import faiss

        print(f"\nFAISS测试:")

        # 创建测试数据
        dimension = 128
        n_vectors = 1000

        # 生成随机向量
        vectors = np.random.random((n_vectors, dimension)).astype('float32')

        # 创建索引
        index = faiss.IndexFlatL2(dimension)

        # 添加向量
        index.add(vectors)

        # 搜索测试
        query_vector = np.random.random((1, dimension)).astype('float32')
        distances, indices = index.search(query_vector, 5)

        print(f"  ✓ 创建索引: {dimension}维, {n_vectors}个向量")
        print(f"  ✓ 搜索测试: 找到 {len(indices[0])} 个最近邻")
        print(f"  ✓ FAISS功能正常")

    except ImportError as e:
        print(f"\n✗ FAISS未安装: {e}")
        print("请安装: pip install faiss-cpu")
    except Exception as e:
        print(f"\n✗ FAISS测试失败: {e}")