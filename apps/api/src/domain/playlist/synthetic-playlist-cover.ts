import { PLAYLIST_COVER_SIDE_PX } from './playlist-cover';

export function syntheticJpeg(
  width = PLAYLIST_COVER_SIDE_PX,
  height = PLAYLIST_COVER_SIDE_PX,
): Buffer {
  const sof = Buffer.from([
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ]);
  const sos = Buffer.from([
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00,
  ]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02]),
    sof,
    sos,
    Buffer.from([0xff, 0xd9]),
  ]);
}

export function syntheticJpegBase64(
  width = PLAYLIST_COVER_SIDE_PX,
  height = PLAYLIST_COVER_SIDE_PX,
): string {
  return syntheticJpeg(width, height).toString('base64');
}
