import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import DocumentPicker from 'react-native-document-picker';
import { localService } from '@/services/local';
import { exportComics, shareExportFile, importComics, importImages } from '@/utils/file';
import { storage } from '@/utils/storage';
import { api } from '@/services/api';
import { Comic, RootStackParamList, StorageKeys } from '@/types';

type LocalNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Local'>;

const LocalScreen: React.FC = () => {
  const navigation = useNavigation<LocalNavigationProp>();
  const [comics, setComics] = useState<Comic[]>([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // 上传状态
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  // 编辑状态
  const [editingComic, setEditingComic] = useState<Comic | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editDescription, setEditDescription] = useState('');

  // 加载本地漫画
  const loadLocalComics = useCallback(async () => {
    const localComics = await localService.getLocalComics();
    setComics(localComics);
  }, []);

  useFocusEffect(useCallback(() => {
    loadLocalComics();
  }, [loadLocalComics]));

  // 搜索本地漫画
  const handleSearch = useCallback(async () => {
    const results = await localService.searchLocalComics(searchKeyword);
    setComics(results);
  }, [searchKeyword]);

  // 漫画点击
  const handleComicPress = (comic: Comic) => {
    navigation.navigate('ComicDetail', { comic, isCloud: false });
  };

  // 删除漫画
  const handleDelete = async (comicId: string, comicTitle: string) => {
    Alert.alert('确认删除', `确定要删除《${comicTitle}》吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          setLoading(true);
          try {
            await localService.deleteComic(comicId);
            await loadLocalComics();
            Alert.alert('成功', '漫画已删除');
          } catch {
            Alert.alert('错误', '删除失败');
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  // 上传到云端
  const handleUpload = async (comic: Comic) => {
    // 登录校验
    const token = await storage.getItem<string>(StorageKeys.USER_TOKEN);
    if (!token) {
      Alert.alert('提示', '请先登录后再上传到云端');
      return;
    }

    const pageCount = comic.chapters?.reduce((sum, c) => sum + (c.pages?.length || 0), 0) || 0;
    if (pageCount === 0) {
      Alert.alert('提示', '该漫画没有可上传的图片页');
      return;
    }

    if (comic.cloudId) {
      Alert.alert(
        '已上传过',
        `《${comic.title}》已上传到云端（ID: ${comic.cloudId.slice(0, 8)}…），要重新上传一份吗？`,
        [
          { text: '取消', style: 'cancel' },
          { text: '重新上传', onPress: () => doUpload(comic) },
        ],
      );
      return;
    }

    doUpload(comic);
  };

  const doUpload = async (comic: Comic) => {
    setUploadingId(comic.id);
    setUploadProgress(0);
    try {
      const response = await api.uploadComicWithFiles(comic, percent => {
        setUploadProgress(percent);
      });

      if (response.success && response.data) {
        // 记录云端 id，避免重复上传
        const updated: Comic = { ...comic, cloudId: response.data.id };
        await localService.saveComic(updated);
        await loadLocalComics();
        Alert.alert('成功', `《${comic.title}》已上传到云端`);
      } else {
        Alert.alert('上传失败', response.error || '未知错误');
      }
    } catch (error: any) {
      Alert.alert('上传失败', error.message || '上传过程中出现错误');
    } finally {
      setUploadingId(null);
    }
  };

  // 编辑漫画信息
  const openEdit = (comic: Comic) => {
    setEditingComic(comic);
    setEditTitle(comic.title);
    setEditAuthor(comic.author || '');
    setEditDescription(comic.description || '');
  };

  const handleSaveEdit = async () => {
    if (!editingComic) return;
    if (!editTitle.trim()) {
      Alert.alert('提示', '标题不能为空');
      return;
    }

    try {
      await localService.saveComic({
        ...editingComic,
        title: editTitle.trim(),
        author: editAuthor.trim() || undefined,
        description: editDescription.trim() || undefined,
      });
      setEditingComic(null);
      await loadLocalComics();
      Alert.alert('成功', '漫画信息已更新');
    } catch {
      Alert.alert('错误', '保存失败');
    }
  };

  // 导出漫画
  const handleExport = async () => {
    if (comics.length === 0) {
      Alert.alert('提示', '没有可导出的漫画');
      return;
    }

    setLoading(true);
    try {
      const filePath = await exportComics(comics);
      await shareExportFile(filePath);
      Alert.alert('成功', '漫画数据已导出并准备分享');
    } catch (error: any) {
      Alert.alert('导出失败', error.message || '导出过程中出现错误');
    } finally {
      setLoading(false);
    }
  };

  // 导入漫画数据
  const handleImportData = async () => {
    try {
      const data = await importComics();
      if (!data) return;

      if (!data.comics || !Array.isArray(data.comics)) {
        Alert.alert('错误', '无效的导入文件格式');
        return;
      }

      setLoading(true);
      await localService.importComicsData(data.comics);
      await loadLocalComics();
      setShowImportModal(false);
      Alert.alert('成功', `成功导入 ${data.comics.length} 本漫画`);
    } catch (error: any) {
      Alert.alert('导入失败', error.message || '导入过程中出现错误');
    } finally {
      setLoading(false);
    }
  };

  // 导入图片文件
  const handleImportImages = async () => {
    try {
      const result = await importImages();

      if (result.length === 0) return;

      setLoading(true);

      // 创建临时漫画数据
      const tempComic: Comic = {
        id: `import_${Date.now()}`,
        title: `导入漫画_${new Date().toLocaleDateString()}`,
        chapters: [{
          id: 'chapter_1',
          title: '第一章',
          order: 1,
          pages: result.map(r => r.uri),
        }],
        isLocal: true,
      };

      // 保存到本地
      await localService.downloadComic(tempComic);

      await loadLocalComics();
      setShowImportModal(false);
      Alert.alert('成功', `成功导入 ${result.length} 张图片`);
    } catch (e) {
      if (DocumentPicker.isCancel(e)) {
        return;
      }
      Alert.alert('导入失败', '请选择有效的图片文件');
    } finally {
      setLoading(false);
    }
  };

  // 清理缓存
  const handleClearCache = async () => {
    Alert.alert('清理缓存', '确定要清理所有本地漫画数据吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '清理',
        style: 'destructive',
        onPress: async () => {
          setLoading(true);
          try {
            await localService.clearCache();
            await loadLocalComics();
            Alert.alert('成功', '缓存已清理');
          } catch {
            Alert.alert('错误', '清理失败');
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  const renderComicItem = ({ item }: { item: Comic }) => {
    const isUploading = uploadingId === item.id;
    const pageCount = item.chapters?.reduce((sum, c) => sum + (c.pages?.length || 0), 0) || 0;

    return (
      <View style={styles.comicItem}>
        {/* 封面缩略图 */}
        {item.cover ? (
          <Image source={{ uri: item.cover }} style={styles.cover} resizeMode="cover" />
        ) : (
          <View style={styles.coverPlaceholder}>
            <Text style={styles.coverPlaceholderText}>📚</Text>
          </View>
        )}
        <TouchableOpacity
          style={styles.comicInfo}
          onPress={() => handleComicPress(item)}
          disabled={loading || !!uploadingId}
        >
          <View style={styles.titleRow}>
            <Text style={styles.comicTitle} numberOfLines={1}>{item.title}</Text>
            {item.cloudId && <View style={styles.cloudBadge}><Text style={styles.cloudBadgeText}>已上传</Text></View>}
          </View>
          {item.author && <Text style={styles.comicAuthor}>作者: {item.author}</Text>}
          <Text style={styles.chapterCount}>
            章节数: {item.chapters?.length || 0} · 共 {pageCount} 页
          </Text>
          {isUploading && (
            <View style={styles.progressContainer}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${uploadProgress}%` }]} />
              </View>
              <Text style={styles.progressText}>上传中 {uploadProgress}%</Text>
            </View>
          )}
        </TouchableOpacity>
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionChip, styles.uploadChip, (loading || !!uploadingId) && styles.disabledButton]}
            onPress={() => handleUpload(item)}
            disabled={loading || !!uploadingId}
          >
            {isUploading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.actionChipText}>上传</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, styles.editChip, (loading || !!uploadingId) && styles.disabledButton]}
            onPress={() => openEdit(item)}
            disabled={loading || !!uploadingId}
          >
            <Text style={styles.actionChipText}>编辑</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionChip, styles.deleteChip, (loading || !!uploadingId) && styles.disabledButton]}
            onPress={() => handleDelete(item.id, item.title)}
            disabled={loading || !!uploadingId}
          >
            <Text style={styles.actionChipText}>删除</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderEmptyComponent = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>暂无本地漫画</Text>
      <Text style={styles.emptySubText}>点击上方导入漫画</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* 搜索栏 */}
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="搜索本地漫画..."
          value={searchKeyword}
          onChangeText={setSearchKeyword}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
          placeholderTextColor="#999"
        />
        <TouchableOpacity style={styles.searchButton} onPress={handleSearch}>
          <Text style={styles.searchButtonText}>搜索</Text>
        </TouchableOpacity>
      </View>

      {/* 操作栏 */}
      <View style={styles.actionBar}>
        <TouchableOpacity
          style={[styles.actionButton, styles.importButton]}
          onPress={() => setShowImportModal(true)}
          disabled={loading}
        >
          <Text style={styles.actionButtonText}>导入</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.exportButton]}
          onPress={handleExport}
          disabled={loading || comics.length === 0}
        >
          <Text style={styles.actionButtonText}>导出</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.clearButton]}
          onPress={handleClearCache}
          disabled={loading}
        >
          <Text style={styles.actionButtonText}>清理</Text>
        </TouchableOpacity>
      </View>

      {/* 漫画列表 */}
      <FlatList
        data={comics}
        renderItem={renderComicItem}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={renderEmptyComponent}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />

      {/* 导入模态框 */}
      <Modal
        visible={showImportModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowImportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>选择导入方式</Text>

            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonPrimary]}
              onPress={handleImportImages}
              disabled={loading}
            >
              <Text style={styles.modalButtonText}>导入图片文件</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonSecondary]}
              onPress={handleImportData}
              disabled={loading}
            >
              <Text style={styles.modalButtonText}>导入JSON数据</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modalButton, styles.modalButtonCancel]}
              onPress={() => setShowImportModal(false)}
              disabled={loading}
            >
              <Text style={styles.modalButtonText}>取消</Text>
            </TouchableOpacity>

            {loading && (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#007AFF" />
                <Text style={styles.loadingText}>处理中...</Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* 编辑信息模态框 */}
      <Modal
        visible={editingComic !== null}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setEditingComic(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>编辑漫画信息</Text>

            <Text style={styles.fieldLabel}>标题</Text>
            <TextInput
              style={styles.fieldInput}
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="漫画标题"
              placeholderTextColor="#999"
            />

            <Text style={styles.fieldLabel}>作者</Text>
            <TextInput
              style={styles.fieldInput}
              value={editAuthor}
              onChangeText={setEditAuthor}
              placeholder="作者（可选）"
              placeholderTextColor="#999"
            />

            <Text style={styles.fieldLabel}>简介</Text>
            <TextInput
              style={[styles.fieldInput, styles.fieldInputMultiline]}
              value={editDescription}
              onChangeText={setEditDescription}
              placeholder="简介（可选）"
              multiline
              numberOfLines={3}
              placeholderTextColor="#999"
            />

            <View style={styles.editButtonsRow}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonCancel, styles.editButtonHalf]}
                onPress={() => setEditingComic(null)}
              >
                <Text style={styles.modalButtonText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalButtonPrimary, styles.editButtonHalf]}
                onPress={handleSaveEdit}
              >
                <Text style={styles.modalButtonText}>保存</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  searchContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    fontSize: 16,
    marginRight: 8,
    color: '#333',
  },
  searchButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingHorizontal: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  actionBar: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    justifyContent: 'space-around',
  },
  actionButton: {
    flex: 1,
    marginHorizontal: 4,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  importButton: {
    backgroundColor: '#34C759',
  },
  exportButton: {
    backgroundColor: '#007AFF',
  },
  clearButton: {
    backgroundColor: '#FF3B30',
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  listContent: {
    padding: 12,
  },
  comicItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  cover: {
    width: 56,
    height: 72,
    borderRadius: 8,
    backgroundColor: '#eee',
    marginRight: 12,
  },
  coverPlaceholder: {
    width: 56,
    height: 72,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  coverPlaceholderText: {
    fontSize: 28,
  },
  comicInfo: {
    flex: 1,
    marginBottom: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  comicTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    flexShrink: 1,
  },
  cloudBadge: {
    backgroundColor: '#E8F0FE',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 8,
  },
  cloudBadgeText: {
    fontSize: 10,
    color: '#007AFF',
  },
  comicAuthor: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  chapterCount: {
    fontSize: 11,
    color: '#999',
  },
  progressContainer: {
    marginTop: 8,
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#eee',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#007AFF',
    borderRadius: 3,
  },
  progressText: {
    fontSize: 11,
    color: '#007AFF',
    marginTop: 4,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  actionChip: {
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginLeft: 8,
    minWidth: 56,
    alignItems: 'center',
  },
  actionChipText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  uploadChip: {
    backgroundColor: '#007AFF',
  },
  editChip: {
    backgroundColor: '#FF9500',
  },
  deleteChip: {
    backgroundColor: '#FF3B30',
  },
  disabledButton: {
    opacity: 0.6,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 18,
    color: '#999',
    marginBottom: 8,
  },
  emptySubText: {
    fontSize: 14,
    color: '#bbb',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    width: '85%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 15,
    color: '#333',
  },
  modalButton: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 8,
  },
  modalButtonPrimary: {
    backgroundColor: '#007AFF',
  },
  modalButtonSecondary: {
    backgroundColor: '#34C759',
  },
  modalButtonCancel: {
    backgroundColor: '#8E8E93',
  },
  modalButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  loadingContainer: {
    marginTop: 15,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    color: '#666',
  },
  fieldLabel: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },
  fieldInput: {
    backgroundColor: '#f9f9f9',
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 10,
    fontSize: 15,
    color: '#333',
    marginBottom: 12,
  },
  fieldInputMultiline: {
    height: 70,
    textAlignVertical: 'top',
  },
  editButtonsRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  editButtonHalf: {
    flex: 1,
    marginHorizontal: 4,
  },
});

export default LocalScreen;
