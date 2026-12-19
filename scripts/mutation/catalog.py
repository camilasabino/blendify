"""Mutant catalog: each entry reintroduces one defect that the tests must detect.

Every `old` text must occur exactly once in its file. See README.md.
"""

UC = "application/use-cases/"
SV = "application/services/"
SP = "infrastructure/spotify/"
LF = "infrastructure/lastfm/lastfm.client.ts"
DISCOVER_UC = UC + "generate-discover-playlist.use-case.ts"
MIX_UC = UC + "generate-artist-mix.use-case.ts"
GENRE_SV = SV + "genre-track-catalog.service.ts"
CACHE = "infrastructure/cache/redis-cache.service.ts"
PREVIEW_REPO = "infrastructure/preview/redis-spotify-preview.repository.ts"
SESSION_REPO = "infrastructure/ai/redis-ai-session.repository.ts"
PLAYLIST_REPO = "infrastructure/persistence/prisma-playlist.repository.ts"
RUNNER = SV + "spotify-publication.runner.ts"
TOKENS = "infrastructure/auth/spotify-token.service.ts"
AUTH = "infrastructure/auth/auth.service.ts"
LIMITER = "presentation/request-limits/request-limiter.ts"

IDENTITY = ["catalog-identity-policy", "catalog-artist-identity", "generation-invariants", "artists-resolve-origin"]
DISCOVER = ["generate-discover", "generation-invariants", "catalog-identity-policy"]
MIX = ["generate-artist-mix", "artist-mix", "coverage-first", "generation-invariants",
       "catalog-artist-identity", "unicode-music-matching", "release-range", "selection-filters-fulfillment"]
GENRE = ["genre-track-catalog", "generation-invariants", "catalog-artist-identity",
         "generation-target-fulfillment", "selection-filters-fulfillment"]
SPOTIFY = ["infrastructure/spotify/"]
LASTFM = ["infrastructure/lastfm/"]
PUBLISH = ["spotify-preview", "previews.http", "publish-ai-playlist", "spotify-publication.runner",
           "publish-playlist", "spotify-destination", "ai-sessions.http"]
AI = ["generate-ai-playlist", "ai-intent-resolver", "ai-sessions.http", "ai-track-selection", "ai-execution-plan"]
AUTHN = ["infrastructure/auth/", "spotify-auth-callback", "origin-csrf", "terms-acceptance",
         "account-deletion", "spotify-access"]
LIBRARY = ["remove-publication", "get-playlist-detail", "thin-use-cases", "check-publication",
           "prisma-playlist", "playlists.contract"]
LIMITS = ["request-limit", "publication-quota", "client-identity", "guest-mode.http"]

MUTANTS = []


def m(id, area, invariant, file, old, new, tests, **extra):
    MUTANTS.append(dict(id=id, area=area, invariant=invariant, file=file, old=old, new=new, tests=tests, **extra))


# ---------------------------------------------------------------- identity
m("I01", "identity", "A selected Discover seed track id is not replaced by whatever id the lookup returns", DISCOVER_UC,
  "    if (selected?.id.getValue() === trackId) {", "    if (selected) {", DISCOVER)
m("I02", "identity", "A seed track snapshot is trusted only when its uri names the selected id", DISCOVER_UC,
  "    if (snapshot.uri === `spotify:track:${trackId}`) {", "    if (snapshot.uri) {", DISCOVER)
m("I03", "identity", "A selected seed track is never replaced by another search hit", DISCOVER_UC,
  "    const byId = hits.find((t) => t.id.getValue() === trackId);",
  "    const byId = hits.find((t) => t.id.getValue() === trackId) ?? hits[0];", DISCOVER)
m("I04", "identity", "Only a 404 means the seed track is gone; other provider failures propagate", DISCOVER_UC,
  "        error instanceof SpotifyProviderError &&\n        error.failure.status === HTTP_NOT_FOUND",
  "        error instanceof SpotifyProviderError", DISCOVER + ["spotify-quota-fail-fast", "malformed-spotify"])
m("I05", "identity", "Two selected homonyms with distinct ids both stay in an Artist Mix", MIX_UC,
  "      const spotifyId = resolved.id.getValue();\n      if (seen.has(spotifyId)) {",
  "      const spotifyId = resolved.name.toLowerCase();\n      if (seen.has(spotifyId)) {", MIX + ["catalog-identity-policy"])
m("I06", "identity", "Artist Mix tracks belong to the selected artist id, not to a same-name act", MIX_UC,
  "      return track.artistId.equals(artist.id);",
  "      return track.artistName.trim().toLowerCase() === artist.name.trim().toLowerCase();", MIX + ["catalog-identity-policy"])
m("I07", "identity", "Artist Mix chart resolution is scoped to the selected artist id", MIX_UC,
  "          artistId: source.artist.id.getValue(),\n          maxAttempts: source.exhaustChart",
  "          maxAttempts: source.exhaustChart", MIX + ["display-metadata-generation"])
m("I08", "identity", "Coverage-first chart resolution is scoped to the selected artist id", MIX_UC,
  "          concurrency: 1,\n          artistId: source.artist.id.getValue(),\n          maxAttempts: 1,",
  "          concurrency: 1,\n          maxAttempts: 1,", MIX + DISCOVER)
m("I09", "identity", "Discover Track seed-artist extras are scoped to the seed artist id", DISCOVER_UC,
  "          identity,\n          artistId: seedArtistId,", "          identity,", DISCOVER + ["catalog-artist-identity"])
m("I10", "identity", "Genre regional chart tracks are resolved within the credited artist id", GENRE_SV,
  "        const track = await resolveCatalogRef(provider, entry, artistId);",
  "        const track = await resolveCatalogRef(provider, entry);", GENRE)
m("I11", "identity", "A rate-limited or failed identity search is not memoized as a miss", SV + "catalog-artist-identity.ts",
  "    search.catch(() => this.searches.delete(key));", "    search.catch(() => undefined);",
  ["catalog-artist-identity", "genre-track-catalog", "spotify-quota-fail-fast", "malformed-spotify"])
m("I12", "identity", "A persisted track seed keeps the selected artist id", "infrastructure/persistence/durable-recipe.ts",
  "  return { id, name, artistId, artistName };", "  return { id, name, artistId: artistName, artistName };",
  ["prisma-playlist", "publish-", "spotify-preview"])
m("I13", "identity", "Create with AI resolves a typed artist only to a name match", SV + "ai-intent-resolver.service.ts",
  "        pickNamedArtist,\n      );", "        (_query, candidates) => candidates[0],\n      );", AI + ["catalog-identity-policy"])
m("I14", "identity", "Create with AI keeps two typed artists that resolve to distinct ids", SV + "ai-intent-resolver.service.ts",
  "      if (!artists.some((artist) => artist.id === match.id.getValue())) {",
  "      if (!artists.some((artist) => artist.name === match.name)) {", AI)
m("I15", "identity", "Create with AI track seed with a named artist is resolved for that artist", SV + "ai-intent-resolver.service.ts",
  "  if (reference.artist) {\n    return catalog.resolveTrack(reference.artist, reference.title);\n  }",
  "  if (reference.artist && !reference.title) {\n    return catalog.resolveTrack(reference.artist, reference.title);\n  }",
  AI + ["catalog-identity-policy"])
m("I16", "identity", "Name resolution keeps distinct ids that share a display name", UC + "search-artists.use-case.ts",
  "      if (!seen.has(best.id.getValue())) {\n        seen.add(best.id.getValue());",
  "      if (!seen.has(best.name)) {\n        seen.add(best.name);", ["search-artists", "artists-resolve-origin", "catalog-identity-policy"])
