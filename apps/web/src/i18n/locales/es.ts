import type { MessageKey } from './en'

export const es: Record<MessageKey, string> = {
  'brand.tagline': 'Fusiona la música que te gusta en nuevas playlists.',
  'brand.description':
    'Mezcla los artistas y géneros que te gustan, o parte de una canción y descubre adónde te lleva.',
  'brand.descriptionWithAi':
    'Mezcla artistas o géneros, sigue una canción hacia algo nuevo o cuéntanos qué quieres escuchar.',
  'nav.logOut': 'Cerrar sesión',
  'nav.deleteAccount': 'Desconectar Spotify y eliminar la cuenta…',
  'account.delete.title': '¿Desconectar Spotify y eliminar tu cuenta de Melofuse?',
  'account.delete.body':
    'Melofuse elimina tu cuenta y todo lo que guarda sobre ti: tu perfil, tu acceso de Spotify, tu biblioteca de Melofuse y tus estadísticas de uso. Para volver a usar Melofuse tendrás que conectar Spotify desde cero.',
  'account.delete.spotifyNote':
    'Tu cuenta de Spotify y las playlists ya guardadas ahí no se tocan. Melofuse sigue en tu lista de apps autorizadas hasta que lo quites en spotify.com/account/apps.',
  'account.delete.confirm': 'Desconectar y eliminar',
  'account.delete.working': 'Desconectando…',
  'account.delete.error':
    'No pudimos terminar de desconectar tu cuenta. Vuelve a intentarlo.',
  'reconnect.expired':
    'Tu conexión con Spotify ya no es válida. Reconéctala para seguir usando Melofuse.',
  'account.delete.sessionExpired':
    'Tu sesión venció, así que no pudimos confirmar que tu cuenta se haya eliminado. Inicia sesión de nuevo para terminar de desconectarla.',
  'account.delete.signIn': 'Iniciar sesión con Spotify',
  'nav.account': 'Menú de cuenta',
  'nav.discover': 'Descubrir',
  'nav.library': 'Biblioteca',
  'nav.stats': 'Estadísticas',
  'nav.main': 'Menú principal',
  'nav.appHome': 'Inicio de Melofuse',
  'nav.skipToContent': 'Saltar al contenido',
  'playlist.name.mix': 'Melofuse · Mezcla · {seeds}',
  'playlist.name.mixEmpty': 'Melofuse · Mezcla',
  'playlist.name.discover': 'Melofuse · Descubrir · {seed}',
  'playlist.name.discoverFallback': 'Descubrir',
  'playlist.description.empty': 'Creada con Melofuse.',
  'playlist.description.one': 'Creada con Melofuse a partir de {name}.',
  'playlist.description.two':
    'Creada con Melofuse a partir de {first} y {second}.',
  'playlist.description.many':
    'Creada con Melofuse a partir de {first} y {count} más.',
  'playlist.discoverDescription.artist':
    'Inspirada en {seed}. Creada con Melofuse.',
  'playlist.discoverDescription.track':
    'Inspirada en «{seed}» de {artist}. Creada con Melofuse.',
  'lang.label': 'Idioma',
  'lang.en': 'EN',
  'lang.es': 'ES',
  'lang.pt': 'PT',
  'lang.enName': 'English',
  'lang.esName': 'Español',
  'lang.ptName': 'Português',
  'preferences.open': 'Preferencias',
  'preferences.title': 'Preferencias',
  'preferences.subtitle': 'Se aplica a todo lo que creas en Melofuse.',
  'preferences.persistToLibrary': 'Guardar en la biblioteca',
  'preferences.persistToLibraryHint':
    'Conserva la receta de cada playlist que guardas, no sus canciones, como una Melofusión en tu biblioteca. Desactívalo para guardar solo en Spotify; tus estadísticas seguirán actualizándose.',
  'discover.title': 'Empieza con una canción o un artista que te guste',
  'discover.subtitle':
    'Elige uno y seguimos el hilo hasta la música que lo rodea.',
  'discover.modeArtist': 'Artista',
  'discover.modeTrack': 'Canción',
  'discover.stepSeed': 'Punto de partida',
  'discover.stepDetails': 'Cuántas canciones',
  'discover.artist': 'Artista',
  'discover.track': 'Canción',
  'discover.addArtist': 'Elige un artista primero.',
  'discover.addTrack': 'Elige una canción primero.',
  'discover.needArtist': 'Elige un artista para continuar.',
  'discover.needTrack': 'Elige una canción para continuar.',
  'discover.removeTrack': 'Quitar {name}',
  'discover.workingHint': 'Siguiendo el hilo hasta canciones relacionadas…',
  'discover.failed': 'No pudimos crear tu Fuselist. Vuelve a intentarlo.',
  'discover.noTracksFound':
    'No encontramos canciones a partir de esta elección. Prueba con otro punto de partida o quita algún filtro.',
  'discover.resolveFailed':
    'No encontramos esa canción en Spotify. Prueba con otra.',
  'create.title': '¿Qué va en tu mezcla?',
  'create.subtitle':
    'Junta los artistas o los géneros que te gustan. Nosotros buscamos las canciones.',
  'create.modeArtists': 'Artistas',
  'create.modeGenres': 'Géneros',
  'create.stepSource': 'Artistas o géneros',
  'create.generateCover': 'Agregar una portada',
  'create.coverFailed': 'No se pudo agregar la portada.',
  'create.artists': 'Artistas',
  'create.genres': 'Géneros',
  'create.refineResults': 'Filtros',
  'create.refineResultsNone': 'Opcional · Sin filtros',
  'create.advanced': 'Avanzado',
  'create.noFilters': 'Sin filtros',
  'create.orderSummary': 'Orden: {order}',
  'recipe.title': 'Tu receta',
  'recipe.emptyArtists': 'Tus artistas se van a juntar aquí.',
  'recipe.emptyGenres': 'Tus géneros se van a juntar aquí.',
  'recipe.emptySeed': 'Tu punto de partida aparecerá aquí.',
  'recipe.stackArtists': 'Artistas de esta receta: {names}',
  'recipe.stackGenres': 'Géneros de esta receta: {names}',
  'recipe.filters': 'Filtros',
  'recipe.songs': 'Canciones',
  'recipe.budgetValue': '≈ {count}',
  'recipe.budgetCap': 'de {cap} canciones',
  'create.region': 'Región',
  'create.regionAny': 'Cualquier región',
  'create.regionHint': 'Opcional · Filtra los artistas por región para todos los géneros seleccionados.',
  'discover.regionHint': 'Opcional · Limita los resultados a una escena o región.',
  'create.vocals': 'Voces',
  'create.vocalsAny': 'Cualquiera',
  'create.femaleVocals': 'Voces femeninas',
  'create.vocalsHint': 'Opcional · Filtra los artistas de los resultados por sus voces.',
  'create.decade': 'Década',
  'create.decadeAny': 'Cualquiera',
  'create.decadeHint': 'Opcional · Usa el año de lanzamiento de la versión de cada canción.',
  'create.eraAny': 'Cualquier época',
  'create.releaseRangeFrom': 'Desde {year}',
  'create.releaseRangeTo': 'Hasta {year}',
  'create.excludeLive': 'Excluir versiones en vivo',
  'create.excludeLiveHint': 'Evita grabaciones identificadas como en vivo o unplugged.',
  'create.noLiveVersions': 'Sin versiones en vivo',
  'region.latin': 'Latinoamérica',
  'region.american': 'Estados Unidos',
  'region.british': 'Reino Unido',
  'region.argentina': 'Argentina',
  'region.brazilian': 'Brasil',
  'region.uruguay': 'Uruguay',
  'region.colombia': 'Colombia',
  'region.mexico': 'México',
  'region.chile': 'Chile',
  'region.peru': 'Perú',
  'region.venezuela': 'Venezuela',
  'region.spanish': 'España',
  'create.paste': 'Pegar una lista de artistas',
  'create.pastePlaceholder': 'Radiohead\nTame Impala\n…',
  'create.resolve': 'Agregar artistas',
  'create.resolveEmpty': 'Pega al menos un nombre de artista.',
  'create.resolveTooMany': 'Puedes seleccionar hasta {max} artistas.',
  'create.resolveUnresolved':
    'No encontramos: {names}. Revisa los nombres y vuelve a intentarlo.',
  'create.resolveError':
    'No encontramos algunos artistas. Revisa los nombres y vuelve a intentarlo.',
  'create.tracksPerArtist': 'Canciones por artista',
  'create.tracksPerGenre': 'Canciones por género',
  'create.tracksMaxPerArtist': 'Hasta {max} canciones por artista',
  'create.tracksMaxPerGenre': 'Hasta {max} canciones por género',
  'create.tracksAdjusted': 'Ajustado a {count}',
  'create.reach': 'Familiaridad',
  'create.mix.popular': 'Más conocidas',
  'create.mix.balanced': 'Equilibrada',
  'create.mix.rarities': 'Menos obvias',
  'create.mixHint': 'Elige qué tan conocidas quieres que sean las canciones.',
  'create.mix.popular.hint': 'Más cerca de los hits.',
  'create.mix.balanced.hint':
    'Los hits, con algunas menos obvias en el medio.',
  'create.mix.rarities.hint':
    'Más cerca de las que se te pueden haber escapado.',
  'create.order': 'Orden de las canciones',
  'create.orderHint': 'Cómo se acomodan las canciones en la lista.',
  'create.order.artist': 'Artista A–Z',
  'create.order.artist.hint':
    'Ordena por nombre de artista y después por canción.',
  'create.order.title': 'Título A–Z',
  'create.order.title.hint': 'Ordena por nombre de la canción.',
  'create.order.random': 'Al azar',
  'create.order.random.hint': 'Mezcla toda la lista al azar.',
  'create.perArtistOne': '1 canción por artista',
  'create.perArtist': '{songs} canciones por artista',
  'create.perGenreOne': '1 canción por género',
  'create.perGenre': '{songs} canciones por género',
  'create.addArtist': 'Agrega al menos un artista.',
  'create.addGenre': 'Agrega al menos un género.',
  'create.needArtist': 'Agrega al menos un artista para continuar.',
  'create.needGenre': 'Agrega al menos un género para continuar.',
  'create.maxArtists': 'Máximo de {max} artistas.',
  'create.maxGenres': 'Máximo de {max} géneros.',
  'create.clearAll': 'Limpiar todo',
  'create.removeArtist': 'Quitar {name}',
  'create.failed': 'No pudimos crear tu Fuselist. Vuelve a intentarlo.',
  'create.failedTitle': 'No pudimos crear tu Fuselist',
  'create.ready': 'Tu Fuselist está lista',
  'create.createAnother': 'Crear otra',
  'create.adjustAndRecreate': 'Probar otros ajustes',
  'create.settings': 'Ajustes usados',
  'create.showSettings': 'Mostrar ajustes',
  'create.hideSettings': 'Ocultar ajustes',
  'create.summaryMore': '+{count} más',
  'create.workingHint': 'Buscando canciones que vayan bien juntas…',
  'create.workingHintSlow':
    'Creando la playlist. Esto puede tardar un momento…',
  'create.workingHintLong':
    'Seguimos trabajando. Las playlists más grandes tardan más…',
  'create.workingHintVeryLong':
    'Sigue en proceso — gracias por la paciencia…',
  'create.progressResolving': 'Reuniendo lo que elegiste',
  'create.progressMatching': 'Buscando canciones',
  'create.progressCount': '{current} de {total} canciones',
  'create.nearCompleteTracks':
    'Agregamos {count} de {requested} canciones: casi el total solicitado.',
  'create.partialTracks':
    'Encontramos {count} de {requested} canciones. Prueba con otros artistas, géneros u otra opción de familiaridad.',
  'create.noTracksFound':
    'Esta vez no encontramos canciones. Prueba con otros artistas o géneros, o quita algún filtro.',
  'create.openSpotify': 'Abrir en Spotify',
  'create.copyLink': 'Copiar enlace',
  'create.copied': 'Copiado',
  'preview.publishedPlayer': 'Escucha tu playlist',
  'preview.modeLabel': 'Escuchar',
  'preview.modeHere': 'Escuchar aquí',
  'preview.modeDevice': 'Reproducir en un dispositivo',
  'preview.playOnDevice': 'Reproducir todo',
  'preview.connectList': 'Reproducir en Spotify',
  'preview.connectHint':
    'Reproduce en un dispositivo de Spotify Connect. Requiere Spotify Premium. Elige un dispositivo y pulsa Reproducir; esto no abre Spotify en una pestaña nueva.',
  'preview.show': 'Vista previa',
  'preview.hide': 'Ocultar vista previa',
  'preview.playSending': 'Enviando a Spotify…',
  'preview.playOpened':
    'Enviado a Spotify. Si no suena nada, revisa el dispositivo o pulsa Reproducir en Spotify.',
  'preview.playError': 'No se pudo iniciar la reproducción. Vuelve a intentarlo.',
  'preview.premiumRequired':
    'Reproducir en un dispositivo requiere Spotify Premium.',
  'preview.sessionExpired':
    'Tu sesión de Spotify expiró. Inicia sesión de nuevo y vuelve a intentarlo.',
  'preview.invalidPlayback':
    'No se pudo reproducir esta selección en Spotify.',
  'preview.deviceLabel': 'Dispositivo',
  'preview.deviceLoading': 'Buscando dispositivos de Spotify…',
  'preview.deviceLoadError':
    'No se pudieron cargar los dispositivos de Spotify. Actualiza y vuelve a intentarlo.',
  'preview.deviceEmpty':
    'No hay dispositivos de Spotify compatibles. Abre Spotify en un celular, computadora o altavoz y actualiza.',
  'preview.deviceSelectPlaceholder': 'Elige un dispositivo',
  'preview.deviceSelectNeeded': 'Elige un dispositivo antes de reproducir.',
  'preview.deviceReady': 'Reproduciendo en {device}.',
  'preview.deviceActive': 'Activo',
  'preview.deviceRefresh': 'Actualizar dispositivos',
  'preview.deviceMissing':
    'No hay un dispositivo de Spotify disponible ahora. Abre Spotify, actualiza los dispositivos y vuelve a intentarlo.',
  'preview.retryPlay': 'Reintentar',
  'preview.embedLoading': 'Cargando el reproductor de Spotify…',
  'preview.embedPlayHint':
    'Si la reproducción no comienza, pulsa Play en el reproductor.',
  'preview.embedUnavailable':
    'No se pudo iniciar el reproductor en la página. Pulsa Reproducir en el reproductor o usa Reproducir en un dispositivo.',
  'preview.openInSpotify': 'Abrir en Spotify',
  'search.placeholder': 'Buscar artistas…',
  'search.trackPlaceholder': 'Buscar canciones…',
  'search.clear': 'Limpiar búsqueda',
  'search.artistResults': 'Resultados de artistas',
  'search.trackResults': 'Resultados de canciones',
  'search.resultsOne': '1 resultado disponible.',
  'search.resultsMany': '{count} resultados disponibles.',
  'search.error': 'No se pudieron buscar artistas. Vuelve a intentarlo.',
  'search.trackError': 'No se pudieron buscar canciones. Vuelve a intentarlo.',
  'search.empty': 'No se encontraron artistas.',
  'search.trackEmpty': 'No se encontraron canciones.',
  'search.added': 'Agregado',
  'search.homonymPosition': 'resultado {position} de {total} con este nombre',
  'errors.rateLimited':
    'Hay demasiadas solicitudes. Vuelve a intentarlo en {wait}.',
  'errors.rateLimitedLater':
    'Hay demasiadas solicitudes. Vuelve a intentarlo más tarde.',
  'errors.concurrencyLimited':
    'Todavía se está creando otra Fuselist. Espera a que termine y vuelve a intentarlo.',
  'errors.capacityExceeded':
    'Melofuse está ocupado en este momento. Vuelve a intentarlo en {wait}.',
  'errors.capacityExceededLater':
    'Melofuse está ocupado en este momento. Vuelve a intentarlo más tarde.',
  'errors.serviceUnavailable':
    'Melofuse no está disponible temporalmente. Vuelve a intentarlo en {wait}.',
  'errors.serviceUnavailableLater':
    'Melofuse no está disponible temporalmente. Vuelve a intentarlo más tarde.',
  'errors.wait.oneSecond': 'cerca de 1 segundo',
  'errors.wait.seconds': 'cerca de {n} segundos',
  'errors.wait.oneMinute': 'cerca de 1 minuto',
  'errors.wait.minutes': 'cerca de {n} minutos',
  'errors.wait.oneHour': 'cerca de 1 hora',
  'errors.wait.hours': 'cerca de {n} horas',
  'errors.spotifyLimit.spotifyWait':
    'Spotify está limitando temporalmente las solicitudes de Melofuse y pidió esperar {wait} antes de volver a intentarlo.',
  'errors.spotifyLimit.estimate':
    'Spotify está limitando temporalmente las solicitudes de Melofuse. Melofuse estima {wait}, pero podría tardar más.',
  'errors.spotifyLimit.unknown':
    'Spotify está limitando temporalmente las solicitudes de Melofuse. Vuelve a intentarlo más tarde.',
  'errors.spotifyLimit.why':
    '¿Por qué veo esto?',
  'errors.spotifyLimit.hide':
    'Ocultar detalles',
  'errors.spotifyLimit.explanation':
    'Spotify limita cuántas solicitudes pueden hacer las aplicaciones durante un periodo de tiempo. Melofuse alcanzó ese límite de forma temporal. Esto afecta la integración de Melofuse con Spotify, no tu cuenta. No necesitas volver a conectarla; vuelve a intentarlo más tarde.',
  'errors.lastfmMissing':
    'Las recomendaciones de música relacionada no están disponibles. Vuelve a intentarlo más tarde.',
  'errors.discoveryUnavailable':
    'Las recomendaciones musicales no están disponibles en este momento.',
  'errors.discoveryRateLimited':
    'Las recomendaciones musicales están limitadas en este momento. Prueba de nuevo en unos minutos.',
  'errors.lastfmSimilar':
    'No se pudo cargar música relacionada. Vuelve a intentarlo.',
  'errors.regionLookupUnavailable':
    'No pudimos comprobar la región de los resultados. Vuelve a intentarlo más tarde o quita la región.',
  'errors.artistFilterLookupUnavailable':
    'No pudimos comprobar la región o las voces de los resultados. Vuelve a intentarlo más tarde o quita esos filtros.',
  'errors.genreLookupUnavailable':
    'No encontramos suficientes artistas para este género. Prueba con otro género o vuelve a intentarlo más tarde.',
  'errors.artistResolve':
    'No pudimos encontrar uno de los artistas seleccionados en Spotify. Intenta buscarlo.',
  'errors.artistResolveNamed':
    'No encontramos «{name}» en Spotify. Intenta buscarlo.',
  'errors.trackResolveNamed':
    'No encontramos la canción «{name}» en Spotify. Prueba con otra.',
  'genre.searchPlaceholder': 'Buscar géneros…',
  'genre.loadError': 'No se pudieron cargar los géneros. Vuelve a intentarlo.',
  'genre.empty': 'No se encontraron géneros coincidentes.',
  'genre.remove': 'Quitar {name}',
  'genre.mains': 'Géneros principales',
  'genre.results': 'Coincidencias',
  'genre.exploreSeedHint': 'Basado en:',
  'genre.suggestMore': 'Mostrar más',
  'genre.exploreEmpty':
    'Aún no hay sugerencias. Prueba con otro género de tu lista.',
  'genre.exploreExhausted': 'Por ahora es todo.',
  'artist.exploreSeedHint': 'Basado en:',
  'artist.exploreError': 'No se pudieron cargar sugerencias ahora.',
  'artist.exploreEmpty':
    'Aún no hay sugerencias. Prueba con otro artista de tu lista.',
  'artist.exploreExhausted': 'Por ahora es todo.',
  'artist.exploreResolveError':
    'No se pudo agregar ese artista. Intenta buscarlo.',
  'artist.suggestMore': 'Mostrar más',
  'library.title': 'Tu biblioteca',
  'library.subtitle':
    'Cada Melofusión conserva la receta de una playlist que guardaste, no necesariamente sus canciones originales.',
  'library.loading': 'Cargando biblioteca…',
  'library.loadError': 'No se pudo cargar tu biblioteca.',
  'common.retry': 'Reintentar',
  'library.emptyTitle': 'Todavía no hay Melofusiones',
  'library.emptyBody':
    'Con «Guardar en la biblioteca» activado, cada playlist que guardes en Spotify deja aquí su receta como una Melofusión. Las canciones no se almacenan. Puedes cambiarlo en Preferencias.',
  'library.emptyCta': 'Empezar a mezclar',
  'library.refresh': 'Comprobar disponibilidad',
  'library.refreshError':
    'No se pudo comprobar la disponibilidad. Vuelve a intentarlo en un rato.',
  'library.refreshHint':
    'Comprueba si estas playlists siguen en tu biblioteca de Spotify. Tus Melofusiones no cambian.',
  'library.refreshChecked': 'Comprobado. {details}.',
  'library.refreshAvailable': '{count} siguen en tu biblioteca de Spotify',
  'library.refreshAbsent': '{count} no están en tu biblioteca de Spotify',
  'library.refreshNotFound': '{count} no se pueden abrir en Spotify',
  'library.refreshStoppedLead': 'La comprobación se detuvo antes de terminar.',
  'library.refreshStoppedNone':
    'La comprobación se detuvo antes de terminar. No se confirmó nada nuevo y tus playlists conservan su estado anterior.',
  'library.refreshConfirmed': '{count} confirmadas en tu biblioteca de Spotify.',
  'library.refreshKeptRest': 'El resto conservó su estado anterior.',
  'library.refreshKeptAll': 'Tus playlists conservaron su estado anterior.',
  'library.refreshPartialLead': 'Algunas playlists no se pudieron confirmar.',
  'library.refreshKeptOne': '1 conservó su estado anterior.',
  'library.refreshKeptMany': '{count} conservaron su estado anterior.',
  'library.refreshNone':
    'No hay playlists que comprobar. Tus Melofusiones siguen en Melofuse.',
  'library.searchPlaceholder': 'Buscar Melofusiones…',
  'library.clearSearch': 'Limpiar búsqueda',
  'library.searchEmptyTitle': 'No hay Melofusiones con ese nombre',
  'library.searchEmptyBody': 'Prueba con otro nombre o borra la búsqueda.',
  'library.showingCount': 'Mostrando {shown} de {total}',
  'library.loadMore': 'Ver más',
  'library.confirmAction': 'Quitar',
  'library.dismiss': 'Cerrar',
  'library.deleteTitle': '¿Quitar de Melofuse?',
  'library.purgeTitle': '¿Quitar de Spotify?',
  'library.bulkPurgeTitle': '¿Quitar de Spotify?',
  'library.actionFailedTitle': 'No se pudo completar',
  'library.actionPartialTitle': 'Completado en parte',
  'stats.eyebrow': 'Estadísticas',
  'stats.title': 'Tus estadísticas',
  'stats.subtitle':
    'Los artistas y géneros que más fusionas. Se conservan aunque borres la biblioteca.',
  'stats.loading': 'Cargando estadísticas…',
  'stats.loadError': 'No se pudieron cargar las estadísticas.',
  'stats.emptyTitle': 'Aquí va a aparecer tu sonido',
  'stats.emptyBody':
    'Crea algunas playlists y te mostramos los artistas y géneros a los que siempre vuelves.',
  'stats.emptyCta': 'Empezar a mezclar',
  'stats.topArtists': 'Artistas más usados',
  'stats.topGenres': 'Géneros más usados',
  'stats.topEmpty': 'Todavía no hay datos.',
  'stats.uniqueArtists': 'Artistas usados',
  'stats.uniqueGenres': 'Géneros usados',
  'stats.artistMixes': 'Playlists por artista',
  'stats.genreMixes': 'Playlists por género',
  'stats.reset': 'Restablecer estadísticas',
  'stats.resetTitle': '¿Restablecer tus estadísticas?',
  'stats.resetBody':
    'Borra tus clasificaciones y contadores. Tu biblioteca y las playlists de Spotify no cambiarán.',
  'stats.resetConfirm': 'Restablecer',
  'stats.resetWorking': 'Restableciendo…',
  'stats.resetError':
    'No se pudieron restablecer las estadísticas. Vuelve a intentarlo.',
  'library.selectAllVisible': 'Seleccionar todas',
  'library.deselectAll': 'Deseleccionar todas',
  'library.selectHint': 'Selecciona las Melofusiones que quieres quitar.',
  'library.selectedCountOne': '1 seleccionada',
  'library.selectedCountMany': '{count} seleccionadas',
  'library.selectItem': 'Seleccionar {name}',
  'library.editSelection': 'Seleccionar',
  'library.doneSelecting': 'Cancelar',
  'library.working': 'Quitando…',
  'library.bulkPurgeSelected': 'Quitar {count} de Spotify',
  'library.bulkRemoveSelected': 'Quitar {count} de Melofuse',
  'library.bulkRemoveTitle': '¿Quitar de Melofuse?',
  'library.bulkPurgeSelectedConfirm':
    '¿Quitar {count} playlists de tu biblioteca de Spotify? Salen de tu biblioteca, con sus canciones intactas. Sus Melofusiones, recetas y portadas siguen en Melofuse.',
  'library.bulkRemoveSelectedConfirm':
    '¿Quitar {count} Melofusiones de Melofuse? Se eliminan sus recetas y portadas guardadas. Spotify no cambia.',
  'library.bulkPartialMelofuse':
    'Se quitaron {affected} de Melofuse. {failed} sin cambios.',
  'library.bulkPartialSpotify':
    'Se quitaron {affected} de tu biblioteca de Spotify. {failed} sin cambios.',
  'library.bulkPartialNone': 'No se quitó ninguna. {failed} sin cambios.',
  'library.actionNoneTitle': 'No se quitó ninguna',
  'library.selectionSpotifyMixed':
    '{eligible} de {selected} se pueden quitar de Spotify. Las demás no están en tu biblioteca de Spotify o no se encontraron allí.',
  'library.selectionSpotifyNone':
    'Ninguna de las playlists seleccionadas se puede quitar de Spotify.',
  'library.bulkError':
    'No se pudo completar la acción seleccionada. Vuelve a intentarlo.',
  'library.availabilityAbsent': 'Ya no está en tu biblioteca de Spotify',
  'library.availabilityNotFound': 'No se puede abrir en Spotify',
  'library.availabilityUnknown': 'Disponibilidad sin comprobar',
  'library.openSpotify': 'Abrir en Spotify',
  'library.copy': 'Copiar enlace',
  'library.copied': 'Copiado',
  'library.more': 'Más acciones',
  'library.removeFromLibrary': 'Quitar de Melofuse',
  'library.purgeSpotify': 'Quitar de Spotify',
  'library.deleteConfirmActive':
    '¿Quitar «{name}» de Melofuse? Se elimina la Melofusión guardada, con su receta y su portada. Spotify no cambia.',
  'library.purgeSpotifyConfirm':
    '¿Quitar «{name}» de tu biblioteca de Spotify? La playlist sale de tu biblioteca, con sus canciones intactas. Su Melofusión, la receta y la portada siguen en Melofuse.',
  'library.removeError':
    'No pudimos quitar esta Melofusión. Vuelve a intentarlo.',
  'library.purgeSpotifyError': 'No se pudo quitar la playlist de Spotify. Revisa tu conexión y vuelve a intentarlo.',
  'common.cancel': 'Cancelar',
  'common.loading': 'Cargando…',
  'common.close': 'Cerrar',
  'create.coverHintArtists':
    'Una portada original, hecha a partir del título.',
  'create.coverHintGenres':
    'Una portada original, hecha a partir del título.',
  'discover.coverHintArtist':
    'Una portada original, hecha a partir del título.',
  'discover.coverHintTrack':
    'Una portada original, hecha a partir del título.',
  'discover.summarySeed': 'a partir de {seed}',
  'create.estimateSongsOne': '≈ 1 canción',
  'create.estimateSongs': '≈ {count} canciones',
  'create.artistsEmpty': 'Busca o pega hasta {max} artistas.',
  'create.pasteHint': 'Un artista por línea.',
  'create.suggestions': 'Sugerencias',
  'create.suggestionsFor': 'Sugerencias basadas en {name}',
  'create.suggestionsHint': 'Selecciona una para agregarla.',
  'create.addSuggestion': 'Agregar {name}',
  'artist.viewOnLastfm': 'Ver a {name} en Last.fm',
  'create.recreateNote':
    'Si cambias estos ajustes, se crea una playlist nueva. La que acabas de crear se queda en Spotify.',
  'common.songsOne': '1 canción',
  'common.songsMany': '{count} canciones',
  'preview.showAll': 'Ver las {count} canciones',
  'curation.savedWithAnotherSelection': 'Esta playlist ya se había enviado a Spotify con otra selección de canciones, por ejemplo desde otra pestaña. Abajo ves las canciones de ese guardado.',
  'curation.edit': 'Editar canciones',
  'curation.done': 'Terminar edición',
  'curation.removeTrack': 'Quitar {track} de {artists}',
  'curation.lastTrack': 'Una Fuselist necesita al menos una canción.',
  'curation.removedOne': '1 canción quitada',
  'curation.removedMany': '{count} canciones quitadas',
  'curation.undo': 'Deshacer',
  'curation.undoLabel': 'Deshacer: volver a agregar {track}',
  'curation.restoreAll': 'Restaurar todo',
  'curation.removedAnnouncement': 'Se quitó {track}. Quedan {songs}.',
  'curation.undoneAnnouncement': '{track} volvió a tu Fuselist.',
  'curation.restoredAnnouncement': 'Se restauró la selección original.',
  'errors.trackSelectionInvalid': 'La selección de canciones ya no está actualizada. Restaura todas las canciones y vuelve a intentarlo.',
  'ai.refine.review.removalsKeptOne': '1 canción que quitaste está en esta versión. Seguirá quitada.',
  'ai.refine.review.removalsKeptMany': '{count} canciones que quitaste están en esta versión. Seguirán quitadas.',
  'preview.showFewer': 'Ver menos',
  'library.kindMix': 'Mezcla',
  'library.kindDiscover': 'Descubrir',
  'library.kindArtistMix': 'Mezcla de artistas',
  'library.kindGenreMix': 'Mezcla de géneros',
  'library.kindDiscoverArtist': 'Descubrir desde un artista',
  'library.kindDiscoverTrack': 'Descubrir desde una canción',
  'library.viewRecipe': 'Ver receta',
  'library.hideRecipe': 'Ocultar receta',
  'library.viewRecipeNamed': 'Ver la receta de {name}',
  'library.hideRecipeNamed': 'Ocultar la receta de {name}',
  'library.reuseRecipe': 'Reutilizar receta',
  'library.reuseRecipeNamed': 'Reutilizar la receta de {name}',
  'library.moreNamed': 'Más acciones para {name}',
  'library.recipeLoading': 'Cargando receta…',
  'library.recipeError': 'No se pudo cargar esta receta.',
  'library.recipeKind': 'Tipo',
  'library.recipeSeeds': 'Punto de partida',
  'library.recipeFamiliarity': 'Familiaridad',
  'library.recipePerArtist': 'Por artista',
  'library.recipePerGenre': 'Por género',
  'library.recipeRequested': 'Pedidas',
  'library.recipeOrder': 'Orden',
  'library.recipeFilters': 'Filtros',
  'library.recipeExclusions': 'Exclusiones',
  'library.recipeDuration': 'Duración objetivo',
  'library.recipeResult': 'Resultado original',
  'library.recipeTrackSeed': '{title} — {artist}',
  'library.recipeMinutes': '{count} min',
  'library.checkedOn': 'Comprobado el {date}',
  'landing.accessNote':
    'La conexión con Spotify está limitada a cuentas habilitadas.',
  'landing.accessMore': 'Más información',
  'stats.useCountOne': '1 playlist',
  'stats.useCountMany': '{count} playlists',
  'stats.overview': 'Resumen',
  'nav.connectSpotify':
    'Conectar Spotify',
  'landing.ctaGuest': 'Continuar sin Spotify',
  'landing.ctaOpenApp': 'Ir a Melofuse',
  'spotifyRequired.library':
    'Conecta Spotify para usar tu biblioteca.',
  'spotifyRequired.stats':
    'Conecta Spotify para ver tus estadísticas.',
  'authError.restricted':
    'Esta cuenta de Spotify no está habilitada para conectarse con Melofuse. Spotify limita qué cuentas pueden conectarse a esta integración. Puedes seguir usando Melofuse sin conectar Spotify.',
  'authError.denied':
    'No terminaste de conectar tu cuenta de Spotify. Puedes intentarlo de nuevo o seguir usando Melofuse sin Spotify.',
  'authError.failed':
    'No pudimos conectar con Spotify. Inténtalo de nuevo en un momento. Mientras tanto, puedes seguir usando Melofuse sin Spotify.',
  'authError.expired':
    'Ese intento de conexión ya no es válido. Inicia uno nuevo desde Conectar Spotify.',
  'authError.dismiss':
    'Cerrar',
  'authError.moreInfo':
    'Más información',
  'spotifyAccess.title':
    'Acceso a Spotify',
  'spotifyAccess.intro':
    'Esta cuenta de Spotify no está habilitada para conectarse con Melofuse. Ese límite viene de Spotify y corresponde a esta cuenta.',
  'spotifyAccess.whyTitle':
    'Por qué sucede',
  'spotifyAccess.whyBody':
    'Melofuse usa el Personal Tier de Spotify. En ese nivel, solo pueden conectarse las cuentas de Spotify habilitadas para Melofuse.',
  'spotifyAccess.retry':
    'Intentarlo de nuevo con la misma cuenta no elimina esa restricción.',
  'spotifyAccess.optionsTitle':
    'Qué puedes hacer',
  'spotifyAccess.withoutTitle':
    'Sin conectar Spotify',
  'spotifyAccess.withoutBody':
    'Puedes crear playlists en Melofuse. Cada una se conserva en esta pestaña del navegador hasta que la cierres o crees otra. Los datos de las canciones siguen viniendo de Spotify.',
  'spotifyAccess.withTitle':
    'Con Spotify conectado',
  'spotifyAccess.withBody':
    'Guardar playlists en tu cuenta de Spotify, usar la biblioteca y ver tus estadísticas requiere una cuenta habilitada para esta integración.',
  'spotifyAccess.privatePlaylists':
    'Las playlists nuevas que Melofuse guarda en Spotify se crean como privadas.',
  'spotifyAccess.otherAccount':
    'Si tienes otra cuenta de Spotify ya habilitada para Melofuse, inicia sesión con ella en Spotify y luego conéctala desde Melofuse. Conectar de nuevo mientras esta cuenta sigue con la sesión abierta en Spotify repite el mismo intento.',
  'spotifyAccess.continue':
    'Continuar en Melofuse',
  'spotifyRequired.dismiss':
    'Cerrar aviso',
  'common.opensNewTab':
    '(se abre en una pestaña nueva)',
  'create.leaveNoteGuest':
    'Mantén esta página abierta hasta que tu Fuselist esté lista. Si sales, nos detenemos y no se guarda nada.',
  'leaveGuard.title': '¿Salir antes de que tu Fuselist esté lista?',
  'leaveGuard.body':
    'Si sales, nos detenemos aquí y esta Fuselist no se guardará.',
  'leaveGuard.leave': 'Salir',
  'leaveGuard.stay': 'Quedarme en esta página',
  'create.recreateNoteGuest':
    'Si cambias estos ajustes, se crea una Fuselist nueva que reemplaza la que ves aquí.',
  'guestResult.temporary':
    'Esta Fuselist es temporal. Se conserva en esta pestaña del navegador hasta que la cierres, crees otra o conectes Spotify.',
  'attribution.lastfm':
    'Con datos de AudioScrobbler y Last.fm',
  'attribution.lastfmTerms':
    'Términos de la API de Last.fm',
  'attribution.spotify':
    'Contenido de Spotify',
  'guestResult.trackList':
    'Canciones de esta Fuselist',
  'guestResult.openTrackInSpotify':
    'Abrir {track} de {artists} en Spotify',
  'guestResult.openArtworkInSpotify':
    'Abrir en Spotify el origen de la portada',
  'footer.privacy':
    'Privacidad',
  'footer.terms':
    'Términos',
  'footer.nonAffiliation':
    'Melofuse es un proyecto independiente. No está afiliado, patrocinado ni respaldado por Spotify.',
  'terms.connectTitle':
    'Antes de conectar Spotify',
  'terms.connectIntro':
    'Para crear tu cuenta de Melofuse tienes que aceptar los Términos de uso (versión {version}). No se crea nada si no los aceptas.',
  'terms.gateEyebrow':
    'Términos de uso',
  'terms.gateTitle':
    'Acepta los Términos de uso para continuar',
  'terms.gateIntro':
    'Para usar Melofuse tienes que aceptar los Términos de uso vigentes (versión {version}). Si cambiaron desde la última vez que los aceptaste, tienes que aceptar la nueva versión para seguir.',
  'terms.checkbox':
    'Leí y acepto los Términos de uso, y leí la Política de privacidad.',
  'terms.readTerms':
    'Leer los Términos de uso',
  'terms.readPrivacy':
    'Leer la Política de privacidad',
  'terms.accept':
    'Aceptar y continuar',
  'terms.acceptConnect':
    'Aceptar y conectar Spotify',
  'terms.notNow':
    'Ahora no',
  'terms.working':
    'Guardando…',
  'authError.termsRequired':
    'Para crear una cuenta de Melofuse primero tienes que aceptar los Términos de uso. Vuelve a conectar Spotify y acéptalos cuando te lo pida.',
  'terms.signInExisting':
    '¿Ya tienes una cuenta y solo quieres gestionarla o eliminarla? Inicia sesión sin aceptar.',
  'terms.declineNote':
    'Si no aceptas, no se crea ni se modifica nada. Si ya tienes una cuenta, puedes cerrar sesión o desconectar Spotify y eliminar tu cuenta desde el menú de la cuenta.',
  'terms.saveError':
    'No pudimos guardar tu aceptación. Inténtalo de nuevo.',
  'terms.errorRequired':
    'Acepta los Términos de uso vigentes para continuar.',
  'terms.errorVersion':
    'Los Términos de uso se actualizaron. Recarga la página y revísalos de nuevo.',
  'spotify.openArtist':
    'Abrir {name} en Spotify',
  'spotify.openPlaylist':
    'Abrir {name} en Spotify',
  'track.explicit':
    'Contenido explícito',
  'transfer.title':
    'Transferir con Soundiiz',
  'transfer.explainer':
    'Al preparar la transferencia, enviamos a Soundiiz la playlist y los datos de sus canciones. Allí eliges el destino, y no se crea ninguna playlist hasta que termines.',
  'transfer.prepare':
    'Preparar transferencia',
  'transfer.preparing':
    'Preparando transferencia…',
  'transfer.readyOne':
    'Transferencia preparada para 1 canción. Disponible hasta el {expires}.',
  'transfer.readyMany':
    'Transferencia preparada para {count} canciones. Disponible hasta el {expires}.',
  'transfer.continue':
    'Continuar en Soundiiz',
  'transfer.failed':
    'No se pudo preparar la transferencia. Intenta de nuevo.',
  'transfer.regenerate':
    'Volver a fusionar',
  'transfer.errorInvalid':
    'Esta playlist ya no se puede transferir. Créala de nuevo para transferirla.',
  'transfer.errorExpired':
    'La opción de transferencia de esta playlist venció. Crea la playlist de nuevo para transferirla.',
  'transfer.errorRejected':
    'Soundiiz no pudo aceptar esta playlist. Prueba crear otra.',
  'transfer.errorUnavailable':
    'Soundiiz no responde en este momento. Intenta de nuevo en {wait}.',
  'transfer.errorUnavailableLater':
    'Soundiiz no responde en este momento. Intenta de nuevo más tarde.',
  'errors.catalogUnavailable':
    'El catálogo de música no está disponible temporalmente. Intenta de nuevo en unos minutos.',
  'errors.spotifyReauthRequired':
    'Tu conexión con Spotify ya no es válida. Vuelve a conectar Spotify para continuar.',
  'errors.spotifyUnavailable':
    'No pudimos comunicarnos correctamente con Spotify. Vuelve a intentarlo.',
  'errors.spotifyUnavailableWait':
    'Spotify no está respondiendo en este momento y pidió esperar {wait} antes de volver a intentarlo.',
  'errors.spotifyPermissionDenied':
    'Spotify no permitió esta acción para tu cuenta.',
  'errors.spotifyRequestRejected':
    'Spotify no pudo procesar esta solicitud. Intenta de nuevo más tarde.',
  'errors.spotifyOutcomeUnknown':
    'Spotify no confirmó si se hizo el cambio. Revisa Spotify antes de volver a intentarlo.',
  'runStatus.incomplete.mix':
    'Tu mezcla quedó sin terminar',
  'runStatus.incomplete.discover':
    'Tu Fuselist de Descubrir quedó sin terminar',
  'errors.invalidGenerationResponse':
    'Algo no llegó bien. Vuelve a intentarlo.',
  'create.generateGuest': 'Crear Fuselist',
  'create.generatingGuest': 'Creando…',
  'create.generateNewGuest': 'Volver a fusionar',
  'create.workingGuest': 'Fusionando tu música',
  'create.workingHintGuest': 'Buscando canciones que vayan bien juntas…',
  'discover.workingHintGuest': 'Siguiendo el hilo hasta canciones relacionadas…',
  'create.readyGuest': 'Tu Fuselist está lista',
  'create.failedTitleGuest': 'No pudimos crear tu Fuselist',
  'nav.ai': 'Crear con IA',
  'nav.aiShort': 'IA',
  'ai.eyebrow': 'Crear con IA',
  'ai.title': '¿Qué quieres escuchar?',
  'ai.subtitle':
    'Nombra artistas, una canción o géneros, y suma lo que te importe: cantidad, familiaridad, época, región o música a evitar. Verás lo que entendimos antes de que creemos nada.',
  'ai.requestTitle': 'Tu pedido',
  'ai.promptLabel': 'Pedido de playlist',
  'ai.promptPlaceholder':
    'Por ejemplo: 25 canciones de indie rock británico entre 2000 y 2015, sin Oasis, en orden aleatorio',
  'ai.promptHint': 'Presiona Ctrl+Enter o ⌘+Enter para enviar.',
  'ai.promptRequired': 'Primero cuéntanos qué quieres escuchar.',
  'ai.suggestionsLabel': 'Prueba un ejemplo',
  'ai.suggestion.artists':
    '30 canciones de Radiohead e Interpol, con una mezcla equilibrada de éxitos y temas menos obvios',
  'ai.suggestion.genres': 'Pop de los 2000 y 2010, voces femeninas, sin versiones en vivo',
  'ai.suggestion.discoverArtist': 'Música parecida a Björk, de los 90 y los 2000',
  'ai.suggestion.discoverTrack': '20 canciones parecidas a Teardrop de Massive Attack',
  'ai.submit': 'Revisar pedido',
  'ai.submitting': 'Leyendo tu pedido…',
  'ai.interpreting': 'Leyendo tu pedido…',
  'ai.error.unavailable':
    'Crear con IA no está disponible en este momento. Mezclar y Descubrir siguen disponibles.',
  'ai.error.timeout': 'Leer tu pedido tardó demasiado. Vuelve a intentarlo.',
  'ai.error.rateLimited':
    'Crear con IA está ocupado en este momento. Vuelve a intentarlo en un rato.',
  'ai.error.invalidOutput':
    'Esta vez no pudimos entender tu pedido. Vuelve a intentarlo o dilo de otra forma.',
  'ai.error.requestRejected':
    'No podemos usar este pedido tal como está. Prueba a decirlo de otra forma.',
  'ai.error.sessionExpired':
    'Esta sesión expiró. Envía tu pedido de nuevo para empezar otra.',
  'ai.error.optionUnavailable':
    'Esa opción ya no está disponible. Cargamos la última versión de tu pedido.',
  'ai.error.paused.title': 'Crear con IA está temporalmente pausado',
  'ai.error.paused.wait':
    'Alcanzaste el límite temporal de Crear con IA. Puedes volver a intentarlo en {wait}.',
  'ai.error.paused.later':
    'Alcanzaste el límite temporal de Crear con IA. Vuelve a intentarlo en unos minutos.',
  'ai.error.paused.retryIn': 'Volver a intentar en {wait}',
  'ai.error.generic': 'No se pudo leer tu pedido. Vuelve a intentarlo.',
  'ai.clarify.title': 'Una cosa para confirmar',
  'ai.clarify.ambiguous':
    '¿Por dónde empezamos? Nombra al menos un artista, una canción o un género.',
  'ai.clarify.unsupportedOnly':
    'Nos falta un punto de partida. Agrega un artista, una canción o un género.',
  'ai.clarify.notAPlaylist':
    'Eso no parece un pedido de playlist. Describe la música que quieres.',
  'ai.clarify.mixedSeeds':
    'Podemos partir de artistas, de una canción o de géneros, pero de uno a la vez. ¿Con cuál vamos?',
  'ai.clarify.tooManyArtists':
    'Una mezcla puede usar hasta {limit} artistas y tu pedido nombra {count}. Edítalo para quedarte con los que quieras.',
  'ai.clarify.tooManyGenres':
    'Una mezcla puede usar hasta {limit} géneros y tu pedido nombra {count}. Edítalo para quedarte con los que quieras.',
  'ai.clarify.singleArtist':
    'Descubrir parte de un solo artista. Elige uno o mézclalos.',
  'ai.clarify.singleArtistOnly': 'Descubrir parte de un solo artista. Elige uno.',
  'ai.clarify.singleTrack': 'Descubrir parte de una sola canción. Elige una.',
  'ai.clarify.trackCount':
    'Las playlists pueden tener hasta {limit} canciones.',
  'ai.clarify.ordering':
    'No podemos ordenar las canciones así de forma confiable. Elige otro orden:',
  'ai.clarify.unknownGenres':
    'No reconocemos estos géneros: {names}. Prueba con otro nombre.',
  'ai.clarify.ambiguousGenres':
    'Estos géneros son demasiado amplios para una sola mezcla: {names}. Nombra un género o estilo más específico.',
  'ai.clarify.conflictingRegions':
    'Una Fuselist puede usar una sola región y tu pedido nombra más de una: {names}. Edítalo para quedarte con una región.',
  'ai.clarify.unknownRegion':
    'No podemos limitar los resultados a {names}. Edita tu pedido con otra región o sin región.',
  'ai.clarify.regionNotSupported':
    'Una región ({names}) solo se aplica a los artistas que encontramos para ti, no a los que elegiste. Pide música parecida a ese artista o quita la región.',
  'ai.clarify.femaleVocalsNotSupported':
    'Las voces femeninas solo se aplican a los artistas que encontramos para ti, no a los que elegiste. Pide música parecida a ese artista o quita el filtro de voces.',
  'ai.clarify.invalidReleaseRange':
    'Ese período ({names}) termina antes de empezar. Indica los años de nuevo.',
  'ai.option.discoverSimilarFiltered': 'Descubrir artistas parecidos con ese filtro',
  'ai.clarify.invalidDuration':
    'Esa duración no sirve. Pide una duración de al menos un minuto.',
  'ai.clarify.optionsLabel': 'Elige una opción',
  'ai.clarify.orEdit': 'O edita tu pedido y envíalo de nuevo.',
  'ai.clarify.edit': 'Edita tu pedido y envíalo de nuevo.',
  'ai.option.useArtists': 'Usar solo los artistas',
  'ai.option.useGenres': 'Usar solo los géneros',
  'ai.option.useSong': 'Usar solo la canción',
  'ai.option.discoverSimilar': 'Descubrir artistas parecidos en esa región',
  'ai.option.mixArtists': 'Mezclar estos artistas',
  'ai.option.keepSeed': 'Empezar desde {name}',
  'ai.option.trackCount': 'Usar {count} canciones',
  'ai.category.duration': 'Duración',
  'ai.category.era': 'Época',
  'ai.category.energy': 'Energía',
  'ai.category.mood': 'Estado de ánimo',
  'ai.category.activity': 'Actividad',
  'ai.category.tempo': 'Tempo',
  'ai.category.progression': 'Progresión',
  'ai.category.artist_attribute': 'Datos de artistas',
  'ai.category.genre_exclusion': 'Exclusión de género',
  'ai.category.other': 'Otro',
  'ai.summary.title': 'Esto es lo que entendimos',
  'ai.summary.subtitle':
    '¿Suena bien? Si no, edita tu pedido.',
  'ai.summary.contextSubtitle': 'El pedido detrás de esta Fuselist.',
  'ai.summary.contextSubtitlePublished': 'El pedido detrás de esta playlist.',
  'ai.summary.basedOn': 'Basado en',
  'ai.summary.genres': 'Géneros',
  'ai.summary.region': 'Región',
  'ai.summary.vocals': 'Voces',
  'ai.summary.femaleVocals': 'Femeninas',
  'ai.summary.era': 'Época',
  'ai.summary.versions': 'Versiones',
  'ai.summary.songs': 'Canciones',
  'ai.summary.duration': 'Duración',
  'ai.summary.durationValue': 'Unos {minutes} min',
  'ai.summary.mood': 'Estado de ánimo',
  'ai.mood.happy': 'Alegre',
  'ai.mood.calm': 'Tranquilo',
  'ai.mood.energetic': 'Enérgico',
  'ai.mood.sad': 'Triste',
  'ai.mood.romantic': 'Romántico',
  'ai.mood.angry': 'Furioso',
  'ai.mood.dark': 'Oscuro',
  'ai.mood.nostalgic': 'Nostálgico',
  'ai.mood.dreamy': 'Onírico',
  'ai.summary.avoiding': 'Evitando',
  'ai.summary.trackBy': '{title} de {artist}',
  'ai.summary.unmet': 'No se usarán',
  'ai.summary.unmetHint':
    'Todavía no podemos usar estos detalles, así que no afectarán esta Fuselist.',
  'ai.summary.unmetHintPublished':
    'Todavía no podemos usar estos detalles, así que no afectarán esta playlist.',
  'ai.editRequest': 'Editar pedido',
  'ai.startOver': 'Empezar de nuevo',
  'ai.createPlaylist': 'Crear Fuselist',
  'ai.createHint': 'Verás las canciones antes de guardar nada.',
  'ai.cancelEdit': 'Cancelar edición',
  'ai.restoring': 'Cargando tu pedido…',
  'ai.error.restoreFailed': 'No se pudo cargar tu pedido anterior. Vuelve a intentarlo o envíalo de nuevo.',
  'ai.generating.title': 'Fusionando tu música…',
  'ai.generating.hint': 'Buscando las canciones que describiste',
  'ai.generating.stalled': 'Esto está tardando más de lo habitual.',
  'ai.generating.checkAgain': 'Volver a comprobar',
  'ai.result.eyebrow': 'Tu Fuselist',
  'ai.result.titleLabel': 'Título de la playlist',
  'ai.result.editTitle': 'Editar título',
  'ai.result.doneEditingTitle': 'Listo',
  'ai.result.previewNote': 'Esta Fuselist no está guardada en Spotify.',
  'ai.result.durationRequested': 'pediste unos {minutes} min',
  'ai.unmet.title': 'Algunas preferencias no se pudieron aplicar del todo',
  'ai.unmet.trackCount': 'Pediste {requested} canciones; esta Fuselist tiene {actual}.',
  'ai.unmet.trackCountPublished': 'Pediste {requested} canciones; esta playlist tiene {actual}.',
  'ai.unmet.duration': 'Pediste unos {requested} min; esta Fuselist dura {actual}.',
  'ai.unmet.durationPublished': 'Pediste unos {requested} min; esta playlist dura {actual}.',
  'ai.moodNotApplied.title': 'No aplicado',
  'ai.moodNotApplied.seed':
    'Esta Fuselist parte de los artistas o la canción que nombraste. Por ahora, solo usamos el estado de ánimo para elegir géneros cuando no indicas ninguno.',
  'ai.moodNotApplied.seedPublished': 'Esta playlist parte de los artistas o la canción que nombraste. Por ahora, solo usamos el estado de ánimo para elegir géneros cuando no indicas ninguno.',
  'ai.moodNotApplied.explicitGenre':
    'Indicaste un género. Por ahora, solo usamos el estado de ánimo para elegir géneros cuando no indicas ninguno.',
  'ai.generationError.title': 'No pudimos crear tu Fuselist',
  'ai.generationError.seedNotFound': 'No encontramos {names} en Spotify.',
  'ai.generationError.seedNotFoundGeneric': 'No encontramos en Spotify uno de los artistas o canciones que nombraste.',
  'ai.generationError.seedNotFoundHint': 'Revisa cómo lo escribiste en tu pedido y vuelve a enviarlo.',
  'ai.generationError.spotifyUnavailable': 'Spotify no está respondiendo en este momento. Vuelve a intentarlo en unos minutos.',
  'ai.generationError.discoveryUnavailable': 'Los datos de música relacionada no están disponibles en este momento. Vuelve a intentarlo en unos minutos.',
  'ai.generationError.interrupted': 'La creación de tu Fuselist se interrumpió. Vuelve a intentarlo.',
  'ai.generationError.failed': 'No pudimos terminar tu Fuselist. Vuelve a intentarlo.',
  'ai.destination.spotifyTitle': 'Guardar en Spotify',
  'ai.destination.spotifyHint':
    'Será una playlist privada con este título en tu cuenta de Spotify.',
  'ai.destination.spotifyHintLibrary':
    'Será una playlist privada con este título en Spotify, y una Melofusión en tu biblioteca.',
  'ai.destination.save': 'Guardar en Spotify',
  'ai.destination.saving': 'Guardando en Spotify…',
  'ai.destination.saved': 'Guardada en Spotify',
  'ai.destination.savedHint': 'Ya es una playlist en tu cuenta de Spotify. A escucharla.',
  'ai.destination.savedHintLibrary':
    'Ya es una playlist en tu cuenta de Spotify, y una Melofusión en tu biblioteca.',
  'ai.destination.incompleteTitle': 'No se pudo terminar de guardar en Spotify',
  'ai.destination.failed':
    'No pudimos guardar la playlist en Spotify. Vuelve a intentarlo.',
  'ai.destination.outcomeUnknown':
    'No pudimos confirmar si la playlist se guardó. Revisa tu cuenta de Spotify: puede que ya esté ahí.',
  'ai.destination.reconnect':
    'Spotify necesita que vuelvas a conectarte antes de guardar esta playlist. La selección se queda aquí.',
  'ai.refine.open':
    'Afinar',
  'ai.refine.openHint':
    'Cambia lo que quieras antes de guardar. Nada cambia hasta que lo apliques.',
  'ai.refine.title':
    'Afina tu Fuselist',
  'ai.refine.label':
    '¿Qué te gustaría cambiar?',
  'ai.refine.hint':
    'Dilo con tus palabras. Verás la nueva versión antes de que cambie nada.',
  'ai.refine.placeholder':
    'Por ejemplo: menos conocida y sin Coldplay',
  'ai.refine.required':
    'Primero describe qué te gustaría cambiar.',
  'ai.refine.examplesLabel':
    'Prueba un ejemplo',
  'ai.refine.example.lessMainstream':
    'Que sea menos conocida',
  'ai.refine.example.removeArtist':
    'Quita a Coldplay',
  'ai.refine.example.keepFirst':
    'Mantén las primeras cinco canciones',
  'ai.refine.example.trackCount':
    'Que tenga 20 canciones',
  'ai.refine.submit':
    'Ver cómo quedaría',
  'ai.refine.refining':
    'Afinando…',
  'ai.refine.cancel':
    'Cancelar',
  'ai.refine.keepHint':
    'Selecciona canciones abajo para mantenerlas en su posición actual.',
  'ai.refine.keepSelectedOne': '1 canción seleccionada para mantener',
  'ai.refine.keepSelectedMany': '{count} canciones seleccionadas para mantener',
  'ai.refine.keptAlreadyOne': '1 canción ya mantenida en su lugar',
  'ai.refine.keptAlreadyMany': '{count} canciones ya mantenidas en su lugar',
  'ai.refine.keepLabel':
    'Mantener',
  'ai.refine.keepTrack':
    'Mantener “{track}” en su lugar',
  'ai.refine.kept':
    'Mantenida',
  'ai.refine.keptTrack':
    '“{track}” se mantiene en su lugar por un cambio anterior',
  'ai.refine.applied':
    'Listo. Tu Fuselist está actualizada.',
  'ai.refine.dismissed':
    'Tu Fuselist no cambió.',
  'ai.refine.pendingDestination':
    'Aplica o descarta los cambios propuestos antes de guardar.',
  'ai.refine.review.title':
    'Cambios propuestos',
  'ai.refine.review.settingsOnlySubtitle':
    'No cambiaría ninguna canción. Aplica para conservar estos ajustes y los tendremos en cuenta en tus próximos cambios.',
  'ai.refine.review.unappliedMoodSubtitle':
    'No cambiaría ninguna canción, porque este estado de ánimo no se usa para elegir canciones. Aplica para conservarlo en tu pedido.',
  'ai.refine.review.subtitle':
    'Todavía no cambió nada. Aplica los cambios o cancela para conservar la Fuselist actual.',
  'ai.refine.review.apply':
    'Aplicar cambios',
  'ai.refine.review.applying':
    'Aplicando cambios…',
  'ai.refine.review.cancel':
    'Cancelar',
  'ai.refine.review.dismissing':
    'Descartando…',
  'ai.refine.review.proposedPlaylist':
    'Fuselist propuesta',
  'ai.refine.review.proposedTrackList':
    'Canciones de la Fuselist propuesta',
  'ai.refine.review.notApplied':
    'No aplicado',
  'ai.refine.review.notAppliedHint':
    'Todavía no podemos hacer estas partes, así que no se aplicaron.',
  'ai.refine.diff.settings':
    'Ajustes',
  'ai.refine.diff.noSongChanges':
    'Tus canciones actuales quedan igual.',
  'ai.refine.diff.tracks':
    'Fuselist',
  'ai.refine.diff.to':
    'cambia a',
  'ai.refine.diff.added':
    'Agregadas',
  'ai.refine.diff.removed':
    'Quitadas',
  'ai.refine.diff.moved':
    'Movidas',
  'ai.refine.diff.retained':
    'Sin cambios',
  'ai.refine.diff.replacements':
    'Reemplazos',
  'ai.refine.diff.kept':
    'Mantenidas en su lugar',
  'ai.refine.diff.songCount':
    'Canciones',
  'ai.refine.diff.length':
    'Duración',
  'ai.refine.diff.movedFrom':
    'Movida de la posición {from} a la {to}',
  'ai.refine.diff.addedItems':
    'Se agrega: {items}',
  'ai.refine.diff.removedItems':
    'Se quita: {items}',
  'ai.refine.diff.notSet':
    'Sin definir',
  'ai.refine.diff.noMood':
    'Sin estado de ánimo',
  'ai.refine.diff.defaultOrder':
    'Orden predeterminado',
  'ai.refine.diff.details':
    'Ver cambios de canciones',
  'ai.refine.field.kind':
    'Tipo',
  'ai.refine.field.artists':
    'Artistas',
  'ai.refine.field.genres':
    'Géneros',
  'ai.refine.field.seedTracks':
    'Canción de partida',
  'ai.refine.field.excludeArtists':
    'Artistas evitados',
  'ai.refine.field.excludeTracks':
    'Canciones evitadas',
  'ai.refine.kind.artist_mix':
    'Mezcla de artistas',
  'ai.refine.kind.genre_mix':
    'Mezcla de géneros',
  'ai.refine.kind.discover_artist':
    'Descubrir desde un artista',
  'ai.refine.kind.discover_track':
    'Descubrir desde una canción',
  'ai.refine.failed.title':
    'No se pudieron preparar estos cambios',
  'ai.refine.failed.hint':
    'Tu Fuselist no cambió.',
  'ai.refine.dismiss':
    'Descartar',
  'ai.refine.clarify.title':
    'Probemos de otra forma',
  'ai.refine.tryAgain':
    'Decirlo de otra forma',
  'ai.refine.continue':
    'Conservar esta Fuselist',
  'ai.refine.unchanged.title':
    'No hace falta cambiar nada',
  'ai.refine.unchanged.body':
    'Tu Fuselist ya cumple con eso, así que no cambiamos nada.',
  'ai.refine.clarify.conflicting':
    'Algunos de estos cambios se contradicen. Prueba a describirlos de otra forma.',
  'ai.refine.clarify.conflictingNamed':
    'Estos cambios se contradicen entre sí o con las canciones que mantienes: {names}.',
  'ai.refine.clarify.conflictingLimit':
    'Las canciones que mantienes no entran en una Fuselist de {limit} canciones.',
  'ai.refine.clarify.outOfRange':
    'Esta Fuselist tiene {limit} canciones, así que no podemos mantener una canción más allá de esa posición.',
  'ai.refine.clarify.ambiguous':
    'Necesitamos un poco más de detalle. Indica un número exacto de canciones o minutos, o qué agregar, quitar o mantener.',
  'ai.refine.clarify.unsupported':
    'Todavía no podemos hacer ese tipo de cambio. Prueba con otro.',
  'ai.refine.clarify.genreExclusion':
    'Todavía no podemos excluir canciones por género de forma confiable, así que no cambiamos nada. Indica qué artistas o canciones dejar afuera, o elige los géneros que sí quieres.',
  'ai.refine.clarify.unsupportedNamed':
    'Todavía no podemos hacer estos cambios: {items}. Prueba con otros.',
  'ai.refine.clarify.notARefinement':
    'Eso no parece un cambio para esta Fuselist. Dinos qué agregar, quitar o mantener.',
  'ai.refine.clarify.mixedSeeds':
    'Podemos partir de artistas, canciones o géneros, pero de uno a la vez. Prueba un cambio que use solo uno.',
  'ai.refine.clarify.ordering':
    'No podemos ordenar las canciones así. Pide Artista A–Z, Título A–Z o Al azar.',
  'ai.refine.clarify.artistNotKept':
    'No hay canciones de {names} en esta Fuselist para mantener.',
  'ai.refine.clarify.singleArtist':
    'Descubrir parte de un solo artista. Nombra solo uno o pide una mezcla.',
  'ai.refine.clarify.singleTrack':
    'Descubrir parte de una sola canción. Nombra solo una.',
  'ai.refine.clarify.tooManyArtists':
    'Una mezcla puede usar hasta {limit} artistas y este cambio usaría {count}. Prueba con menos artistas.',
  'ai.refine.clarify.tooManyGenres':
    'Una mezcla puede usar hasta {limit} géneros y este cambio usaría {count}. Prueba con menos géneros.',
  'ai.refine.error.inProgress':
    'Ya estamos afinando esta Fuselist. Espera un momento y vuelve a intentarlo.',
  'ai.refine.error.limit':
    'Esta Fuselist ya no se puede afinar más. Guárdala así o empieza de nuevo.',
  'ai.refine.error.superseded':
    'Esta Fuselist cambió mientras leíamos tu pedido. Vuelve a intentarlo.',
  'ai.refine.error.unavailable':
    'Esta Fuselist ya se guardó o transfirió, así que no se puede afinar. Empieza de nuevo para crear otra.',
  'ai.refine.error.pending':
    'Hay un cambio esperando tu revisión. Aplícalo o descártalo primero.',
  'ai.refine.error.stale':
    'Esa propuesta quedó desactualizada. Cargamos la última versión de tu Fuselist.',
  'ai.refine.error.generic':
    'No pudimos afinar esta Fuselist. Vuelve a intentarlo.',
  'ai.refine.error.settle':
    'No pudimos actualizar tu Fuselist. Vuelve a intentarlo.',
  'runStatus.label':
    'Creación de playlist',
  'runStatus.active.mix':
    'Creando tu mezcla',
  'runStatus.active.discover':
    'Creando tu Fuselist de Descubrir',
  'runStatus.succeeded.mix':
    'Tu mezcla está lista',
  'runStatus.succeeded.discover':
    'Tu Fuselist de Descubrir está lista',
  'runStatus.failed.mix':
    'No se pudo crear tu mezcla',
  'runStatus.failed.discover':
    'No pudimos crear tu Fuselist de Descubrir',
  'runStatus.busy.mix':
    'Espera a que termine tu mezcla antes de empezar otra.',
  'runStatus.busy.discover':
    'Espera a que termine tu Fuselist de Descubrir antes de empezar otra.',
  'runStatus.viewProgress':
    'Ver progreso',
  'runStatus.viewPlaylist':
    'Ver playlist',
  'runStatus.viewDetails':
    'Ver detalles',
  'runStatus.dismiss':
    'Cerrar',
  'home.welcome': 'Te damos la bienvenida, Melofuser.',
  'home.title': '¿Qué fusionamos hoy?',
  'home.subtitle':
    'Elige por dónde empezar. Sin conectar Spotify, el resultado es temporal y Melofuse no lo guarda.',
  'home.actionsLabel': 'Formas de crear',
  'home.mixDescription': 'Fusiona los artistas o géneros que te gustan.',
  'home.discoverDescription': 'Parte de un artista o una canción y descubre qué suena alrededor.',
  'home.aiDescription': 'Cuéntanos qué quieres escuchar.',
  'home.connectTitle': '¿Quieres guardar tus playlists directo en Spotify?',
  'home.connectBody':
    'Conecta Spotify para guardar playlists privadas en tu cuenta, tener una biblioteca y ver tus estadísticas. Las opciones de arriba funcionan sin conectar.',
  'spotifyPreview.generate':
    'Crear Fuselist',
  'spotifyPreview.generating':
    'Creando…',
  'spotifyPreview.generateNew':
    'Volver a fusionar',
  'spotifyPreview.working':
    'Fusionando tu música',
  'spotifyPreview.leaveNote':
    'Puedes recorrer otras secciones mientras tanto; solo mantén esta pestaña abierta. No se guarda nada en Spotify hasta que elijas Guardar en Spotify.',
  'spotifyPreview.eyebrow':
    'Fuselist · aún sin guardar',
  'spotifyPreview.temporary':
    'Esta Fuselist es temporal. Solo se convierte en una playlist en tu cuenta de Spotify cuando eliges Guardar en Spotify.',
  'previewExpiry.minutes': 'Expira en {minutes} min',
  'previewExpiry.underOneMinute': 'Expira en menos de 1 min',
  'previewExpiry.expired': 'Esta Fuselist expiró. Crea una nueva para continuar.',
  'previewExpiry.aiSpotifyHint': 'Puedes seguir escuchando, pero ya no se puede guardar ni afinar.',
  'previewExpiry.aiGuestHint': 'Ya no se puede afinar ni transferir.',
  'previewExpiry.aiGuestNoTransferHint': 'Ya no se puede afinar.',
  'spotifyPreview.readyAnnouncement':
    'Tu Fuselist está lista, aún sin guardar',
  'spotifyPreview.titleRequired':
    'Añade un título para guardar esta playlist.',
  'spotifyPreview.recreateNote':
    'Si cambias estos ajustes, se crea una Fuselist nueva. Esta se queda aquí hasta que la nueva esté lista.',
  'spotifyPreview.confirming':
    'Confirmando si la playlist se guardó en Spotify…',
  'spotifyPreview.confirmingShort':
    'Confirmando…',
  'spotifyPreview.confirmingPaused':
    'Melofuse aún no pudo confirmar el guardado. Comprueba el estado de nuevo y no la guardes otra vez hasta saber el resultado.',
  'spotifyPreview.checkStatus':
    'Comprobar estado',
  'spotifyPreview.expiredTitle':
    'Esta Fuselist expiró',
  'spotifyPreview.expired':
    'Conservamos las Fuselists sin guardar unos 30 minutos, y esta ya expiró. Puedes volver a fusionarla con los mismos ajustes, pero las canciones pueden ser distintas.',
  'spotifyPreview.unavailableTitle':
    'Esta Fuselist ya no está disponible',
  'spotifyPreview.unavailableMaybeSaved':
    'Melofuse ya no encuentra esta selección ni puede confirmar si se guardó. Si estabas guardándola, revisa tus playlists en Spotify antes de crear otra. Una selección nueva puede tener canciones distintas.',
  'spotifyPreview.lost':
    'Ya no encontramos esta Fuselist. Puedes volver a fusionarla con los mismos ajustes, pero las canciones pueden ser distintas.',
  'spotifyPreview.generateAgain':
    'Volver a fusionar',
  'spotifyPreview.regenerationFailed':
    'No pudimos crear una Fuselist nueva. Esta sigue aquí.',
  'spotifyPreview.replaceTitle':
    '¿Reemplazar tu Fuselist sin guardar?',
  'spotifyPreview.replaceBody.mix':
    'Tu mezcla todavía no está guardada en Spotify. Si creas esta nueva, se descartará.',
  'spotifyPreview.replaceBody.discover':
    'Tu Fuselist de Descubrir todavía no está guardada en Spotify. Si creas esta nueva, se descartará.',
  'spotifyPreview.replaceConfirm':
    'Reemplazar Fuselist',
  'spotifyPreview.replaceCancel':
    'Conservar Fuselist',
  'spotifySave.reason.outcomeUnknown':
    'Spotify no confirmó si la playlist se creó, así que puede existir en tu cuenta. Revisa Spotify. Melofuse no intentará guardarla de nuevo desde aquí.',
  'spotifySave.reason.tracksIncomplete':
    'La playlist existe en Spotify, pero puede que falten canciones. Ábrela en Spotify para comprobar cuáles se añadieron.',
  'spotifySave.reason.libraryNotSaved':
    'La playlist está en Spotify con todas sus canciones, pero Melofuse no pudo añadirla a tu biblioteca.',
  'spotifySave.reason.interrupted':
    'El guardado se interrumpió antes de que Melofuse pudiera confirmarlo. La playlist puede existir en tu cuenta de Spotify, así que revisa allí antes de crear otra.',
  'runStatus.preview.mix':
    'Tu mezcla está lista · aún sin guardar',
  'runStatus.preview.discover':
    'Tu Fuselist de Descubrir está lista · aún sin guardar',
  'runStatus.saving.mix':
    'Guardando tu mezcla en Spotify',
  'runStatus.saving.discover':
    'Guardando tu playlist de Descubrir en Spotify',
  'runStatus.confirming.mix':
    'Confirmando que tu mezcla se guardó',
  'runStatus.confirming.discover':
    'Confirmando que tu playlist de Descubrir se guardó',
  'runStatus.saved.mix':
    'Tu mezcla está guardada en Spotify',
  'runStatus.saved.discover':
    'Tu playlist de Descubrir está guardada en Spotify',
  'runStatus.expired.mix':
    'Tu mezcla sin guardar expiró',
  'runStatus.expired.discover':
    'Tu Fuselist de Descubrir sin guardar expiró',
  'runStatus.viewPreview':
    'Ver Fuselist',
  'restricted.title':
    'Crear playlists requiere acceso autorizado a Spotify',
  'restricted.guestBody':
    'Por ahora, Melofuse solo crea playlists para cuentas de Spotify autorizadas para esta integración. Si la tuya es una de ellas, conéctala para continuar. Si ya tienes una cuenta de Melofuse, al conectarte también puedes eliminarla.',
  'restricted.accountBody':
    'La cuenta de Spotify que conectaste no está autorizada para crear playlists en Melofuse. Puedes cerrar sesión o desconectar Spotify desde el menú de la cuenta.',
  'restricted.landingNote':
    'Actualmente, crear playlists requiere una cuenta de Spotify autorizada para Melofuse.',
  'restricted.accessIntro':
    'Actualmente, crear playlists en Melofuse requiere una cuenta de Spotify autorizada para esta integración.',
  'restricted.accessWithoutBody':
    'Puedes conocer Melofuse, pero no puedes crear playlists sin una cuenta de Spotify autorizada.',
  'restricted.accessWithBody':
    'Crear playlists, guardarlas en tu cuenta de Spotify, usar tu biblioteca y ver tus estadísticas requiere una cuenta habilitada para esta integración.',
  'restricted.authRestricted':
    'Esta cuenta de Spotify no está habilitada para conectarse con Melofuse. Spotify limita qué cuentas pueden conectarse a esta integración.',
  'restricted.authDenied':
    'No terminaste de conectar tu cuenta de Spotify. Puedes intentarlo de nuevo.',
  'restricted.authFailed':
    'No pudimos conectar con Spotify. Inténtalo de nuevo en un momento.',
  'nav.createSection': 'Crear',
  'nav.mix': 'Mezclar',
  'nav.libraryPlaylists': 'Melofusiones',
  'nav.createMenu': 'Secciones de Crear',
  'nav.libraryMenu': 'Secciones de la biblioteca',
  'account.connectedWithSpotify': 'Conectado con Spotify',
  'landing.waysTitle': 'Formas de empezar',
  'landing.exampleNote': 'Una Melofusión de ejemplo. Sin afiliación con los artistas nombrados.',
  'home.subtitleSpotify': 'Parte de la música que te gusta. Primero verás tu Fuselist, y no se crea ninguna playlist en Spotify hasta que la guardes.',
  'home.recentTitle': 'Guardadas recientemente',
  'home.recentViewAll': 'Ver biblioteca',
  'home.resumeAi': 'Tu pedido de Crear con IA',
  'home.resumeAiAction': 'Continuar',
  'reuse.loaded':
    'Estos ajustes vienen de una receta guardada. No se crea nada hasta que lo pidas.',
  'reuse.startFresh': 'Empezar sin esta receta',
  'reuse.loading': 'Cargando la receta guardada…',
  'reuse.unavailable': 'Esta receta no está disponible.',
  'reuse.unavailableHint':
    'Puede que se haya quitado de Melofuse o que pertenezca a otra cuenta.',
  'reuse.error': 'No se pudo cargar la receta.',
  'reuse.retry': 'Reintentar',
  'reuse.genreUnavailable': 'Ya no está disponible',
  'reuse.exclusions': 'Exclusiones',
  'reuse.removeExclusion': 'Quitar {name}',
  'reuse.durationActive':
    'Apuntamos a unos {minutes} minutos, eligiendo entre la cantidad de canciones que indicaste.',
  'reuse.useSongCount': 'Usar la cantidad de canciones',
  'reuse.durationCleared':
    'Se quitó la duración objetivo. Ahora el límite es la cantidad de canciones.',
  'reuse.durationResult': 'Ajustamos las canciones a unos {minutes} minutos.',
  'reuse.omittedSeeds':
    'No pudimos usar {names}. Todo lo demás está incluido.',
  'recovery.update.title': 'Hay una nueva versión de Melofuse',
  'recovery.update.body':
    'Publicamos una actualización mientras esta página estaba abierta y no pudo terminar de cargar. Recarga para continuar con la última versión.',
  'recovery.update.reloading': 'Actualizando Melofuse…',
  'recovery.updateBusy.body':
    'Publicamos una actualización mientras esta página estaba abierta. No recargamos porque todavía estamos creando una Fuselist. Vuelve atrás para seguir viéndola o recarga cuando esté lista.',
  'recovery.offline.title': 'Sin conexión',
  'recovery.offline.body':
    'No pudimos cargar esta página. Revisa tu conexión y vuelve a cargarla.',
  'recovery.unexpected.title': 'No pudimos mostrar esta página',
  'recovery.unexpected.body':
    'Algo falló de nuestro lado. Vuelve a intentarlo o regresa a Crear.',
  'recovery.fatal.body':
    'Algo falló y la página se detuvo. Recárgala para continuar.',
  'recovery.apiUnavailable.title': 'No podemos conectar ahora',
  'recovery.apiUnavailable.body':
    'No pudimos comunicarnos con nuestros servidores para comprobar tu sesión. Vuelve a intentarlo en un momento.',
  'recovery.reload': 'Recargar página',
  'recovery.goBack': 'Volver atrás',
  'recovery.backToCreate': 'Volver a Crear',
  'recovery.unsaved.title': 'No pudimos abrir esa página',
  'recovery.unsaved.updateBody':
    'Hay una versión nueva de Melofuse y esa página no cargó. Tus cambios siguen aquí. Quédate para terminarlos y luego recarga. Si sales ahora, se perderán.',
  'recovery.unsaved.offlineBody':
    'Parece que no tienes conexión y esa página no cargó. Tus cambios siguen aquí. Quédate para terminarlos o sal y se perderán.',
  'recovery.unsaved.leave': 'Salir de todos modos',
}
