import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { RouteProp, useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '@/services/api';
import { progressService } from '@/services/progress';
import { Comic, Chapter, ReadingProgress, RootStackParamList } from '@/types';

type ComicDetailRouteProp = RouteProp<RootStackParamList, 'ComicDetail'>;
type ComicDetailNavigationProp = NativeStackNavigationProp<RootStackParamList, 'ComicDetail'>;

const ComicDetailScreen: React.FC = () => {
  const navigation = useNavigation<ComicDetailNavigationProp>();
  const route = useRoute<ComicDetailRouteProp>();
  const { comic: initialComic, isCloud } = route.params;

  const [comic, setComic] = useState<Comic>(initialComic);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<ReadingProgress | null>(null);

  // 如果是云端漫画且数据不完整，加载详情
  useEffect(() => {
    if (isCloud && (!comic.chapters || comic.chapters.length === 0)) {
      loadComicDetail();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCloud, comic.id]);

  // 每次聚焦时刷新阅读进度
  useFocusEffect(
    useCallback(() => {
      progressService.getProgress(initialComic.id).then(setProgress);
    }, [initialComic.id]),
  );

  const loadComicDetail = async () => {
    setLoading(true);
    try {
      const response = await api.getComicDetail(comic.id);
      if (response.success && response.data) {
        setComic(response.data);
      } else {
        Alert.alert('错误', response.message || '无法加载详情');
      }
    } catch (error: any) {
      Alert.alert('错误', error.message || '网络错误');
    } finally {
      setLoading(false);
    }
  };

  const openChapter = (chapter: Chapter, chapterIndex: number) => {
    const doNavigate = (chapterWithPages: Chapter) => {
      navigation.navigate('Reader', {
        comic: { ...comic, isCloud },
        chapter: chapterWithPages,
        chapterIndex,
      });
    };

    if (isCloud) {
      // 云端阅读，先获取章节详情
      setLoading(true);
      try {
        api
          .getChapter(comic.id, chapter.id)
          .then(response => {
            if (response.success && response.data) {
              doNavigate({ ...chapter, pages: response.data.pages || chapter.pages });
            } else {
              Alert.alert('错误', response.message || '无法获取章节内容');
            }
          })
          .catch((error: any) => {
            Alert.alert('错误', error.message || '网络错误');
          })
          .finally(() => setLoading(false));
        return;
      } catch (error: any) {
        Alert.alert('错误', error.message || '网络错误');
        setLoading(false);
        return;
      }
    }

    doNavigate(chapter);
  };

  // 章节按 order 排序（useMemo，列表展示 / 页数统计 / 继续阅读均复用）
  const sortedChapters = useMemo(
    () => [...(comic.chapters || [])].sort((a, b) => (a.order || 0) - (b.order || 0)),
    [comic.chapters],
  );

  // 继续阅读：跳转到上次进度
  const handleContinueReading = () => {
    if (!progress) return;
    const chapter =
      sortedChapters.find(c => c.id === progress.chapterId) ||
      sortedChapters[progress.chapterIndex];
    if (chapter) {
      const chapterIndex = sortedChapters.indexOf(chapter);
      openChapter(chapter, chapterIndex >= 0 ? chapterIndex : progress.chapterIndex);
    }
  };

  // 尊重传入的 chapterIndex（修复恒传 0 的 bug）
  const handleReadChapter = async (chapter: Chapter, chapterIndex: number) => {
    openChapter(chapter, chapterIndex);
  };

  const renderChapterItem = (chapter: Chapter, index: number) => {
    const chapterProgress =
      progress && progress.chapterId === chapter.id ? progress : null;
    const pageCount = chapter.pages?.length || 0;

    return (
      <TouchableOpacity
        key={chapter.id}
        style={styles.chapterItem}
        onPress={() => handleReadChapter(chapter, index)}
        disabled={loading}
      >
        <View style={styles.chapterInfo}>
          <Text style={styles.chapterTitle}>
            {chapter.title || `第${index + 1}话`}
            {chapterProgress && chapterProgress.page > 0 && (
              <Text style={styles.progressInline}>
                {'  '}已读 {chapterProgress.page + 1}/{pageCount}
              </Text>
            )}
          </Text>
          <Text style={styles.chapterMeta}>
            {pageCount} 页
            {chapter.createdAt && ` · ${new Date(chapter.createdAt).toLocaleDateString()}`}
          </Text>
        </View>
        <Text style={styles.readArrow}>›</Text>
      </TouchableOpacity>
    );
  };

  const totalPageCount = sortedChapters.reduce((sum, c) => sum + (c.pages?.length || 0), 0);

  if (loading && !comic.chapters?.length) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>加载中...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.scrollView}>
        {/* 封面横幅 */}
        {comic.cover ? (
          <Image source={{ uri: comic.cover }} style={styles.coverBanner} resizeMode="cover" />
        ) : null}
        {/* 漫画基本信息 */}
        <View style={styles.header}>
          <Text style={styles.title}>{comic.title}</Text>
          {comic.author && (
            <Text style={styles.author}>作者: {comic.author}</Text>
          )}
          {comic.description && (
            <Text style={styles.description}>{comic.description}</Text>
          )}
          <View style={styles.metaRow}>
            <Text style={styles.meta}>
              共 {sortedChapters.length} 话 · {totalPageCount} 页
            </Text>
            {isCloud ? (
              <Text style={[styles.meta, styles.cloudTag]}>云端</Text>
            ) : (
              <Text style={[styles.meta, styles.localTag]}>本地</Text>
            )}
          </View>

          {/* 继续阅读按钮 */}
          {progress && progress.page >= 0 && sortedChapters.length > 0 && (
            <TouchableOpacity style={styles.continueButton} onPress={handleContinueReading}>
              <Text style={styles.continueButtonText}>
                继续阅读 · {sortedChapters[progress.chapterIndex]?.title || `第${progress.chapterIndex + 1}话`} 第{progress.page + 1}页
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 章节列表 */}
        <View style={styles.chaptersSection}>
          <Text style={styles.sectionTitle}>章节列表</Text>

          {sortedChapters.length > 0 ? (
            sortedChapters.map((chapter, index) => renderChapterItem(chapter, index))
          ) : (
            <View style={styles.emptyChapters}>
              <Text style={styles.emptyText}>暂无章节信息</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  loadingText: {
    marginTop: 12,
    color: '#666',
  },
  scrollView: {
    flex: 1,
  },
  coverBanner: {
    width: '100%',
    height: 200,
    backgroundColor: '#eee',
  },
  header: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  author: {
    fontSize: 14,
    color: '#666',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: '#888',
    lineHeight: 20,
    marginBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meta: {
    fontSize: 12,
    color: '#999',
  },
  cloudTag: {
    backgroundColor: '#007AFF',
    color: '#fff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  localTag: {
    backgroundColor: '#34C759',
    color: '#fff',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  continueButton: {
    backgroundColor: '#007AFF',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  chaptersSection: {
    marginTop: 8,
    backgroundColor: '#fff',
    padding: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  chapterItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  chapterInfo: {
    flex: 1,
  },
  chapterTitle: {
    fontSize: 15,
    color: '#333',
    marginBottom: 4,
  },
  progressInline: {
    fontSize: 12,
    color: '#007AFF',
  },
  chapterMeta: {
    fontSize: 12,
    color: '#999',
  },
  readArrow: {
    fontSize: 20,
    color: '#007AFF',
    fontWeight: 'bold',
  },
  emptyChapters: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    color: '#999',
    fontSize: 14,
  },
});

export default ComicDetailScreen;
