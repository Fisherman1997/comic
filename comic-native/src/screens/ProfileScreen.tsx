import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '@/services/api';
import { localService } from '@/services/local';
import { storage } from '@/utils/storage';
import { writeJsonExport, shareExportFile, importComics } from '@/utils/file';
import { StorageKeys, User, RootStackParamList } from '@/types';

type ProfileNavigationProp = NativeStackNavigationProp<RootStackParamList>;

const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<ProfileNavigationProp>();

  const [user, setUser] = useState<User | null>(null);
  // 统一的 loading 状态，防止操作过程中重复点击
  const [loading, setLoading] = useState<string | null>(null);

  // 进入页面时：先展示本地 USER_DATA，再尝试拉取云端最新用户信息（失败静默保留本地）
  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      (async () => {
        const localUser = await storage.getItem<User>(StorageKeys.USER_DATA);
        if (mounted && localUser) {
          setUser(localUser);
        }
        try {
          const response = await api.getUserProfile();
          if (mounted && response.success && response.data) {
            setUser(response.data);
            await storage.setItem(StorageKeys.USER_DATA, response.data);
          }
        } catch {
          // 拉取失败：静默保留本地 USER_DATA
        }
      })();
      return () => {
        mounted = false;
      };
    }, []),
  );

  // 导出云端数据：取响应 data（{comics,user,exportDate,version}）写 JSON 文件后分享
  const handleExportCloud = async () => {
    if (loading) return;
    setLoading('export');
    try {
      const response = await api.exportUserData();
      if (!response.success || !response.data) {
        Alert.alert('导出失败', response.message || '云端数据获取失败');
        return;
      }
      // 响应结构 {comics, user, exportDate, version}，整体写入文件
      const filePath = await writeJsonExport(response.data, 'cloud_export');
      await shareExportFile(filePath);
      Alert.alert('成功', '云端数据已导出并准备分享');
    } catch (error: any) {
      Alert.alert('导出失败', error.response?.data?.message || error.message || '导出过程中出现错误');
    } finally {
      setLoading(null);
    }
  };

  // 导入云端数据：DocumentPicker 选 JSON → 解析 comics（兼容 {comics:[...]} 与 {data:{comics:[...]}}）→ 提交导入
  const handleImportCloud = async () => {
    if (loading) return;
    try {
      const picked = await importComics();
      if (!picked) return; // 用户取消选择

      const raw: any = picked;
      const comics = Array.isArray(raw?.comics)
        ? raw.comics
        : Array.isArray(raw?.data?.comics)
          ? raw.data.comics
          : null;

      if (!comics || comics.length === 0) {
        Alert.alert('错误', '无效的导入文件格式（未找到漫画数据）');
        return;
      }

      setLoading('import');
      const response = await api.importUserData({ comics });
      if (response.success && response.data) {
        const { imported, skipped } = response.data;
        Alert.alert('导入完成', `成功导入 ${imported ?? 0} 本，跳过 ${skipped ?? 0} 本`);
      } else {
        Alert.alert('导入失败', response.message || '未知错误');
      }
    } catch (error: any) {
      Alert.alert('导入失败', error.response?.data?.message || error.message || '导入过程中出现错误');
    } finally {
      setLoading(null);
    }
  };

  // 清理本地缓存（复用 localService.clearCache）
  const handleClearCache = async () => {
    if (loading) return;
    Alert.alert('清理缓存', '确定要清理所有本地漫画数据吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '清理',
        style: 'destructive',
        onPress: async () => {
          setLoading('clear');
          try {
            await localService.clearCache();
            Alert.alert('成功', '缓存已清理');
          } catch {
            Alert.alert('错误', '清理失败');
          } finally {
            setLoading(null);
          }
        },
      },
    ]);
  };

  // 退出登录：清凭证 → reset 到 Login
  const handleLogout = () => {
    if (loading) return;
    Alert.alert('退出登录', '确定要退出当前账号吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: async () => {
          setLoading('logout');
          try {
            await storage.removeItem(StorageKeys.USER_TOKEN);
            await storage.removeItem(StorageKeys.USER_DATA);
            // ProfileScreen 位于 Tab 内，reset 需作用于外层 Stack
            const stackNavigation = navigation.getParent<
              NativeStackNavigationProp<RootStackParamList>
            >();
            (stackNavigation || navigation).reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          } finally {
            setLoading(null);
          }
        },
      },
    ]);
  };

  const renderActionButton = (
    key: string,
    label: string,
    onPress: () => void,
    color: string,
  ) => (
    <TouchableOpacity
      style={[styles.actionButton, { backgroundColor: color }, loading && styles.disabledButton]}
      onPress={onPress}
      disabled={!!loading}
    >
      {loading === key ? (
        <ActivityIndicator size="small" color="#fff" />
      ) : (
        <Text style={styles.actionButtonText}>{label}</Text>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* 用户信息卡片 */}
        <View style={styles.userCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user?.username ? user.username.slice(0, 1).toUpperCase() : '?'}
            </Text>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.username}>{user?.username || '未登录'}</Text>
            <Text style={styles.email}>{user?.email || '未绑定邮箱'}</Text>
          </View>
        </View>

        {/* 数据管理区 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>数据管理</Text>
          {renderActionButton('export', '导出云端数据', handleExportCloud, '#007AFF')}
          {renderActionButton('import', '导入云端数据', handleImportCloud, '#34C759')}
          {renderActionButton('clear', '清理本地缓存', handleClearCache, '#FF9500')}
        </View>

        {/* 退出登录 */}
        <View style={styles.section}>
          {renderActionButton('logout', '退出登录', handleLogout, '#FF3B30')}
        </View>

        <Text style={styles.version}>ComicViewer v1.0.0</Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContent: {
    padding: 16,
  },
  userCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  userInfo: {
    flex: 1,
  },
  username: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  email: {
    fontSize: 13,
    color: '#888',
  },
  section: {
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#666',
    marginBottom: 8,
    marginLeft: 4,
  },
  actionButton: {
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
    minHeight: 48,
    justifyContent: 'center',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
  },
  disabledButton: {
    opacity: 0.6,
  },
  version: {
    textAlign: 'center',
    color: '#bbb',
    fontSize: 12,
    marginTop: 24,
    marginBottom: 8,
  },
});

export default ProfileScreen;