m("I17", "identity", "Resolve cache is partitioned by market", SP + "spotify-catalog.client.ts",
  "    return `spotify:${namespace}:${this.market}:${encodeURIComponent(",
  "    return `spotify:${namespace}:${encodeURIComponent(", SPOTIFY + ["catalog-artist-identity"])
m("I18", "identity", "Track-by-id cache is partitioned by market", SP + "spotify-catalog.client.ts",
  "    return `spotify:track:${this.market}:${id}`;", "    return `spotify:track:${id}`;", SPOTIFY)
m("I19", "identity", "An unreadable homonym recording still counts as ambiguity evidence", SP + "pick-resolved-track.ts",
  "      [...candidates, ...(options.unreadableRecordings ?? [])],", "      [...candidates],",
  SPOTIFY + ["malformed-spotify"])
m("I20", "identity", "The exact title wins over a qualified version of it", SP + "pick-resolved-track.ts",
  "    exact ?? pool.find(", "    (pool.length < 2 ? exact : undefined) ?? pool.find(",
  SPOTIFY + ["catalog-identity-policy"])
m("I21", "identity", "The homonym guard also sees longer titles of the same song", "domain/track/track-title-match.ts",
  "  return shorter === longer || longer.startsWith(`${shorter} `);", "  return shorter === longer;",
  SPOTIFY + IDENTITY)
m("I22", "identity", "A Latin subtitle is not treated as a translation", "domain/track/track-title-match.ts",
  "    NON_LATIN_LETTER.test(text) &&\n    !LATIN_LETTER_OR_NUMBER.test(text) &&",
  "    NON_LATIN_LETTER.test(text) &&", SPOTIFY + ["catalog-identity-policy", "track-title-match"])
m("I26", "identity", "A non-Latin label naming another recording is not a translation", "domain/track/track-title-match.ts",
  "    !namesAnotherRecording(text) &&\n", "", SPOTIFY + ["catalog-identity-policy", "track-title-match"])
m("I27", "identity", "A karaoke or instrumental take only answers a request for one", "domain/track/track-title-match.ts",
  "    foundTake.backing === wantedTake.backing &&\n", "", SPOTIFY + ["catalog-identity-policy", "track-title-match"])
m("I28", "identity", "A label mentioning a backing track is never ignored", "domain/track/track-title-match.ts",
  "  if (trailing && mentionsBackingTrack(trailing.text)) {", "  if (false) {",
  SPOTIFY + ["catalog-identity-policy", "track-title-match"])
m("I29", "identity", "Live, acoustic and remix labels in other scripts match like Latin ones", "domain/track/track-title-match.ts",
  " ||\n    isLiveAcousticOrRemixLabel(text)", "", SPOTIFY + ["catalog-identity-policy", "track-title-match"])
m("I30", "identity", "A backing track word followed by another word in a venue or remixer name is ignored", "domain/track/backing-track-label.ts",
  "    return !mayHoldAName || !after || DESCRIBES_THE_TAKE.test(after);", "    return true;",
  SPOTIFY + ["catalog-identity-policy", "track-title-match"])
m("I23", "identity", "A user-written slash alias still resolves", "domain/artist/artist-name-match.ts",
  "    candidates.find((candidate) => artistNamesMatch(candidate.name, query)) ??\n    candidates.find((candidate) => isArtistAlias(query, candidate.name))",
  "    candidates.find((candidate) => artistNamesMatch(candidate.name, query))", IDENTITY + ["artist-name-match"])
m("I24", "identity", "Two different alias matches identify no suggested artist", "domain/artist/artist-name-match.ts",
  "  return onlyArtist(\n    candidates.filter((candidate) => isArtistAlias(query, candidate.name)),\n  );",
  "  return candidates.find((candidate) => isArtistAlias(query, candidate.name));", IDENTITY + ["artist-name-match"])
m("I25", "identity", "Various Artists is never a credited identity", SV + "catalog-artist-identity.ts",
  "    return artists.filter((artist) => !isJunkArtist(artist));", "    return artists;", IDENTITY + GENRE)

# ---------------------------------------------------------------- matching / constraints / dedupe
m("C01", "constraints", "Deduplication never merges the same title by different artists",
  "domain/services/specifications/duplicate-track.specification.ts",
  "    return `${track.artistId.getValue()}::${this.normalizer.normalize(track.name)}`;",
  "    return `${this.normalizer.normalize(track.name)}`;",
  ["duplicate-track", "track-deduplication", "accepted-track-pool", "playlist-generation", "generation-invariants"])
m("C02", "constraints", "A song is not repeated across two genres of one mix", GENRE_SV,
  "        claimedKeys,\n", "", GENRE + ["genre-playlist-generation"])
m("C03", "constraints", "Genre mixes drop junk tracks", GENRE_SV,
  "          !this.isJunkTrack(track) && (acceptTrack?.(track) ?? true),", "          (acceptTrack?.(track) ?? true),", GENRE)
m("C04", "constraints", "A genre mix caps tracks per artist while collecting", GENRE_SV,
  "        maxPerArtist: GENRE_MIX_MAX_TRACKS_PER_ARTIST,\n        claimedKeys,", "        claimedKeys,",
  GENRE + ["genre-playlist-generation"])
m("C05", "constraints", "A genre playlist never exceeds 50 tracks", "domain/genre/genre-playlist-generation.service.ts",
  "      tracks: ordered.slice(0, Math.min(MAX_TRACKS, ordered.length)),", "      tracks: ordered,",
  ["genre-playlist-generation", "generate-playlist", "generation-invariants"])
m("C06", "constraints", "A request at exactly the per-seed budget is accepted", MIX_UC,
  "    if (input.tracksPerSeed > maxPerArtist) {", "    if (input.tracksPerSeed >= maxPerArtist) {", MIX)
m("C07", "constraints", "A request over the per-seed budget is rejected", MIX_UC,
  "    if (input.tracksPerSeed > maxPerArtist) {", "    if (input.tracksPerSeed > maxPerArtist * 100) {",
  MIX + ["generate-artist-mix.dto", "guest-mode", "previews.http"])
m("C08", "constraints", "Discover Track never returns the seed song", DISCOVER_UC,
  "        excludedTracks: [seedTrack],\n        limit: target,", "        excludedTracks: [],\n        limit: target,", DISCOVER)
m("C09", "constraints", "Discover Artist never counts the seed artist as a similar artist", DISCOVER_UC,
  "    const seen = new Set<string>([seedId]);", "    const seen = new Set<string>();", DISCOVER)
m("C10", "constraints", "Exclude-live is applied to generated tracks", "domain/selection-filters/track-selection-filters.ts",
  "    (!filters.excludeLive || !isLiveVersion(track))", "    true",
  ["track-selection-filters", "selection-filters-fulfillment", "release-range", "generation-invariants"])
m("C11", "constraints", "Release range includes its first year", "domain/track/track-release.ts",
  "    (range.fromYear === undefined || year >= range.fromYear) &&", "    (range.fromYear === undefined || year > range.fromYear) &&",
  ["track-release", "release-range", "selection-filters"])
m("C12", "constraints", "A track with unknown release date does not satisfy a range", "domain/track/track-release.ts",
  "  return year !== null && isWithinReleaseRange(year, range);", "  return year === null || isWithinReleaseRange(year, range);",
  ["track-release", "release-range", "selection-filters"])
m("C13", "constraints", "A female-vocals filter that cannot be checked is reported, not ignored", SV + "artist-filter-qualifier.ts",
  "    if (this.inspected > 0 && this.failed === this.inspected) {", "    if (this.inspected > 0 && this.failed > this.inspected) {",
  ["artist-filter-qualifier", "selection-filters-fulfillment", "genre-track-catalog", "generate-discover"])
