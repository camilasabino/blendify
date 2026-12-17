import { trackTitlesMatch } from './track-title-match';

describe('trackTitlesMatch trailing translations', () => {
  it('ignores a trailing translation written only in another script', () => {
    expect(trackTitlesMatch('Sukiyaki (上を向いて歩こう)', 'Sukiyaki')).toBe(
      true,
    );
  });

  it.each(['Sukiyaki (Reprise 続編)', 'Sukiyaki (第2章)'])(
    'does not treat %s as the plain title',
    (title) => {
      expect(trackTitlesMatch(title, 'Sukiyaki')).toBe(false);
    },
  );
});
