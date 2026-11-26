import { useEffect, useState } from 'react';

/** 返回 value 的防抖副本：值停止变化 delay 毫秒后才更新（默认 300ms），用于减少输入触发的请求 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
