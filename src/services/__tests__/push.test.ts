import { matchUrlFrom } from '../push';

describe('matchUrlFrom', () => {
  const ID = '00000000-0000-4000-8000-000000000001';
  it('reads the match screen a notification names', () => {
    expect(matchUrlFrom({ url: `/match?id=${ID}` })).toBe(`/match?id=${ID}`);
  });

  it('opens nothing else', () => {
    const others = [null, undefined, 'x', {}, { url: 5 }, { url: '/account' }, { url: `/match?id=${ID}&x=1` }, { url: `https://evil.example/match?id=${ID}` }, { url: '/match?id=1' }];
    expect(others.map(matchUrlFrom).filter(Boolean)).toEqual([]);
  });
});
