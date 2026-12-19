import { MUSIC_REGION_NAMES } from '@melofuse/contracts'

export const en = {
  'brand.tagline': 'Fuse the music you love into new playlists.',
  'brand.description':
    'Mix the artists and genres you love, or start from a song and see where it takes you.',
  'brand.descriptionWithAi':
    'Mix artists or genres, follow a song somewhere new, or just tell us what you want to hear.',
  'nav.logOut': 'Log out',
  'nav.deleteAccount': 'Disconnect Spotify and delete account…',
  'account.delete.title': 'Disconnect Spotify and delete your Melofuse account?',
  'account.delete.body':
    'Melofuse deletes your account and everything it stores for you: your profile, your Spotify access, your Melofuse library and your usage stats. To use Melofuse again you will connect Spotify from scratch.',
  'account.delete.spotifyNote':
    'Your Spotify account and the playlists already saved there are not touched. Melofuse stays in your list of authorized apps until you remove it at spotify.com/account/apps.',
  'account.delete.confirm': 'Disconnect and delete',
  'account.delete.working': 'Disconnecting…',
  'account.delete.error':
    'We couldn’t finish disconnecting your account. Please try again.',
  'reconnect.expired':
    'Your Spotify connection is no longer valid. Reconnect to keep using Melofuse.',
  'account.delete.sessionExpired':
    'Your session expired, so we couldn’t confirm that your account was deleted. Sign in again to finish disconnecting.',
  'account.delete.signIn': 'Sign in with Spotify',
  'nav.account': 'Account menu',
  'nav.discover': 'Discover',
  'nav.library': 'Library',
  'nav.stats': 'Stats',
  'nav.main': 'Main menu',
  'nav.appHome': 'Melofuse home',
  'nav.skipToContent': 'Skip to content',
  'playlist.name.mix': 'Melofuse · Mix · {seeds}',
  'playlist.name.mixEmpty': 'Melofuse · Mix',
  'playlist.name.discover': 'Melofuse · Discover · {seed}',
  'playlist.name.discoverFallback': 'Discover',
  'playlist.description.empty': 'Made with Melofuse.',
  'playlist.description.one': 'Made with Melofuse from {name}.',
  'playlist.description.two': 'Made with Melofuse from {first} and {second}.',
  'playlist.description.many':
    'Made with Melofuse from {first} and {count} more.',
  'playlist.discoverDescription.artist':
    'Inspired by {seed}. Made with Melofuse.',
  'playlist.discoverDescription.track':
    'Inspired by “{seed}” by {artist}. Made with Melofuse.',
  'lang.label': 'Language',
  'lang.en': 'EN',
  'lang.es': 'ES',
  'lang.pt': 'PT',
  'lang.enName': 'English',
  'lang.esName': 'Español',
  'lang.ptName': 'Português',
  'preferences.open': 'Preferences',
  'preferences.title': 'Preferences',
  'preferences.subtitle': 'Applies to everything you create in Melofuse.',
  'preferences.persistToLibrary': 'Save to Library',
  'preferences.persistToLibraryHint':
    'Keeps the recipe of each playlist you save, not its songs, as a Melofusion in your Library. Turn this off to save only to Spotify; your stats will still update.',
  'discover.title': 'Start with a song or artist you love',
  'discover.subtitle':
    'Pick one and we’ll follow it to the music around it.',
  'discover.modeArtist': 'Artist',
  'discover.modeTrack': 'Song',
  'discover.stepSeed': 'Starting point',
  'discover.stepDetails': 'How many songs',
  'discover.artist': 'Artist',
  'discover.track': 'Song',
  'discover.addArtist': 'Choose an artist first.',
  'discover.addTrack': 'Choose a song first.',
  'discover.needArtist': 'Choose an artist to continue.',
  'discover.needTrack': 'Choose a song to continue.',
  'discover.removeTrack': 'Remove {name}',
  'discover.workingHint': 'Following the thread to related songs…',
  'discover.failed': 'We couldn’t create your Fuselist. Try again.',
  'discover.noTracksFound':
    'We couldn’t find songs around this one. Try another starting point, or remove a filter.',
  'discover.resolveFailed':
    'Couldn’t find that song on Spotify. Try another one.',
  'create.title': 'What goes into your mix?',
  'create.subtitle':
    'Bring together the artists or the genres you love. We’ll find the songs.',
  'create.modeArtists': 'Artists',
  'create.modeGenres': 'Genres',
  'create.stepSource': 'Artists or genres',
  'create.generateCover': 'Add a cover image',
  'create.coverFailed': 'Couldn’t add the cover.',
  'create.artists': 'Artists',
  'create.genres': 'Genres',
  'create.refineResults': 'Filters',
  'create.refineResultsNone': 'Optional · No filters',
  'create.advanced': 'Advanced',
  'create.noFilters': 'No filters',
  'create.orderSummary': 'Order: {order}',
  'recipe.title': 'Your recipe',
  'recipe.emptyArtists': 'Your artists will come together here.',
  'recipe.emptyGenres': 'Your genres will come together here.',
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
  'create.mix.rarities': 'Deep cuts',
  'create.mixHint': 'Choose how familiar the songs should feel.',
  'create.mix.popular.hint': 'Lean toward the songs everyone knows.',
  'create.mix.balanced.hint':
    'The hits, with some deep cuts in between.',
  'create.mix.rarities.hint': 'Lean toward the songs you might have missed.',
  'create.order': 'Song order',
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
  'create.failed': 'We couldn’t create your Fuselist. Try again.',
  'create.failedTitle': 'We couldn’t create your Fuselist',
  'create.ready': 'Your Fuselist is ready',
  'create.createAnother': 'Create another',
  'create.adjustAndRecreate': 'Try different settings',
  'create.settings': 'Settings used',
  'create.showSettings': 'Show settings',
  'create.hideSettings': 'Hide settings',
  'create.summaryMore': '+{count} more',
  'create.workingHint': 'Finding songs that go well together…',
  'create.workingHintSlow':
    'Building the mix — this can take a little while…',
  'create.workingHintLong':
    'Still working — larger mixes usually take longer…',
  'create.workingHintVeryLong':
    'Still going — thanks for your patience…',
  'create.progressResolving': 'Gathering your picks',
  'create.progressMatching': 'Finding songs',
  'create.progressCount': '{current} of {total} songs',
  'create.nearCompleteTracks':
    'Added {count} of {requested} songs — almost the full amount.',
  'create.partialTracks':
    'Found {count} of {requested} songs. Try different artists, genres, or a broader Familiarity setting.',
  'create.noTracksFound':
    'We couldn’t find songs for this one. Try other artists or genres, or remove a filter.',
  'create.openSpotify': 'Open in Spotify',
  'create.copyLink': 'Copy link',
  'create.copied': 'Copied',
  'preview.publishedPlayer': 'Listen to your playlist',
  'preview.modeLabel': 'Listen',
  'preview.modeHere': 'Listen here',
  'preview.modeDevice': 'Play on a device',
  'preview.playOnDevice': 'Play all',
  'preview.connectList': 'Play in Spotify',
  'preview.connectHint':
    'Plays on a Spotify Connect device. Spotify Premium required. Choose a device, then press Play — this does not open Spotify in a new tab.',
  'preview.show': 'Preview',
  'preview.hide': 'Hide preview',
  'preview.playSending': 'Sending to Spotify…',
  'preview.playOpened':
    'Sent to Spotify. If you don’t hear anything, check the device or press Play in Spotify.',
  'preview.playError': 'Couldn’t start playback. Try again.',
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
  'preview.deviceReady': 'Playing on {device}.',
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
  'search.error': 'Couldn’t search for artists. Try again.',
  'search.trackError': 'Couldn’t search for songs. Try again.',
  'search.empty': 'No artists found.',
  'search.trackEmpty': 'No songs found.',
  'search.added': 'Added',
  'search.homonymPosition': 'result {position} of {total} with this name',
  'errors.lastfmMissing':
    'Related-music suggestions aren’t available right now. Try again later.',
  'errors.discoveryUnavailable':
    'Music recommendations aren’t available right now.',
  'errors.discoveryRateLimited':
    'Music recommendations are limited right now. Try again in a few minutes.',
  'errors.lastfmSimilar':
    'Couldn’t load related music right now. Try again.',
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
    'Another Fuselist is still in the works. Wait for it to finish and try again.',
  'errors.capacityExceeded':
    'Melofuse is busy right now. Try again in {wait}.',
  'errors.capacityExceededLater':
    'Melofuse is busy right now. Try again later.',
  'errors.serviceUnavailable':
    'Melofuse is temporarily unavailable. Try again in {wait}.',
  'errors.serviceUnavailableLater':
    'Melofuse is temporarily unavailable. Try again later.',
  'errors.wait.oneSecond': 'about 1 second',
  'errors.wait.seconds': 'about {n} seconds',
  'errors.wait.oneMinute': 'about 1 minute',
  'errors.wait.minutes': 'about {n} minutes',
  'errors.wait.oneHour': 'about 1 hour',
  'errors.wait.hours': 'about {n} hours',
  'errors.spotifyLimit.spotifyWait':
    'Spotify is temporarily limiting requests from Melofuse and asked to wait {wait} before trying again.',
  'errors.spotifyLimit.estimate':
    'Spotify is temporarily limiting requests from Melofuse. Melofuse estimates {wait}, but it could take longer.',
  'errors.spotifyLimit.unknown':
    'Spotify is temporarily limiting requests from Melofuse. Try again later.',
  'errors.spotifyLimit.why':
    'Why am I seeing this?',
  'errors.spotifyLimit.hide':
    'Hide details',
  'errors.spotifyLimit.explanation':
    'Spotify limits how many requests apps can make within a period of time. Melofuse has temporarily reached that limit. This affects Melofuse’s Spotify integration, not your account. You don’t need to reconnect; try again later.',
  'errors.artistResolve':
    'Couldn’t match one of the selected artists on Spotify. Try searching for it instead.',
  'errors.artistResolveNamed':
    'Couldn’t find “{name}” on Spotify. Try searching for it instead.',
  'errors.trackResolveNamed':
    'Couldn’t find the song “{name}” on Spotify. Try another one.',
  'genre.searchPlaceholder': 'Search genres…',
  'genre.loadError': 'Couldn’t load genres. Try again.',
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
    'Each Melofusion keeps the recipe behind a playlist you saved, not necessarily its original songs.',
  'library.loading': 'Loading library…',
  'library.loadError': 'Couldn’t load your library.',
  'common.retry': 'Try again',
  'library.emptyTitle': 'No Melofusions yet',
  'library.emptyBody':
    'With “Save to Library” on, each playlist you save to Spotify leaves its recipe here as a Melofusion. The songs aren’t stored. You can change this in Preferences.',
  'library.emptyCta': 'Start mixing',
  'library.refresh': 'Check availability',
  'library.refreshError':
    'Couldn’t check availability. Try again in a bit.',
  'library.refreshHint':
    'Checks whether these playlists are still in your Spotify library. Your Melofusions don’t change.',
  'library.refreshChecked': 'Checked. {details}.',
  'library.refreshAvailable': '{count} still in your Spotify library',
  'library.refreshAbsent': '{count} not in your Spotify library',
  'library.refreshNotFound': '{count} not reachable on Spotify',
  'library.refreshStoppedLead': 'The check stopped early.',
  'library.refreshStoppedNone':
    'The check stopped early. Nothing new was confirmed, and your playlists kept their previous status.',
  'library.refreshConfirmed': '{count} confirmed in your Spotify library.',
  'library.refreshKeptRest': 'The rest kept their previous status.',
  'library.refreshKeptAll': 'Your playlists kept their previous status.',
  'library.refreshPartialLead': 'Some playlists couldn’t be confirmed.',
  'library.refreshKeptOne': '1 kept its previous status.',
  'library.refreshKeptMany': '{count} kept their previous status.',
  'library.refreshNone':
    'No playlists to check. Your Melofusions stay in Melofuse.',
  'library.searchPlaceholder': 'Search Melofusions…',
  'library.clearSearch': 'Clear search',
  'library.searchEmptyTitle': 'No Melofusions by that name',
  'library.searchEmptyBody': 'Try a different name or clear the search.',
  'library.showingCount': 'Showing {shown} of {total}',
  'library.loadMore': 'Show more',
  'library.confirmAction': 'Remove',
  'library.dismiss': 'Close',
  'library.deleteTitle': 'Remove from Melofuse?',
  'library.purgeTitle': 'Remove from Spotify?',
  'library.bulkPurgeTitle': 'Remove from Spotify?',
  'library.actionFailedTitle': 'That didn’t go through',
  'library.actionPartialTitle': 'Partially done',
  'stats.eyebrow': 'Stats',
  'stats.title': 'Your stats',
  'stats.subtitle':
    'The artists and genres you fuse most. They stay even if you clear your Library.',
  'stats.loading': 'Loading stats…',
  'stats.loadError': 'Couldn’t load stats.',
  'stats.emptyTitle': 'Your sound will show up here',
  'stats.emptyBody':
    'Create a few playlists and we’ll show you the artists and genres you come back to.',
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
  'library.selectHint': 'Select the Melofusions you want to remove.',
  'library.selectedCountOne': '1 selected',
  'library.selectedCountMany': '{count} selected',
  'library.selectItem': 'Select {name}',
  'library.editSelection': 'Select',
  'library.doneSelecting': 'Cancel',
  'library.working': 'Removing…',
  'library.bulkPurgeSelected': 'Remove {count} from Spotify',
  'library.bulkRemoveSelected': 'Remove {count} from Melofuse',
  'library.bulkRemoveTitle': 'Remove from Melofuse?',
  'library.bulkPurgeSelectedConfirm':
    'Remove {count} playlists from your Spotify library? They leave your library, with their songs untouched. Their Melofusions, recipes and covers stay in Melofuse.',
  'library.bulkRemoveSelectedConfirm':
    'Remove {count} Melofusions from Melofuse? This deletes their saved recipes and covers. Spotify is not changed.',
  'library.bulkPartialMelofuse':
    'Removed {affected} from Melofuse. {failed} left unchanged.',
  'library.bulkPartialSpotify':
    'Removed {affected} from your Spotify library. {failed} left unchanged.',
  'library.bulkPartialNone': 'Nothing was removed. {failed} left unchanged.',
  'library.actionNoneTitle': 'Nothing was removed',
  'library.selectionSpotifyMixed':
    '{eligible} of {selected} can be removed from Spotify. The others are not in your Spotify library or were not found there.',
  'library.selectionSpotifyNone':
    'None of the selected playlists can be removed from Spotify.',
  'library.bulkError': 'Couldn’t complete the selected action. Try again.',
  'library.availabilityAbsent': 'Not in your Spotify library',
  'library.availabilityNotFound': 'Not reachable on Spotify',
  'library.availabilityUnknown': 'Availability not verified',
  'library.openSpotify': 'Open in Spotify',
  'library.copy': 'Copy link',
  'library.copied': 'Copied',
  'library.more': 'More actions',
  'library.removeFromLibrary': 'Remove from Melofuse',
  'library.purgeSpotify': 'Remove from Spotify',
  'library.deleteConfirmActive':
    'Remove “{name}” from Melofuse? This deletes the saved Melofusion, with its recipe and cover. Spotify is not changed.',
  'library.purgeSpotifyConfirm':
    'Remove “{name}” from your Spotify library? The playlist leaves your library, with its songs untouched. Its Melofusion, recipe and cover stay in Melofuse.',
  'library.removeError':
    'We couldn’t remove this Melofusion. Try again.',
  'library.purgeSpotifyError':
    'Couldn’t remove the playlist from Spotify. Check your connection and try again.',
  'common.cancel': 'Cancel',
  'common.loading': 'Loading…',
  'common.close': 'Close',
  'create.coverHintArtists':
    'An original cover, made from the title.',
  'create.coverHintGenres': 'An original cover, made from the title.',
  'discover.coverHintArtist':
    'An original cover, made from the title.',
  'discover.coverHintTrack':
    'An original cover, made from the title.',
  'discover.summarySeed': 'based on {seed}',
  'create.estimateSongsOne': '≈ 1 song',
  'create.estimateSongs': '≈ {count} songs',
  'create.artistsEmpty': 'Search or paste up to {max} artists.',
  'create.pasteHint': 'One artist per line.',
  'create.suggestions': 'Suggestions',
  'create.suggestionsFor': 'Suggestions based on {name}',
  'create.suggestionsHint': 'Select one to add it.',
  'create.addSuggestion': 'Add {name}',
  'artist.viewOnLastfm': 'View {name} on Last.fm',
  'create.recreateNote':
    'Changing these settings creates a new playlist. The one you just made stays on Spotify.',
  'common.songsOne': '1 song',
  'common.songsMany': '{count} songs',
  'preview.showAll': 'Show all {count} songs',
  'curation.savedWithAnotherSelection': 'This playlist had already been sent to Spotify with a different selection of songs, for example from another tab. The songs below are the ones from that save.',
  'curation.edit': 'Edit songs',
  'curation.done': 'Done editing',
  'curation.removeTrack': 'Remove {track} by {artists}',
  'curation.lastTrack': 'A Fuselist needs at least one song.',
  'curation.removedOne': '1 song removed',
  'curation.removedMany': '{count} songs removed',
  'curation.undo': 'Undo',
  'curation.undoLabel': 'Undo removing {track}',
  'curation.restoreAll': 'Restore all',
  'curation.removedAnnouncement': 'Removed {track}. {songs} left.',
  'curation.undoneAnnouncement': '{track} is back in your Fuselist.',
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
    'Only enabled Spotify accounts can connect to Melofuse.',
  'landing.accessMore': 'Learn more',
  'stats.useCountOne': '1 playlist',
  'stats.useCountMany': '{count} playlists',
  'stats.overview': 'Overview',
  'nav.connectSpotify':
    'Connect Spotify',
  'landing.ctaGuest': 'Continue without Spotify',
  'landing.ctaOpenApp': 'Go to Melofuse',
  'spotifyRequired.library':
    'Connect Spotify to use your Library.',
  'spotifyRequired.stats':
    'Connect Spotify to see your stats.',
  'authError.restricted':
    'This Spotify account isn’t enabled to connect with Melofuse. Spotify currently limits which accounts can connect to this integration. You can keep using Melofuse without connecting Spotify.',
  'authError.denied':
    'You didn’t finish connecting your Spotify account. You can try again or keep using Melofuse without Spotify.',
  'authError.failed':
    'We couldn’t connect to Spotify. Try again in a moment. You can keep using Melofuse without Spotify in the meantime.',
  'authError.expired':
    'That connection attempt is no longer valid. Start a new one from Connect Spotify.',
  'authError.dismiss':
    'Dismiss',
  'authError.moreInfo':
    'More information',
  'spotifyAccess.title':
    'Spotify access',
  'spotifyAccess.intro':
    'This Spotify account isn’t enabled to connect with Melofuse. The limit comes from Spotify and applies to this account.',
  'spotifyAccess.whyTitle':
    'Why this happens',
  'spotifyAccess.whyBody':
    'Melofuse uses Spotify’s Personal Tier. In that tier, only Spotify accounts enabled for Melofuse can connect.',
  'spotifyAccess.retry':
    'Trying again with the same account does not remove that restriction.',
  'spotifyAccess.optionsTitle':
    'What you can do',
  'spotifyAccess.withoutTitle':
    'Without connecting Spotify',
  'spotifyAccess.withoutBody':
    'You can create playlists in Melofuse. Each one stays in this browser tab until you close the tab or create another. Song details still come from Spotify.',
  'spotifyAccess.withTitle':
    'With Spotify connected',
  'spotifyAccess.withBody':
    'Saving playlists to your Spotify account, using your Library and seeing your stats require an account enabled for this integration.',
  'spotifyAccess.privatePlaylists':
    'New playlists Melofuse saves to Spotify are created as private.',
  'spotifyAccess.otherAccount':
    'If you have another Spotify account that is already enabled for Melofuse, sign in to that account on Spotify and then connect it from Melofuse. Connecting again while this account stays signed in on Spotify repeats the same attempt.',
  'spotifyAccess.continue':
    'Continue in Melofuse',
  'spotifyRequired.dismiss':
    'Dismiss',
  'common.opensNewTab':
    '(opens in a new tab)',
  'create.leaveNoteGuest':
    'Keep this page open until your Fuselist is ready. If you leave, we’ll stop and nothing is saved.',
  'leaveGuard.title': 'Leave before your Fuselist is ready?',
  'leaveGuard.body':
    'If you leave, we’ll stop here and this Fuselist won’t be saved.',
  'leaveGuard.leave': 'Leave',
  'leaveGuard.stay': 'Stay on this page',
  'create.recreateNoteGuest':
    'Changing these settings creates a new Fuselist that replaces the one shown here.',
  'guestResult.temporary':
    'This Fuselist is temporary. It stays in this browser tab until you close the tab, create another one or connect Spotify.',
  'attribution.lastfm':
    'Powered by AudioScrobbler and Last.fm',
  'attribution.lastfmTerms':
    'Last.fm API terms',
  'attribution.spotify':
    'Content from Spotify',
  'guestResult.trackList':
    'Songs in this Fuselist',
  'guestResult.openTrackInSpotify':
    'Open {track} by {artists} in Spotify',
  'guestResult.openArtworkInSpotify':
    'Open cover artwork source in Spotify',
  'footer.privacy':
    'Privacy',
  'footer.terms':
    'Terms',
  'footer.nonAffiliation':
    'Melofuse is an independent project. It is not affiliated with, sponsored by or endorsed by Spotify.',
  'terms.connectTitle':
    'Before you connect Spotify',
  'terms.connectIntro':
    'To create your Melofuse account you need to accept the Terms of Use (version {version}). Nothing is created unless you accept.',
  'terms.gateEyebrow':
    'Terms of Use',
  'terms.gateTitle':
    'Accept the Terms of Use to continue',
  'terms.gateIntro':
    'Using Melofuse requires accepting the current Terms of Use (version {version}). If they changed since you last accepted them, you need to accept the new version to keep going.',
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
    'To create a Melofuse account you need to accept the Terms of Use first. Connect Spotify again and accept them when asked.',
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
    'Fuse again',
  'transfer.errorInvalid':
    'This playlist can no longer be transferred. Create it again to transfer it.',
  'transfer.errorExpired':
    'The transfer option for this playlist expired. Create the playlist again to transfer it.',
  'transfer.errorRejected':
    'Soundiiz couldn’t accept this playlist. Try creating a different one.',
  'transfer.errorUnavailable':
    'Soundiiz isn’t responding right now. Try again in {wait}.',
  'transfer.errorUnavailableLater':
    'Soundiiz isn’t responding right now. Try again later.',
  'errors.catalogUnavailable':
    'The music catalog is temporarily unavailable. Try again in a few minutes.',
  'errors.spotifyReauthRequired':
    'Your Spotify connection is no longer valid. Connect Spotify again to continue.',
  'errors.spotifyUnavailable':
    'Melofuse couldn’t communicate properly with Spotify. Try again.',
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
    'Your Discover Fuselist wasn’t finished',
  'errors.invalidGenerationResponse':
    'Something didn’t come through right. Try again.',
  'create.generateGuest': 'Create Fuselist',
  'create.generatingGuest': 'Creating…',
  'create.generateNewGuest': 'Fuse again',
  'create.workingGuest': 'Melofusing your songs',
  'create.workingHintGuest': 'Finding songs that go well together…',
  'discover.workingHintGuest': 'Following the thread to related songs…',
  'create.readyGuest': 'Your Fuselist is ready',
  'create.failedTitleGuest': 'We couldn’t create your Fuselist',
  'nav.ai': 'Create with AI',
  'nav.aiShort': 'AI',
  'ai.eyebrow': 'Create with AI',
  'ai.title': 'What do you want to hear?',
  'ai.subtitle':
    'Name artists, a song or genres, and add whatever matters: size, familiarity, era, region or music to avoid. You’ll see what we understood before we create anything.',
  'ai.requestTitle': 'Your request',
  'ai.promptLabel': 'Playlist request',
  'ai.promptPlaceholder':
    'For example: 25 British indie rock songs from 2000 to 2015, no Oasis, shuffled',
  'ai.promptHint': 'Press Ctrl+Enter or ⌘+Enter to submit.',
  'ai.promptRequired': 'Tell us what you want to hear first.',
  'ai.suggestionsLabel': 'Try an example',
  'ai.suggestion.artists':
    '30 songs from Radiohead and Interpol, balancing hits and deeper cuts',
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
    'We couldn’t make sense of your request this time. Try again, or put it another way.',
  'ai.error.requestRejected':
    'We can’t use this request as written. Try putting it another way.',
  'ai.error.sessionExpired':
    'This session expired. Submit your request again to start a new one.',
  'ai.error.optionUnavailable':
    'That option is no longer available. We loaded the latest version of your request.',
  'ai.error.paused.title': 'Create with AI is temporarily paused',
  'ai.error.paused.wait':
    'You’ve reached the temporary Create with AI limit. You can try again in {wait}.',
  'ai.error.paused.later':
    'You’ve reached the temporary Create with AI limit. Try again in a few minutes.',
  'ai.error.paused.retryIn': 'Try again in {wait}',
  'ai.error.generic': 'Couldn’t read your request. Try again.',
  'ai.clarify.title': 'One thing to confirm',
  'ai.clarify.ambiguous':
    'Where should we start? Name at least one artist, song or genre.',
  'ai.clarify.unsupportedOnly':
    'We need a little more to go on. Add an artist, a song or a genre.',
  'ai.clarify.notAPlaylist':
    'That doesn’t look like a playlist request. Describe the music you want.',
  'ai.clarify.mixedSeeds':
    'We can start from artists, a song or genres, but only one of those at a time. Which should it be?',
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
    'We can’t reliably order songs that way. Pick an order instead:',
  'ai.clarify.unknownGenres':
    'We don’t recognize these genres: {names}. Try another name.',
  'ai.clarify.ambiguousGenres':
    'These genres are too broad for one mix: {names}. Name a more specific genre or style.',
  'ai.clarify.conflictingRegions':
    'A Fuselist can use one region, and your request names more than one: {names}. Edit it to keep one region.',
  'ai.clarify.unknownRegion':
    'We can’t limit results to {names}. Edit your request with another region, or without one.',
  'ai.clarify.regionNotSupported':
    'A region ({names}) only applies to artists we find for you, not to the ones you chose. Ask for music like that artist, or remove the region.',
  'ai.clarify.femaleVocalsNotSupported':
    'Female vocals only apply to artists we find for you, not to the ones you chose. Ask for music like that artist, or remove the vocals filter.',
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
  'ai.summary.title': 'Here’s what we heard',
  'ai.summary.subtitle':
    'Does it sound right? If not, edit your request.',
  'ai.summary.contextSubtitle': 'The request behind this Fuselist.',
  'ai.summary.contextSubtitlePublished': 'The request behind this playlist.',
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
    'We can’t use these details yet, so they won’t affect this Fuselist.',
  'ai.summary.unmetHintPublished':
    'We can’t use these details yet, so they won’t affect this playlist.',
  'ai.editRequest': 'Edit request',
  'ai.startOver': 'Start over',
  'ai.createPlaylist': 'Create Fuselist',
  'ai.createHint': 'You’ll see the songs before anything is saved.',
  'ai.cancelEdit': 'Cancel editing',
  'ai.restoring': 'Loading your request…',
  'ai.error.restoreFailed': 'Couldn’t load your previous request. Try again, or submit it again.',
  'ai.generating.title': 'Melofusing your songs…',
  'ai.generating.hint': 'Looking for the songs you described',
  'ai.generating.stalled': 'This is taking longer than usual.',
  'ai.generating.checkAgain': 'Check again',
  'ai.result.eyebrow': 'Your Fuselist',
  'ai.result.titleLabel': 'Playlist title',
  'ai.result.editTitle': 'Edit title',
  'ai.result.doneEditingTitle': 'Done',
  'ai.result.previewNote': 'This Fuselist isn’t saved to Spotify.',
  'ai.result.durationRequested': 'about {minutes} min requested',
  'ai.unmet.title': 'Some preferences couldn’t be fully applied',
  'ai.unmet.trackCount': 'You asked for {requested} songs; this Fuselist has {actual}.',
  'ai.unmet.trackCountPublished': 'You asked for {requested} songs; this playlist has {actual}.',
  'ai.unmet.duration': 'You asked for about {requested} min; this Fuselist runs {actual}.',
  'ai.unmet.durationPublished': 'You asked for about {requested} min; this playlist runs {actual}.',
  'ai.moodNotApplied.title': 'Not applied',
  'ai.moodNotApplied.seed':
    'This Fuselist starts from the artists or song you named. For now, we only use mood to pick genres when you don’t name one.',
  'ai.moodNotApplied.seedPublished': 'This playlist starts from the artists or song you named. For now, we only use mood to pick genres when you don’t name one.',
  'ai.moodNotApplied.explicitGenre':
    'You named a genre. For now, we only use mood to pick genres when you don’t name one.',
  'ai.generationError.title': 'We couldn’t create your Fuselist',
  'ai.generationError.seedNotFound': 'We couldn’t find {names} on Spotify.',
  'ai.generationError.seedNotFoundGeneric': 'We couldn’t find one of the artists or songs you named on Spotify.',
  'ai.generationError.seedNotFoundHint': 'Check the spelling in your request and review it again.',
  'ai.generationError.spotifyUnavailable': 'Spotify isn’t responding right now. Try again in a few minutes.',
  'ai.generationError.discoveryUnavailable': 'Related-music data isn’t available right now. Try again in a few minutes.',
  'ai.generationError.interrupted': 'We got cut off while creating your Fuselist. Try again.',
  'ai.generationError.failed': 'We couldn’t finish your Fuselist. Try again.',
  'ai.destination.spotifyTitle': 'Save to Spotify',
  'ai.destination.spotifyHint':
    'It’ll be a private playlist with this title in your Spotify account.',
  'ai.destination.spotifyHintLibrary':
    'It’ll be a private playlist with this title on Spotify, and a Melofusion in your Library.',
  'ai.destination.save': 'Save to Spotify',
  'ai.destination.saving': 'Saving to Spotify…',
  'ai.destination.saved': 'Saved to Spotify',
  'ai.destination.savedHint': 'It’s a playlist in your Spotify account now. Enjoy the listen.',
  'ai.destination.savedHintLibrary':
    'It’s a playlist in your Spotify account now, and a Melofusion in your Library.',
  'ai.destination.incompleteTitle': 'Couldn’t finish saving to Spotify',
  'ai.destination.failed': 'We couldn’t save the playlist to Spotify. Try again.',
  'ai.destination.outcomeUnknown':
    'We couldn’t confirm whether the playlist was saved. Check your Spotify account: it may already be there.',
  'ai.destination.reconnect':
    'Spotify needs you to connect again before saving this playlist. The selection stays here.',
  'ai.refine.open':
    'Fine-tune',
  'ai.refine.openHint':
    'Change anything you like before you save. Nothing changes until you apply it.',
  'ai.refine.title':
    'Fine-tune your Fuselist',
  'ai.refine.label':
    'What would you like to change?',
  'ai.refine.hint':
    'Say it in your own words. You’ll see the new version before anything changes.',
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
    'Preview changes',
  'ai.refine.refining':
    'Fine-tuning…',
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
    'Done. Your Fuselist is up to date.',
  'ai.refine.dismissed':
    'Your Fuselist hasn’t changed.',
  'ai.refine.pendingDestination':
    'Apply or dismiss the proposed changes before saving.',
  'ai.refine.review.title':
    'Proposed changes',
  'ai.refine.review.settingsOnlySubtitle':
    'No songs would change. Apply to keep these settings, and we’ll follow them in your next changes.',
  'ai.refine.review.unappliedMoodSubtitle':
    'No songs would change, because this mood isn’t used to choose songs. Apply to keep it in your request.',
  'ai.refine.review.subtitle':
    'Nothing has changed yet. Apply the changes, or cancel to keep your existing Fuselist.',
  'ai.refine.review.apply':
    'Apply changes',
  'ai.refine.review.applying':
    'Applying changes…',
  'ai.refine.review.cancel':
    'Cancel',
  'ai.refine.review.dismissing':
    'Discarding…',
  'ai.refine.review.proposedPlaylist':
    'Proposed Fuselist',
  'ai.refine.review.proposedTrackList':
    'Songs in the proposed Fuselist',
  'ai.refine.review.notApplied':
    'Not applied',
  'ai.refine.review.notAppliedHint':
    'We can’t do these parts yet, so they weren’t applied.',
  'ai.refine.diff.settings':
    'Settings',
  'ai.refine.diff.noSongChanges':
    'Your current songs stay the same.',
  'ai.refine.diff.tracks':
    'Fuselist',
  'ai.refine.diff.to':
    'changed to',
  'ai.refine.diff.added':
    'Added',
  'ai.refine.diff.removed':
    'Removed',
  'ai.refine.diff.moved':
    'Moved',
  'ai.refine.diff.retained':
    'Unchanged',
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
    'Type',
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
    'Your Fuselist hasn’t changed.',
  'ai.refine.dismiss':
    'Dismiss',
  'ai.refine.clarify.title':
    'Let’s try that another way',
  'ai.refine.tryAgain':
    'Describe it differently',
  'ai.refine.continue':
    'Keep this Fuselist',
  'ai.refine.unchanged.title':
    'No changes needed',
  'ai.refine.unchanged.body':
    'Your Fuselist already matches that, so we didn’t change anything.',
  'ai.refine.clarify.conflicting':
    'Some of these changes contradict each other. Try describing them differently.',
  'ai.refine.clarify.conflictingNamed':
    'These changes contradict each other or the songs you’re keeping: {names}.',
  'ai.refine.clarify.conflictingLimit':
    'The songs you’re keeping don’t fit in a Fuselist of {limit} songs.',
  'ai.refine.clarify.outOfRange':
    'This Fuselist has {limit} songs, so we can’t keep a song beyond that position.',
  'ai.refine.clarify.ambiguous':
    'We need a bit more detail. Give an exact number of songs or minutes, or name what to add, remove or keep.',
  'ai.refine.clarify.unsupported':
    'We can’t make that kind of change yet. Try a different one.',
  'ai.refine.clarify.genreExclusion':
    'We can’t reliably leave songs out by genre yet, so nothing changed. Name the artists or songs to leave out, or choose the genres you do want.',
  'ai.refine.clarify.unsupportedNamed':
    'We can’t make these changes yet: {items}. Try something else.',
  'ai.refine.clarify.notARefinement':
    'That doesn’t sound like a change to this Fuselist. Tell us what to add, remove or keep.',
  'ai.refine.clarify.mixedSeeds':
    'We can start from artists, songs or genres, but only one of those at a time. Try a change that uses just one.',
  'ai.refine.clarify.ordering':
    'We can’t order songs that way. Ask for Artist A–Z, Song title A–Z or Random instead.',
  'ai.refine.clarify.artistNotKept':
    'There are no songs by {names} in this Fuselist to keep.',
  'ai.refine.clarify.singleArtist':
    'Discover starts from one artist. Name just one, or ask for a mix instead.',
  'ai.refine.clarify.singleTrack':
    'Discover starts from one song. Name just one.',
  'ai.refine.clarify.tooManyArtists':
    'A mix can use up to {limit} artists, and this change would use {count}. Try it with fewer artists.',
  'ai.refine.clarify.tooManyGenres':
    'A mix can use up to {limit} genres, and this change would use {count}. Try it with fewer genres.',
  'ai.refine.error.inProgress':
    'We’re already fine-tuning this Fuselist. Give it a moment and try again.',
  'ai.refine.error.limit':
    'This Fuselist has reached its fine-tuning limit. Save it as it is or start over.',
  'ai.refine.error.superseded':
    'This Fuselist changed while we were reading your request. Try again.',
  'ai.refine.error.unavailable':
    'This Fuselist was already saved or transferred, so it can’t be fine-tuned. Start over to create another one.',
  'ai.refine.error.pending':
    'There’s a change waiting for your review. Apply or dismiss it first.',
  'ai.refine.error.stale':
    'That proposal is out of date. We loaded the latest version of your Fuselist.',
  'ai.refine.error.generic':
    'We couldn’t fine-tune this Fuselist. Try again.',
  'ai.refine.error.settle':
    'We couldn’t update your Fuselist. Try again.',
  'runStatus.label':
    'Playlist creation',
  'runStatus.active.mix':
    'Creating your Mix',
  'runStatus.active.discover':
    'Creating your Discover Fuselist',
  'runStatus.succeeded.mix':
    'Your Mix is ready',
  'runStatus.succeeded.discover':
    'Your Discover Fuselist is ready',
  'runStatus.failed.mix':
    'Couldn’t create your Mix',
  'runStatus.failed.discover':
    'We couldn’t create your Discover Fuselist',
  'runStatus.busy.mix':
    'Wait for your Mix to finish before starting another.',
  'runStatus.busy.discover':
    'Wait for your Discover Fuselist to finish before starting another.',
  'runStatus.viewProgress':
    'View progress',
  'runStatus.viewPlaylist':
    'View playlist',
  'runStatus.viewDetails':
    'View details',
  'runStatus.dismiss':
    'Close',
  'home.welcome': 'Welcome, Melofuser.',
  'home.title': 'What are we fusing today?',
  'home.subtitle':
    'Choose where to start. Without connecting Spotify, the result is temporary and Melofuse doesn’t save it.',
  'home.actionsLabel': 'Ways to create',
  'home.mixDescription': 'Fuse the artists or genres you love.',
  'home.discoverDescription': 'Follow one artist or song to the music around it.',
  'home.aiDescription': 'Tell us what you want to hear.',
  'home.connectTitle': 'Want to save playlists straight to Spotify?',
  'home.connectBody':
    'Connect Spotify to save private playlists to your account, keep a Library and see your stats. The options above work without connecting.',
  'spotifyPreview.generate':
    'Create Fuselist',
  'spotifyPreview.generating':
    'Creating…',
  'spotifyPreview.generateNew':
    'Fuse again',
  'spotifyPreview.working':
    'Melofusing your songs',
  'spotifyPreview.leaveNote':
    'You can explore other sections in the meantime, just keep this tab open. Nothing is saved to Spotify until you choose Save to Spotify.',
  'spotifyPreview.eyebrow':
    'Fuselist · not saved yet',
  'spotifyPreview.temporary':
    'This Fuselist is temporary. It becomes a playlist in your Spotify account only when you choose Save to Spotify.',
  'previewExpiry.minutes': 'Expires in {minutes} min',
  'previewExpiry.underOneMinute': 'Expires in less than a minute',
  'previewExpiry.expired': 'This Fuselist has expired. Create a new one to continue.',
  'previewExpiry.aiSpotifyHint': 'You can keep listening, but it can no longer be saved or fine-tuned.',
  'previewExpiry.aiGuestHint': 'It can no longer be fine-tuned or transferred.',
  'previewExpiry.aiGuestNoTransferHint': 'It can no longer be fine-tuned.',
  'spotifyPreview.readyAnnouncement':
    'Your Fuselist is ready, not saved yet',
  'spotifyPreview.titleRequired':
    'Add a title to save this playlist.',
  'spotifyPreview.recreateNote':
    'Changing these settings creates a new Fuselist. This one stays here until the new one is ready.',
  'spotifyPreview.confirming':
    'Confirming whether the playlist was saved to Spotify…',
  'spotifyPreview.confirmingShort':
    'Confirming…',
  'spotifyPreview.confirmingPaused':
    'Melofuse hasn’t been able to confirm the save yet. Check the status again, and don’t save it again until you know the result.',
  'spotifyPreview.checkStatus':
    'Check status',
  'spotifyPreview.expiredTitle':
    'This Fuselist expired',
  'spotifyPreview.expired':
    'We keep unsaved Fuselists for about 30 minutes, and this one has expired. You can fuse it again with the same settings, but the songs may be different.',
  'spotifyPreview.unavailableTitle':
    'This Fuselist is no longer available',
  'spotifyPreview.unavailableMaybeSaved':
    'Melofuse can no longer find this selection or confirm whether it was saved. If you were saving it, check your playlists in Spotify before creating another one. A new selection may have different songs.',
  'spotifyPreview.lost':
    'We can’t find this Fuselist anymore. You can fuse it again with the same settings, but the songs may be different.',
  'spotifyPreview.generateAgain':
    'Fuse again',
  'spotifyPreview.regenerationFailed':
    'We couldn’t create a new Fuselist. This one is still here.',
  'spotifyPreview.replaceTitle':
    'Replace your unsaved Fuselist?',
  'spotifyPreview.replaceBody.mix':
    'Your Mix isn’t saved to Spotify yet. Creating this new one will discard it.',
  'spotifyPreview.replaceBody.discover':
    'Your Discover Fuselist isn’t saved to Spotify yet. Creating this new one will discard it.',
  'spotifyPreview.replaceConfirm':
    'Replace Fuselist',
  'spotifyPreview.replaceCancel':
    'Keep Fuselist',
  'spotifySave.reason.outcomeUnknown':
    'Spotify didn’t confirm whether the playlist was created, so it may exist in your account. Check Spotify. Melofuse won’t try to save it again from here.',
  'spotifySave.reason.tracksIncomplete':
    'The playlist exists on Spotify, but some songs may be missing. Open it in Spotify to check which songs were added.',
  'spotifySave.reason.libraryNotSaved':
    'The playlist is on Spotify with all its songs, but Melofuse couldn’t add it to your Library.',
  'spotifySave.reason.interrupted':
    'Saving was interrupted before Melofuse could confirm it. The playlist may exist in your Spotify account, so check there before creating another one.',
  'runStatus.preview.mix':
    'Your Mix is ready · not saved yet',
  'runStatus.preview.discover':
    'Your Discover Fuselist is ready · not saved yet',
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
    'Your unsaved Mix expired',
  'runStatus.expired.discover':
    'Your unsaved Discover Fuselist expired',
  'runStatus.viewPreview':
    'View Fuselist',
  'restricted.title':
    'Creating playlists requires authorized Spotify access',
  'restricted.guestBody':
    'Right now Melofuse only creates playlists for Spotify accounts authorized for this integration. If yours is one of them, connect it to continue. If you already have a Melofuse account, connecting also lets you delete it.',
  'restricted.accountBody':
    'The Spotify account you connected isn’t authorized to create playlists in Melofuse. You can log out or disconnect Spotify from the account menu.',
  'restricted.landingNote':
    'Creating playlists currently requires a Spotify account authorized for Melofuse.',
  'restricted.accessIntro':
    'Creating playlists in Melofuse currently requires a Spotify account authorized for this integration.',
  'restricted.accessWithoutBody':
    'You can read about Melofuse, but you can’t create playlists without an authorized Spotify account.',
  'restricted.accessWithBody':
    'Creating playlists, saving them to your Spotify account, using your Library and seeing your stats require an account enabled for this integration.',
  'restricted.authRestricted':
    'This Spotify account isn’t enabled to connect with Melofuse. Spotify currently limits which accounts can connect to this integration.',
  'restricted.authDenied':
    'You didn’t finish connecting your Spotify account. You can try again.',
  'restricted.authFailed':
    'We couldn’t connect to Spotify. Try again in a moment.',
  'nav.createSection': 'Create',
  'nav.mix': 'Mix',
  'nav.libraryPlaylists': 'Melofusions',
  'nav.createMenu': 'Create sections',
  'nav.libraryMenu': 'Library sections',
  'account.connectedWithSpotify': 'Connected with Spotify',
  'landing.waysTitle': 'Ways to start',
  'landing.exampleNote': 'An example Melofusion. Not affiliated with the artists named.',
  'home.subtitleSpotify': 'Start from music you love. You’ll see your Fuselist first, and nothing becomes a playlist on Spotify until you save it.',
  'home.recentTitle': 'Recently saved',
  'home.recentViewAll': 'View Library',
  'home.resumeAi': 'Your Create with AI request',
  'home.resumeAiAction': 'Continue',
  'reuse.loaded':
    'These settings come from a saved recipe. Nothing is created until you say so.',
  'reuse.startFresh': 'Start without this recipe',
  'reuse.loading': 'Loading the saved recipe…',
  'reuse.unavailable': 'This recipe isn’t available.',
  'reuse.unavailableHint':
    'It may have been removed from Melofuse, or it belongs to another account.',
  'reuse.error': 'The recipe couldn’t be loaded.',
  'reuse.retry': 'Try again',
  'reuse.genreUnavailable': 'No longer available',
  'reuse.exclusions': 'Left out',
  'reuse.removeExclusion': 'Remove {name}',
  'reuse.durationActive':
    'We’ll aim for about {minutes} minutes, picking from the number of songs you set.',
  'reuse.useSongCount': 'Use the song count instead',
  'reuse.durationCleared': 'Target length removed. The song count is now the limit.',
  'reuse.durationResult': 'We fitted the songs to about {minutes} minutes.',
  'reuse.omittedSeeds': 'We couldn’t use {names}. Everything else is included.',
  'recovery.update.title': 'There’s a new version of Melofuse',
  'recovery.update.body':
    'We released an update while this page was open, so it couldn’t finish loading. Reload to continue with the latest version.',
  'recovery.update.reloading': 'Updating Melofuse…',
  'recovery.updateBusy.body':
    'We released an update while this page was open. We haven’t reloaded because a Fuselist is still being created. Go back to keep watching it, or reload once it’s ready.',
  'recovery.offline.title': 'You’re offline',
  'recovery.offline.body':
    'We couldn’t load this page. Check your connection, then reload.',
  'recovery.unexpected.title': 'We couldn’t show this page',
  'recovery.unexpected.body':
    'Something went wrong on our side. Try again, or go back to Create.',
  'recovery.fatal.body':
    'Something went wrong and the page stopped. Reload to continue.',
  'recovery.apiUnavailable.title': 'We can’t connect right now',
  'recovery.apiUnavailable.body':
    'We couldn’t reach our servers to check your session. Try again in a moment.',
  'recovery.reload': 'Reload page',
  'recovery.goBack': 'Go back',
  'recovery.backToCreate': 'Back to Create',
  'recovery.unsaved.title': 'We couldn’t open that page',
  'recovery.unsaved.updateBody':
    'There’s a new version of Melofuse, so that page didn’t load. Your changes are still here. Stay to finish them, then reload. If you leave now, they’ll be lost.',
  'recovery.unsaved.offlineBody':
    'You seem to be offline, so that page didn’t load. Your changes are still here. Stay to finish them, or leave and they’ll be lost.',
  'recovery.unsaved.leave': 'Leave anyway',
} as const

export type MessageKey = keyof typeof en
