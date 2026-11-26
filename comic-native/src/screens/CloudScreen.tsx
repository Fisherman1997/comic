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
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '@/services/api';
import { localService } from '@/services/local';
import { Comic, RootStackParamList } from '@/types';

type CloudNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Cloud'>;

const PAGE_SIZE = 20;

const CloudScreen: React.FC = () => {
  const navigation = useNavigation<CloudNavigationProp>();
  const [searchKeyword, setSearchKeyword] = useState('');
  const [comics, setComics] = useState<Comic[]>([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  // 下载状态：下载中的漫画 id 与进度百分比
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);

  // 拉取漫画列表（空关键词 = 最新漫画）
  const fetchComics = useCallback(
    async (keyword: string, page: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const response = await api.searchComics({
          keyword,
          page,
          limit: PAGE_SIZE,
        });

        if (response.success && response.data) {
          const list = response.data;
          setComics(prev => (append ? [...prev, ...list] : list));
          setHasMore(list.length >= PAGE_SIZE);
        } else if (!append) {
          setComics([]);
          setHasMore(false);
        }
      } catch (error: any) {
        if (!append) {
          setComics([]);
          Alert.alert('加载失败', error.response?.data?.message || error.message || '网络错误');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  // 首次进入 / 每次聚焦时加载最新漫画
  useFocusEffect(
    useCallback(() => {
      fetchComics('', 1, false);
    }, [fetchComics]),
  );

  const handleSearch = useCallback(async () => {
    const keyword = searchKeyword.trim();
    if (!keyword) {
      // 空关键词 = 重置为最新列表
      await fetchComics('', 1, false);
      return;
    }

    setSearching(true);
    try {
      const response = await api.searchComics({
        keyword,
        page: 1,
        limit: PAGE_SIZE,
      });

      if (response.success && response.data) {
        setComics(response.data);
        setHasMore(response.data.length >= PAGE_SIZE);
        if (response.data.length === 0) {
          Alert.alert('搜索结果', '未找到匹配的漫画');
        }
      } else {
        Alert.alert('搜索失败', response.message || '未知错误');
      }
    } catch (error: any) {
      Alert.alert('搜索失败', error.response?.data?.message || error.message || '网络错误');
    } finally {
      setSearching(false);
    }
  }, [searchKeyword, fetchComics]);

  const handleLoadMore = () => {
    if (loading || loadingMore || !hasMore) return;
    const nextPage = Math.floor(comics.length / PAGE_SIZE) + 1;
    fetchComics(searchKeyword.trim(), nextPage, true);
  };

  const handleComicPress = (comic: Comic) => {
    navigation.navigate('ComicDetail', { comic, isCloud: true });
  };

  const handleDownload = async (comic: Comic) => {
    if (downloadingId) return; // 防止重复点击
    setDownloadingId(comic.id);
    setDownloadProgress(0);
    try {
      // 获取完整的漫画详情
      const detailResponse = await api.getComicDetail(comic.id);

      if (!detailResponse.success || !detailResponse.data) {
        Alert.alert('下载失败', detailResponse.message || '无法获取漫画详情');
        return;
      }

      const fullComic = detailResponse.data;

      // 期望总页数（用于统计失败页数）
      const expectedTotal =
        fullComic.chapters?.reduce((sum, c) => sum + (c.pages?.length || 0), 0) || 0;

      // 下载并保存到本地（并发下载，带进度回调）
      const saved = await localService.downloadComic(fullComic, (done, total) => {
        const percent = total > 0 ? Math.round((done / total) * 100) : 100;
        setDownloadProgress(percent);
      });

      const savedTotal =
        saved.chapters?.reduce((sum, c) => sum + (c.pages?.length || 0), 0) || 0;
      const failedCount = Math.max(0, expectedTotal - savedTotal);

      if (failedCount > 0) {
        Alert.alert(
          '下载完成（有失败页）',
          `《${fullComic.title}》已下载到本地，但有 ${failedCount} 页下载失败，可稍后重试下载补齐`,
          [
            { text: '确定' },
            { text: '查看本地', onPress: () => navigation.navigate('Local') },
          ],
        );
      } else {
        Alert.alert('成功', '漫画已下载到本地', [
          { text: '确定' },
          { text: '查看本地', onPress: () => navigation.navigate('Local') },
        ]);
      }
    } catch (error: any) {
      Alert.alert('下载失败', error.message || '下载过程中出现错误');
    } finally {
      setDownloadingId(null);
      setDownloadProgress(0);
    }
  };

  const renderComicItem = ({ item }: { item: Comic }) => {
    const isDownloading = downloadingId === item.id;

    return (
      <TouchableOpacity
        style={styles.comicItem}
        onPress={() => handleComicPress(item)}
        disabled={isDownloading}
      >
        {/* 封面缩略图 */}
        {item.cover ? (
          <Image source={{ uri: item.cover }} style={styles.cover} resizeMode="cover" />
        ) : (
          <View style={styles.coverPlaceholder}>
            <Text style={styles.coverPlaceholderText}>📚</Text>
          </View>
        )}
        <View style={styles.comicInfo}>
          <Text style={styles.comicTitle}>{item.title}</Text>
          {item.author && <Text style={styles.comicAuthor}>作者: {item.author}</Text>}
          {item.description && (
            <Text style={styles.comicDesc} numberOfLines={2}>
              {item.description}
            </Text>
          )}
          <Text style={styles.chapterCount}>
            章节数: {item.chapters?.length || 0}
          </Text>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.downloadButton, isDownloading && styles.disabledButton]}
            onPress={() => handleDownload(item)}
            disabled={isDownloading}
          >
            <Text style={styles.downloadButtonText}>
              {isDownloading ? `下载中 ${downloadProgress}%` : '下载'}
            </Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyComponent = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>
        {searching || loading ? '加载中...' : '暂无云端漫画，可先从本地上传'}
      </Text>
    </View>
  );

  const renderFooter = () => {
    if (loadingMore) {
      return (
        <View style={styles.footerLoading}>
          <ActivityIndicator size="small" color="#007AFF" />
          <Text style={styles.footerLoadingText}>加载更多...</Text>
        </View>
      );
    }
    if (hasMore && comics.length > 0) {
      return (
        <TouchableOpacity style={styles.loadMoreButton} onPress={handleLoadMore}>
          <Text style={styles.loadMoreText}>加载更多</Text>
        </TouchableOpacity>
      );
    }
    if (comics.length > 0) {
      return <Text style={styles.footerEnd}>— 没有更多了 —</Text>;
    }
    return null;
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="搜索漫画标题、作者..."
          value={searchKeyword}
          onChangeText={setSearchKeyword}
          onSubmitEditing={handleSearch}
          returnKeyType="search"
          placeholderTextColor="#999"
        />
        <TouchableOpacity
          style={[styles.searchButton, searching && styles.searchButtonDisabled]}
          onPress={handleSearch}
          disabled={searching}
        >
          {searching ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.searchButtonText}>搜索</Text>
          )}
        </TouchableOpacity>
      </View>

      <FlatList
        data={comics}
        renderItem={renderComicItem}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={renderEmptyComponent}
        ListFooterComponent={renderFooter}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshing={loading && comics.length > 0}
        onRefresh={() => fetchComics(searchKeyword.trim(), 1, false)}
      />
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
  searchButtonDisabled: {
    opacity: 0.6,
  },
  searchButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  listContent: {
    padding: 12,
    paddingBottom: 24,
  },
  comicItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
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
    marginRight: 10,
  },
  comicTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  comicAuthor: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  comicDesc: {
    fontSize: 12,
    color: '#888',
    marginBottom: 4,
    lineHeight: 16,
  },
  chapterCount: {
    fontSize: 11,
    color: '#999',
  },
  actions: {
    justifyContent: 'center',
  },
  downloadButton: {
    backgroundColor: '#34C759',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.6,
  },
  downloadButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
  loadMoreButton: {
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  loadMoreText: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  footerLoading: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 12,
  },
  footerLoadingText: {
    marginLeft: 8,
    color: '#666',
  },
  footerEnd: {
    textAlign: 'center',
    color: '#bbb',
    paddingVertical: 12,
  },
});

export default CloudScreen;
