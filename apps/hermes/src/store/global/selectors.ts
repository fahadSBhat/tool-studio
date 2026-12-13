import type { GlobalStore } from './global';

export const globalSelector = (state: GlobalStore) => state;
export const userSelector = (state: GlobalStore) => state.user;
export const setUserSelector = (state: GlobalStore) => state.setUser;