m("C14", "constraints", "An artist without tag evidence does not pass an artist filter", SV + "artist-filter-qualifier.ts",
  "    return (await this.evidenceFor(artist)) === 'match';", "    return (await this.evidenceFor(artist)) !== 'no_match';",
  ["artist-filter-qualifier", "selection-filters-fulfillment", "genre-track-catalog", "generate-discover"])
m("C15", "constraints", "Removed songs are matched by position and id before saving", "domain/playlist/track-selection.ts",
  "      ({ position, trackId }) => tracks[position - 1]?.id !== trackId,", "      ({ position }) => tracks[position - 1] === undefined,",
  ["track-selection"] + PUBLISH + ["transfer"])
m("C16", "constraints", "A selection cannot save the same position twice", "domain/playlist/track-selection.ts",
  "    if (position <= previous) {", "    if (position < previous) {", ["track-selection"] + PUBLISH)
m("C17", "constraints", "The saved playlist contains only the selected songs", SV + "spotify-publication.runner.ts",
  "        playlist,\n        provider,\n        spotifyUserId: user.spotifyId,",
  "        playlist,\n        provider,\n        spotifyUserId: user.id,", PUBLISH)
m("C18", "constraints", "Save to Spotify honors the track selection", UC + "save-spotify-preview.use-case.ts",
  "    const { tracks, positions } = selectTracks(playlist.tracks, trackSelection);",
  "    const { tracks, positions } = selectTracks(playlist.tracks, trackSelection && undefined);", PUBLISH)
m("C19", "constraints", "Create with AI exclusions are applied while generating", UC + "generate-ai-playlist.use-case.ts",
  "      acceptTrack: (track) => !isExcluded(track),", "      acceptTrack: () => true,", AI + ["generation-invariants", "unicode"])

# ---------------------------------------------------------------- incomplete / ambiguous providers
m("P01", "provider", "A single similar artist returned as an object is read", LF,
  "  value: LastFmArtistNode | LastFmArtistNode[] | undefined,\n): LastFmArtistNode[] {\n  if (!value) {\n    return [];\n  }\n  return Array.isArray(value) ? value : [value];",
  "  value: LastFmArtistNode | LastFmArtistNode[] | undefined,\n): LastFmArtistNode[] {\n  if (!value) {\n    return [];\n  }\n  return Array.isArray(value) ? value : [];",
  LASTFM)
m("P02", "provider", "A single tag or artist-chart track returned as an object is read", LF,
  "  value: LastFmTagTrackNode | LastFmTagTrackNode[] | undefined,\n): LastFmTagTrackNode[] {\n  if (!value) {\n    return [];\n  }\n  return Array.isArray(value) ? value : [value];",
  "  value: LastFmTagTrackNode | LastFmTagTrackNode[] | undefined,\n): LastFmTagTrackNode[] {\n  if (!value) {\n    return [];\n  }\n  return Array.isArray(value) ? value : [];",
  LASTFM)
m("P03", "provider", "A single similar track returned as an object is read", LF,
  "  value: LastFmSimilarTrackNode | LastFmSimilarTrackNode[] | undefined,\n): LastFmSimilarTrackNode[] {\n  if (!value) {\n    return [];\n  }\n  return Array.isArray(value) ? value : [value];",
  "  value: LastFmSimilarTrackNode | LastFmSimilarTrackNode[] | undefined,\n): LastFmSimilarTrackNode[] {\n  if (!value) {\n    return [];\n  }\n  return Array.isArray(value) ? value : [];",
  LASTFM)
m("P04", "provider", "A Last.fm chart entry without an artist is discarded", LF,
  "      : artistRaw?.name?.trim()) || fallbackArtist?.trim();\n  if (!artistName) {\n    return null;\n  }\n",
  "      : artistRaw?.name?.trim()) || fallbackArtist?.trim() || '';\n", LASTFM)
m("P05", "provider", "A known MBID drives the Last.fm lookup instead of the ambiguous name", LF,
  "  if (mbid) {\n    return", "  if (mbid && !artist.name) {\n    return", LASTFM + GENRE)
m("P06", "provider", "A non-numeric Last.fm error field is an invalid response, not success", "infrastructure/lastfm/lastfm-failure.ts",
  "  if ('error' in data && numericCode(data.error) === null) {", "  if ('error' in data && data.error === null) {", LASTFM)
m("P07", "provider", "A Last.fm rate limit is never reported as an empty answer", "infrastructure/lastfm/lastfm-failure.ts",
  "  if (code === QUERY_MISS_CODE) {", "  if (code === QUERY_MISS_CODE || code === RATE_LIMIT_CODE) {", LASTFM)
m("P08", "provider", "A Last.fm rate limit is not retried", "infrastructure/lastfm/lastfm-failure.ts",
  "    return failure(operation, httpStatus, code, 'rate_limited', false);", "    return failure(operation, httpStatus, code, 'rate_limited', true);", LASTFM)
m("P09", "provider", "A degraded similar-track answer is not cached for a week", LF,
  "      loaded.tracks.length > 0 && !loaded.degraded", "      loaded.tracks.length > 0", LASTFM)
m("P10", "provider", "A Last.fm failure with no candidates is not an empty result", LF,
  "    if (best.length === 0 && failure) {", "    if (best.length === 0 && failure && limit < 0) {", LASTFM + ["generate-discover"])
m("P11", "provider", "An item with an incomplete primary credit is unreadable", SP + "spotify-catalog-payload.ts",
  "    credits.every(isRecord) &&\n    isSpotifyArtist(credits[0])", "    credits.every(isRecord)", SPOTIFY + ["malformed-spotify"])
m("P12", "provider", "A page where every item is unreadable is a provider failure, not empty", SP + "spotify-catalog.client.ts",
  "    if (!page || (page.readable.length === 0 && page.unreadable.length > 0)) {", "    if (!page) {", SPOTIFY + ["malformed-spotify"])
m("P13", "provider", "A miss next to unreadable items is not cached", SP + "spotify-catalog.client.ts",
  "      if (picked || page.unreadable.length === 0) {", "      if (picked || page) {", SPOTIFY + ["malformed-spotify"])
m("P14", "provider", "An unreadable artist body from a lookup by id is rejected", SP + "spotify-catalog.client.ts",
  "    if (!isSpotifyArtist(data)) {\n      throw new InvalidProviderResponseError('getArtist');\n    }\n    const artist = mapArtist(data);",
  "    const artist = mapArtist(data as SpotifyArtist);", SPOTIFY)
m("P15", "provider", "A playlist creation with no id is outcome-unknown, not safely retryable", "domain/publication/spotify-destination.ts",
  "    error instanceof SpotifyReauthRequiredError ||", "    error instanceof SpotifyReauthRequiredError ||\n    error instanceof Error ||", PUBLISH)
m("P16", "provider", "Tracks are reported 'unknown' when the add outcome is not confirmed", SV + "publish-playlist.service.ts",
  "  return isConfirmedRejection(error) ? 'none' : 'unknown';", "  return isConfirmedRejection(error) ? 'none' : 'none';",
  PUBLISH)
m("P17", "provider", "An incomplete library listing never marks publications as removed", UC + "check-publication-availability.use-case.ts",
  "      const reachedEnd =\n        listed.next === null ||", "      const reachedEnd =\n        !listed.next ||", LIBRARY)
m("P18", "provider", "Publications are probed as missing only after a complete listing", UC + "check-publication-availability.use-case.ts",
  "    if (listing.completed) {", "    if (listing.completed || publications.length > 0) {", LIBRARY)
m("P19", "provider", "A library page without pagination evidence is invalid", SP + "spotify-playlist.client.ts",
  "  if (data.next === undefined && data.total === undefined) {", "  if (data.next === undefined && data.total === null) {",
  SPOTIFY + LIBRARY)
