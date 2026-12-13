import { describe, expect, it } from 'vitest';

import type { User } from '@/schemas/user';

import { createGlobalStore } from '../global';
import { userSelector } from '../selectors';

const user: User = {
  id: 'user-1',
  email: 'admin@example.com',
  role: 'ADMIN',
  kind: 'MEMBER',
  status: 'ACTIVE',
  locale: 'en',
  timezone: 'UTC',
  groups: ['staff'],
  hasPassword: true,
};

describe('global store', () => {
  it('starts with the server-loaded user', () => {
    const store = createGlobalStore({ user });
    expect(userSelector(store.getState())).toEqual(user);
  });

  it('starts empty when there is no user', () => {
    expect(userSelector(createGlobalStore({}).getState())).toBeUndefined();
  });

  it('replaces the user when setUser is called, so refreshed groups reach subscribers', () => {
    const store = createGlobalStore({ user });
    const seen: Array<string[] | undefined> = [];
    store.subscribe((state) => seen.push(state.user?.groups));

    store.getState().setUser({ ...user, groups: ['staff', 'super_admin'] });

    expect(userSelector(store.getState())?.groups).toEqual(['staff', 'super_admin']);
    expect(seen).toEqual([['staff', 'super_admin']]);
  });

  it('can clear the user', () => {
    const store = createGlobalStore({ user });
    store.getState().setUser(undefined);
    expect(userSelector(store.getState())).toBeUndefined();
  });

  it('keeps stores independent, so one request never sees another request’s user', () => {
    const first = createGlobalStore({ user });
    const second = createGlobalStore({});
    first.getState().setUser({ ...user, id: 'user-2' });
    expect(userSelector(second.getState())).toBeUndefined();
  });
});
