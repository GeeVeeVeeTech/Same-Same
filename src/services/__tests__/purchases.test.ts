import { HINT_PACKS } from '@/game';

import { apiKeyFor, offersFrom } from '../purchases';

jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }));

const product = (identifier: string, priceString: string) => ({ identifier: `$rc_custom_${identifier}`, product: { identifier, priceString } }) as never;

describe('offersFrom', () => {
  it('lists packs smallest first with the store price, whatever order the store returns', () => {
    const offers = offersFrom(HINT_PACKS, [product(HINT_PACKS[2].productId, '$3.99'), product(HINT_PACKS[0].productId, '$0.99'), product(HINT_PACKS[1].productId, '$1.99')]);
    expect(offers.map((o) => [o.hints, o.price])).toEqual([
      [4, '$0.99'],
      [12, '$1.99'],
      [30, '$3.99'],
    ]);
  });

  it('leaves out packs the offering does not hold, and products that are not packs', () => {
    const offers = offersFrom(HINT_PACKS, [product(HINT_PACKS[1].productId, '1,99 €'), product('something_else', '$9.99')]);
    expect(offers.map((o) => o.productId)).toEqual([HINT_PACKS[1].productId]);
  });
});

describe('apiKeyFor', () => {
  const keys = { ios: ' appl_abc ', android: 'goog_xyz' };

  it('gives each platform its own store key', () => {
    expect(apiKeyFor('ios', keys)).toBe('appl_abc');
    expect(apiKeyFor('android', keys)).toBe('goog_xyz');
  });

  it('gives nothing on web, or when the key is missing or blank', () => {
    expect(apiKeyFor('web', keys)).toBeUndefined();
    expect(apiKeyFor('android', { ios: 'appl_abc' })).toBeUndefined();
    expect(apiKeyFor('android', { android: '  ' })).toBeUndefined();
  });
});
