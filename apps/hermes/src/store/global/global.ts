import { create } from 'zustand';

import type { User } from '@/schemas/user';

export type GlobalStoreState = {
  user?: User;
};

export type GlobalStoreActions = {
  setUser: (user?: User) => void;
};

export type GlobalStore = GlobalStoreState & GlobalStoreActions;

export function createGlobalStore(initialState: GlobalStoreState) {
  return create<GlobalStore>((set) => ({
    ...initialState,
    setUser: (user) => set({ user }),
  }));
}

export type GlobalStoreApiType = ReturnType<typeof createGlobalStore>;
