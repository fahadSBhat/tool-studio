import { CacheModule } from '@nestjs/cache-manager';
import { Injectable } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { CacheEvict, Cacheable } from '../cache.decorators';

const load = vi.fn(async () => ({ value: 1 }));

@Injectable()
class SampleService {
  @Cacheable('sample', 1000)
  read() {
    return load();
  }

  @CacheEvict('sample')
  async write() {
    return true;
  }
}

describe('cache decorators inside a Nest module', () => {
  it('receives the cache manager through property injection', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [CacheModule.register({ isGlobal: true })],
      providers: [SampleService],
    }).compile();
    const service = moduleRef.get(SampleService);

    await service.read();
    await service.read();
    await service.write();
    await service.read();

    expect(load).toHaveBeenCalledTimes(2);
  });
});
