'use strict';

// Everything a request does not state here comes from the contract schema
// defaults, and the parsed result is written to the report.
const UI_DEFAULTS = {
  popularity: 'balanced',
  orderMode: 'random',
};

function sameName(left, right) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

async function findArtist(catalog, name) {
  const artists = await catalog.searchArtists(name, 5);
  const match = artists.find((artist) => sameName(artist.name, name));
  if (!match) {
    throw Object.assign(new Error('reference artist not found'), {
      code: 'REFERENCE_NOT_FOUND',
    });
  }
  return { id: match.id.getValue(), name: match.name };
}

async function findTrack(catalog, artistName, title) {
  const tracks = await catalog.searchTracks(
    `track:"${title}" artist:"${artistName}"`,
  );
  const match = tracks.find((track) => sameName(track.artistName, artistName));
  if (!match) {
    throw Object.assign(new Error('reference track not found'), {
      code: 'REFERENCE_NOT_FOUND',
    });
  }
  return {
    id: match.id.getValue(),
    name: match.name,
    artistId: match.artistId.getValue(),
    artistName: match.artistName,
    uri: match.uri,
    durationMs: match.durationMs,
  };
}

const SCENARIOS = [
  {
    id: 'discover-track',
    requestedTracks: 10,
    async request(catalog) {
      const track = await findTrack(catalog, 'Fleetwood Mac', 'Dreams');
      return {
        ...UI_DEFAULTS,
        kind: 'discover_track',
        trackId: track.id,
        track,
        targetTrackCount: 10,
      };
    },
  },
  {
    id: 'discover-artist',
    requestedTracks: 10,
    async request(catalog) {
      const artist = await findArtist(catalog, 'Radiohead');
      return {
        ...UI_DEFAULTS,
        kind: 'discover_artist',
        artistId: artist.id,
        artist,
        targetTrackCount: 10,
      };
    },
  },
  {
    id: 'artist-mix',
    requestedTracks: 30,
    async request(catalog) {
      const artists = [];
      for (const name of ['Led Zeppelin', 'Muddy Waters', 'Etta James']) {
        artists.push(await findArtist(catalog, name));
      }
      return {
        ...UI_DEFAULTS,
        kind: 'artist_mix',
        artistIds: artists.map((artist) => artist.id),
        artists,
        tracksPerSeed: 10,
      };
    },
  },
  {
    id: 'genre-mix',
    requestedTracks: 48,
    async request() {
      return {
        ...UI_DEFAULTS,
        kind: 'genre_mix',
        genreIds: ['jazz', 'soul', 'funk'],
        tracksPerSeed: 16,
      };
    },
  },
];

module.exports = { SCENARIOS };
