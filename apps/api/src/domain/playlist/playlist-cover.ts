import { BusinessRuleError } from '@/domain/errors/business-rule.error';

export const PLAYLIST_COVER_SIDE_PX = 640;
export const PLAYLIST_COVER_MAX_BYTES = 256 * 1024;

const SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

// Marker structure only. A well-formed 640×640 JPEG is not evidence that
// Blendify's canvas drew it.
export function playlistCoverBytes(base64: string): Buffer {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) {
    throw invalidCover();
  }

  const bytes = Buffer.from(base64, 'base64');
  if (
    bytes.length < 1 ||
    bytes.length > PLAYLIST_COVER_MAX_BYTES ||
    bytes.toString('base64') !== base64
  ) {
    throw invalidCover();
  }

  assertJpegStructure(bytes);
  return bytes;
}

function invalidCover(): BusinessRuleError {
  return new BusinessRuleError(
    'Playlist cover must be a 640×640 JPEG of at most 256 KB.',
    'INVALID_PLAYLIST_COVER',
  );
}

function assertJpegStructure(bytes: Buffer): void {
  if (
    bytes.length < 4 ||
    bytes[0] !== 0xff ||
    bytes[1] !== 0xd8 ||
    bytes[2] !== 0xff
  ) {
    throw invalidCover();
  }

  let offset = 2;
  let sofCount = 0;
  let sawEnd = false;
  let steps = 0;

  while (offset < bytes.length) {
    if (steps >= bytes.length) {
      throw invalidCover();
    }
    steps += 1;

    if (bytes[offset] !== 0xff) {
      throw invalidCover();
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) {
      throw invalidCover();
    }

    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd9) {
      sawEnd = true;
      break;
    }
    if (marker === 0xda) {
      offset = scanUntilEnd(bytes, offset);
      sawEnd = true;
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }

    if (offset + 2 > bytes.length) {
      throw invalidCover();
    }
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      throw invalidCover();
    }
    if (SOF_MARKERS.has(marker)) {
      sofCount += 1;
      if (segmentLength < 7) {
        throw invalidCover();
      }
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      if (
        width !== PLAYLIST_COVER_SIDE_PX ||
        height !== PLAYLIST_COVER_SIDE_PX
      ) {
        throw invalidCover();
      }
    }
    offset += segmentLength;
  }

  if (!sawEnd || sofCount !== 1 || offset !== bytes.length) {
    throw invalidCover();
  }
}

function scanUntilEnd(bytes: Buffer, start: number): number {
  let cursor = start;
  while (cursor < bytes.length) {
    if (bytes[cursor] !== 0xff) {
      cursor += 1;
      continue;
    }
    let markerAt = cursor;
    while (markerAt < bytes.length && bytes[markerAt] === 0xff) {
      markerAt += 1;
    }
    if (markerAt >= bytes.length) {
      throw invalidCover();
    }
    const marker = bytes[markerAt];
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
      cursor = markerAt + 1;
      continue;
    }
    if (marker === 0xd9) {
      const end = markerAt + 1;
      if (end !== bytes.length) {
        throw invalidCover();
      }
      return end;
    }
    throw invalidCover();
  }
  throw invalidCover();
}
