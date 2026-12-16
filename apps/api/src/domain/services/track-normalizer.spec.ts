import { Track } from '@/domain/track/track.entity';
import { ArtistId } from '@/domain/value-objects/artist-id.vo';
import { TrackId } from '@/domain/value-objects/track-id.vo';
import { TrackDeduplicationService } from './track-deduplication.service';
import { TrackNormalizer } from './track-normalizer';

describe('TrackNormalizer', () => {
  const normalizer = new TrackNormalizer();

  it('strips remaster / live / acoustic suffixes and punctuation', () => {
    expect(normalizer.normalize('Blinding Lights - Remastered')).toBe(
      'blinding lights',
    );
    expect(normalizer.normalize('Song (Live)')).toBe('song');
    expect(normalizer.normalize('Song [Acoustic]')).toBe('song');
  });

  it('strips feat credits in brackets', () => {
    expect(normalizer.normalize('Get Lucky (feat. Pharrell)')).toBe(
      'get lucky',
    );
  });

  it('keeps unicode letters (combining marks become spaces after NFKD)', () => {
    expect(normalizer.normalize('Café')).toBe('cafe');
    expect(normalizer.normalize('Björk').replaceAll(' ', '')).toBe('bjork');
  });

  it('treats a standalone acute accent as a separator', () => {
    expect(normalizer.normalize('Rock´n´roll')).toBe('rock n roll');
  });

  it('collapses leftover symbols into spaces', () => {
    expect(normalizer.normalize('A***B!!!C')).toBe('a b c');
  });

  it('skips a keyword match that is embedded inside another word and strips the real one', () => {
    expect(normalizer.normalize('XLive Song Live')).toBe('xlive song');
  });

  it('does not strip a keyword that runs straight into the next word (bad boundary)', () => {
    expect(normalizer.normalize('Livewire')).toBe('livewire');
  });

  it('strips a trailing dash suffix that is not a recognized keyword', () => {
    expect(normalizer.normalize('Song - Radio Mix')).toBe('song');
  });
});

describe('TrackNormalizer across scripts', () => {
  const survivors = (...titles: string[]) =>
    new TrackDeduplicationService()
      .deduplicate(
        titles.map((name, index) =>
          Track.create({
            id: TrackId.create(`t${index}`),
            name,
            artistId: ArtistId.create('same-artist'),
            artistName: 'Same Artist',
            durationMs: 200_000,
            popularity: 50,
            uri: `spotify:track:t${index}`,
          }),
        ),
      )
      .map((track) => track.name);

  it.each([
    ['Japanese', ['夜に駆ける', '群青', '怪物', 'アイドル']],
    ['Korean', ['밤편지', '좋은 날', '팔레트']],
    ['Arabic', ['نسم علينا الهوى', 'زهرة المدائن']],
    ['Cyrillic', ['Группа крови', 'Перемен', 'Кукушка']],
    ['Cyrillic short i', ['Мой', 'Мои']],
    ['Japanese dakuten', ['かき', 'がき']],
    ['mixed with a shared digit', ['夜に駆ける 2', '群青 2']],
    ['symbols only', ['!!!', '???']],
  ])('does not merge different %s titles by one artist', (_label, titles) => {
    expect(survivors(...titles)).toEqual(titles);
  });

  it.each([
    ['Latin', ['Creep', 'Creep - Remastered']],
    ['Cyrillic', ['Группа крови', 'Группа крови - Remastered 2012']],
    ['Japanese', ['群青', '群青 (feat. Someone)']],
    ['Korean', ['밤편지', '밤편지'.normalize('NFD')]],
    ['symbols only', ['!!!', '！！！']],
  ])('still merges versions of the same %s title', (_label, titles) => {
    expect(survivors(...titles)).toHaveLength(1);
  });
});
