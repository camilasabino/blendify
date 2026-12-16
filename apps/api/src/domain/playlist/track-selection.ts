import { BusinessRuleError } from '@/domain/errors/business-rule.error';

export interface TrackOccurrenceRef {
  position: number;
  trackId: string;
}

export interface SelectedTracks<T> {
  tracks: T[];
  positions: number[];
}

export function selectPositions<T>(
  items: readonly T[],
  positions: readonly number[] | undefined,
): SelectedTracks<T> {
  if (positions === undefined) {
    return {
      tracks: [...items],
      positions: items.map((_, index) => index + 1),
    };
  }
  if (positions.length === 0) {
    throw BusinessRuleError.invalidTrackSelection('empty');
  }

  const selected: T[] = [];
  let previous = 0;
  for (const position of positions) {
    if (
      !Number.isInteger(position) ||
      position < 1 ||
      position > items.length
    ) {
      throw BusinessRuleError.invalidTrackSelection('not_in_result');
    }
    if (position <= previous) {
      throw BusinessRuleError.invalidTrackSelection('out_of_order');
    }
    selected.push(items[position - 1]);
    previous = position;
  }
  return { tracks: selected, positions: [...positions] };
}

export function selectTracks<T extends { id: string }>(
  tracks: readonly T[],
  selection: readonly TrackOccurrenceRef[] | undefined,
): SelectedTracks<T> {
  if (
    selection?.some(
      ({ position, trackId }) => tracks[position - 1]?.id !== trackId,
    )
  ) {
    throw BusinessRuleError.invalidTrackSelection('not_in_result');
  }
  return selectPositions(
    tracks,
    selection?.map(({ position }) => position),
  );
}

export function partialPositions(
  positions: readonly number[],
  total: number,
): number[] | undefined {
  return positions.length < total ? [...positions] : undefined;
}

export function hasSamePositions(
  left: readonly number[],
  right: readonly number[],
): boolean {
  return (
    left.length === right.length &&
    left.every((position, index) => position === right[index])
  );
}
