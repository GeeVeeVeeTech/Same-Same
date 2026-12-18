import { clipKey, hashKey, withClipCache, type ClipStore } from '../signClipCache';
import { createMockSignAvatar, createSignSpeakAvatarClient, type SignAvatarService } from '../signSpeakAvatar';

describe('Sign-Speak avatar client', () => {
  it('creates a generation, polls it, and returns the output video', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const replies = [
      { id: 'gen_1', status: 'queued' },
      { id: 'gen_1', status: 'completed', output: { file_id: 'file_1', url: 'https://cdn.example/out.mp4', expires_at: 1, mime_type: 'video/mp4' } },
    ];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => replies.shift() } as Response;
    }) as unknown as typeof fetch;

    const client = createSignSpeakAvatarClient({ apiKey: 'k', fetchImpl, sleep: async () => {} });
    const source = await client.signText('Animals');

    expect(source).toEqual({ uri: 'https://cdn.example/out.mp4', mimeType: 'video/mp4' });
    expect(calls[0].url).toBe('https://api.sign-speak.com/v1/sign/generations');
    expect(JSON.parse(calls[0].init.body as string)).toEqual({ model: 'slg.3.md', input: { text: 'Animals' }, avatar: 'default-female' });
    expect(calls[1].url).toBe('https://api.sign-speak.com/v1/sign/generations/gen_1');
  });

  it('rejects when a completed job has no output', async () => {
    const fetchImpl = (async () => ({ ok: true, status: 200, json: async () => ({ id: 'gen_1', status: 'completed', output: null }) })) as unknown as typeof fetch;
    await expect(createSignSpeakAvatarClient({ apiKey: 'k', fetchImpl }).signText('x')).rejects.toMatchObject({ code: 'bad-response' });
  });
});

describe('mock avatar', () => {
  it('returns a placeholder clip', async () => {
    const mock = createMockSignAvatar({ placeholderUri: async () => 'file:///placeholder.mp4', delayMs: 0 });
    expect(await mock.signText('anything')).toEqual({ uri: 'file:///placeholder.mp4', mimeType: 'video/mp4', placeholder: true });
  });
});

describe('clip cache', () => {
  const counting = (uri = 'https://cdn.example/a.mp4') => {
    const signText = jest.fn(async () => ({ uri }));
    return { service: { kind: 'live', signText } as SignAvatarService, signText };
  };

  it('normalizes keys and makes file-safe hashes', () => {
    expect(clipKey('  Things in a   Kitchen ')).toBe('things in a kitchen');
    expect(hashKey('animals')).toMatch(/^[0-9a-f]+$/);
    expect(hashKey('animals')).not.toBe(hashKey('animalz'));
  });

  it('generates each text once, including concurrent requests', async () => {
    const { service, signText } = counting();
    const cached = withClipCache(service);
    const [a, b] = await Promise.all([cached.signText('Animals'), cached.signText(' animals ')]);
    await cached.signText('Animals');
    expect(signText).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it('saves remote clips to the store and reuses them across instances', async () => {
    const files = new Map<string, string>();
    const store: ClipStore = {
      get: async (key) => files.get(key) ?? null,
      save: async (key) => {
        files.set(key, `file:///cache/${key}.mp4`);
        return files.get(key)!;
      },
    };
    const first = counting();
    expect((await withClipCache(first.service, store).signText('Foods')).uri).toBe('file:///cache/foods.mp4');

    const second = counting();
    expect((await withClipCache(second.service, store).signText('Foods')).uri).toBe('file:///cache/foods.mp4');
    expect(second.signText).not.toHaveBeenCalled();
  });

  it('does not cache failures, and falls back to the URL when saving fails', async () => {
    let fail = true;
    const service: SignAvatarService = {
      kind: 'live',
      signText: async () => {
        if (fail) throw new Error('nope');
        return { uri: 'https://cdn.example/b.mp4' };
      },
    };
    const store: ClipStore = { get: async () => null, save: async () => { throw new Error('disk full'); } };
    const cached = withClipCache(service, store);
    await expect(cached.signText('Cities')).rejects.toThrow('nope');
    fail = false;
    expect((await cached.signText('Cities')).uri).toBe('https://cdn.example/b.mp4');
  });
});
