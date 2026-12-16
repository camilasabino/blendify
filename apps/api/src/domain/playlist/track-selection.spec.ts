import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import {
  hasSamePositions,
  selectPositions,
  selectTracks,
} from './track-selection';

const tracks = [{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'c' }];

function reasonOf(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(BusinessRuleError);
    expect((error as BusinessRuleError).code).toBe('TRACK_SELECTION_INVALID');
    return (error as BusinessRuleError).details?.reason;
  }
  throw new Error('Expected the selection to be rejected.');
}

describe('selectTracks', () => {
  it('keeps the whole authorized result when no selection is sent', () => {
    expect(selectTracks(tracks, undefined)).toEqual({
      tracks,
      positions: [1, 2, 3, 4],
    });
  });

  it('returns the selected occurrences in their original relative order', () => {
    const selected = selectTracks(tracks, [
      { position: 2, trackId: 'b' },
      { position: 3, trackId: 'a' },
    ]);

    expect(selected.tracks).toEqual([tracks[1], tracks[2]]);
    expect(selected.tracks[1]).toBe(tracks[2]);
    expect(selected.positions).toEqual([2, 3]);
  });

  it('distinguishes repeated tracks by their occurrence position', () => {
    expect(
      selectTracks(tracks, [{ position: 3, trackId: 'a' }]).tracks[0],
    ).toBe(tracks[2]);
  });

  it('rejects an empty selection', () => {
    expect(reasonOf(() => selectTracks(tracks, []))).toBe('empty');
  });

  it('rejects duplicated or reordered occurrences', () => {
    expect(
      reasonOf(() =>
        selectTracks(tracks, [
          { position: 2, trackId: 'b' },
          { position: 2, trackId: 'b' },
        ]),
      ),
    ).toBe('out_of_order');
    expect(
      reasonOf(() =>
        selectTracks(tracks, [
          { position: 4, trackId: 'c' },
          { position: 1, trackId: 'a' },
        ]),
      ),
    ).toBe('out_of_order');
  });

  it('rejects occurrences that are not part of the authorized result', () => {
    for (const foreign of [
      { position: 2, trackId: 'a' },
      { position: 5, trackId: 'd' },
      { position: 1, trackId: 'other' },
    ]) {
      expect(reasonOf(() => selectTracks(tracks, [foreign]))).toBe(
        'not_in_result',
      );
    }
  });
});

describe('selectPositions', () => {
  const items = ['first', 'second', 'third'];

  it('selects kept positions of an identity-free result', () => {
    expect(selectPositions(items, [1, 3])).toEqual({
      tracks: ['first', 'third'],
      positions: [1, 3],
    });
    expect(selectPositions(items, undefined).tracks).toEqual(items);
  });

  it('rejects positions outside the authorized result', () => {
    for (const positions of [[4], [0], [1.5], [-1]]) {
      expect(reasonOf(() => selectPositions(items, positions))).toBe(
        'not_in_result',
      );
    }
    expect(reasonOf(() => selectPositions(items, [2, 1]))).toBe('out_of_order');
  });
});

describe('hasSamePositions', () => {
  it('compares ordered position lists', () => {
    expect(hasSamePositions([1, 3], [1, 3])).toBe(true);
    expect(hasSamePositions([1, 3], [1, 2, 3])).toBe(false);
    expect(hasSamePositions([1, 3], [3, 1])).toBe(false);
  });
});
