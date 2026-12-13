import { describe, expect, it } from 'vitest';
import { splitOption } from '../studio-chat.utility';

describe('splitOption', () => {
  it('splits a name from its description', () => {
    expect(splitOption('Modern — clean and calm, lots of space')).toEqual([
      'Modern',
      'clean and calm, lots of space',
    ]);
  });

  it('leaves a plain option alone', () => {
    expect(splitOption('EUR')).toEqual(['EUR', null]);
  });

  it('only splits on the first separator', () => {
    expect(splitOption('A — b — c')).toEqual(['A', 'b — c']);
  });
});
