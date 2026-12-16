import { MUSIC_REGION_NAMES } from '@blendify/contracts'

export const en = {
  'brand.tagline': 'Blend the music you love into new playlists.',
  'brand.description':
    'Choose artists, genres, or a song to build your playlist.',
  'brand.descriptionWithAi':
    'Choose artists, genres, or a song, or describe what you want to hear.',
  'nav.logOut': 'Log out',
  'nav.deleteAccount': 'Disconnect Spotify and delete account…',
  'account.delete.title': 'Disconnect Spotify and delete your Blendify account?',
  'account.delete.body':
    'Blendify deletes your account and everything it stores for you: your profile, your Spotify access, your Blendify library and your usage stats. To use Blendify again you will connect Spotify from scratch.',
  'account.delete.spotifyNote':
    'Your Spotify account and the playlists already saved there are not touched. Blendify stays in your list of authorized apps until you remove it at spotify.com/account/apps.',
  'account.delete.confirm': 'Disconnect and delete',
  'account.delete.working': 'Disconnecting…',
  'account.delete.error':
    'We couldn’t finish disconnecting your account. Please try again.',
  'reconnect.expired':
    'Your Spotify connection is no longer valid. Reconnect to keep using Blendify.',
  'account.delete.sessionExpired':
    'Your session expired, so we couldn’t confirm that your account was deleted. Sign in again to finish disconnecting.',
  'account.delete.signIn': 'Sign in with Spotify',
  'nav.account': 'Account menu',
  'nav.discover': 'Discover',
  'nav.library': 'Library',
  'nav.stats': 'Stats',
  'nav.main': 'Main menu',
  'nav.appHome': 'Blendify home',
  'nav.skipToContent': 'Skip to content',
  'playlist.name.mix': 'Blendify · Mix · {seeds}',
  'playlist.name.mixEmpty': 'Blendify · Mix',
  'playlist.name.discover': 'Blendify · Discover · {seed}',
  'playlist.name.discoverFallback': 'Discover',
  'playlist.description.empty': 'Made with Blendify.',
  'playlist.description.one': 'Made with Blendify from {name}.',
  'playlist.description.two': 'Made with Blendify from {first} and {second}.',
  'playlist.description.many':
    'Made with Blendify from {first} and {count} more.',
  'playlist.discoverDescription.artist':
    'Inspired by {seed}. Made with Blendify.',
  'playlist.discoverDescription.track':
    'Inspired by “{seed}” by {artist}. Made with Blendify.',
  'lang.label': 'Language',
  'lang.en': 'EN',
  'lang.es': 'ES',
  'lang.pt': 'PT',
  'lang.enName': 'English',
  'lang.esName': 'Español',
  'lang.ptName': 'Português',
  'preferences.open': 'Preferences',
  'preferences.title': 'Preferences',
  'preferences.subtitle': 'Applies to every playlist you create in Blendify.',
  'preferences.persistToLibrary': 'Save to Library',
  'preferences.persistToLibraryHint':
    'Saves playlists to your Blendify Library. Turn this off to save them only on Spotify; your stats will still update.',
  'discover.title': 'Start with one artist or song',
  'discover.subtitle':
    'Choose a starting point and we’ll build a playlist with related music.',
  'discover.modeArtist': 'Artist',
  'discover.modeTrack': 'Song',
  'discover.stepSeed': 'Starting point',
  'discover.stepDetails': 'Playlist size',
  'discover.artist': 'Artist',
  'discover.track': 'Song',
  'discover.addArtist': 'Choose an artist first.',
  'discover.addTrack': 'Choose a song first.',
  'discover.needArtist': 'Choose an artist to continue.',
  'discover.needTrack': 'Choose a song to continue.',
  'discover.removeTrack': 'Remove {name}',
  'discover.workingHint': 'Finding related songs for your playlist…',
  'discover.failed': 'Couldn’t create the playlist. Please try again.',
  'discover.noTracksFound':
    'We couldn’t find songs that match this selection. Try a different starting point, or adjust the filters in Refine results.',
  'discover.resolveFailed':
    'Couldn’t find that song on Spotify. Try another one.',
  'create.title': 'Create your mix',
  'create.subtitle':
    'Choose artists or genres and fine-tune the mix.',
  'create.modeArtists': 'Artists',
  'create.modeGenres': 'Genres',
  'create.stepSource': 'Artists or genres',
  'create.generateCover': 'Add a cover image',
  'create.coverFailed': 'Couldn’t add the cover.',
  'create.artists': 'Artists',
  'create.genres': 'Genres',
  'create.refineResults': 'Refine results',
  'create.refineResultsNone': 'Optional · No filters',
  'create.advanced': 'Advanced',
  'create.noFilters': 'No filters',
  'create.orderSummary': 'Order: {order}',
  'recipe.title': 'Your recipe',
  'recipe.emptyArtists': 'The artists you choose will appear here.',
  'recipe.emptyGenres': 'The genres you choose will appear here.',
  'recipe.emptySeed': 'Your starting point will appear here.',
  'recipe.stackArtists': 'Artists in this recipe: {names}',
  'recipe.stackGenres': 'Genres in this recipe: {names}',
  'recipe.filters': 'Filters',
  'recipe.songs': 'Songs',
  'recipe.budgetValue': '≈ {count}',
  'recipe.budgetCap': 'of {cap} songs',
  'create.region': 'Region',
  'create.regionAny': 'Any region',
  'create.regionHint': 'Optional · Filters artists by region for all selected genres.',
  'discover.regionHint': 'Optional · Limits results to a scene or region.',
  'create.vocals': 'Vocals',
  'create.vocalsAny': 'Any',
  'create.femaleVocals': 'Female vocals',
  'create.vocalsHint': 'Optional · Filters result artists by their vocals.',
  'create.decade': 'Decade',
  'create.decadeAny': 'Any',
  'create.decadeHint': 'Optional · Uses the release year of each song’s version.',
  'create.eraAny': 'Any era',
  'create.releaseRangeFrom': 'From {year}',
  'create.releaseRangeTo': 'Up to {year}',
  'create.excludeLive': 'Exclude live versions',
  'create.excludeLiveHint': 'Skips recordings identified as live or unplugged.',
  'create.noLiveVersions': 'No live versions',
  'region.latin': MUSIC_REGION_NAMES.latin,
  'region.american': MUSIC_REGION_NAMES.american,
  'region.british': MUSIC_REGION_NAMES.british,
  'region.argentina': MUSIC_REGION_NAMES.argentina,
  'region.brazilian': MUSIC_REGION_NAMES.brazilian,
  'region.uruguay': MUSIC_REGION_NAMES.uruguay,
  'region.colombia': MUSIC_REGION_NAMES.colombia,
  'region.mexico': MUSIC_REGION_NAMES.mexico,
  'region.chile': MUSIC_REGION_NAMES.chile,
  'region.peru': MUSIC_REGION_NAMES.peru,
  'region.venezuela': MUSIC_REGION_NAMES.venezuela,
  'region.spanish': MUSIC_REGION_NAMES.spanish,
  'create.paste': 'Paste a list of artists',
  'create.pastePlaceholder': 'Radiohead\nTame Impala\n…',
  'create.resolve': 'Add artists',
  'create.resolveEmpty': 'Paste at least one artist name.',
  'create.resolveTooMany': 'You can select up to {max} artists.',
  'create.resolveUnresolved':
    'We couldn’t find: {names}. Check the names and try again.',
  'create.resolveError': 'Some artists couldn’t be found. Check the names and try again.',
  'create.tracksPerArtist': 'Songs per artist',
  'create.tracksPerGenre': 'Songs per genre',
  'create.tracksMaxPerArtist': 'Up to {max} songs per artist',
  'create.tracksMaxPerGenre': 'Up to {max} songs per genre',
  'create.tracksAdjusted': 'Adjusted to {count}',
  'create.reach': 'Familiarity',
  'create.mix.popular': 'Popular',
  'create.mix.balanced': 'Balanced',
  'create.mix.rarities': 'Lesser-known',
  'create.mixHint': 'Choose how familiar the songs should feel.',
  'create.mix.popular.hint': 'Favor well-known songs.',
  'create.mix.balanced.hint':
    'Mix popular songs with lesser-known selections.',
  'create.mix.rarities.hint': 'Favor lesser-known songs.',
  'create.order': 'Playlist order',
  'create.orderHint': 'How songs are arranged in the playlist.',
  'create.order.artist': 'Artist A–Z',
  'create.order.artist.hint': 'Sort by artist name, then song title.',
  'create.order.title': 'Song title A–Z',
  'create.order.title.hint': 'Sort by song title.',
  'create.order.random': 'Random',
  'create.order.random.hint': 'Shuffle all songs in the playlist.',
  'create.perArtistOne': '1 song per artist',
  'create.perArtist': '{songs} songs per artist',
  'create.perGenreOne': '1 song per genre',
  'create.perGenre': '{songs} songs per genre',
  'create.addArtist': 'Add at least one artist.',
  'create.addGenre': 'Add at least one genre.',
  'create.needArtist': 'Add at least one artist to continue.',
  'create.needGenre': 'Add at least one genre to continue.',
  'create.maxArtists': 'Maximum of {max} artists.',
  'create.maxGenres': 'Maximum of {max} genres.',
  'create.clearAll': 'Clear all',
  'create.removeArtist': 'Remove {name}',
  'create.failed': 'Couldn’t create the playlist. Please try again.',
  'create.failedTitle': 'Couldn’t create the playlist',
  'create.ready': 'Playlist ready',
  'create.createAnother': 'Create another',
  'create.adjustAndRecreate': 'Try different settings',
  'create.settings': 'Settings used',
  'create.showSettings': 'Show settings',
  'create.hideSettings': 'Hide settings',
  'create.summaryMore': '+{count} more',
  'create.workingHint': 'Finding songs for your playlist…',
  'create.workingHintSlow':
    'Building the mix — this can take a little while…',
  'create.workingHintLong':
    'Still working — larger mixes usually take longer…',
  'create.workingHintVeryLong':
    'Still going — thanks for your patience…',
  'create.progressResolving': 'Preparing your selection',
  'create.progressMatching': 'Finding songs',
  'create.progressCount': '{current} of {total} songs',
  'create.nearCompleteTracks':
    'Added {count} of {requested} songs — almost the full amount.',
  'create.partialTracks':
    'Found {count} of {requested} songs. Try different artists, genres, or a broader Familiarity setting.',
  'create.noTracksFound':
    'We couldn’t find songs for this mix. Try different artists or genres, or adjust the filters in Refine results.',
  'create.openSpotify': 'Open in Spotify',
  'create.copyLink': 'Copy link',
  'create.copied': 'Copied',
  'preview.player': 'Playlist preview',
  'preview.modeLabel': 'Listen',
  'preview.modeHere': 'Listen here',
  'preview.modeDevice': 'Play on a device',
  'preview.playOnDevice': 'Play all',
  'preview.connectList': 'Play in Spotify',
  'preview.connectHint':
    'Plays on a Spotify Connect device. Spotify Premium required. Choose a device, then press Play — this does not open Spotify in a new tab.',
  'preview.show': 'Preview',
  'preview.hide': 'Hide preview',
  'preview.playSending': 'Sending playback to Spotify…',
  'preview.playOpened':
    'Playback command sent. If nothing plays, check the selected device or press Play in Spotify.',
  'preview.playError': 'Couldn’t start playback. Please try again.',
  'preview.premiumRequired': 'Playing on a device requires Spotify Premium.',
  'preview.sessionExpired':
    'Your Spotify session expired. Log in again and retry.',
  'preview.invalidPlayback': 'Couldn’t play this selection on Spotify.',
  'preview.deviceLabel': 'Device',
  'preview.deviceLoading': 'Looking for Spotify devices…',
  'preview.deviceLoadError':
    'Couldn’t load Spotify devices. Refresh and try again.',
  'preview.deviceEmpty':
    'No compatible Spotify devices found. Open Spotify on a phone, computer, or speaker, then refresh.',
  'preview.deviceSelectPlaceholder': 'Choose a device',
  'preview.deviceSelectNeeded': 'Choose a device before playing.',
  'preview.deviceReady': 'Playing to {device}.',
  'preview.deviceActive': 'Active',
  'preview.deviceRefresh': 'Refresh devices',
  'preview.deviceMissing':
    'No Spotify device is available right now. Open Spotify, refresh devices, then try again.',
  'preview.retryPlay': 'Try again',
  'preview.embedLoading': 'Loading the Spotify player…',
  'preview.embedPlayHint':
    'If playback doesn’t start, press Play in the player.',
  'preview.embedUnavailable':
    'The in-page player couldn’t start. Press Play in the player, or use Play on a device.',
  'preview.openInSpotify': 'Open in Spotify',
  'search.placeholder': 'Search artists…',
  'search.trackPlaceholder': 'Search songs…',
  'search.clear': 'Clear search',
  'search.artistResults': 'Artist results',
  'search.trackResults': 'Song results',
  'search.resultsOne': '1 result available.',
  'search.resultsMany': '{count} results available.',
  'search.error': 'Couldn’t search for artists. Please try again.',
  'search.trackError': 'Couldn’t search for songs. Please try again.',
  'search.empty': 'No artists found.',
  'search.trackEmpty': 'No songs found.',
  'search.added': 'Added',
  'errors.lastfmMissing':
    'Related-music suggestions aren’t available right now. Try again later.',
  'errors.lastfmSimilar':
    'Couldn’t load related music right now. Please try again.',
  'errors.regionLookupUnavailable':
    'Couldn’t check the region of the results right now. Try again later or remove the region.',
  'errors.artistFilterLookupUnavailable':
    'Couldn’t check the region or vocals of the results right now. Try again later or remove those filters.',
  'errors.genreLookupUnavailable':
    'Couldn’t find enough artists for this genre. Try another genre or try again later.',
  'errors.rateLimited':
    'Too many requests. Try again in {wait}.',
  'errors.rateLimitedLater':
    'Too many requests. Try again later.',
  'errors.concurrencyLimited':
    'Another playlist is still being created. Wait for it to finish and try again.',
  'errors.capacityExceeded':
    'Blendify is busy right now. Try again in {wait}.',
  'errors.capacityExceededLater':
    'Blendify is busy right now. Try again later.',
  'errors.serviceUnavailable':
    'Blendify is temporarily unavailable. Try again in {wait}.',
  'errors.serviceUnavailableLater':
    'Blendify is temporarily unavailable. Try again later.',
  'errors.wait.oneSecond': 'about 1 second',
  'errors.wait.seconds': 'about {n} seconds',
  'errors.wait.oneMinute': 'about 1 minute',
  'errors.wait.minutes': 'about {n} minutes',
  'errors.wait.oneHour': 'about 1 hour',
  'errors.wait.hours': 'about {n} hours',
  'errors.spotifyLimit.spotifyWait':
    'Spotify is temporarily limiting requests from Blendify and asked to wait {wait} before trying again.',
  'errors.spotifyLimit.estimate':
    'Spotify is temporarily limiting requests from Blendify. Blendify estimates {wait}, but it could take longer.',
  'errors.spotifyLimit.unknown':
    'Spotify is temporarily limiting requests from Blendify. Try again later.',
  'errors.spotifyLimit.why':
    'Why am I seeing this?',
  'errors.spotifyLimit.hide':
    'Hide details',
  'errors.spotifyLimit.explanation':
    'Spotify limits how many requests apps can make within a period of time. Blendify has temporarily reached that limit. This affects Blendify’s Spotify integration, not your account. You don’t need to reconnect; try again later.',
  'errors.artistResolve':
    'Couldn’t match one of the selected artists on Spotify. Try searching for it instead.',
  'errors.artistResolveNamed':
    'Couldn’t find “{name}” on Spotify. Try searching for it instead.',
  'errors.trackResolveNamed':
    'Couldn’t find the song “{name}” on Spotify. Try another one.',
  'genre.searchPlaceholder': 'Search genres…',
  'genre.loadError': 'Couldn’t load genres. Please try again.',
  'genre.empty': 'No matching genres found.',
  'genre.remove': 'Remove {name}',
  'genre.mains': 'Popular genres',
  'genre.results': 'Results',
  'genre.exploreSeedHint': 'Based on:',
  'genre.suggestMore': 'Show more',
  'genre.exploreEmpty': 'No suggestions yet. Try another genre from your list.',
  'genre.exploreExhausted': 'That’s all for now.',
  'artist.exploreSeedHint': 'Based on:',
  'artist.exploreError': 'Couldn’t load suggestions right now.',
  'artist.exploreEmpty': 'No suggestions yet. Try another artist from your list.',
  'artist.exploreExhausted': 'That’s all for now.',
  'artist.exploreResolveError':
    'Couldn’t add that artist. Try searching for them instead.',
  'artist.suggestMore': 'Show more',
  'library.title': 'Your Library',
  'library.subtitle':
    'The creations you saved, and the recipe behind each one.',
  'library.loading': 'Loading library…',
  'library.loadError': 'Couldn’t load your library.',
  'common.retry': 'Try again',
  'library.emptyTitle': 'Nothing saved yet',
  'library.emptyBody':
    'When “Save to Library” is on, new playlists appear here. Change this anytime in Preferences.',
  'library.emptyCta': 'Start mixing',
  'library.refresh': 'Check availability',
  'library.refreshError':
    'Couldn’t check availability. Try again in a bit.',
  'library.refreshHint':
    'Checks whether publications are still in your Spotify library. Saved creations stay as they are.',
  'library.refreshChecked': 'Checked. {details}.',
  'library.refreshAvailable': '{count} still in your Spotify library',
  'library.refreshAbsent': '{count} not in your Spotify library',
  'library.refreshNotFound': '{count} not reachable on Spotify',
  'library.refreshStoppedLead': 'The check stopped early.',
  'library.refreshStoppedNone':
    'The check stopped early. Nothing new was confirmed. Publications kept their previous status.',
  'library.refreshConfirmed': '{count} confirmed in your Spotify library.',
  'library.refreshKeptRest': 'The rest kept their previous status.',
  'library.refreshKeptAll': 'Publications kept their previous status.',
  'library.refreshPartialLead': 'Some publications couldn’t be confirmed.',
  'library.refreshKeptOne': '1 kept its previous status.',
  'library.refreshKeptMany': '{count} kept their previous status.',
  'library.refreshNone':
    'No publications to check. Saved creations stay in Blendify.',
  'library.searchPlaceholder': 'Search creations…',
  'library.clearSearch': 'Clear search',
  'library.searchEmptyTitle': 'No results',
  'library.searchEmptyBody': 'Try a different name or clear the search.',
  'library.showingCount': 'Showing {shown} of {total}',
  'library.loadMore': 'Show more',
  'library.confirmAction': 'Remove',
  'library.dismiss': 'Close',
  'library.deleteTitle': 'Remove from Blendify?',
  'library.purgeTitle': 'Remove from Spotify?',
  'library.bulkPurgeTitle': 'Remove from Spotify?',
  'library.actionFailedTitle': 'Something went wrong',
  'library.actionPartialTitle': 'Partially done',
  'stats.eyebrow': 'Stats',
  'stats.title': 'Your stats',
  'stats.subtitle':
    'Your most-used artists and genres — kept even if you clear your Library.',
  'stats.loading': 'Loading stats…',
  'stats.loadError': 'Couldn’t load stats.',
  'stats.emptyTitle': 'No stats yet',
  'stats.emptyBody':
    'Create a few playlists to see the artists and genres you use most.',
  'stats.emptyCta': 'Start mixing',
  'stats.topArtists': 'Top artists',
  'stats.topGenres': 'Top genres',
  'stats.topEmpty': 'Nothing here yet.',
  'stats.uniqueArtists': 'Artists used',
  'stats.uniqueGenres': 'Genres used',
  'stats.artistMixes': 'Artist playlists',
  'stats.genreMixes': 'Genre playlists',
  'stats.reset': 'Reset stats',
  'stats.resetTitle': 'Reset your stats?',
  'stats.resetBody':
    'Clears your rankings and counters. Your Library and Spotify playlists won’t change.',
  'stats.resetConfirm': 'Reset',
  'stats.resetWorking': 'Resetting…',
  'stats.resetError': 'Couldn’t reset stats. Try again.',
  'library.selectAllVisible': 'Select all',
  'library.deselectAll': 'Deselect all',
  'library.selectHint': 'Select the creations you want to remove.',
  'library.selectedCountOne': '1 selected',
  'library.selectedCountMany': '{count} selected',
  'library.selectItem': 'Select {name}',
  'library.editSelection': 'Select',
  'library.doneSelecting': 'Cancel',
  'library.working': 'Working…',
  'library.bulkPurgeSelected': 'Remove {count} from Spotify',
  'library.bulkRemoveSelected': 'Remove {count} from Blendify',
  'library.bulkRemoveTitle': 'Remove from Blendify?',
  'library.bulkPurgeSelectedConfirm':
    'Remove {count} publications from your Spotify library? They leave your library. The creations, recipes, and covers stay in Blendify, and their songs are left in place.',
  'library.bulkRemoveSelectedConfirm':
    'Remove {count} creations from Blendify? This deletes their saved recipes and covers. Spotify is not changed.',
  'library.bulkPartialBlendify':
    'Removed {affected} from Blendify. {failed} left unchanged.',
  'library.bulkPartialSpotify':
    'Removed {affected} from your Spotify library. {failed} left unchanged.',
  'library.bulkPartialNone': 'Nothing was removed. {failed} left unchanged.',
  'library.actionNoneTitle': 'Nothing was removed',
  'library.selectionSpotifyMixed':
    '{eligible} of {selected} can be removed from Spotify. The others are not in your Spotify library or were not found there.',
  'library.selectionSpotifyNone':
    'None of the selected publications can be removed from Spotify.',
  'library.bulkError': 'Couldn’t complete the selected action. Try again.',
  'library.availabilityAbsent': 'Not in your Spotify library',
  'library.availabilityNotFound': 'Not reachable on Spotify',
  'library.availabilityUnknown': 'Availability not verified',
  'library.openSpotify': 'Open in Spotify',
  'library.copy': 'Copy link',
  'library.copied': 'Copied',
  'library.more': 'More actions',
  'library.removeFromLibrary': 'Remove from Blendify',
  'library.purgeSpotify': 'Remove from Spotify',
  'library.deleteConfirmActive':
    'Remove “{name}” from Blendify? This deletes the saved creation, recipe, and cover. Spotify is not changed.',
  'library.purgeSpotifyConfirm':
    'Remove “{name}” from your Spotify library? The publication leaves your library. The creation, recipe, and cover stay in Blendify, and its songs are left in place.',
  'library.removeError':
    'Couldn’t remove this creation from Blendify. Try again.',
  'library.purgeSpotifyError':
    'Couldn’t remove the playlist from Spotify. Check your connection and try again.',
  'common.cancel': 'Cancel',
  'common.loading': 'Loading…',
  'common.close': 'Close',
  'create.coverHintArtists':
    'Original cover generated from the playlist title.',
  'create.coverHintGenres': 'Original cover generated from the playlist title.',
  'discover.coverHintArtist':
    'Original cover generated from the playlist title.',
  'discover.coverHintTrack':
    'Original cover generated from the playlist title.',
  'discover.summarySeed': 'based on {seed}',
  'create.estimateSongsOne': '≈ 1 song',
  'create.estimateSongs': '≈ {count} songs',
  'create.artistsEmpty': 'Search or paste up to {max} artists.',
  'create.pasteHint': 'One artist per line.',
  'create.suggestions': 'Suggestions',
  'create.suggestionsFor': 'Suggestions based on {name}',
  'create.suggestionsHint': 'Select one to add it.',
  'create.addSuggestion': 'Add {name}',
  'create.recreateNote':
    'Changing these settings creates a new playlist. The one you just made stays on Spotify.',
  'common.songsOne': '1 song',
  'common.songsMany': '{count} songs',
  'preview.showAll': 'Show all {count} songs',
  'curation.savedWithAnotherSelection': 'This playlist had already been sent to Spotify with a different selection of songs, for example from another tab. The songs below are the ones from that save.',
  'curation.edit': 'Edit songs',
  'curation.done': 'Done editing',
  'curation.removeTrack': 'Remove {track} by {artists}',
  'curation.lastTrack': 'A playlist needs at least one song.',
  'curation.removedOne': '1 song removed',
  'curation.removedMany': '{count} songs removed',
  'curation.undo': 'Undo',
  'curation.undoLabel': 'Undo removing {track}',
  'curation.restoreAll': 'Restore all',
  'curation.removedAnnouncement': 'Removed {track}. {songs} left.',
  'curation.undoneAnnouncement': '{track} is back in the playlist.',
  'curation.restoredAnnouncement': 'Original selection restored.',
  'errors.trackSelectionInvalid': 'The song selection is out of date. Restore all songs and try again.',
  'ai.refine.review.removalsKeptOne': '1 song you removed is in this version. It stays removed.',
  'ai.refine.review.removalsKeptMany': '{count} songs you removed are in this version. They stay removed.',
  'preview.showFewer': 'Show fewer',
  'library.kindMix': 'Mix',
  'library.kindDiscover': 'Discover',
  'library.kindArtistMix': 'Artist Mix',
  'library.kindGenreMix': 'Genre Mix',
  'library.kindDiscoverArtist': 'Discover from an artist',
  'library.kindDiscoverTrack': 'Discover from a song',
  'library.viewRecipe': 'View recipe',
  'library.hideRecipe': 'Hide recipe',
  'library.viewRecipeNamed': 'View recipe for {name}',
  'library.hideRecipeNamed': 'Hide recipe for {name}',
  'library.reuseRecipe': 'Reuse recipe',
  'library.reuseRecipeNamed': 'Reuse recipe for {name}',
  'library.moreNamed': 'More actions for {name}',
  'library.recipeLoading': 'Loading recipe…',
  'library.recipeError': 'Couldn’t load this recipe.',
  'library.recipeKind': 'Kind',
  'library.recipeSeeds': 'Seeds',
  'library.recipeFamiliarity': 'Familiarity',
  'library.recipePerArtist': 'Per artist',
  'library.recipePerGenre': 'Per genre',
  'library.recipeRequested': 'Requested',
  'library.recipeOrder': 'Order',
  'library.recipeFilters': 'Filters',
  'library.recipeExclusions': 'Exclusions',
  'library.recipeDuration': 'Target length',
  'library.recipeResult': 'Original result',
  'library.recipeTrackSeed': '{title} — {artist}',
  'library.recipeMinutes': '{count} min',
  'library.checkedOn': 'Checked {date}',
  'landing.accessNote':
    'Only enabled Spotify accounts can connect to Blendify.',
  'landing.accessMore': 'Learn more',
  'stats.useCountOne': '1 playlist',
  'stats.useCountMany': '{count} playlists',
  'stats.overview': 'Overview',
  'nav.connectSpotify':
    'Connect Spotify',
  'landing.ctaGuest': 'Continue without Spotify',
  'landing.ctaOpenApp': 'Go to Blendify',
  'spotifyRequired.library':
    'Connect Spotify to use your Library.',
  'spotifyRequired.stats':
    'Connect Spotify to see your stats.',
  'authError.restricted':
    'This Spotify account isn’t enabled to connect with Blendify. Spotify currently limits which accounts can connect to this integration. You can keep using Blendify without connecting Spotify.',
  'authError.denied':
    'You didn’t finish connecting your Spotify account. You can try again or keep using Blendify without Spotify.',
  'authError.failed':
    'We couldn’t connect to Spotify. Try again in a moment. You can keep using Blendify without Spotify in the meantime.',
  'authError.expired':
    'That connection attempt is no longer valid. Start a new one from Connect Spotify.',
  'authError.dismiss':
    'Dismiss',
  'authError.moreInfo':
    'More information',
  'spotifyAccess.title':
    'Spotify access',
  'spotifyAccess.intro':
    'This Spotify account isn’t enabled to connect with Blendify. The limit comes from Spotify and applies to this account.',
  'spotifyAccess.whyTitle':
    'Why this happens',
  'spotifyAccess.whyBody':
    'Blendify uses Spotify’s Personal Tier. In that tier, only Spotify accounts enabled for Blendify can connect.',
  'spotifyAccess.retry':
    'Trying again with the same account does not remove that restriction.',
  'spotifyAccess.optionsTitle':
    'What you can do',
  'spotifyAccess.withoutTitle':
    'Without connecting Spotify',
  'spotifyAccess.withoutBody':
    'You can create playlists in Blendify. Each one stays in this browser tab until you close the tab or create another. Song details still come from Spotify.',
  'spotifyAccess.withTitle':
    'With Spotify connected',
  'spotifyAccess.withBody':
    'Saving playlists to your Spotify account, using your Library and seeing your stats require an account enabled for this integration.',
  'spotifyAccess.privatePlaylists':
    'New playlists Blendify saves to Spotify are created as private.',
  'spotifyAccess.otherAccount':
    'If you have another Spotify account that is already enabled for Blendify, sign in to that account on Spotify and then connect it from Blendify. Connecting again while this account stays signed in on Spotify repeats the same attempt.',
  'spotifyAccess.continue':
    'Continue in Blendify',
  'spotifyRequired.dismiss':
    'Dismiss',
  'common.opensNewTab':
    '(opens in a new tab)',
  'create.leaveNoteGuest':
    'Keep this page open until the playlist is ready. Leaving stops it, and nothing is saved.',
  'leaveGuard.title': 'Leave while your playlist is being generated?',
  'leaveGuard.body':
    'Leaving stops the generation, and this playlist won’t be saved.',
  'leaveGuard.leave': 'Leave',
  'leaveGuard.stay': 'Stay on this page',
  'create.recreateNoteGuest':
    'Changing these settings creates a new playlist that replaces the one shown here.',
  'guestResult.temporary':
    'This playlist is temporary. It stays in this browser tab until you close the tab, create another playlist or connect Spotify.',
  'attribution.lastfm':
    'Recommendations from Last.fm',
  'attribution.spotify':
    'Content from Spotify',
  'guestResult.trackList':
    'Songs in this playlist',
  'guestResult.openTrackInSpotify':
    'Open {track} by {artists} in Spotify',
  'guestResult.openArtworkInSpotify':
    'Open cover artwork source in Spotify',
  'footer.privacy':
    'Privacy',
  'footer.terms':
    'Terms',
  'footer.nonAffiliation':
    'Blendify is an independent project. It is not affiliated with, sponsored by or endorsed by Spotify.',
  'terms.connectTitle':
    'Before you connect Spotify',
  'terms.connectIntro':
    'To create your Blendify account you need to accept the Terms of Use (version {version}). Nothing is created unless you accept.',
  'terms.gateEyebrow':
    'Terms of Use',
  'terms.gateTitle':
    'Accept the Terms of Use to continue',
  'terms.gateIntro':
    'Using Blendify requires accepting the current Terms of Use (version {version}). If they changed since you last accepted them, you need to accept the new version to keep going.',
  'terms.checkbox':
    'I have read and accept the Terms of Use, and I have read the Privacy Policy.',
  'terms.readTerms':
    'Read the Terms of Use',
  'terms.readPrivacy':
    'Read the Privacy Policy',
  'terms.accept':
    'Accept and continue',
  'terms.acceptConnect':
    'Accept and connect Spotify',
  'terms.notNow':
    'Not now',
  'terms.working':
    'Saving…',
  'authError.termsRequired':
    'To create a Blendify account you need to accept the Terms of Use first. Connect Spotify again and accept them when asked.',
  'terms.signInExisting':
    'Already have an account and only want to manage or delete it? Sign in without accepting.',
  'terms.declineNote':
    'If you don’t accept, nothing is created or changed. If you already have an account, you can log out or disconnect Spotify and delete your account from the account menu.',
  'terms.saveError':
    'We couldn’t save your acceptance. Please try again.',
  'terms.errorRequired':
    'Accept the current Terms of Use to continue.',
  'terms.errorVersion':
    'The Terms of Use were updated. Reload the page and review them again.',
  'spotify.openArtist':
    'Open {name} in Spotify',
  'spotify.openPlaylist':
    'Open {name} in Spotify',
  'track.explicit':
    'Explicit content',
  'transfer.title':
    'Transfer with Soundiiz',
  'transfer.explainer':
    'Preparing the transfer sends Soundiiz the playlist and its song details. You choose the destination there, and no playlist is created until you finish.',
  'transfer.prepare':
    'Prepare transfer',
  'transfer.preparing':
    'Preparing transfer…',
  'transfer.readyOne': 'Transfer prepared for 1 song. Available until {expires}.',
  'transfer.readyMany':
    'Transfer prepared for {count} songs. Available until {expires}.',
  'transfer.continue':
    'Continue on Soundiiz',
  'transfer.failed':
    'Couldn’t prepare the transfer. Please try again.',
  'transfer.regenerate':
    'Generate again',
  'transfer.errorInvalid':
    'This playlist can no longer be transferred. Generate it again to transfer it.',
  'transfer.errorExpired':
    'The transfer option for this playlist expired. Generate the playlist again to transfer it.',
  'transfer.errorRejected':
    'Soundiiz couldn’t accept this playlist. Try generating a different one.',
  'transfer.errorUnavailable':
    'Soundiiz isn’t responding right now. Try again in {wait}.',
  'transfer.errorUnavailableLater':
    'Soundiiz isn’t responding right now. Try again later.',
  'errors.catalogUnavailable':
    'The music catalog is temporarily unavailable. Try again in a few minutes.',
  'errors.spotifyReauthRequired':
    'Your Spotify connection is no longer valid. Connect Spotify again to continue.',
  'errors.spotifyUnavailable':
    'Blendify couldn’t communicate properly with Spotify. Try again.',
  'errors.spotifyUnavailableWait':
    'Spotify isn’t responding right now and asked to wait {wait} before trying again.',
  'errors.spotifyPermissionDenied':
    'Spotify didn’t allow this action for your account.',
  'errors.spotifyRequestRejected':
    'Spotify couldn’t process this request. Try again later.',
  'errors.spotifyOutcomeUnknown':
    'Spotify didn’t confirm whether the change was made. Check Spotify before trying again.',
  'runStatus.incomplete.mix':
    'Your Mix wasn’t finished',
  'runStatus.incomplete.discover':
    'Your Discover playlist wasn’t finished',
  'errors.invalidGenerationResponse':
    'Blendify received an unexpected response. Please try again.',
  'create.generateGuest': 'Generate playlist',
  'create.generatingGuest': 'Generating…',
  'create.generateNewGuest': 'Generate new playlist',
  'create.workingGuest': 'Generating your playlist',
  'create.workingHintGuest': 'Finding songs for your playlist…',
  'discover.workingHintGuest': 'Finding related songs for your playlist…',
  'create.readyGuest': 'Playlist generated',
  'create.failedTitleGuest': 'Couldn’t generate the playlist',
  'nav.ai': 'Create with AI',
  'nav.aiShort': 'AI',
  'ai.eyebrow': 'Create with AI',
  'ai.title': 'Describe the playlist you want',
  'ai.subtitle':
    'Name artists, a song or genres, and add details like size, familiarity, era, region, or music to avoid. Blendify shows what it understood before building anything.',
  'ai.requestTitle': 'Your request',
  'ai.promptLabel': 'Playlist request',
  'ai.promptPlaceholder':
    'For example: 25 British indie rock tracks from 2000 to 2015, no Oasis, shuffled',
  'ai.promptHint': 'Press Ctrl+Enter or ⌘+Enter to submit.',
  'ai.promptRequired': 'Describe the playlist you want first.',
  'ai.suggestionsLabel': 'Try an example',
  'ai.suggestion.artists':
    '30 tracks from Radiohead and Interpol, balancing hits and deeper cuts',
  'ai.suggestion.genres':
    'Pop from the 2000s and 2010s, female vocals, no live versions',
  'ai.suggestion.discoverArtist': 'Music similar to Björk from the \'90s and 2000s',
  'ai.suggestion.discoverTrack': '20 songs similar to Teardrop by Massive Attack',
  'ai.submit': 'Review request',
  'ai.submitting': 'Reading your request…',
  'ai.interpreting': 'Reading your request…',
  'ai.error.unavailable':
    'Create with AI is temporarily unavailable. Mix and Discover still work.',
  'ai.error.timeout': 'Reading your request took too long. Try again.',
  'ai.error.rateLimited':
    'Create with AI is busy right now. Try again in a moment.',
  'ai.error.invalidOutput':
    'Blendify couldn’t read your request this time. Try again, or rephrase it.',
  'ai.error.requestRejected':
    'Blendify can’t use this request as written. Try rephrasing it.',
  'ai.error.sessionExpired':
    'This session expired. Submit your request again to start a new one.',
  'ai.error.optionUnavailable':
    'That choice is no longer available. Blendify loaded the latest version of your request.',
  'ai.error.paused.title': 'Create with AI is temporarily paused',
  'ai.error.paused.wait':
    'You’ve reached the temporary Create with AI limit. You can try again in {wait}.',
  'ai.error.paused.later':
    'You’ve reached the temporary Create with AI limit. Try again in a few minutes.',
  'ai.error.paused.retryIn': 'Try again in {wait}',
  'ai.error.generic': 'Couldn’t read your request. Try again.',
  'ai.clarify.title': 'One thing to confirm',
  'ai.clarify.ambiguous':
    'Name at least one artist, song or genre so Blendify knows where to start.',
  'ai.clarify.unsupportedOnly':
    'Blendify can’t build a playlist from these alone. Add an artist, a song or a genre.',
  'ai.clarify.notAPlaylist':
    'That doesn’t look like a playlist request. Describe the music you want.',
  'ai.clarify.mixedSeeds':
    'Blendify starts from one kind of starting point at a time. Which one should it use?',
  'ai.clarify.tooManyArtists':
    'A mix can use up to {limit} artists, and your request names {count}. Edit it to keep the ones you want.',
  'ai.clarify.tooManyGenres':
    'A mix can use up to {limit} genres, and your request names {count}. Edit it to keep the ones you want.',
  'ai.clarify.singleArtist':
    'Discover starts from one artist. Choose one, or mix them instead.',
  'ai.clarify.singleArtistOnly': 'Discover starts from one artist. Choose one.',
  'ai.clarify.singleTrack': 'Discover starts from one song. Choose one.',
  'ai.clarify.trackCount': 'Playlists can have up to {limit} songs.',
  'ai.clarify.ordering':
    'Blendify can’t reliably order songs this way. Choose an order instead:',
  'ai.clarify.unknownGenres':
    'Blendify doesn’t recognize these genres: {names}. Try another name.',
  'ai.clarify.ambiguousGenres':
    'These genres are too broad for one mix: {names}. Name a more specific genre or style.',
  'ai.clarify.conflictingRegions':
    'A playlist can use one region, and your request names more than one: {names}. Edit it to keep one region.',
  'ai.clarify.unknownRegion':
    'Blendify can’t limit results to {names}. Edit your request with another region or without one.',
  'ai.clarify.regionNotSupported':
    'A region ({names}) only refines artists Blendify discovers, not artists you chose. Ask for music like that artist or remove the region.',
  'ai.clarify.femaleVocalsNotSupported':
    'Female vocals only refine artists Blendify discovers, not artists you chose. Ask for music like that artist or remove the vocals filter.',
  'ai.clarify.invalidReleaseRange':
    'That period ({names}) ends before it starts. Tell me the years again.',
  'ai.option.discoverSimilarFiltered': 'Discover similar artists with that filter',
  'ai.clarify.invalidDuration':
    'That duration doesn’t work. Ask for a length of at least one minute.',
  'ai.clarify.optionsLabel': 'Choose an option',
  'ai.clarify.orEdit': 'Or edit your request and submit it again.',
  'ai.clarify.edit': 'Edit your request and submit it again.',
  'ai.option.useArtists': 'Use only the artists',
  'ai.option.useGenres': 'Use only the genres',
  'ai.option.useSong': 'Use only the song',
  'ai.option.discoverSimilar': 'Discover similar artists from that region',
  'ai.option.mixArtists': 'Mix these artists instead',
  'ai.option.keepSeed': 'Start from {name}',
  'ai.option.trackCount': 'Use {count} songs',
  'ai.category.duration': 'Length',
  'ai.category.era': 'Era',
  'ai.category.energy': 'Energy',
  'ai.category.mood': 'Mood',
  'ai.category.activity': 'Activity',
  'ai.category.tempo': 'Tempo',
  'ai.category.progression': 'Progression',
  'ai.category.artist_attribute': 'Artist details',
  'ai.category.genre_exclusion': 'Genre exclusion',
  'ai.category.other': 'Other',
  'ai.summary.title': 'Here’s what Blendify understood',
  'ai.summary.subtitle':
    'Check these settings. Edit your request if something is off.',
  'ai.summary.contextSubtitle': 'The request used to create this preview.',
  'ai.summary.basedOn': 'Based on',
  'ai.summary.genres': 'Genres',
  'ai.summary.region': 'Region',
  'ai.summary.vocals': 'Vocals',
  'ai.summary.femaleVocals': 'Female',
  'ai.summary.era': 'Era',
  'ai.summary.versions': 'Versions',
  'ai.summary.songs': 'Songs',
  'ai.summary.duration': 'Length',
  'ai.summary.durationValue': 'About {minutes} min',
  'ai.summary.mood': 'Mood',
  'ai.mood.happy': 'Happy',
  'ai.mood.calm': 'Calm',
  'ai.mood.energetic': 'Energetic',
  'ai.mood.sad': 'Sad',
  'ai.mood.romantic': 'Romantic',
  'ai.mood.angry': 'Angry',
  'ai.mood.dark': 'Dark',
  'ai.mood.nostalgic': 'Nostalgic',
  'ai.mood.dreamy': 'Dreamy',
  'ai.summary.avoiding': 'Avoiding',
  'ai.summary.trackBy': '{title} by {artist}',
  'ai.summary.unmet': 'Not used',
  'ai.summary.unmetHint':
    'These details aren’t supported yet, so they won’t affect this playlist.',
  'ai.editRequest': 'Edit request',
  'ai.startOver': 'Start over',
  'ai.createPlaylist': 'Create preview',
  'ai.createHint': 'Blendify will create a preview of your playlist.',
  'ai.cancelEdit': 'Cancel editing',
  'ai.restoring': 'Loading your request…',
  'ai.error.restoreFailed': 'Couldn’t load your previous request. Try again, or submit it again.',
  'ai.generating.title': 'Creating your playlist…',
  'ai.generating.hint': 'Finding music for your request',
  'ai.generating.stalled': 'This is taking longer than usual.',
  'ai.generating.checkAgain': 'Check again',
  'ai.result.eyebrow': 'Playlist preview',
  'ai.result.titleLabel': 'Playlist title',
  'ai.result.editTitle': 'Edit title',
  'ai.result.doneEditingTitle': 'Done',
  'ai.result.previewNote': 'This is a preview. It isn’t saved to Spotify.',
  'ai.result.durationRequested': 'about {minutes} min requested',
  'ai.unmet.title': 'Some preferences couldn’t be fully applied',
  'ai.unmet.trackCount': 'You asked for {requested} songs; this playlist has {actual}.',
  'ai.unmet.duration': 'You asked for about {requested} min; this playlist runs {actual}.',
  'ai.moodNotApplied.title': 'Not applied',
  'ai.moodNotApplied.seed':
    'This playlist is built from the artists or song you named. Mood is currently used only to choose genres when no genre is specified.',
  'ai.moodNotApplied.explicitGenre':
    'You specified a genre. Mood is currently used only to choose genres when no genre is specified.',
  'ai.generationError.title': 'Couldn’t create your playlist',
  'ai.generationError.seedNotFound': 'Blendify couldn’t find {names} on Spotify.',
  'ai.generationError.seedNotFoundGeneric': 'Blendify couldn’t find one of the artists or songs you named on Spotify.',
  'ai.generationError.seedNotFoundHint': 'Check the spelling in your request and review it again.',
  'ai.generationError.spotifyUnavailable': 'Spotify isn’t responding right now. Try again in a few minutes.',
  'ai.generationError.discoveryUnavailable': 'Related-music data isn’t available right now. Try again in a few minutes.',
  'ai.generationError.interrupted': 'Creating your playlist was interrupted. Try again.',
  'ai.generationError.failed': 'Couldn’t finish creating your playlist. Try again.',
  'ai.destination.spotifyTitle': 'Save to Spotify',
  'ai.destination.spotifyHint':
    'Blendify will create a private playlist with this title in your Spotify account.',
  'ai.destination.spotifyHintLibrary':
    'Blendify will create a private playlist with this title in your Spotify account and add it to your Library.',
  'ai.destination.save': 'Save to Spotify',
  'ai.destination.saving': 'Saving to Spotify…',
  'ai.destination.saved': 'Saved to Spotify',
  'ai.destination.savedHint': 'The playlist is now in your Spotify account.',
  'ai.destination.savedHintLibrary':
    'The playlist is now in your Spotify account and your Library.',
  'ai.destination.incompleteTitle': 'Couldn’t finish saving to Spotify',
  'ai.destination.failed': 'Couldn’t save the playlist to Spotify. Try again.',
  'ai.destination.outcomeUnknown':
    'We couldn’t confirm whether the playlist was saved. Check your Spotify account: it may already be there.',
  'ai.destination.reconnect':
    'Spotify needs you to connect again before saving this playlist. The preview stays here.',
  'ai.refine.open':
    'Refine playlist',
  'ai.refine.openHint':
    'Change this preview before you save it. Nothing changes until you apply the proposal.',
  'ai.refine.title':
    'Refine playlist',
  'ai.refine.label':
    'What would you like to change?',
  'ai.refine.hint':
    'Describe the change in your own words. Blendify shows the proposed playlist before anything changes.',
  'ai.refine.placeholder':
    'For example: make it less mainstream and remove Coldplay',
  'ai.refine.required':
    'Describe what you’d like to change first.',
  'ai.refine.examplesLabel':
    'Try an example',
  'ai.refine.example.lessMainstream':
    'Make it less mainstream',
  'ai.refine.example.removeArtist':
    'Remove Coldplay',
  'ai.refine.example.keepFirst':
    'Keep the first five songs',
  'ai.refine.example.trackCount':
    'Make it 20 songs',
  'ai.refine.submit':
    'Propose changes',
  'ai.refine.refining':
    'Refining playlist…',
  'ai.refine.cancel':
    'Cancel',
  'ai.refine.keepHint':
    'Select songs below to keep them in their current position.',
  'ai.refine.keepSelectedOne': '1 song selected to keep',
  'ai.refine.keepSelectedMany': '{count} songs selected to keep',
  'ai.refine.keptAlreadyOne': '1 song already kept in place',
  'ai.refine.keptAlreadyMany': '{count} songs already kept in place',
  'ai.refine.keepLabel':
    'Keep',
  'ai.refine.keepTrack':
    'Keep “{track}” in place',
  'ai.refine.kept':
    'Kept',
  'ai.refine.keptTrack':
    '“{track}” is kept in place by an earlier change',
  'ai.refine.applied':
    'Changes applied. This is now your current playlist.',
  'ai.refine.dismissed':
    'Your current playlist is unchanged.',
  'ai.refine.pendingDestination':
    'Finish or dismiss the current refinement before saving this playlist.',
  'ai.refine.review.title':
    'Proposed changes',
  'ai.refine.review.settingsOnlySubtitle':
    'No songs would change. Apply to save these settings, and Blendify will follow them in your next changes.',
  'ai.refine.review.unappliedMoodSubtitle':
    'No songs would change, because this mood isn’t used to choose songs. Apply to keep it in your request.',
  'ai.refine.review.subtitle':
    'Nothing has changed yet. Apply these changes to update your playlist, or cancel to keep your existing playlist.',
  'ai.refine.review.apply':
    'Apply changes',
  'ai.refine.review.applying':
    'Applying changes…',
  'ai.refine.review.cancel':
    'Cancel',
  'ai.refine.review.dismissing':
    'Discarding…',
  'ai.refine.review.proposedPlaylist':
    'Proposed playlist',
  'ai.refine.review.proposedTrackList':
    'Songs in the proposed playlist',
  'ai.refine.review.notApplied':
    'Not applied',
  'ai.refine.review.notAppliedHint':
    'These parts of your refinement aren’t supported, so they weren’t applied.',
  'ai.refine.diff.settings':
    'Settings',
  'ai.refine.diff.noSongChanges':
    'Your current songs stay the same.',
  'ai.refine.diff.tracks':
    'Playlist',
  'ai.refine.diff.to':
    'changed to',
  'ai.refine.diff.added':
    'Added',
  'ai.refine.diff.removed':
    'Removed',
  'ai.refine.diff.moved':
    'Moved',
  'ai.refine.diff.retained':
    'Retained',
  'ai.refine.diff.replacements':
    'Replacements',
  'ai.refine.diff.kept':
    'Kept in place',
  'ai.refine.diff.songCount':
    'Songs',
  'ai.refine.diff.length':
    'Length',
  'ai.refine.diff.movedFrom':
    'Moved from position {from} to {to}',
  'ai.refine.diff.addedItems':
    'Added: {items}',
  'ai.refine.diff.removedItems':
    'Removed: {items}',
  'ai.refine.diff.notSet':
    'Not set',
  'ai.refine.diff.noMood':
    'No mood',
  'ai.refine.diff.defaultOrder':
    'Default order',
  'ai.refine.diff.details':
    'Show song changes',
  'ai.refine.field.kind':
    'Playlist type',
  'ai.refine.field.artists':
    'Artists',
  'ai.refine.field.genres':
    'Genres',
  'ai.refine.field.seedTracks':
    'Starting song',
  'ai.refine.field.excludeArtists':
    'Avoiding artists',
  'ai.refine.field.excludeTracks':
    'Avoiding songs',
  'ai.refine.kind.artist_mix':
    'Artist mix',
  'ai.refine.kind.genre_mix':
    'Genre mix',
  'ai.refine.kind.discover_artist':
    'Discover from an artist',
  'ai.refine.kind.discover_track':
    'Discover from a song',
  'ai.refine.failed.title':
    'Couldn’t prepare these changes',
  'ai.refine.failed.hint':
    'Your current playlist hasn’t changed.',
  'ai.refine.dismiss':
    'Dismiss',
  'ai.refine.clarify.title':
    'This change needs another try',
  'ai.refine.tryAgain':
    'Try a different refinement',
  'ai.refine.continue':
    'Continue with current playlist',
  'ai.refine.unchanged.title':
    'No changes needed',
  'ai.refine.unchanged.body':
    'Your playlist and settings already match that request, so Blendify didn’t change anything.',
  'ai.refine.clarify.conflicting':
    'Some of these changes contradict each other. Try a different refinement.',
  'ai.refine.clarify.conflictingNamed':
    'These changes contradict each other or the songs you’re keeping: {names}.',
  'ai.refine.clarify.conflictingLimit':
    'The songs you’re keeping don’t fit in a playlist of {limit} songs.',
  'ai.refine.clarify.outOfRange':
    'This playlist has {limit} songs, so Blendify can’t keep a song beyond that position.',
  'ai.refine.clarify.ambiguous':
    'Blendify needs more detail to make this change. Give an exact number of songs or minutes, or name what to add, remove or keep.',
  'ai.refine.clarify.unsupported':
    'Blendify can’t make this kind of change yet. Try a different refinement.',
  'ai.refine.clarify.genreExclusion':
    'Blendify can’t reliably exclude songs by genre yet, so it didn’t change your playlist. Name artists or songs to leave out, or choose the genres you want instead.',
  'ai.refine.clarify.unsupportedNamed':
    'Blendify can’t make these changes yet: {items}. Try a different refinement.',
  'ai.refine.clarify.notARefinement':
    'That doesn’t look like a change to this playlist. Say what to add, remove or keep.',
  'ai.refine.clarify.mixedSeeds':
    'A playlist starts from one kind of starting point at a time: artists, songs or genres. Try a refinement that uses only one of them.',
  'ai.refine.clarify.ordering':
    'Blendify can’t order songs this way. Ask for Artist A–Z, Song title A–Z or Random order instead.',
  'ai.refine.clarify.artistNotKept':
    'There are no songs by {names} in the current playlist to keep.',
  'ai.refine.clarify.singleArtist':
    'Discover starts from one artist. Try a refinement that names just one, or ask for a mix instead.',
  'ai.refine.clarify.singleTrack':
    'Discover starts from one song. Try a refinement that names just one.',
  'ai.refine.clarify.tooManyArtists':
    'A mix can use up to {limit} artists, and this change would use {count}. Try a refinement with fewer artists.',
  'ai.refine.clarify.tooManyGenres':
    'A mix can use up to {limit} genres, and this change would use {count}. Try a refinement with fewer genres.',
  'ai.refine.error.inProgress':
    'This playlist is already being refined. Wait a moment and try again.',
  'ai.refine.error.limit':
    'This playlist can’t be refined any further. Save it as it is or start over.',
  'ai.refine.error.superseded':
    'This playlist changed while Blendify was reading your refinement. Try again.',
  'ai.refine.error.unavailable':
    'This playlist was already saved or transferred, so it can’t be refined. Start over to create another version.',
  'ai.refine.error.pending':
    'Another change to this playlist is waiting for your review. Apply or dismiss it before refining again.',
  'ai.refine.error.stale':
    'That proposal is no longer current. Blendify loaded the latest version of your playlist.',
  'ai.refine.error.generic':
    'Couldn’t refine the playlist. Try again.',
  'ai.refine.error.settle':
    'Couldn’t update the playlist. Try again.',
  'runStatus.label':
    'Playlist creation',
  'runStatus.active.mix':
    'Creating your Mix',
  'runStatus.active.discover':
    'Creating your Discover playlist',
  'runStatus.succeeded.mix':
    'Your Mix is ready',
  'runStatus.succeeded.discover':
    'Your Discover playlist is ready',
  'runStatus.failed.mix':
    'Couldn’t create your Mix',
  'runStatus.failed.discover':
    'Couldn’t create your Discover playlist',
  'runStatus.busy.mix':
    'Wait for your Mix to finish before creating another playlist.',
  'runStatus.busy.discover':
    'Wait for your Discover playlist to finish before creating another playlist.',
  'runStatus.viewProgress':
    'View progress',
  'runStatus.viewPlaylist':
    'View playlist',
  'runStatus.viewDetails':
    'View details',
  'runStatus.dismiss':
    'Close',
  'home.title': 'What do you want to create?',
  'home.subtitle':
    'Choose where to start. Without connecting Spotify, the result is temporary and Blendify doesn’t save it.',
  'home.actionsLabel': 'Ways to create',
  'home.mixDescription': 'Combine artists or genres into one playlist.',
  'home.discoverDescription': 'Start with one artist or song and explore related music.',
  'home.aiDescription': 'Describe the playlist you have in mind.',
  'home.connectTitle': 'Want to save playlists straight to Spotify?',
  'home.connectBody':
    'Connect Spotify to save private playlists to your account, keep a Library and see your stats. The options above work without connecting.',
  'spotifyPreview.generate':
    'Generate preview',
  'spotifyPreview.generating':
    'Generating…',
  'spotifyPreview.generateNew':
    'Generate new preview',
  'spotifyPreview.working':
    'Generating your preview',
  'spotifyPreview.leaveNote':
    'You can browse other sections while this runs. Nothing is saved to Spotify until you choose Save to Spotify. Keep this tab open until the preview is ready.',
  'spotifyPreview.eyebrow':
    'Preview · not saved yet',
  'spotifyPreview.temporary':
    'This preview is temporary and isn’t saved yet. No playlist is created in your Spotify account until you choose Save to Spotify.',
  'previewExpiry.minutes': 'Expires in {minutes} min',
  'previewExpiry.underOneMinute': 'Expires in less than a minute',
  'previewExpiry.expired': 'This preview has expired. Create a new one to continue.',
  'previewExpiry.aiSpotifyHint': 'You can keep listening, but it can no longer be saved or refined.',
  'previewExpiry.aiGuestHint': 'It can no longer be refined or transferred.',
  'previewExpiry.aiGuestNoTransferHint': 'It can no longer be refined.',
  'spotifyPreview.readyAnnouncement':
    'Preview ready, not saved yet',
  'spotifyPreview.titleRequired':
    'Add a title to save this playlist.',
  'spotifyPreview.recreateNote':
    'Changing these settings creates a new preview. This one stays here until the new one is ready.',
  'spotifyPreview.confirming':
    'Confirming whether the playlist was saved to Spotify…',
  'spotifyPreview.confirmingShort':
    'Confirming…',
  'spotifyPreview.confirmingPaused':
    'Blendify hasn’t been able to confirm the save yet. Check the status again, and don’t save it again until you know the result.',
  'spotifyPreview.checkStatus':
    'Check status',
  'spotifyPreview.expiredTitle':
    'This preview expired',
  'spotifyPreview.expired':
    'Previews are kept for about 30 minutes and this one is gone. You can generate it again with the same settings, but the songs may be different.',
  'spotifyPreview.unavailableTitle':
    'This preview is no longer available',
  'spotifyPreview.unavailableMaybeSaved':
    'Blendify can no longer find this preview or confirm whether it was saved. If you were saving it, check your playlists in Spotify before generating again. A new preview may have different songs.',
  'spotifyPreview.lost':
    'Blendify can no longer find this preview. You can generate it again with the same settings, but the songs may be different.',
  'spotifyPreview.generateAgain':
    'Generate again',
  'spotifyPreview.regenerationFailed':
    'Couldn’t generate a new preview. This one is still available.',
  'spotifyPreview.replaceTitle':
    'Replace the unsaved preview?',
  'spotifyPreview.replaceBody.mix':
    'Your Mix preview isn’t saved to Spotify. Generating this playlist will discard it.',
  'spotifyPreview.replaceBody.discover':
    'Your Discover preview isn’t saved to Spotify. Generating this playlist will discard it.',
  'spotifyPreview.replaceConfirm':
    'Replace preview',
  'spotifyPreview.replaceCancel':
    'Keep preview',
  'spotifySave.reason.outcomeUnknown':
    'Spotify didn’t confirm whether the playlist was created, so it may exist in your account. Check Spotify. Blendify won’t try to save it again from here.',
  'spotifySave.reason.tracksIncomplete':
    'The playlist exists on Spotify, but some songs may be missing. Open it in Spotify to check which songs were added.',
  'spotifySave.reason.libraryNotSaved':
    'The playlist is on Spotify with all its songs, but Blendify couldn’t add it to your Library.',
  'spotifySave.reason.interrupted':
    'Saving was interrupted before Blendify could confirm it. The playlist may exist in your Spotify account, so check there before generating again.',
  'runStatus.preview.mix':
    'Your Mix preview is ready · not saved',
  'runStatus.preview.discover':
    'Your Discover preview is ready · not saved',
  'runStatus.saving.mix':
    'Saving your Mix to Spotify',
  'runStatus.saving.discover':
    'Saving your Discover playlist to Spotify',
  'runStatus.confirming.mix':
    'Confirming your Mix was saved',
  'runStatus.confirming.discover':
    'Confirming your Discover playlist was saved',
  'runStatus.saved.mix':
    'Your Mix is saved to Spotify',
  'runStatus.saved.discover':
    'Your Discover playlist is saved to Spotify',
  'runStatus.expired.mix':
    'Your Mix preview expired',
  'runStatus.expired.discover':
    'Your Discover preview expired',
  'runStatus.viewPreview':
    'View preview',
  'restricted.title':
    'Creating playlists requires authorized Spotify access',
  'restricted.guestBody':
    'Right now Blendify only creates playlists for Spotify accounts authorized for this integration. If yours is one of them, connect it to continue. If you already have a Blendify account, connecting also lets you delete it.',
  'restricted.accountBody':
    'The Spotify account you connected isn’t authorized to create playlists in Blendify. You can log out or disconnect Spotify from the account menu.',
  'restricted.landingNote':
    'Creating playlists currently requires a Spotify account authorized for Blendify.',
  'restricted.accessIntro':
    'Creating playlists in Blendify currently requires a Spotify account authorized for this integration.',
  'restricted.accessWithoutBody':
    'You can read about Blendify, but you can’t create playlists without an authorized Spotify account.',
  'restricted.accessWithBody':
    'Creating playlists, saving them to your Spotify account, using your Library and seeing your stats require an account enabled for this integration.',
  'restricted.authRestricted':
    'This Spotify account isn’t enabled to connect with Blendify. Spotify currently limits which accounts can connect to this integration.',
  'restricted.authDenied':
    'You didn’t finish connecting your Spotify account. You can try again.',
  'restricted.authFailed':
    'We couldn’t connect to Spotify. Try again in a moment.',
  'nav.createSection': 'Create',
  'nav.mix': 'Mix',
  'nav.libraryPlaylists': 'Playlists',
  'nav.createMenu': 'Create sections',
  'nav.libraryMenu': 'Library sections',
  'account.connectedWithSpotify': 'Connected with Spotify',
  'landing.waysTitle': 'Ways to start',
  'landing.exampleNote': 'An illustrative blend. Not affiliated with the artists named.',
  'home.mixLimit': 'Up to {artists} artists or {genres} genres',
  'home.discoverLimit': 'One artist or one song',
  'home.subtitleSpotify': 'Start from music you already love. You always see a preview first, and no playlist is created in your Spotify account until you save it.',
  'home.recentTitle': 'Recently saved',
  'home.recentViewAll': 'View Library',
  'home.resumeAi': 'Your Create with AI request',
  'home.resumeAiAction': 'Continue',
  'reuse.loaded':
    'These settings come from a saved recipe. Nothing is generated until you ask.',
  'reuse.startFresh': 'Start without this recipe',
  'reuse.loading': 'Loading the saved recipe…',
  'reuse.unavailable': 'This recipe isn’t available.',
  'reuse.unavailableHint':
    'It may have been removed from Blendify, or it belongs to another account.',
  'reuse.error': 'The recipe couldn’t be loaded.',
  'reuse.retry': 'Try again',
  'reuse.genreUnavailable': 'No longer available',
  'reuse.exclusions': 'Left out',
  'reuse.removeExclusion': 'Remove {name}',
  'reuse.durationActive':
    'Target length is {minutes} minutes. The song count is the pool used to reach that length.',
  'reuse.useSongCount': 'Use the song count instead',
  'reuse.durationCleared': 'Target length removed. The song count is now the limit.',
  'reuse.durationResult': 'The playlist was fitted to about {minutes} minutes.',
  'reuse.omittedSeeds': 'Couldn’t use {names}. The playlist includes only what resolved.',
} as const

export type MessageKey = keyof typeof en
