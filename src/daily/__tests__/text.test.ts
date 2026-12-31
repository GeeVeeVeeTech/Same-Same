import { answerDetail, longDate, ordinal, pointsText, rankText } from '../text';

const answer = { categoryId: 'c', text: 'Mango', accepted: true, share: 0.25, rarity: 2, multiplier: 1, points: 2 };

describe('Daily Letter wording', () => {
  it('writes dates out', () => {
    expect(longDate('2026-12-23')).toBe('23 December 2026');
    expect(longDate('2027-01-01')).toBe('1 January 2027');
  });

  it('writes ranks', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th',
    ]);
    expect(rankText(3, 41)).toBe('3rd of 41');
  });

  it('writes points without a needless decimal', () => {
    expect(pointsText(3)).toBe('3');
    expect(pointsText(4.5)).toBe('4.5');
  });

  it('says how many others gave the same answer', () => {
    expect(answerDetail(answer, 4, 'M')).toBe('Only you');
    expect(answerDetail({ ...answer, share: 0.5 }, 4, 'M')).toBe('1 other player');
    expect(answerDetail({ ...answer, share: 1 }, 4, 'M')).toBe('3 other players');
    expect(answerDetail({ ...answer, multiplier: 1.5 }, 4, 'M')).toBe('Only you · ×1.5 streak');
  });

  it('says why an answer scored nothing', () => {
    expect(answerDetail({ ...answer, accepted: false, text: 'apple' }, 4, 'M')).toBe('Does not start with M');
    expect(answerDetail({ ...answer, accepted: false }, 4, 'M', 'repeated')).toBe('Already used');
    expect(answerDetail({ ...answer, accepted: false }, 4, 'M', 'not-a-word')).toBe('Not a word we know');
    expect(answerDetail({ ...answer, accepted: false, text: '' }, 4, 'M')).toBe('No answer');
  });
});