m("P20", "provider", "A malformed presence answer is not 'present'", SP + "spotify-playlist.client.ts",
  "      if (!isPlaylistIdentity(data)) {", "      if (!isPlaylistIdentity(data) && data === undefined) {", SPOTIFY + LIBRARY)
m("P21", "provider", "A Soundiiz link on another host is refused", "infrastructure/soundiiz/soundiiz-playlist-transfer.adapter.ts",
  "    url.hostname === SOUNDIIZ_HOSTNAME &&\n", "", ["soundiiz", "transfer"])
m("P22", "provider", "A Soundiiz transfer claiming more tracks than sent is refused", "infrastructure/soundiiz/soundiiz-playlist-transfer.adapter.ts",
  "  if (response.nbTracks > submittedTrackCount) {", "  if (response.nbTracks > submittedTrackCount * 100) {", ["soundiiz", "transfer"])
m("P23", "provider", "A malformed AI service response is rejected", "infrastructure/ai/ai-service-intent-interpreter.adapter.ts",
  "    const parsed = operation.response.safeParse(data);",
  "    const parsed = { success: true as const, data: data as any };", ["ai-service-intent", "ai.module"])

# ---------------------------------------------------------------- rate limiting / cooldown / fail-fast
RL = SP + "spotify-rate-limit.ts"
RATE = SPOTIFY + ["spotify-quota-fail-fast"]
m("R01", "ratelimit", "A 429 without Retry-After still starts a cooldown", RL,
  "  const retrySec = provided ?? DEFAULT_RETRY_AFTER_SECONDS;", "  const retrySec = provided ?? 0;", RATE)
m("R02", "ratelimit", "An HTTP-date Retry-After is honored", RL,
  "    : secondsUntilHttpDate(header, nowMs);", "    : null;", RATE)
m("R03", "ratelimit", "Successful Spotify calls keep the minimum gap", RL,
  "const MIN_GAP_MS = 400;", "const MIN_GAP_MS = 0;", RATE)
m("R04", "ratelimit", "Only one Spotify request is in flight at a time", RL,
  "      await unlessCancelled(previous.catch(() => undefined));\n", "", RATE)
m("R05", "ratelimit", "A token-endpoint 429 arms the shared cooldown", SP + "spotify-app-token.provider.ts",
  "      armSpotifyQuotaCooldown(error, this.logger);\n", "", RATE)
m("R06", "ratelimit", "The app token is reused until it expires", SP + "spotify-app-token.provider.ts",
  "    if (this.cached && Date.now() < this.cached.refreshAt) {", "    if (this.cached && Date.now() > this.cached.refreshAt) {", RATE)
m("R07", "ratelimit", "Concurrent token requests are shared", SP + "spotify-app-token.provider.ts",
  "    this.inFlight ??= this.requestToken().finally(() => {", "    this.inFlight = this.requestToken().finally(() => {", RATE)
m("R08", "ratelimit", "No token is requested during a cooldown", SP + "spotify-catalog.client.ts",
  "      recordProviderError('spotify', 'local_cooldown');\n      throwIfSpotifyQuotaBlocked();",
  "      recordProviderError('spotify', 'local_cooldown');", RATE)
m("R09", "ratelimit", "Discover Artist refuses during a cooldown before calling any provider", DISCOVER_UC,
  "    this.quota.assertAvailable();\n\n    const catalog = this.catalogs.forMarket(input.market);\n    const similarTarget",
  "    const catalog = this.catalogs.forMarket(input.market);\n    const similarTarget", ["spotify-quota-fail-fast", "generate-discover"])
m("R10", "ratelimit", "A 429 in the Artist Mix search fallback is not a partial success", MIX_UC,
  "      for (const track of page) {\n        if (source.pool.offer(track)) {\n          onMatched?.();\n        }\n      }\n    } catch (error) {\n      if (isFatalCatalogError(error)) {",
  "      for (const track of page) {\n        if (source.pool.offer(track)) {\n          onMatched?.();\n        }\n      }\n    } catch (error) {\n      if (isFatalCatalogError(error) && source.pool.size === 0) {",
  ["spotify-quota-fail-fast", "ai-generation-quota", "malformed-spotify"])
m("R11", "ratelimit", "A rate-limited Last.fm stops further discovery fallbacks", DISCOVER_UC,
  "      if (isDiscoveryHalt(error) || error instanceof GenerationCancelledError) {\n        throw error;\n      }\n      this.logger.warn(\n        discoveryFailureLog('discover_fallback_failed', error, {\n          fallback,\n",
  "      if ((isDiscoveryHalt(error) && error.category !== 'rate_limited') || error instanceof GenerationCancelledError) {\n        throw error;\n      }\n      this.logger.warn(\n        discoveryFailureLog('discover_fallback_failed', error, {\n          fallback,\n",
  ["generate-discover"])
m("R12", "ratelimit", "The request limit allows exactly the configured number of requests", LIMITER,
  "    if (hit.count <= policy.limit) {", "    if (hit.count < policy.limit) {", LIMITS)
m("R13", "ratelimit", "A fail-closed bucket rejects when the store is unavailable", LIMITER,
  "      if (policy.onStoreUnavailable === 'fail-open') {", "      if (policy.onStoreUnavailable !== 'fail-open') {", LIMITS)
m("R14", "ratelimit", "Production never falls back to per-process limits", LIMITER,
  "          this.config.production ||\n", "", LIMITS)
m("R15", "ratelimit", "A finished generation releases its concurrency permit", "presentation/request-limits/generation-concurrency.interceptor.ts",
  "      return next.handle().pipe(finalize(() => void permit.release()));", "      return next.handle().pipe(finalize(() => undefined));", LIMITS)
m("R16", "ratelimit", "Publication quota is counted per user", "presentation/request-limits/publication-quota.adapter.ts",
  "    return this.limiter.consume('publish', userIdentity(userId));",
  "    return this.limiter.consume('publish', userIdentity('shared'));", LIMITS + PUBLISH)
m("R17", "ratelimit", "A publication consumes quota", RUNNER,
  "      await this.quota.consume(user.id);\n", "", PUBLISH)
m("R18", "ratelimit", "An authenticated client is limited by user, not by IP", "presentation/request-limits/client-identity.ts",
  "  if (typeof userId === 'string' && userId.length > 0) {", "  if (typeof userId === 'string' && userId.length > Number.MAX_SAFE_INTEGER) {", LIMITS)
m("R19", "ratelimit", "Behind Railway the client IP is the first forwarded hop", "presentation/request-limits/client-identity.ts",
  "  return value?.split(',')[0];", "  return value?.split(',').at(-1);", LIMITS)
m("R20", "ratelimit", "The global generation concurrency limit holds", "infrastructure/request-limits/memory-request-limit.store.ts",
  "    if (global.size >= request.globalLimit) {", "    if (global.size > request.globalLimit) {", LIMITS)
m("R21", "ratelimit", "Availability checks stop probing after a rate limit", UC + "check-publication-availability.use-case.ts",
  "        stopped = stopsRemoteChecks(classified);", "        stopped = false;", LIBRARY)
m("R22", "ratelimit", "Bulk removal stops calling Spotify after a rate limit", UC + "bulk-library.use-case.ts",
  "          stopped = true;", "          stopped = false;", LIBRARY)
