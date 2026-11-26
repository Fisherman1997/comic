import AsyncStorage from '@react-native-async-storage/async-storage';
import { StorageKeys } from '@/types';

export const storage = {
  // 保存数据
  async setItem(key: StorageKeys, value: any): Promise<void> {
    try {
      const jsonValue = JSON.stringify(value);
      await AsyncStorage.setItem(key, jsonValue);
    } catch (e) {
      console.error('Storage save error:', e);
      throw e;
    }
  },

  // 获取数据
  async getItem<T>(key: StorageKeys): Promise<T | null> {
    try {
      const jsonValue = await AsyncStorage.getItem(key);
      return jsonValue != null ? JSON.parse(jsonValue) : null;
    } catch (e) {
      console.error('Storage read error:', e);
      return null;
    }
  },

  // 删除数据
  async removeItem(key: StorageKeys): Promise<void> {
    try {
      await AsyncStorage.removeItem(key);
    } catch (e) {
      console.error('Storage remove error:', e);
    }
  },

  // 清空所有数据
  async clearAll(): Promise<void> {
    try {
      await AsyncStorage.clear();
    } catch (e) {
      console.error('Storage clear error:', e);
    }
  },
};