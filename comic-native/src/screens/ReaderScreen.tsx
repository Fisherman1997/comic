import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Dimensions,
  Modal,
  Alert,
  ViewToken,
} from 'react-native';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '@/types';
import { progressService } from '@/services/progress';
import { api } from '@/services/api';

type ReaderRouteProp = RouteProp<RootStackParamList, 'Reader'>;
type ReaderNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Reader'>;

// 视口配置：模块级常量，避免每次渲染重建导致 FlatList 警告
const VIEWABILITY_CONFIG = {
  itemVisiblePercentThreshold: 60,
  minimumViewTime: 100,
};

const ReaderScreen: React.FC = () => {
  const navigation = useNavigation<ReaderNavigationProp>();
  const route = useRoute<ReaderRouteProp>();
  const { comic } = route.params;

  // 按序号排序章节
  const chapters = [...(comic.chapters || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

  const [chapterIndex, setChapterIndex] = useState(() => {
    const idx = chapters.findIndex(c => c.id === route.params.chapter.id);
    return idx >= 0 ? idx : 0;
  });
  const [currentPage, setCurrentPage] = useState(0);
  // 进度恢复的起始页（initialScrollIndex 用，进度读取完成后才渲染列表）
  const [initialPage, setInitialPage] = useState(0);
  const [listReady, setListReady] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const listRef = useRef<FlatList<string>>(null);

  const chapter = chapters[chapterIndex];
  const totalPages = chapter?.pages?.length || 0;
  const { width: screenWidth } = Dimensions.get('window');

  // 当前章节/页码的 ref 镜像：供 onViewableItemsChanged 稳定回调读取，
  // 避免回调每帧重建导致 re-render
  const chapterRef = useRef(chapter);
  const chapterIndexRef = useRef(chapterIndex);
  const currentPageRef = useRef(currentPage);
  useEffect(() => {
    chapterRef.current = chapter;
    chapterIndexRef.current = chapterIndex;
    currentPageRef.current = currentPage;
  });

  // 进入阅读器时的阅读打点（云端漫画，fire-and-forget，失败静默）
  useEffect(() => {
    if (comic.isCloud || comic.cloudId) {
      api.incrementView(comic.cloudId || comic.id).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 恢复上次阅读进度（仅在初始章节时恢复）
  useEffect(() => {
    let mounted = true;
    (async () => {
      const progress = await progressService.getProgress(comic.id);
      if (!mounted) return;
      if (progress && progress.chapterId === route.params.chapter.id && progress.page > 0) {
        setInitialPage(progress.page);
        setCurrentPage(progress.page);
      }
      setListReady(true);
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comic.id]);

  // 更新当前页并保存进度（ref + state 同步更新）
  const updatePage = useCallback(
    (index: number) => {
      if (index === currentPageRef.current) return;
      currentPageRef.current = index;
      setCurrentPage(index);
      const currentChapter = chapterRef.current;
      if (currentChapter) {
        progressService
          .saveProgress(comic.id, currentChapter.id, chapterIndexRef.current, index)
          .catch(() => undefined);
      }
    },
    [comic.id],
  );

  // 可视项变化回调（存储在 ref 中，保持引用稳定）
  // 中转 ref，保证回调内部始终调用最新 updatePage
  const updatePageRef = useRef(updatePage);
  useEffect(() => {
    updatePageRef.current = updatePage;
  }, [updatePage]);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      if (viewableItems.length === 0) return;
      const first = viewableItems[0];
      if (first?.index == null) return;
      updatePageRef.current(first.index);
    },
  ).current;

  const scrollToPage = (page: number) => {
    if (page < 0 || page >= totalPages) return;
    listRef.current?.scrollToIndex({ index: page, animated: true });
    updatePage(page);
  };

  // 切换章节（key 变化会重建列表，从第 0 页开始）
  const switchChapter = (newIndex: number) => {
    if (newIndex < 0 || newIndex >= chapters.length) return;
    const newChapter = chapters[newIndex];
    setChapterIndex(newIndex);
    setCurrentPage(0);
    currentPageRef.current = 0;
    setInitialPage(0);
    progressService.saveProgress(comic.id, newChapter.id, newIndex, 0).catch(() => undefined);
  };

  // 下一页（末页时自动进入下一话）
  const handleNext = () => {
    if (currentPage < totalPages - 1) {
      scrollToPage(currentPage + 1);
    } else if (chapterIndex < chapters.length - 1) {
      Alert.alert('提示', `本章已读完，进入「${chapters[chapterIndex + 1].title}」？`, [
        { text: '取消', style: 'cancel' },
        { text: '继续', onPress: () => switchChapter(chapterIndex + 1) },
      ]);
    }
  };

  // 固定尺寸布局：getItemLayout 让 FlatList 无需测量即可跳转
  const getItemLayout = (_data: any, index: number) => ({
    length: screenWidth,
    offset: screenWidth * index,
    index,
  });

  // 跳转目标超出可视范围时的兜底
  const handleScrollToIndexFailed = (info: { index: number; averageItemLength: number }) => {
    setTimeout(() => {
      listRef.current?.scrollToIndex({ index: info.index, animated: false });
    }, 100);
  };

  const renderPage = ({ item }: { item: string }) => (
    <View style={[styles.pageContainer, { width: screenWidth }]}>
      <Image
        source={{ uri: item }}
        style={styles.pageImage}
        resizeMode="contain"
        onError={e => {
          console.error('图片加载失败:', e);
        }}
      />
    </View>
  );

  if (!chapter) {
    return (
      <View style={[styles.container, styles.emptyContainer]}>
        <Text style={styles.emptyText}>章节数据为空</Text>
        <TouchableOpacity style={styles.backCenterButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backCenterText}>返回</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // 进度读取完成前不渲染列表，防止 initialScrollIndex 失效
  if (!listReady) {
    return (
      <View style={[styles.container, styles.emptyContainer]}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.emptyText}>加载中...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 顶部信息栏 */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <View style={styles.infoContainer}>
          <Text style={styles.comicTitle} numberOfLines={1}>
            {comic.title}
          </Text>
          <Text style={styles.chapterTitle}>
            {chapter.title} - {currentPage + 1}/{totalPages}（{chapterIndex + 1}/{chapters.length}话）
          </Text>
        </View>
        <TouchableOpacity onPress={() => setShowInfo(true)} style={styles.infoButton}>
          <Text style={styles.infoText}>ℹ️</Text>
        </TouchableOpacity>
      </View>

      {/* 阅读区域：FlatList 虚拟化，仅渲染可视页 */}
      <FlatList
        ref={listRef}
        data={chapter.pages}
        renderItem={renderPage}
        keyExtractor={(item, index) => `${chapter.id}-${index}-${item}`}
        key={`chapter_${chapter.id}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={getItemLayout}
        initialScrollIndex={initialPage}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY_CONFIG}
        onScrollToIndexFailed={handleScrollToIndexFailed}
        windowSize={5}
        maxToRenderPerBatch={3}
        initialNumToRender={2}
        removeClippedSubviews
        style={styles.scrollView}
      />

      {/* 底部导航栏 */}
      <View style={styles.footer}>
        {/* 上一话 */}
        <TouchableOpacity
          style={[styles.navButton, chapterIndex === 0 && styles.navButtonDisabled]}
          onPress={() => switchChapter(chapterIndex - 1)}
          disabled={chapterIndex === 0}
        >
          <Text style={styles.navText}>上一话</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navButton, currentPage === 0 && styles.navButtonDisabled]}
          onPress={() => scrollToPage(currentPage - 1)}
          disabled={currentPage === 0}
        >
          <Text style={styles.navText}>上一页</Text>
        </TouchableOpacity>

        <View style={styles.pageIndicator}>
          <Text style={styles.pageIndicatorText}>
            {currentPage + 1} / {totalPages}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.navButton, currentPage === totalPages - 1 && chapterIndex >= chapters.length - 1 && styles.navButtonDisabled]}
          onPress={handleNext}
          disabled={currentPage === totalPages - 1 && chapterIndex >= chapters.length - 1}
        >
          <Text style={styles.navText}>下一页</Text>
        </TouchableOpacity>

        {/* 下一话 */}
        <TouchableOpacity
          style={[styles.navButton, chapterIndex >= chapters.length - 1 && styles.navButtonDisabled]}
          onPress={() => switchChapter(chapterIndex + 1)}
          disabled={chapterIndex >= chapters.length - 1}
        >
          <Text style={styles.navText}>下一话</Text>
        </TouchableOpacity>
      </View>

      {/* 漫画信息模态框 */}
      <Modal
        visible={showInfo}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowInfo(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowInfo(false)}
        >
          <View style={styles.infoModal}>
            <Text style={styles.modalTitle}>漫画信息</Text>
            <Text style={styles.modalText}>漫画: {comic.title}</Text>
            {comic.author && <Text style={styles.modalText}>作者: {comic.author}</Text>}
            <Text style={styles.modalText}>章节: {chapter.title}（第{chapterIndex + 1}话）</Text>
            <Text style={styles.modalText}>本话页数: {totalPages}</Text>
            <Text style={styles.modalText}>总话数: {chapters.length}</Text>
            <Text style={styles.modalText}>
              类型: {comic.isLocal ? '本地漫画' : '云端漫画'}
            </Text>
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowInfo(false)}
            >
              <Text style={styles.closeButtonText}>关闭</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    zIndex: 10,
  },
  backButton: {
    padding: 8,
  },
  backText: {
    color: '#fff',
    fontSize: 16,
  },
  infoContainer: {
    flex: 1,
    marginHorizontal: 12,
  },
  comicTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  chapterTitle: {
    color: '#ccc',
    fontSize: 12,
  },
  infoButton: {
    padding: 8,
  },
  infoText: {
    fontSize: 18,
  },
  scrollView: {
    flex: 1,
  },
  pageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
  },
  pageImage: {
    width: '100%',
    height: '100%',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  navButton: {
    backgroundColor: '#333',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 6,
  },
  navButtonDisabled: {
    opacity: 0.4,
  },
  navText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  pageIndicator: {
    flex: 1,
    alignItems: 'center',
  },
  pageIndicatorText: {
    color: '#fff',
    fontSize: 13,
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    color: '#fff',
    fontSize: 16,
    marginBottom: 16,
  },
  backCenterButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
  },
  backCenterText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoModal: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    width: '80%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalText: {
    fontSize: 14,
    marginBottom: 8,
    color: '#333',
  },
  closeButton: {
    backgroundColor: '#007AFF',
    borderRadius: 6,
    padding: 12,
    marginTop: 12,
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});

export default ReaderScreen;
