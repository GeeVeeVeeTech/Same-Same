import { cleanDisplayName, nameFromApple, toProfile } from '../profile';

describe('profile', () => {
  it('maps a database row', () => {
    expect(
      toProfile({ id: 'u1', display_name: 'Ada', created_at: '2026-12-23T00:00:00Z', onboarding_completed_at: null, hint_balance: 3 }),
    ).toEqual({ id: 'u1', displayName: 'Ada', createdAt: '2026-12-23T00:00:00Z', onboardingCompletedAt: null, hintBalance: 3 });
  });

  it('never shows a negative or fractional hint balance', () => {
    const row = { id: 'u1', display_name: 'Ada', created_at: '', onboarding_completed_at: null };
    expect(toProfile({ ...row, hint_balance: -2 }).hintBalance).toBe(0);
    expect(toProfile({ ...row, hint_balance: 2.9 }).hintBalance).toBe(2);
    expect(toProfile({ ...row, hint_balance: Number.NaN }).hintBalance).toBe(0);
  });

  it('cleans a display name to what the database accepts', () => {
    expect(cleanDisplayName('  Ada   Lovelace ')).toBe('Ada Lovelace');
    expect(cleanDisplayName('   ')).toBeNull();
    expect(cleanDisplayName('x'.repeat(60))).toHaveLength(40);
  });

  it('builds a name from the parts Apple gives', () => {
    expect(nameFromApple({ givenName: 'Ada', familyName: 'Lovelace' })).toBe('Ada Lovelace');
    expect(nameFromApple({ givenName: 'Ada', familyName: null })).toBe('Ada');
    expect(nameFromApple({ givenName: null, familyName: null })).toBeNull();
    expect(nameFromApple(null)).toBeNull();
  });
});
