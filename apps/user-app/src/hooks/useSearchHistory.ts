import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'brisketbox_search_history';
const MAX_HISTORY = 10;

export function useSearchHistory() {
  const [history, setHistory] = useState<string[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        setHistory(JSON.parse(stored));
      }
    } catch (err) {
      console.log('Failed to load search history:', err);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    // Async initialization is a valid use case for setState in effect
    // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
    loadHistory();
  }, [loadHistory]);

  const addToHistory = useCallback(async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    
    const newHistory = [
      trimmed,
      ...history.filter((h) => h.toLowerCase() !== trimmed.toLowerCase()),
    ].slice(0, MAX_HISTORY);
    
    setHistory(newHistory);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
    } catch (err) {
      console.log('Failed to save search history:', err);
    }
  }, [history]);

  const removeFromHistory = useCallback(async (query: string) => {
    const newHistory = history.filter((h) => h !== query);
    setHistory(newHistory);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
    } catch (err) {
      console.log('Failed to save search history:', err);
    }
  }, [history]);

  const clearHistory = useCallback(async () => {
    setHistory([]);
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (err) {
      console.log('Failed to clear search history:', err);
    }
  }, []);

  return {
    history,
    isLoaded,
    addToHistory,
    removeFromHistory,
    clearHistory,
  };
}