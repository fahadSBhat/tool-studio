'use client';

import { createContext, useEffect, useState, type ReactNode } from 'react';

import { useUserQuery } from '@/queries/user';

import { createGlobalStore, type GlobalStoreApiType, type GlobalStoreState } from './global';

export const GlobalStoreContext = createContext<GlobalStoreApiType | undefined>(undefined);

type GlobalStoreProviderProps = {
  children: ReactNode;
  initialState: GlobalStoreState;
};

export function GlobalStoreProvider({ children, initialState }: GlobalStoreProviderProps) {
  const [store] = useState(() => createGlobalStore(initialState));

  const { data: user } = useUserQuery({ initialData: initialState.user });

  useEffect(() => {
    store.getState().setUser(user);
  }, [store, user]);

  return <GlobalStoreContext.Provider value={store}>{children}</GlobalStoreContext.Provider>;
}