m("R23", "ratelimit", "Redis rate-limit windows expire", "infrastructure/request-limits/redis-request-limit.store.ts",
  "if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end", "if count >= 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  ["redis-request-limit"], infra=True)
m("R24", "ratelimit", "Redis enforces the per-client concurrency limit", "infrastructure/request-limits/redis-request-limit.store.ts",
  "if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then return 1 end",
  "if redis.call('ZCARD', KEYS[1]) > tonumber(ARGV[2]) then return 1 end", ["redis-request-limit"], infra=True)

# ---------------------------------------------------------------- session isolation / authorization / ownership
m("A01", "authz", "An owned AI session is not readable anonymously", "domain/ai/ai-session.ts",
  "  return session.ownerUserId === null || session.ownerUserId === userId;",
  "  return session.ownerUserId === null || userId === null || session.ownerUserId === userId;", AI + ["get-ai-session", "transfer"])
m("A02", "authz", "An expired AI session is not readable", SV + "ai-session-access.ts",
  "    remainingTtlMs(session) <= 0 ||\n", "", AI + ["get-ai-session", "publish-ai"])
m("A03", "authz", "Playlist detail is readable only by its owner", UC + "get-playlist-detail.use-case.ts",
  "    if (playlist?.userId !== userId) {", "    if (!playlist) {", LIBRARY)
m("A04", "authz", "Only the owner removes a library entry", UC + "remove-playlist-from-library.use-case.ts",
  "    if (playlist?.userId !== userId) {", "    if (!playlist) {", LIBRARY)
m("A05", "authz", "Only the owner removes a publication", UC + "remove-publication.use-case.ts",
  "    const playlist = await this.playlists.findById(playlistId);\n    if (playlist?.userId !== userId) {",
  "    const playlist = await this.playlists.findById(playlistId);\n    if (!playlist) {", LIBRARY)
m("A06", "authz", "Playlist covers are read within the owner scope", PLAYLIST_REPO,
  "      where: { playlistId, playlist: { userId } },", "      where: { playlistId },",
  ["prisma-playlist", "playlists.contract", "original-creation", "spotify-content-minimization", "owner-scope"], infra=True)
m("A07", "authz", "The library lists only the owner's playlists", PLAYLIST_REPO,
  "    return {\n      userId,\n      ...(filter.playlistIds", "    return {\n      ...(filter.playlistIds",
  ["prisma-playlist", "playlists.contract", "original-creation", "spotify-content-minimization", "owner-scope"], infra=True)
m("A08", "authz", "Bulk library deletion is scoped to the owner", PLAYLIST_REPO,
  "      where: { userId, id: { in: ids } },", "      where: { id: { in: ids } },",
  ["prisma-playlist", "playlists.contract", "original-creation"], infra=True)
m("A09", "authz", "OAuth callback requires the state issued to this browser", "presentation/controllers/auth.controller.ts",
  "    if (!storedState || storedState !== state) {", "    if (!storedState) {", AUTHN)
m("A10", "authz", "Concurrent OAuth callbacks never share another user's session", AUTH,
  "    const key = code.trim();", "    const key = 'callback';", AUTHN)
m("A11", "authz", "A new account is not created without accepting the terms", AUTH,
  "    if (!existing && !termsAccepted) {", "    if (!existing && !termsAccepted && code === '') {", AUTHN)
m("A12", "authz", "An excluded account is not created", AUTH,
  "      if (!existing) {\n        throw new SpotifyAccessRestrictedError(false);\n      }\n      return this.startSession(existing);",
  "      if (existing) {\n        return this.startSession(existing);\n      }", AUTHN)
m("A13", "authz", "Mutations require an Origin or Referer", "presentation/guards/origin-csrf.guard.ts",
  "    if (!origin) {\n      throw new ForbiddenException('Missing Origin for mutating request');\n    }\n    if (origin !== this.allowedOrigin) {",
  "    if (origin && origin !== this.allowedOrigin) {", AUTHN)
m("A14", "authz", "The allowed origin is matched exactly, not as a prefix", "presentation/guards/origin-csrf.guard.ts",
  "    if (origin !== this.allowedOrigin) {", "    if (!origin.startsWith(this.allowedOrigin)) {", AUTHN)
m("A15", "authz", "CSRF exemption does not extend to logout", "presentation/guards/origin-csrf.guard.ts",
  "      path.startsWith('/api/auth/spotify') ||", "      path.startsWith('/api/auth') ||", AUTHN)
m("A16", "authz", "A signed-in user who has not accepted the terms is blocked even with a pending cookie", "presentation/guards/terms-acceptance.guard.ts",
  "    if (user) {\n      return this.agreement.isAcceptedBy(user.termsVersion);\n    }",
  "    if (user && this.agreement.isAcceptedBy(user.termsVersion)) {\n      return true;\n    }", AUTHN)
m("A17", "authz", "Anonymous callers cannot reach restricted Spotify routes", "presentation/guards/spotify-access.guard.ts",
  "    if (!this.access.allows(user)) {", "    if (user !== null && !this.access.allows(user)) {", AUTHN)
m("A18", "authz", "The session cookie is HTTP-only", AUTH,
  "      httpOnly: true,", "      httpOnly: false,", AUTHN)
m("A19", "authz", "Each user gets their own refreshed access token under concurrency", TOKENS,
  "    let flight = this.inFlight.get(userId);\n    if (!flight) {\n      flight = this.refresh(userId, force).finally(() => {\n        this.inFlight.delete(userId);\n      });\n      this.inFlight.set(userId, flight);",
  "    let flight = this.inFlight.get('');\n    if (!flight) {\n      flight = this.refresh(userId, force).finally(() => {\n        this.inFlight.delete('');\n      });\n      this.inFlight.set('', flight);",
  ["spotify-token"])
m("A20", "authz", "A refresh whose outcome is unknown is recorded as such", TOKENS,
  "        mayHaveRotated(error) ? OUTCOME_UNKNOWN_LEASE : stored.refreshStartedAt,", "        stored.refreshStartedAt,", ["spotify-token"])
m("A21", "authz", "An expired preview is not readable", SV + "spotify-preview-access.ts",
  "  if (!preview || !isPreviewLive(preview, now)) {", "  if (!preview) {", PUBLISH)
m("A22", "authz", "A signed-in user cannot use the guest transfer of an AI session", UC + "transfer-ai-playlist.use-case.ts",
  "    if (command.userId !== null) {", "    if (command.userId === '') {", ["transfer", "ai-sessions.http"])
m("A23", "authz", "Transfer tokens are bound to their audience", SV + "playlist-transfer-tokens.service.ts",
  "        algorithms: ['HS256'],\n        audience: TRANSFER_TOKEN_AUDIENCE,\n        issuer: TRANSFER_TOKEN_ISSUER,",
  "        algorithms: ['HS256'],\n        issuer: TRANSFER_TOKEN_ISSUER,", ["playlist-transfer-tokens"])
m("A24", "authz", "Account deletion purges cached user data", UC + "delete-account.use-case.ts",
  "    }\n    await this.purgeCachedData(userId);\n", "    }\n", ["delete-account", "account-deletion"])
m("A25", "authz", "Previews are registered under their owner so deletion can purge them", PREVIEW_REPO,
  "      ...COORDINATED,\n      owner: preview.ownerUserId,", "      ...COORDINATED,", ["redis-spotify-preview", "account-deletion", "spotify-preview"])
m("A26", "authz", "AI sessions are registered under their owner so deletion can purge them", SESSION_REPO,
  "      session.ownerUserId ? { owner: session.ownerUserId } : {},", "      {},", ["redis-ai-session", "account-deletion"])
m("A27", "authz", "Purging an owner removes their Redis entries", CACHE,
  "      await client.del(...keys.slice(i, i + PURGE_CHUNK_SIZE));", "      await Promise.resolve();", ["redis-cache", "redis-ai-session", "redis-spotify-preview"], infra=True)
m("A28", "authz", "Usage stats reset is scoped to the user", "infrastructure/persistence/prisma-usage-stats.repository.ts",
  "      this.prisma.seedUsage.deleteMany({ where: { userId } }),", "      this.prisma.seedUsage.deleteMany({}),",
  ["prisma-usage-stats", "original-creation", "owner-scope"], infra=True)
# ---------------------------------------------------------------- persistence / duplicate protection
m("D01", "duplicates", "A save that finished while this one waited for the claim is reused", RUNNER,
  "      if (isSettled(current)) {\n        return reused(request, current);\n      }",
  "      if (isSettled(current) && !claimId) {\n        return reused(request, current);\n      }", PUBLISH)
m("D02", "duplicates", "An abandoned publishing record is settled, never republished", RUNNER,
  "      if (current?.status === 'publishing') {", "      if (current?.status === 'publishing' && !claimId) {", PUBLISH)
m("D03", "duplicates", "A second publisher cannot proceed without the claim", RUNNER,
  "    const claimId = await store.acquireClaim(DESTINATION_LEASE_MS);", "    const claimId = (await store.acquireClaim(DESTINATION_LEASE_MS)) ?? 'mutant-claim';",
  PUBLISH)
m("D04", "duplicates", "A publisher that lost the record race does not create a playlist", RUNNER,
  "    if (!started) {\n      throw request.inProgressError();\n    }", "    if (!started && publishing.attemptId === '') {\n      throw request.inProgressError();\n    }", PUBLISH)
m("D05", "duplicates", "An unconfirmed creation failure is never treated as safely retryable", "domain/publication/spotify-destination.ts",
  "      : { kind: 'incomplete', reason: 'outcome_unknown' };", "      : { kind: 'confirmed_not_created' };", PUBLISH)
m("D06", "duplicates", "A lost lease is noticed", SV + "destination-lease.ts",
  "      this.lost = true;\n", "", PUBLISH + ["generate-ai-playlist", "transfer"])
m("D07", "duplicates", "The destination lease is released after publishing", SV + "destination-lease.ts",
  "    await this.store.release();", "    await Promise.resolve();", PUBLISH + ["generate-ai-playlist", "transfer"])
m("D08", "duplicates", "A usage-stats failure does not fail a published playlist", RUNNER,
  "      request.onDiagnostic?.('usage_not_recorded', error);", "      throw error;", PUBLISH)
m("D09", "duplicates", "A failed outcome write does not report the publication as superseded", RUNNER,
  "      request.onDiagnostic?.('state_not_persisted', error);\n      return true;\n    }\n  }\n\n  private async restore(",
  "      request.onDiagnostic?.('state_not_persisted', error);\n      return false;\n    }\n  }\n\n  private async restore(", PUBLISH)
m("D10", "duplicates", "The library is written only when the user asked for it", SV + "publish-playlist.service.ts",
  "    if (input.persistToLibrary) {", "    if (remote.id) {", PUBLISH)
m("D11", "duplicates", "A stale attempt cannot overwrite a preview outcome", PREVIEW_REPO,
  "      publishingAttempt(attemptId),\n      COORDINATED,\n    );\n  }\n\n  deleteDestinationIfAttempt(",
  "      {},\n      COORDINATED,\n    );\n  }\n\n  deleteDestinationIfAttempt(", ["redis-spotify-preview"] + PUBLISH)
m("D12", "duplicates", "In-memory set-if-absent does not overwrite a live entry", CACHE,
  "    if (this.liveMemoryEntry(key) || this.isPurgedInMemory(options.owner)) {",
  "    if (this.isPurgedInMemory(options.owner)) {", ["redis-cache"] + PUBLISH)
m("D13", "duplicates", "In-memory compare-and-set checks the expected fields", CACHE,
  "    if (!entry || !memoryFieldsMatch(entry.value, expected)) {\n      return false;\n    }\n    this.remember(key, encoded, ttl);",
  "    if (!entry) {\n      return false;\n    }\n    this.remember(key, encoded, ttl);", ["redis-cache", "redis-ai-session", "redis-spotify-preview"] + PUBLISH)
m("D14", "duplicates", "Redis compare-and-set checks the expected fields", CACHE,
  "export const SET_JSON_IF_FIELDS_SCRIPT = `${fieldsMatchScript(3)}\n",
  "export const SET_JSON_IF_FIELDS_SCRIPT = `\n", ["redis-cache", "redis-ai-session", "redis-spotify-preview"], infra=True)
m("D15", "duplicates", "Redis set-if-absent is exclusive", CACHE,
  "        return (await client.set(key, value, 'PX', ttl, 'NX')) === 'OK';",
  "        return (await client.set(key, value, 'PX', ttl)) === 'OK';",
  ["redis-cache", "redis-ai-session", "redis-spotify-preview"], infra=True)
m("D16", "duplicates", "A superseded AI generation attempt cannot overwrite the session", SESSION_REPO,
  "      'execution.status': 'generating',\n      'execution.attemptId': attemptId,", "      'execution.status': 'generating',",
  ["redis-ai-session", "generate-ai-playlist", "ai-sessions.http"])
m("D17", "duplicates", "A generation finished while waiting for the lock is reused", UC + "generate-ai-playlist.use-case.ts",
  "    if (current.execution?.status === 'generated') {", "    if (current.execution?.status === 'generated' && !lease) {", AI)
m("D18", "duplicates", "A prepared transfer is reused only for the same selection", UC + "transfer-ai-playlist.use-case.ts",
  "    ? hasSamePositions(destination.positions, positions)", "    ? true", ["transfer", "ai-sessions.http"])
m("D19", "duplicates", "A transfer prepared while waiting for the claim is reused", UC + "transfer-ai-playlist.use-case.ts",
  "      if (hasPreparedTransfer(current, positions)) {", "      if (hasPreparedTransfer(current, positions) && !claimId) {",
  ["transfer", "ai-sessions.http"])
m("D20", "duplicates", "AI publish is blocked while a refinement is pending", UC + "publish-ai-playlist.use-case.ts",
  "  if (session.pendingRefinement !== null) {", "  if (session.pendingRefinement === undefined) {", PUBLISH)
m("D21", "duplicates", "A claim survives only for its owner", CACHE,
  "    if (this.liveMemoryEntry(key)?.value === value) {", "    if (this.liveMemoryEntry(key)) {", ["redis-cache"] + PUBLISH)
m("D22", "duplicates", "The publication outcome outlives the preview", UC + "save-spotify-preview.use-case.ts",
  "    const started = await this.previews.createDestinationIfAbsent(\n      record,\n      PUBLICATION_OUTCOME_RETENTION_MS,",
  "    const started = await this.previews.createDestinationIfAbsent(\n      record,\n      1_000,", PUBLISH)

# ---------------------------------------------------------------- web
WEB_PUBLISH = ["spotify-preview", "playlist-run", "preview-", "spotify-destination", "playlist-run-navigation"]
WEB_FORMS = ["mix-playlist-form", "discover-playlist-form", "recipe-reuse", "artist-similar", "api.test"]
STORE = "stores/playlist-run-store.ts"
SAVE = "lib/spotify-preview-save.ts"
def w(id, area, invariant, file, old, new, tests):
    m(id, area, invariant, file, old, new, tests, workspace="web")

w("W01", "identity", "Recipe reuse keeps the seed track's artist id", "lib/recipe-reuse.ts",
  "      artistId: seed.artistId,\n", "      artistId: seed.artistName,\n", WEB_FORMS)
w("W02", "identity", "A Discover request sends the selected artist id of the seed track", "lib/recipe-reuse.ts",
  "    artistId: track.artistId,\n", "    artistId: track.id,\n", WEB_FORMS)
w("W03", "identity", "A Discover request keeps the selected track uri", "lib/recipe-reuse.ts",
  "    ...(track.uri ? { uri: track.uri } : {}),\n    ...(track.durationMs !== undefined ? { durationMs: track.durationMs } : {}),\n    ...(track.popularity !== undefined ? { popularity: track.popularity } : {}),\n  }\n}\n\nexport function omittedSeedNames",
  "    ...(track.durationMs !== undefined ? { durationMs: track.durationMs } : {}),\n    ...(track.popularity !== undefined ? { popularity: track.popularity } : {}),\n  }\n}\n\nexport function omittedSeedNames", WEB_FORMS)
w("W04", "identity", "Pasted names merge by artist id", "components/playlist/create-playlist-form.tsx",
  "          map.set(artist.id, artist)", "          map.set(artist.name, artist)", WEB_FORMS)
w("W05", "identity", "The mix request sends the selected artist ids", "components/playlist/create-playlist-form.tsx",
  "            artistIds: artists.map((a) => a.id),", "            artistIds: artists.map((a) => a.name),", WEB_FORMS)
w("W06", "constraints", "Removed songs are excluded from the save selection", "components/playlist/track-curation.ts",
  "  return curatedTracks(tracks, curation).map(({ occurrence }) => occurrence)",
  "  return curatedTracks(tracks, UNCURATED).map(({ occurrence }) => occurrence)", ["track-curation", "preview-", "spotify-preview"])
w("W07", "duplicates", "A save in flight cannot be started again", STORE,
  "        !isUnsavedSave(run.status.spotify.save) ||\n        !run.status.outcome.preview.playlist ||\n        !isValidTitle",
  "        !run.status.outcome.preview.playlist ||\n        !isValidTitle", WEB_PUBLISH)
w("W08", "duplicates", "A new generation is blocked while a save is in flight", STORE,
  "  return session !== null && isSaveInFlight(session.save)\n}", "  return false\n}", WEB_PUBLISH)
w("W09", "duplicates", "An unknown save outcome is reconciled, not offered as a clean retry", "lib/spotify-save-failure.ts",
  "  return DEFINITE_FAILURE_CODES.has(error.code) ? 'definite' : 'unknown'", "  return 'definite'", WEB_PUBLISH + ["spotify-limit"])
w("W10", "duplicates", "A save in progress elsewhere is not turned into a failure when the record is absent", SAVE,
  "    if (result === 'absent' && absentMeansUnsaved) {", "    if (result === 'absent') {", WEB_PUBLISH)
w("W11", "duplicates", "A restored publishing preview keeps reconciling instead of allowing another save", SAVE,
  "      save: isPublishing ? { phase: 'reconciling', exhausted: false } : { phase: 'idle' },", "      save: { phase: 'idle' },", WEB_PUBLISH)
w("W12", "duplicates", "A reload remembers that a save was attempted", "hooks/use-spotify-preview-lifecycle.ts",
  "    saveAttempted: session.hadSaveAttempt,", "    saveAttempted: false,", WEB_PUBLISH)
w("W13", "duplicates", "A stale generation cannot overwrite the current run", STORE,
  "  return run?.id === id && run.status.phase === 'active'", "  return run?.status.phase === 'active'", WEB_PUBLISH)
w("W14", "duplicates", "Curation is frozen once a save starts", STORE,
  "  return session === null || isUnsavedSave(session.save)", "  return true", WEB_PUBLISH + ["curat"])
w("W15", "duplicates", "A transfer link is attached only to the selection it was prepared for", STORE,
  "        run.status.phase !== 'succeeded' ||\n        run.status.curation !== preparedFor\n", "        run.status.phase !== 'succeeded'\n",
  WEB_PUBLISH + ["transfer", "curat"])
w("W16", "duplicates", "An expired guest transfer link is not restored", "lib/guest-result-storage.ts",
  "  return Number.isFinite(expiresAt) && expiresAt > now", "  return Number.isFinite(expiresAt)", ["guest-result"])
w("W17", "authz", "Leaving Spotify mode drops the previous user's preview", "hooks/use-spotify-preview-lifecycle.ts",
  "      clearStoredSpotifyPreview()\n      if (runs.run?.spec.mode === 'spotify') {\n        runs.discard()\n      }",
  "      clearStoredSpotifyPreview()", WEB_PUBLISH + ["app-entry", "restricted-access"])
w("W18", "authz", "Logout discards the current run", "components/layout/app-shell.tsx",
  "    useGenerationStore.getState().cancelActive()\n    usePlaylistRunStore.getState().discard()\n",
  "    useGenerationStore.getState().cancelActive()\n",
  ["playlist-run-navigation", "app-unsaved", "app-entry", "account-menu", "spotify-content"])
w("W19", "authz", "Logout forgets the stored AI session", "components/layout/app-shell.tsx",
  "    clearStoredAiSession()\n", "", ["ai-playlist", "app-home", "app-entry", "ai-session-storage", "app-routes"])
w("W20", "provider", "An interrupted generation stream is an error, never a result", "lib/generation-stream.ts",
  "  if (!terminal) {\n    throw interruptedGenerationError()\n  }\n  return terminal.playlist",
  "  return terminal?.playlist as T", ["generation-stream", "api.test", "generation-"])
w("W21", "provider", "A result that does not match the contract is rejected", "lib/generation-stream.ts",
  "  if (isResultEnvelope(parsed)) {\n    throw invalidGenerationResponseError()\n  }\n", "", ["generation-stream", "api.test"])

# ---------------------------------------------------------------- earlier audits
m('M01', 'identity', 'Shared-title homonyms are rejected', 'infrastructure/spotify/pick-resolved-track.ts',
  '  return ids.size > 1;\n}',
  '  return ids.size > 99;\n}',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('M02', 'identity', 'A scoped resolve only accepts tracks crediting the expected artist', 'infrastructure/spotify/spotify-catalog.client.ts',
  'item.artists.some((a) => a.id === expectedArtistId),',
  'item.artists.some((a) => a.id === expectedArtistId || true),',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('M03', 'identity', 'Resolve cache is partitioned by artist scope', 'infrastructure/spotify/spotify-catalog.client.ts',
  "    )}${expectedArtistId ?? ''}`;",
  '    )}`;',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('M05', 'constraints', 'Per-seed cap is floor(50 / seedCount)', 'domain/constants.ts',
  '  return Math.min(MAX_TRACKS, Math.floor(MAX_TRACKS / seedCount));',
  '  return Math.min(MAX_TRACKS, Math.ceil(MAX_TRACKS / seedCount));',
  ['constants', 'generation-invariants', 'generate-artist-mix', 'artist-mix'])
m('M06', 'authz', 'A live preview is readable only by its owner', 'application/services/spotify-preview-access.ts',
  '  if (!isReadableBy(preview, userId)) {',
  '  if (!isReadableBy(preview, userId) && false) {',
  ['spotify-preview-access', 'previews.http', 'spotify-preview'])
m('M07', 'constraints', 'AI exclusions remove matching tracks', 'domain/ai/ai-track-selection.ts',
  '  return (track) => matches(track).length > 0;',
  '  return (track) => matches(track).length > 1;',
  ['ai-track-selection', 'generation-invariants'])
m('M08', 'privacy', 'Outbound logs redact non-operational query values', 'infrastructure/http/outbound-http.logging.ts',
  '        url.searchParams.set(key, REDACTED_QUERY_VALUE);',
  "        url.searchParams.set(key, url.searchParams.get(key) ?? '');",
  ['outbound-http.logging'])
m('M09', 'ratelimit', 'Generation fails fast while Spotify asked to wait', 'infrastructure/spotify/spotify-quota.service.ts',
  '    throwIfSpotifyQuotaBlocked();',
  '    void throwIfSpotifyQuotaBlocked;',
  ['spotify-quota-fail-fast', 'ai-generation-quota-interruption'])
m('M10', 'ratelimit', 'Concurrent identical catalog requests are shared', 'infrastructure/spotify/in-flight-requests.ts',
  '      pending && !pending.abandoned.signal.aborted\n',
  "      pending && !pending.abandoned.signal.aborted && key === ''\n",
  ['infrastructure/spotify/'])
m('M11', 'constraints', 'Discover seed-artist tracks are capped at one per three related tracks', 'domain/discovery/seed-artist-share.ts',
  'const RELATED_TRACKS_PER_SEED_ARTIST_TRACK = 3;',
  'const RELATED_TRACKS_PER_SEED_ARTIST_TRACK = 2;',
  ['generate-discover', 'generation-invariants'])
m('M12', 'ratelimit', 'Request limiter rejects at the client limit', 'infrastructure/request-limits/memory-request-limit.store.ts',
  '    if (client.size >= request.clientLimit) {',
  '    if (client.size > request.clientLimit) {',
  ['memory-request-limit.store', 'request-limiter', 'publication-quota.adapter'])
m('M13', 'identity', 'An artist name shared by two Spotify ids identifies neither', 'domain/artist/artist-name-match.ts',
  '  return ids.size === 1 ? matches[0] : undefined;',
  '  return matches[0];',
  ['artist-name-match', 'catalog-identity-policy'])
m('M14', 'identity', 'Latin and Greek accents fold in name keys', 'domain/artist/artist-name-match.ts',
  "    .replace(FOLDABLE_ACCENTS, '')\n",
  '\n',
  ['artist-name-match', 'catalog-identity-policy'])
m('M15', 'identity', 'A seed-artist fallback track must belong to the resolved seed artist', 'application/services/genre-track-catalog.service.ts',
  '      if (track.artistId.getValue() === artistId && pool.offer(track)) {',
  '      if (pool.offer(track)) {',
  ['genre-track-catalog', 'catalog-artist-identity', 'catalog-identity-policy'])
m('M16', 'authz', 'A destination record is readable only by its owner', 'application/services/spotify-preview-access.ts',
  '  if (record && !isReadableBy(record, userId)) {',
  '  if (record && !isReadableBy(record, userId) && false) {',
  ['spotify-preview-access', 'previews.http'])
m('M17', 'duplicates', 'Discover Track deduplicates versions of one song', 'application/use-cases/generate-discover-playlist.use-case.ts',
  ', `song:${duplicateTrack.keyFor(track)}`]',
  ']',
  ['generate-discover-playlist', 'generation-invariants'])
m('M18', 'identity', 'A title prefix is not the requested song', 'infrastructure/spotify/pick-resolved-track.ts',
  'pool.find((track) => trackTitlesMatch(track.name, trackName))',
  'pool.find((track) => track.name.toLowerCase().startsWith(trackName.toLowerCase()))',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('M04b', 'duplicates', 'Same song by the same artist is deduplicated by normalized title (flow enforcement point: keyFor)', 'domain/services/specifications/duplicate-track.specification.ts',
  '    return `${track.artistId.getValue()}::${this.normalizer.normalize(track.name)}`;',
  '    return `${track.artistId.getValue()}::${track.name}`;',
  ['duplicate-track.specification', 'generate-discover', 'generation-invariants'])
m('Q2-F2a', 'identity', 'A scoped resolve is attributed to the expected credit, not the first one', 'infrastructure/spotify/spotify-catalog.client.ts',
  '            ? item.artists.find((a) => a.id === expectedArtistId)',
  '            ? item.artists[0]',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('Q2-F2b', 'provider', 'Resolution searches in the configured market', 'infrastructure/spotify/spotify-catalog.client.ts',
  '            limit: CATALOG_MATCH_SEARCH_LIMIT,\n            offset: 0,\n            ...this.marketParam(),',
  '            limit: CATALOG_MATCH_SEARCH_LIMIT,\n            offset: 0,',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('Q2-F2c', 'provider', 'A search response with no result list is not cached as a missing track', 'infrastructure/spotify/spotify-catalog.client.ts',
  "      const page = this.readSearchResults(\n        'resolveTrack',",
  "      if (!Array.isArray(data?.tracks?.items)) {\n        await this.cacheResolution(key, null);\n        return null;\n      }\n\n      const page = this.readSearchResults(\n        'resolveTrack',",
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('Q2-F2d', 'provider', 'The requested page offset reaches Spotify', 'infrastructure/spotify/spotify-catalog.client.ts',
  '          offset,\n          ...this.marketParam(),',
  '          offset: 0,\n          ...this.marketParam(),',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('Q2-F2e', 'provider', 'An unplayable item (no uri) is never resolved', 'infrastructure/spotify/spotify-catalog-payload.ts',
  '    !isText(value.uri) ||\n',
  '',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('Q2-F2f', 'provider', 'A clean miss is cached', 'infrastructure/spotify/spotify-catalog.client.ts',
  '      if (picked || page.unreadable.length === 0) {',
  '      if (picked) {',
  ['infrastructure/spotify/', 'catalog-artist-identity', 'catalog-identity-policy'])
m('Q2-F4a', 'ratelimit', 'A quota error in resolveTrack is not turned into a miss', 'infrastructure/spotify/spotify-catalog.client.ts',
  "      if (isFatalCatalogError(error)) {\n        throw error;\n      }\n      recordResolution('track', 'provider_error');",
  "      if (error instanceof CatalogUnavailableError) {\n        throw error;\n      }\n      recordResolution('track', 'provider_error');",
  ['infrastructure/spotify/', 'spotify-quota-fail-fast'])
m('Q2-F4b', 'ratelimit', 'Candidate resolution stops on a fatal catalog error', 'domain/genre/catalog-resolve.ts',
  '      isFatalCatalogError(error) ||\n      error instanceof CatalogWorkBudgetExhaustedError',
  '      error instanceof CatalogWorkBudgetExhaustedError',
  ['catalog-resolve', 'coverage-first-bounded'])
m('Q2-F4c', 'ratelimit', 'A quota error in the genre seed-artist search is not swallowed', 'application/services/genre-track-catalog.service.ts',
  '      if (isFatalCatalogError(error)) {\n        throw error;\n      }\n      this.logger.warn(\n        `Genre artist search failed',
  '      if (isFatalCatalogError(error) && !artist) {\n        throw error;\n      }\n      this.logger.warn(\n        `Genre artist search failed',
  ['genre-track-catalog', 'spotify-quota-fail-fast'])
m('Q2-F4d', 'ratelimit', 'Requests queued behind a 429 are not sent', 'infrastructure/spotify/spotify-rate-limit.ts',
  '      if (isSpotifyQuotaBlocked()) {\n',
  '      if (isSpotifyQuotaBlocked() && false) {\n',
  ['infrastructure/spotify/', 'spotify-quota-fail-fast'])
m('Q2-F4e', 'ratelimit', 'A cooldown ends exactly when Retry-After elapses', 'infrastructure/spotify/spotify-rate-limit.ts',
  '  return Date.now() < quotaBlockedUntil;',
  '  return Date.now() < quotaBlockedUntil + 1;',
  ['infrastructure/spotify/', 'spotify-quota-fail-fast'])
m('Q2-F4f', 'ratelimit', 'A cooldown without a quota reason is reported as rate limiting', 'infrastructure/spotify/spotify-quota-guard.ts',
  "    reason: getSpotifyQuotaReason() ?? 'QUOTA_EXCEEDED',",
  "    reason: 'QUOTA_EXCEEDED',",
  ['infrastructure/spotify/'])
