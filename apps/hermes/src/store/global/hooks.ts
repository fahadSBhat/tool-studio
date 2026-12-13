'use client';

import { useContext } from 'react';
import { useStore } from 'zustand';

import { GlobalStoreContext } from './provider';
import { userSelector } from './selectors';

import type { GlobalStore } from './global';

type Selector<T> = (store: GlobalStore) => T;

export function useGlobalStore<T>(selector: Selector<T>) {
  const globalStore = useContext(GlobalStoreContext);
  if (!globalStore) {
    throw new Error('useGlobalStore must be used within a GlobalStoreProvider');
  }
  return useStore(globalStore, selector);
}

export function useUser() {
  return useGlobalStore(userSelector);
}
