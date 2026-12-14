import { BusinessRuleError } from '@/domain/errors/business-rule.error';
import { PLAYLIST_COVER_MAX_BYTES, playlistCoverBytes } from './playlist-cover';
import { syntheticJpeg, syntheticJpegBase64 } from './synthetic-playlist-cover';

describe('playlistCoverBytes', () => {
  it('accepts one 640×640 JPEG and returns those bytes', () => {
    const jpeg = syntheticJpeg();
    expect(playlistCoverBytes(jpeg.toString('base64'))).toEqual(jpeg);
  });

  it.each([
    ['not base64', 'not jpeg'],
    ['a data url', `data:image/jpeg;base64,${syntheticJpegBase64()}`],
    ['empty', ''],
    ['the wrong size', syntheticJpeg(320, 320).toString('base64')],
    ['a truncated marker', syntheticJpeg().subarray(0, 8).toString('base64')],
  ])('rejects %s', (_label, value) => {
    expect(() => playlistCoverBytes(value)).toThrow(BusinessRuleError);
  });

  it('rejects a JPEG larger than 256 KB before it is stored', () => {
    const padded = Buffer.concat([
      syntheticJpeg().subarray(0, syntheticJpeg().length - 2),
      Buffer.alloc(PLAYLIST_COVER_MAX_BYTES),
      Buffer.from([0xff, 0xd9]),
    ]);
    expect(padded.length).toBeGreaterThan(PLAYLIST_COVER_MAX_BYTES);
    expect(() => playlistCoverBytes(padded.toString('base64'))).toThrow(
      BusinessRuleError,
    );
  });
});
