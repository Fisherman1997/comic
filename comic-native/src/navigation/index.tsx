import React, { useEffect, useState } from 'react';
import { Text, View, StyleSheet, ActivityIndicator } from 'react-native';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList, BottomTabParamList, StorageKeys } from '@/types';

// Screens
import LoginScreen from '@/screens/LoginScreen';
import CloudScreen from '@/screens/CloudScreen';
import LocalScreen from '@/screens/LocalScreen';
import ProfileScreen from '@/screens/ProfileScreen';
import ComicDetailScreen from '@/screens/ComicDetailScreen';
import ReaderScreen from '@/screens/ReaderScreen';

// Services
import { storage } from '@/utils/storage';
import { api } from '@/services/api';

// Tab Navigator (Cloud, Local, Profile)
const Tab = createBottomTabNavigator<BottomTabParamList>();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#007AFF',
        tabBarInactiveTintColor: '#666',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopWidth: 1,
          borderTopColor: '#e0e0e0',
        },
      }}
    >
      <Tab.Screen
        name="Cloud"
        component={CloudScreen}
        options={{
          tabBarLabel: '云端',
          tabBarIcon: ({ color, size }) => <Text style={{ color, fontSize: size }}>☁️</Text>,
        }}
      />
      <Tab.Screen
        name="Local"
        component={LocalScreen}
        options={{
          tabBarLabel: '本地',
          tabBarIcon: ({ color, size }) => <Text style={{ color, fontSize: size }}>📚</Text>,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: '我的',
          tabBarIcon: ({ color, size }) => <Text style={{ color, fontSize: size }}>🙋</Text>,
        }}
      />
    </Tab.Navigator>
  );
}

// Root Stack Navigator
const Stack = createNativeStackNavigator<RootStackParamList>();

// 自动登录引导：必须在导航容器内组件中执行（才能拿到 navigation）
// - 无 token：留在 Login（可点「离线使用」进入）
// - 有 token + verify 成功 → Main
// - 有 token + 401/明确无效 → 清凭证留在 Login
// - 有 token + 网络错误/服务不可达 → 保留凭证，离线放行进 Main
function AuthGate({ onDone }: { onDone: () => void }) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const token = await storage.getItem<string>(StorageKeys.USER_TOKEN);
        if (!token) {
          // 没有 token，停留在登录页
          return;
        }
        const response = await api.verifyToken();
        if (mounted && response.success) {
          navigation.replace('Main');
        } else {
          // 服务端明确返回无效，清除本地凭证，留在登录页
          await storage.removeItem(StorageKeys.USER_TOKEN);
          await storage.removeItem(StorageKeys.USER_DATA);
        }
      } catch (error: any) {
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          // 鉴权失败：清除凭证留在登录页（拦截器可能已清过，这里兜底）
          await storage.removeItem(StorageKeys.USER_TOKEN);
          await storage.removeItem(StorageKeys.USER_DATA);
        } else {
          // 网络错误 / 5xx / 超时：视为离线或服务暂不可用，保留 token 放行
          if (mounted) {
            navigation.replace('Main');
          }
        }
      } finally {
        if (mounted) {
          onDone();
        }
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

export function AppNavigator() {
  // bootstrapping 期间显示全屏 loading，避免登录页闪屏
  const [bootstrapping, setBootstrapping] = useState(true);

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Main" component={MainTabs} />
        <Stack.Screen
          name="ComicDetail"
          component={ComicDetailScreen}
          options={{
            headerShown: true,
            title: '漫画详情',
            headerBackTitle: '返回',
          }}
        />
        <Stack.Screen
          name="Reader"
          component={ReaderScreen}
          options={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        />
      </Stack.Navigator>

      <AuthGate onDone={() => setBootstrapping(false)} />

      {bootstrapping && (
        <View style={styles.splashOverlay}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.splashText}>正在自动登录...</Text>
        </View>
      )}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    elevation: 999,
  },
  splashText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },
});
