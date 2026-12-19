import type { MessageKey } from './en'

export const pt: Record<MessageKey, string> = {
  'brand.tagline': 'Una as músicas que você ama em novas playlists.',
  'brand.description':
    'Misture os artistas e gêneros que você ama, ou comece por uma música e veja aonde ela te leva.',
  'brand.descriptionWithAi':
    'Misture artistas ou gêneros, siga uma música até algo novo ou conte o que você quer ouvir.',
  'nav.logOut': 'Sair',
  'nav.deleteAccount': 'Desconectar o Spotify e excluir a conta…',
  'account.delete.title': 'Desconectar o Spotify e excluir sua conta do Melofuse?',
  'account.delete.body':
    'O Melofuse exclui sua conta e tudo o que guarda sobre você: seu perfil, seu acesso ao Spotify, sua biblioteca do Melofuse e suas estatísticas de uso. Para usar o Melofuse de novo, você vai conectar o Spotify do zero.',
  'account.delete.spotifyNote':
    'Sua conta do Spotify e as playlists já salvas lá não são tocadas. O Melofuse continua na sua lista de apps autorizados até você removê-lo em spotify.com/account/apps.',
  'account.delete.confirm': 'Desconectar e excluir',
  'account.delete.working': 'Desconectando…',
  'account.delete.error':
    'Não conseguimos terminar de desconectar sua conta. Tente novamente.',
  'reconnect.expired':
    'Sua conexão com o Spotify não é mais válida. Reconecte para continuar usando o Melofuse.',
  'account.delete.sessionExpired':
    'Sua sessão expirou, então não conseguimos confirmar que sua conta foi excluída. Entre novamente para terminar de desconectá-la.',
  'account.delete.signIn': 'Entrar com o Spotify',
  'nav.account': 'Menu da conta',
  'nav.discover': 'Descobrir',
  'nav.library': 'Biblioteca',
  'nav.stats': 'Estatísticas',
  'nav.main': 'Menu principal',
  'nav.appHome': 'Início do Melofuse',
  'nav.skipToContent': 'Pular para o conteúdo',
  'playlist.name.mix': 'Melofuse · Mistura · {seeds}',
  'playlist.name.mixEmpty': 'Melofuse · Mistura',
  'playlist.name.discover': 'Melofuse · Descobrir · {seed}',
  'playlist.name.discoverFallback': 'Descobrir',
  'playlist.description.empty': 'Criada com o Melofuse.',
  'playlist.description.one': 'Criada com o Melofuse a partir de {name}.',
  'playlist.description.two':
    'Criada com o Melofuse a partir de {first} e {second}.',
  'playlist.description.many':
    'Criada com o Melofuse a partir de {first} e mais {count}.',
  'playlist.discoverDescription.artist':
    'Inspirada em {seed}. Criada com o Melofuse.',
  'playlist.discoverDescription.track':
    'Inspirada em “{seed}”, de {artist}. Criada com o Melofuse.',
  'lang.label': 'Idioma',
  'lang.en': 'EN',
  'lang.es': 'ES',
  'lang.pt': 'PT',
  'lang.enName': 'English',
  'lang.esName': 'Español',
  'lang.ptName': 'Português',
  'preferences.open': 'Preferências',
  'preferences.title': 'Preferências',
  'preferences.subtitle':
    'Vale para tudo o que você cria no Melofuse.',
  'preferences.persistToLibrary': 'Salvar na biblioteca',
  'preferences.persistToLibraryHint':
    'Guarda a receita de cada playlist que você salva, não as músicas, como uma Melofusão na sua biblioteca. Desative para salvar só no Spotify; suas estatísticas continuam sendo atualizadas.',
  'discover.title': 'Comece por uma música ou um artista que você ama',
  'discover.subtitle':
    'Escolha um e a gente segue o fio até a música que está por perto.',
  'discover.modeArtist': 'Artista',
  'discover.modeTrack': 'Música',
  'discover.stepSeed': 'Ponto de partida',
  'discover.stepDetails': 'Quantas músicas',
  'discover.artist': 'Artista',
  'discover.track': 'Música',
  'discover.addArtist': 'Escolha um artista primeiro.',
  'discover.addTrack': 'Escolha uma música primeiro.',
  'discover.needArtist': 'Escolha um artista para continuar.',
  'discover.needTrack': 'Escolha uma música para continuar.',
  'discover.removeTrack': 'Remover {name}',
  'discover.workingHint': 'Seguindo o fio até músicas relacionadas…',
  'discover.failed': 'Não conseguimos criar sua Fuselist. Tente de novo.',
  'discover.noTracksFound':
    'Não encontramos músicas a partir dessa escolha. Tente outro ponto de partida ou remova algum filtro.',
  'discover.resolveFailed':
    'Não encontramos essa música no Spotify. Tente outra.',
  'create.title': 'O que entra na sua mistura?',
  'create.subtitle':
    'Junte os artistas ou os gêneros que você ama. A gente encontra as músicas.',
  'create.modeArtists': 'Artistas',
  'create.modeGenres': 'Gêneros',
  'create.stepSource': 'Artistas ou gêneros',
  'create.generateCover': 'Adicionar uma capa',
  'create.coverFailed': 'Não foi possível adicionar a capa.',
  'create.artists': 'Artistas',
  'create.genres': 'Gêneros',
  'create.refineResults': 'Filtros',
  'create.refineResultsNone': 'Opcional · Sem filtros',
  'create.advanced': 'Avançado',
  'create.noFilters': 'Sem filtros',
  'create.orderSummary': 'Ordem: {order}',
  'recipe.title': 'Sua receita',
  'recipe.emptyArtists': 'Seus artistas vão se encontrar aqui.',
  'recipe.emptyGenres': 'Seus gêneros vão se encontrar aqui.',
  'recipe.emptySeed': 'Seu ponto de partida aparecerá aqui.',
  'recipe.stackArtists': 'Artistas desta receita: {names}',
  'recipe.stackGenres': 'Gêneros desta receita: {names}',
  'recipe.filters': 'Filtros',
  'recipe.songs': 'Músicas',
  'recipe.budgetValue': '≈ {count}',
  'recipe.budgetCap': 'de {cap} músicas',
  'create.region': 'Região',
  'create.regionAny': 'Qualquer região',
  'create.regionHint': 'Opcional · Filtra os artistas por região para todos os gêneros selecionados.',
  'discover.regionHint': 'Opcional · Limita os resultados a uma cena ou região.',
  'create.vocals': 'Vocais',
  'create.vocalsAny': 'Qualquer',
  'create.femaleVocals': 'Vocais femininos',
  'create.vocalsHint': 'Opcional · Filtra os artistas dos resultados pelos vocais.',
  'create.decade': 'Década',
  'create.decadeAny': 'Qualquer',
  'create.decadeHint': 'Opcional · Usa o ano de lançamento da versão de cada música.',
  'create.eraAny': 'Qualquer época',
  'create.releaseRangeFrom': 'A partir de {year}',
  'create.releaseRangeTo': 'Até {year}',
  'create.excludeLive': 'Excluir versões ao vivo',
  'create.excludeLiveHint': 'Evita gravações identificadas como ao vivo ou unplugged.',
  'create.noLiveVersions': 'Sem versões ao vivo',
  'region.latin': 'América Latina',
  'region.american': 'Estados Unidos',
  'region.british': 'Reino Unido',
  'region.argentina': 'Argentina',
  'region.brazilian': 'Brasil',
  'region.uruguay': 'Uruguai',
  'region.colombia': 'Colômbia',
  'region.mexico': 'México',
  'region.chile': 'Chile',
  'region.peru': 'Peru',
  'region.venezuela': 'Venezuela',
  'region.spanish': 'Espanha',
  'create.paste': 'Colar uma lista de artistas',
  'create.pastePlaceholder': 'Radiohead\nTame Impala\n…',
  'create.resolve': 'Adicionar artistas',
  'create.resolveEmpty': 'Cole pelo menos um nome de artista.',
  'create.resolveTooMany': 'Você pode selecionar no máximo {max} artistas.',
  'create.resolveUnresolved':
    'Não encontramos: {names}. Confira os nomes e tente de novo.',
  'create.resolveError': 'Alguns artistas não foram encontrados. Confira os nomes e tente de novo.',
  'create.tracksPerArtist': 'Músicas por artista',
  'create.tracksPerGenre': 'Músicas por gênero',
  'create.tracksMaxPerArtist': 'Até {max} músicas por artista',
  'create.tracksMaxPerGenre': 'Até {max} músicas por gênero',
  'create.tracksAdjusted': 'Ajustado para {count}',
  'create.reach': 'Familiaridade',
  'create.mix.popular': 'Mais conhecidas',
  'create.mix.balanced': 'Equilibrada',
  'create.mix.rarities': 'Menos óbvias',
  'create.mixHint': 'Escolha o quanto as músicas devem ser conhecidas.',
  'create.mix.popular.hint': 'Puxa para os hits.',
  'create.mix.balanced.hint':
    'Os hits, com algumas menos óbvias no meio.',
  'create.mix.rarities.hint':
    'Puxa para as que você pode ter deixado passar.',
  'create.order': 'Ordem das músicas',
  'create.orderHint': 'Como as músicas são organizadas na lista.',
  'create.order.artist': 'Artista A–Z',
  'create.order.artist.hint': 'Ordena por nome do artista e depois pela música.',
  'create.order.title': 'Título A–Z',
  'create.order.title.hint': 'Ordena pelo nome da música.',
  'create.order.random': 'Aleatório',
  'create.order.random.hint': 'Embaralha toda a lista.',
  'create.perArtistOne': '1 música por artista',
  'create.perArtist': '{songs} músicas por artista',
  'create.perGenreOne': '1 música por gênero',
  'create.perGenre': '{songs} músicas por gênero',
  'create.addArtist': 'Adicione pelo menos um artista.',
  'create.addGenre': 'Adicione pelo menos um gênero.',
  'create.needArtist': 'Adicione pelo menos um artista para continuar.',
  'create.needGenre': 'Adicione pelo menos um gênero para continuar.',
  'create.maxArtists': 'Máximo de {max} artistas.',
  'create.maxGenres': 'Máximo de {max} gêneros.',
  'create.clearAll': 'Limpar tudo',
  'create.removeArtist': 'Remover {name}',
  'create.failed': 'Não conseguimos criar sua Fuselist. Tente de novo.',
  'create.failedTitle': 'Não conseguimos criar sua Fuselist',
  'create.ready': 'Sua Fuselist está pronta',
  'create.createAnother': 'Criar outra',
  'create.adjustAndRecreate': 'Testar outros ajustes',
  'create.settings': 'Ajustes usados',
  'create.showSettings': 'Mostrar ajustes',
  'create.hideSettings': 'Ocultar ajustes',
  'create.summaryMore': '+{count} mais',
  'create.workingHint': 'Procurando músicas que combinam entre si…',
  'create.workingHintSlow':
    'Montando a mistura: pode demorar um pouco…',
  'create.workingHintLong':
    'Ainda trabalhando — misturas maiores costumam demorar mais…',
  'create.workingHintVeryLong':
    'Ainda em andamento — obrigado pela paciência…',
  'create.progressResolving': 'Reunindo suas escolhas',
  'create.progressMatching': 'Buscando músicas',
  'create.progressCount': '{current} de {total} músicas',
  'create.nearCompleteTracks':
    'Adicionamos {count} de {requested} músicas: quase o total solicitado.',
  'create.partialTracks':
    'Encontramos {count} de {requested} músicas. Tente outros artistas, gêneros ou outra opção de familiaridade.',
  'create.noTracksFound':
    'Desta vez não encontramos músicas. Tente outros artistas ou gêneros, ou remova algum filtro.',
  'create.openSpotify': 'Abrir no Spotify',
  'create.copyLink': 'Copiar link',
  'create.copied': 'Copiado',
  'preview.publishedPlayer': 'Ouça sua playlist',
  'preview.modeLabel': 'Ouvir',
  'preview.modeHere': 'Ouvir aqui',
  'preview.modeDevice': 'Reproduzir em um dispositivo',
  'preview.playOnDevice': 'Reproduzir tudo',
  'preview.connectList': 'Reproduzir no Spotify',
  'preview.connectHint':
    'Reproduz em um dispositivo do Spotify Connect. Requer Spotify Premium. Escolha um dispositivo e toque em Reproduzir — isso não abre o Spotify em uma nova aba.',
  'preview.show': 'Prévia',
  'preview.hide': 'Ocultar prévia',
  'preview.playSending': 'Enviando ao Spotify…',
  'preview.playOpened':
    'Enviado ao Spotify. Se nada tocar, confira o dispositivo ou toque em Reproduzir no Spotify.',
  'preview.playError': 'Não foi possível iniciar a reprodução. Tente de novo.',
  'preview.premiumRequired':
    'A reprodução em um dispositivo requer Spotify Premium.',
  'preview.sessionExpired':
    'Sua sessão do Spotify expirou. Entre novamente e tente outra vez.',
  'preview.invalidPlayback':
    'Não foi possível reproduzir esta seleção no Spotify.',
  'preview.deviceLabel': 'Dispositivo',
  'preview.deviceLoading': 'Procurando dispositivos do Spotify…',
  'preview.deviceLoadError':
    'Não foi possível carregar os dispositivos do Spotify. Atualize e tente de novo.',
  'preview.deviceEmpty':
    'Nenhum dispositivo compatível do Spotify foi encontrado. Abra o Spotify no celular, computador ou caixa de som e atualize.',
  'preview.deviceSelectPlaceholder': 'Escolha um dispositivo',
  'preview.deviceSelectNeeded': 'Escolha um dispositivo antes de reproduzir.',
  'preview.deviceReady': 'Reproduzindo em {device}.',
  'preview.deviceActive': 'Ativo',
  'preview.deviceRefresh': 'Atualizar dispositivos',
  'preview.deviceMissing':
    'Nenhum dispositivo do Spotify está disponível agora. Abra o Spotify, atualize os dispositivos e tente de novo.',
  'preview.retryPlay': 'Tentar de novo',
  'preview.embedLoading': 'Carregando o player do Spotify…',
  'preview.embedPlayHint':
    'Se a reprodução não começar, toque em Play no player.',
  'preview.embedUnavailable':
    'Não foi possível iniciar o player na página. Toque em Reproduzir no player ou use Reproduzir em um dispositivo.',
  'preview.openInSpotify': 'Abrir no Spotify',
  'search.placeholder': 'Buscar artistas…',
  'search.trackPlaceholder': 'Buscar músicas…',
  'search.clear': 'Limpar busca',
  'search.artistResults': 'Resultados de artistas',
  'search.trackResults': 'Resultados de músicas',
  'search.resultsOne': '1 resultado disponível.',
  'search.resultsMany': '{count} resultados disponíveis.',
  'search.error': 'Não foi possível buscar artistas. Tente de novo.',
  'search.trackError': 'Não foi possível buscar músicas. Tente de novo.',
  'search.empty': 'Nenhum artista encontrado.',
  'search.trackEmpty': 'Nenhuma música encontrada.',
  'search.added': 'Adicionado',
  'search.homonymPosition': 'resultado {position} de {total} com este nome',
  'errors.rateLimited':
    'Há solicitações demais. Tente de novo em {wait}.',
  'errors.rateLimitedLater':
    'Há solicitações demais. Tente de novo mais tarde.',
  'errors.concurrencyLimited':
    'Outra Fuselist ainda está sendo criada. Aguarde terminar e tente de novo.',
  'errors.capacityExceeded':
    'O Melofuse está ocupado no momento. Tente de novo em {wait}.',
  'errors.capacityExceededLater':
    'O Melofuse está ocupado no momento. Tente de novo mais tarde.',
  'errors.serviceUnavailable':
    'O Melofuse está temporariamente indisponível. Tente de novo em {wait}.',
  'errors.serviceUnavailableLater':
    'O Melofuse está temporariamente indisponível. Tente de novo mais tarde.',
  'errors.wait.oneSecond': 'cerca de 1 segundo',
  'errors.wait.seconds': 'cerca de {n} segundos',
  'errors.wait.oneMinute': 'cerca de 1 minuto',
  'errors.wait.minutes': 'cerca de {n} minutos',
  'errors.wait.oneHour': 'cerca de 1 hora',
  'errors.wait.hours': 'cerca de {n} horas',
  'errors.spotifyLimit.spotifyWait':
    'O Spotify está limitando temporariamente as solicitações do Melofuse e pediu para esperar {wait} antes de tentar de novo.',
  'errors.spotifyLimit.estimate':
    'O Spotify está limitando temporariamente as solicitações do Melofuse. O Melofuse estima {wait}, mas pode levar mais tempo.',
  'errors.spotifyLimit.unknown':
    'O Spotify está limitando temporariamente as solicitações do Melofuse. Tente de novo mais tarde.',
  'errors.spotifyLimit.why':
    'Por que estou vendo isso?',
  'errors.spotifyLimit.hide':
    'Ocultar detalhes',
  'errors.spotifyLimit.explanation':
    'O Spotify limita quantas solicitações os aplicativos podem fazer em determinado período. O Melofuse atingiu esse limite temporariamente. Isso afeta a integração do Melofuse com o Spotify, não a sua conta. Você não precisa reconectá-la; tente de novo mais tarde.',
  'errors.lastfmMissing':
    'As recomendações de músicas relacionadas não estão disponíveis. Tente mais tarde.',
  'errors.discoveryUnavailable':
    'As recomendações musicais não estão disponíveis no momento.',
  'errors.discoveryRateLimited':
    'As recomendações musicais estão limitadas no momento. Tente de novo em alguns minutos.',
  'errors.lastfmSimilar':
    'Não foi possível carregar música relacionada agora. Tente de novo.',
  'errors.regionLookupUnavailable':
    'Não conseguimos verificar a região dos resultados agora. Tente mais tarde ou remova a região.',
  'errors.artistFilterLookupUnavailable':
    'Não conseguimos verificar a região ou os vocais dos resultados agora. Tente mais tarde ou remova esses filtros.',
  'errors.genreLookupUnavailable':
    'Não encontramos artistas suficientes para este gênero. Tente outro gênero ou tente mais tarde.',
  'errors.artistResolve':
    'Não encontramos um dos artistas selecionados no Spotify. Tente buscá-lo.',
  'errors.artistResolveNamed':
    'Não encontramos “{name}” no Spotify. Tente buscar esse artista.',
  'errors.trackResolveNamed':
    'Não encontramos a música “{name}” no Spotify. Tente outra.',
  'genre.searchPlaceholder': 'Buscar gêneros…',
  'genre.loadError': 'Não foi possível carregar os gêneros. Tente de novo.',
  'genre.empty': 'Nenhum gênero correspondente encontrado.',
  'genre.remove': 'Remover {name}',
  'genre.mains': 'Gêneros populares',
  'genre.results': 'Resultados',
  'genre.exploreSeedHint': 'Com base em:',
  'genre.suggestMore': 'Mostrar mais',
  'genre.exploreEmpty': 'Ainda não há sugestões. Tente outro gênero da sua lista.',
  'genre.exploreExhausted': 'Por enquanto é só isso.',
  'artist.exploreSeedHint': 'Com base em:',
  'artist.exploreError': 'Não foi possível carregar sugestões agora.',
  'artist.exploreEmpty': 'Ainda não há sugestões. Tente outro artista da sua lista.',
  'artist.exploreExhausted': 'Por enquanto é só isso.',
  'artist.exploreResolveError':
    'Não foi possível adicionar esse artista. Tente buscá-lo.',
  'artist.suggestMore': 'Mostrar mais',
  'library.title': 'Sua biblioteca',
  'library.subtitle':
    'Cada Melofusão guarda a receita de uma playlist que você salvou, não necessariamente as músicas originais.',
  'library.loading': 'Carregando biblioteca…',
  'library.loadError': 'Não foi possível carregar sua biblioteca.',
  'common.retry': 'Tentar de novo',
  'library.emptyTitle': 'Ainda não há Melofusões',
  'library.emptyBody':
    'Com “Salvar na biblioteca” ativado, cada playlist que você salvar no Spotify deixa a receita aqui como uma Melofusão. As músicas não ficam armazenadas. Você pode mudar isso em Preferências.',
  'library.emptyCta': 'Começar a misturar',
  'library.refresh': 'Verificar disponibilidade',
  'library.refreshError':
    'Não foi possível verificar a disponibilidade. Tente de novo em breve.',
  'library.refreshHint':
    'Verifica se essas playlists ainda estão na sua biblioteca do Spotify. Suas Melofusões não mudam.',
  'library.refreshChecked': 'Verificado. {details}.',
  'library.refreshAvailable': '{count} ainda estão na sua biblioteca do Spotify',
  'library.refreshAbsent': '{count} não estão na sua biblioteca do Spotify',
  'library.refreshNotFound': '{count} não podem ser abertas no Spotify',
  'library.refreshStoppedLead': 'A verificação parou antes do fim.',
  'library.refreshStoppedNone':
    'A verificação parou antes do fim. Nada novo foi confirmado, e suas playlists mantiveram o estado anterior.',
  'library.refreshConfirmed': '{count} confirmadas na sua biblioteca do Spotify.',
  'library.refreshKeptRest': 'O restante manteve o estado anterior.',
  'library.refreshKeptAll': 'Suas playlists mantiveram o estado anterior.',
  'library.refreshPartialLead': 'Algumas playlists não puderam ser confirmadas.',
  'library.refreshKeptOne': '1 manteve o estado anterior.',
  'library.refreshKeptMany': '{count} mantiveram o estado anterior.',
  'library.refreshNone':
    'Não há playlists para verificar. Suas Melofusões continuam no Melofuse.',
  'library.searchPlaceholder': 'Buscar Melofusões…',
  'library.clearSearch': 'Limpar busca',
  'library.searchEmptyTitle': 'Nenhuma Melofusão com esse nome',
  'library.searchEmptyBody': 'Tente outro nome ou limpe a busca.',
  'library.showingCount': 'Mostrando {shown} de {total}',
  'library.loadMore': 'Ver mais',
  'library.confirmAction': 'Remover',
  'library.dismiss': 'Fechar',
  'library.deleteTitle': 'Remover do Melofuse?',
  'library.purgeTitle': 'Remover do Spotify?',
  'library.bulkPurgeTitle': 'Remover do Spotify?',
  'library.actionFailedTitle': 'Não foi possível concluir',
  'library.actionPartialTitle': 'Concluído em parte',
  'stats.eyebrow': 'Estatísticas',
  'stats.title': 'Suas estatísticas',
  'stats.subtitle':
    'Os artistas e gêneros que você mais une. Eles ficam mesmo se você limpar a biblioteca.',
  'stats.loading': 'Carregando estatísticas…',
  'stats.loadError': 'Não foi possível carregar as estatísticas.',
  'stats.emptyTitle': 'Seu som vai aparecer aqui',
  'stats.emptyBody':
    'Crie algumas playlists e a gente mostra os artistas e gêneros para os quais você sempre volta.',
  'stats.emptyCta': 'Começar a misturar',
  'stats.topArtists': 'Artistas mais usados',
  'stats.topGenres': 'Gêneros mais usados',
  'stats.topEmpty': 'Nada por aqui ainda.',
  'stats.uniqueArtists': 'Artistas usados',
  'stats.uniqueGenres': 'Gêneros usados',
  'stats.artistMixes': 'Playlists por artista',
  'stats.genreMixes': 'Playlists por gênero',
  'stats.reset': 'Redefinir estatísticas',
  'stats.resetTitle': 'Redefinir suas estatísticas?',
  'stats.resetBody':
    'Apaga suas classificações e seus contadores. Sua biblioteca e as playlists do Spotify não serão alteradas.',
  'stats.resetConfirm': 'Redefinir',
  'stats.resetWorking': 'Redefinindo…',
  'stats.resetError': 'Não foi possível redefinir as estatísticas. Tente de novo.',
  'library.selectAllVisible': 'Selecionar todas',
  'library.deselectAll': 'Desmarcar todas',
  'library.selectHint': 'Selecione as Melofusões que você quer remover.',
  'library.selectedCountOne': '1 selecionada',
  'library.selectedCountMany': '{count} selecionadas',
  'library.selectItem': 'Selecionar {name}',
  'library.editSelection': 'Selecionar',
  'library.doneSelecting': 'Cancelar',
  'library.working': 'Removendo…',
  'library.bulkPurgeSelected': 'Remover {count} do Spotify',
  'library.bulkRemoveSelected': 'Remover {count} do Melofuse',
  'library.bulkRemoveTitle': 'Remover do Melofuse?',
  'library.bulkPurgeSelectedConfirm':
    'Remover {count} playlists da sua biblioteca do Spotify? Elas saem da sua biblioteca, com as músicas intactas. As Melofusões, receitas e capas continuam no Melofuse.',
  'library.bulkRemoveSelectedConfirm':
    'Remover {count} Melofusões do Melofuse? Isso apaga as receitas e capas salvas. O Spotify não muda.',
  'library.bulkPartialMelofuse':
    '{affected} removidas do Melofuse. {failed} sem alteração.',
  'library.bulkPartialSpotify':
    '{affected} removidas da sua biblioteca do Spotify. {failed} sem alteração.',
  'library.bulkPartialNone': 'Nada foi removido. {failed} sem alteração.',
  'library.actionNoneTitle': 'Nada foi removido',
  'library.selectionSpotifyMixed':
    '{eligible} de {selected} podem ser removidas do Spotify. As outras não estão na sua biblioteca do Spotify ou não foram encontradas lá.',
  'library.selectionSpotifyNone':
    'Nenhuma das playlists selecionadas pode ser removida do Spotify.',
  'library.bulkError':
    'Não foi possível concluir a ação selecionada. Tente de novo.',
  'library.availabilityAbsent': 'Não está mais na sua biblioteca do Spotify',
  'library.availabilityNotFound': 'Não dá para abrir no Spotify',
  'library.availabilityUnknown': 'Disponibilidade não verificada',
  'library.openSpotify': 'Abrir no Spotify',
  'library.copy': 'Copiar link',
  'library.copied': 'Copiado',
  'library.more': 'Mais ações',
  'library.removeFromLibrary': 'Remover do Melofuse',
  'library.purgeSpotify': 'Remover do Spotify',
  'library.deleteConfirmActive':
    'Remover “{name}” do Melofuse? Isso apaga a Melofusão salva, com a receita e a capa. O Spotify não muda.',
  'library.purgeSpotifyConfirm':
    'Remover “{name}” da sua biblioteca do Spotify? A playlist sai da sua biblioteca, com as músicas intactas. A Melofusão, a receita e a capa continuam no Melofuse.',
  'library.removeError':
    'Não conseguimos remover esta Melofusão. Tente de novo.',
  'library.purgeSpotifyError': 'Não foi possível remover a playlist do Spotify. Verifique sua conexão e tente de novo.',
  'common.cancel': 'Cancelar',
  'common.loading': 'Carregando…',
  'common.close': 'Fechar',
  'create.coverHintArtists':
    'Uma capa original, feita a partir do título.',
  'create.coverHintGenres':
    'Uma capa original, feita a partir do título.',
  'discover.coverHintArtist':
    'Uma capa original, feita a partir do título.',
  'discover.coverHintTrack':
    'Uma capa original, feita a partir do título.',
  'discover.summarySeed': 'a partir de {seed}',
  'create.estimateSongsOne': '≈ 1 música',
  'create.estimateSongs': '≈ {count} músicas',
  'create.artistsEmpty': 'Busque ou cole até {max} artistas.',
  'create.pasteHint': 'Um artista por linha.',
  'create.suggestions': 'Sugestões',
  'create.suggestionsFor': 'Sugestões com base em {name}',
  'create.suggestionsHint': 'Selecione uma para adicionar.',
  'create.addSuggestion': 'Adicionar {name}',
  'artist.viewOnLastfm': 'Ver {name} no Last.fm',
  'create.recreateNote':
    'Alterar estes ajustes cria uma nova playlist. A que você acabou de criar continua no Spotify.',
  'common.songsOne': '1 música',
  'common.songsMany': '{count} músicas',
  'preview.showAll': 'Ver todas as {count} músicas',
  'curation.savedWithAnotherSelection': 'Esta playlist já tinha sido enviada ao Spotify com outra seleção de músicas, por exemplo de outra aba. Abaixo estão as músicas desse salvamento.',
  'curation.edit': 'Editar músicas',
  'curation.done': 'Concluir edição',
  'curation.removeTrack': 'Remover {track} de {artists}',
  'curation.lastTrack': 'Uma Fuselist precisa de pelo menos uma música.',
  'curation.removedOne': '1 música removida',
  'curation.removedMany': '{count} músicas removidas',
  'curation.undo': 'Desfazer',
  'curation.undoLabel': 'Desfazer remoção de {track}',
  'curation.restoreAll': 'Restaurar tudo',
  'curation.removedAnnouncement': '{track} removida. Restam {songs}.',
  'curation.undoneAnnouncement': '{track} voltou para a sua Fuselist.',
  'curation.restoredAnnouncement': 'Seleção original restaurada.',
  'errors.trackSelectionInvalid': 'A seleção de músicas está desatualizada. Restaure todas as músicas e tente de novo.',
  'ai.refine.review.removalsKeptOne': '1 música que você removeu está nesta versão. Ela continua removida.',
  'ai.refine.review.removalsKeptMany': '{count} músicas que você removeu estão nesta versão. Elas continuam removidas.',
  'preview.showFewer': 'Ver menos',
  'library.kindMix': 'Mistura',
  'library.kindDiscover': 'Descobrir',
  'library.kindArtistMix': 'Mistura de artistas',
  'library.kindGenreMix': 'Mistura de gêneros',
  'library.kindDiscoverArtist': 'Descobrir a partir de um artista',
  'library.kindDiscoverTrack': 'Descobrir a partir de uma música',
  'library.viewRecipe': 'Ver receita',
  'library.hideRecipe': 'Ocultar receita',
  'library.viewRecipeNamed': 'Ver a receita de {name}',
  'library.hideRecipeNamed': 'Ocultar a receita de {name}',
  'library.reuseRecipe': 'Reutilizar receita',
  'library.reuseRecipeNamed': 'Reutilizar a receita de {name}',
  'library.moreNamed': 'Mais ações para {name}',
  'library.recipeLoading': 'Carregando receita…',
  'library.recipeError': 'Não foi possível carregar esta receita.',
  'library.recipeKind': 'Tipo',
  'library.recipeSeeds': 'Ponto de partida',
  'library.recipeFamiliarity': 'Familiaridade',
  'library.recipePerArtist': 'Por artista',
  'library.recipePerGenre': 'Por gênero',
  'library.recipeRequested': 'Pedidas',
  'library.recipeOrder': 'Ordem',
  'library.recipeFilters': 'Filtros',
  'library.recipeExclusions': 'Exclusões',
  'library.recipeDuration': 'Duração desejada',
  'library.recipeResult': 'Resultado original',
  'library.recipeTrackSeed': '{title} — {artist}',
  'library.recipeMinutes': '{count} min',
  'library.checkedOn': 'Verificado em {date}',
  'landing.accessNote':
    'A conexão com o Spotify está limitada a contas habilitadas.',
  'landing.accessMore': 'Saiba mais',
  'stats.useCountOne': '1 playlist',
  'stats.useCountMany': '{count} playlists',
  'stats.overview': 'Resumo',
  'nav.connectSpotify':
    'Conectar Spotify',
  'landing.ctaGuest': 'Continuar sem o Spotify',
  'landing.ctaOpenApp': 'Ir para o Melofuse',
  'spotifyRequired.library':
    'Conecte o Spotify para usar sua biblioteca.',
  'spotifyRequired.stats':
    'Conecte o Spotify para ver suas estatísticas.',
  'authError.restricted':
    'Esta conta do Spotify não está habilitada para se conectar ao Melofuse. O Spotify limita quais contas podem se conectar a esta integração. Você pode continuar usando o Melofuse sem conectar o Spotify.',
  'authError.denied':
    'Você não concluiu a conexão da sua conta do Spotify. Pode tentar de novo ou continuar usando o Melofuse sem o Spotify.',
  'authError.failed':
    'Não foi possível conectar ao Spotify. Tente de novo em instantes. Enquanto isso, você pode continuar usando o Melofuse sem o Spotify.',
  'authError.expired':
    'Essa tentativa de conexão não é mais válida. Inicie uma nova em Conectar Spotify.',
  'authError.dismiss':
    'Fechar',
  'authError.moreInfo':
    'Mais informações',
  'spotifyAccess.title':
    'Acesso ao Spotify',
  'spotifyAccess.intro':
    'Esta conta do Spotify não está habilitada para se conectar ao Melofuse. Esse limite vem do Spotify e vale para esta conta.',
  'spotifyAccess.whyTitle':
    'Por que isso acontece',
  'spotifyAccess.whyBody':
    'O Melofuse usa o Personal Tier do Spotify. Nesse nível, só podem se conectar as contas do Spotify habilitadas para o Melofuse.',
  'spotifyAccess.retry':
    'Tentar de novo com a mesma conta não remove essa restrição.',
  'spotifyAccess.optionsTitle':
    'O que você pode fazer',
  'spotifyAccess.withoutTitle':
    'Sem conectar o Spotify',
  'spotifyAccess.withoutBody':
    'Você pode criar playlists no Melofuse. Cada uma fica nesta aba do navegador até você fechar a aba ou criar outra. Os dados das músicas ainda vêm do Spotify.',
  'spotifyAccess.withTitle':
    'Com o Spotify conectado',
  'spotifyAccess.withBody':
    'Salvar playlists na sua conta do Spotify, usar a biblioteca e ver suas estatísticas exige uma conta habilitada para esta integração.',
  'spotifyAccess.privatePlaylists':
    'As playlists novas que o Melofuse salva no Spotify são criadas como privadas.',
  'spotifyAccess.otherAccount':
    'Se você tiver outra conta do Spotify já habilitada para o Melofuse, entre nela no Spotify e depois conecte-a a partir do Melofuse. Conectar de novo enquanto esta conta continua com a sessão aberta no Spotify repete a mesma tentativa.',
  'spotifyAccess.continue':
    'Continuar no Melofuse',
  'spotifyRequired.dismiss':
    'Fechar aviso',
  'common.opensNewTab':
    '(abre em uma nova aba)',
  'create.leaveNoteGuest':
    'Mantenha esta página aberta até sua Fuselist ficar pronta. Se você sair, paramos por aqui e nada é salvo.',
  'leaveGuard.title': 'Sair antes de sua Fuselist ficar pronta?',
  'leaveGuard.body':
    'Se você sair, paramos por aqui e esta Fuselist não será salva.',
  'leaveGuard.leave': 'Sair',
  'leaveGuard.stay': 'Ficar nesta página',
  'create.recreateNoteGuest':
    'Mudar esses ajustes cria uma nova Fuselist, que substitui a que aparece aqui.',
  'guestResult.temporary':
    'Esta Fuselist é temporária. Ela fica nesta aba do navegador até você fechar a aba, criar outra ou conectar o Spotify.',
  'attribution.lastfm':
    'Com dados do AudioScrobbler e Last.fm',
  'attribution.lastfmTerms':
    'Termos da API do Last.fm',
  'attribution.spotify':
    'Conteúdo do Spotify',
  'guestResult.trackList':
    'Músicas desta Fuselist',
  'guestResult.openTrackInSpotify':
    'Abrir {track} de {artists} no Spotify',
  'guestResult.openArtworkInSpotify':
    'Abrir no Spotify a origem da capa',
  'footer.privacy':
    'Privacidade',
  'footer.terms':
    'Termos',
  'footer.nonAffiliation':
    'O Melofuse é um projeto independente. Não é afiliado, patrocinado nem endossado pelo Spotify.',
  'terms.connectTitle':
    'Antes de conectar o Spotify',
  'terms.connectIntro':
    'Para criar sua conta no Melofuse, você precisa aceitar os Termos de Uso (versão {version}). Nada é criado se você não aceitar.',
  'terms.gateEyebrow':
    'Termos de Uso',
  'terms.gateTitle':
    'Aceite os Termos de Uso para continuar',
  'terms.gateIntro':
    'Para usar o Melofuse, você precisa aceitar os Termos de Uso vigentes (versão {version}). Se eles mudaram desde a última vez que você os aceitou, é preciso aceitar a nova versão para continuar.',
  'terms.checkbox':
    'Li e aceito os Termos de Uso, e li a Política de Privacidade.',
  'terms.readTerms':
    'Ler os Termos de Uso',
  'terms.readPrivacy':
    'Ler a Política de Privacidade',
  'terms.accept':
    'Aceitar e continuar',
  'terms.acceptConnect':
    'Aceitar e conectar o Spotify',
  'terms.notNow':
    'Agora não',
  'terms.working':
    'Salvando…',
  'authError.termsRequired':
    'Para criar uma conta no Melofuse, você precisa aceitar os Termos de Uso primeiro. Conecte o Spotify novamente e aceite-os quando solicitado.',
  'terms.signInExisting':
    'Já tem uma conta e só quer gerenciá-la ou excluí-la? Entre sem aceitar.',
  'terms.declineNote':
    'Se você não aceitar, nada é criado nem alterado. Se você já tem uma conta, pode sair ou desconectar o Spotify e excluir sua conta pelo menu da conta.',
  'terms.saveError':
    'Não foi possível salvar o seu aceite. Tente novamente.',
  'terms.errorRequired':
    'Aceite os Termos de Uso vigentes para continuar.',
  'terms.errorVersion':
    'Os Termos de Uso foram atualizados. Recarregue a página e revise-os novamente.',
  'spotify.openArtist':
    'Abrir {name} no Spotify',
  'spotify.openPlaylist':
    'Abrir {name} no Spotify',
  'track.explicit':
    'Conteúdo explícito',
  'transfer.title':
    'Transferir com o Soundiiz',
  'transfer.explainer':
    'Ao preparar a transferência, enviamos ao Soundiiz a playlist e os dados das músicas. Você escolhe o destino lá, e nenhuma playlist é criada até você concluir.',
  'transfer.prepare':
    'Preparar transferência',
  'transfer.preparing':
    'Preparando transferência…',
  'transfer.readyOne':
    'Transferência preparada para 1 música. Disponível até {expires}.',
  'transfer.readyMany':
    'Transferência preparada para {count} músicas. Disponível até {expires}.',
  'transfer.continue':
    'Continuar no Soundiiz',
  'transfer.failed':
    'Não foi possível preparar a transferência. Tente novamente.',
  'transfer.regenerate':
    'Criar de novo',
  'transfer.errorInvalid':
    'Esta playlist não pode mais ser transferida. Crie-a de novo para transferi-la.',
  'transfer.errorExpired':
    'A opção de transferência desta playlist expirou. Crie a playlist de novo para transferi-la.',
  'transfer.errorRejected':
    'O Soundiiz não conseguiu aceitar esta playlist. Tente criar outra.',
  'transfer.errorUnavailable':
    'O Soundiiz não está respondendo agora. Tente novamente em {wait}.',
  'transfer.errorUnavailableLater':
    'O Soundiiz não está respondendo agora. Tente novamente mais tarde.',
  'errors.catalogUnavailable':
    'O catálogo de músicas está temporariamente indisponível. Tente novamente em alguns minutos.',
  'errors.spotifyReauthRequired':
    'Sua conexão com o Spotify não é mais válida. Conecte o Spotify de novo para continuar.',
  'errors.spotifyUnavailable':
    'Não conseguimos nos comunicar corretamente com o Spotify. Tente novamente.',
  'errors.spotifyUnavailableWait':
    'O Spotify não está respondendo agora e pediu para esperar {wait} antes de tentar de novo.',
  'errors.spotifyPermissionDenied':
    'O Spotify não permitiu esta ação para sua conta.',
  'errors.spotifyRequestRejected':
    'O Spotify não conseguiu processar esta solicitação. Tente novamente mais tarde.',
  'errors.spotifyOutcomeUnknown':
    'O Spotify não confirmou se a alteração foi feita. Confira o Spotify antes de tentar de novo.',
  'runStatus.incomplete.mix':
    'Sua mistura ficou incompleta',
  'runStatus.incomplete.discover':
    'Sua Fuselist do Descobrir ficou incompleta',
  'errors.invalidGenerationResponse':
    'Algo não chegou direito. Tente de novo.',
  'create.generateGuest': 'Criar Fuselist',
  'create.generatingGuest': 'Criando…',
  'create.generateNewGuest': 'Criar de novo',
  'create.workingGuest': 'Unindo suas músicas',
  'create.workingHintGuest': 'Procurando músicas que combinam entre si…',
  'discover.workingHintGuest': 'Seguindo o fio até músicas relacionadas…',
  'create.readyGuest': 'Sua Fuselist está pronta',
  'create.failedTitleGuest': 'Não conseguimos criar sua Fuselist',
  'nav.ai': 'Criar com IA',
  'nav.aiShort': 'IA',
  'ai.eyebrow': 'Criar com IA',
  'ai.title': 'O que você quer ouvir?',
  'ai.subtitle':
    'Cite artistas, uma música ou gêneros e acrescente o que importar: tamanho, familiaridade, época, região ou músicas a evitar. Você vê o que entendemos antes de criarmos qualquer coisa.',
  'ai.requestTitle': 'Seu pedido',
  'ai.promptLabel': 'Pedido de playlist',
  'ai.promptPlaceholder':
    'Por exemplo: 25 músicas de indie rock britânico entre 2000 e 2015, sem Oasis, em ordem aleatória',
  'ai.promptHint': 'Pressione Ctrl+Enter ou ⌘+Enter para enviar.',
  'ai.promptRequired': 'Primeiro conte o que você quer ouvir.',
  'ai.suggestionsLabel': 'Experimente um exemplo',
  'ai.suggestion.artists':
    '30 músicas de Radiohead e Interpol, equilibrando sucessos e faixas menos óbvias',
  'ai.suggestion.genres': 'Pop dos anos 2000 e 2010, vozes femininas, sem versões ao vivo',
  'ai.suggestion.discoverArtist': 'Músicas parecidas com Björk, dos anos 90 e 2000',
  'ai.suggestion.discoverTrack': '20 músicas parecidas com Teardrop, do Massive Attack',
  'ai.submit': 'Revisar pedido',
  'ai.submitting': 'Lendo seu pedido…',
  'ai.interpreting': 'Lendo seu pedido…',
  'ai.error.unavailable':
    'Criar com IA está indisponível no momento. Misturar e Descobrir continuam disponíveis.',
  'ai.error.timeout': 'A leitura do seu pedido demorou demais. Tente de novo.',
  'ai.error.rateLimited':
    'Criar com IA está ocupado agora. Tente de novo em instantes.',
  'ai.error.invalidOutput':
    'Desta vez não conseguimos entender seu pedido. Tente de novo ou diga de outro jeito.',
  'ai.error.requestRejected':
    'Não dá para usar esse pedido do jeito que está. Tente dizer de outro jeito.',
  'ai.error.sessionExpired':
    'Esta sessão expirou. Envie seu pedido de novo para começar outra.',
  'ai.error.optionUnavailable':
    'Essa opção não está mais disponível. Carregamos a versão mais recente do seu pedido.',
  'ai.error.paused.title': 'Criar com IA está temporariamente pausado',
  'ai.error.paused.wait':
    'Você atingiu o limite temporário do Criar com IA. Você pode tentar de novo em {wait}.',
  'ai.error.paused.later':
    'Você atingiu o limite temporário do Criar com IA. Tente de novo em alguns minutos.',
  'ai.error.paused.retryIn': 'Tentar de novo em {wait}',
  'ai.error.generic': 'Não foi possível ler seu pedido. Tente de novo.',
  'ai.clarify.title': 'Uma coisa para confirmar',
  'ai.clarify.ambiguous':
    'Por onde começamos? Cite pelo menos um artista, uma música ou um gênero.',
  'ai.clarify.unsupportedOnly':
    'Falta um ponto de partida. Adicione um artista, uma música ou um gênero.',
  'ai.clarify.notAPlaylist':
    'Isso não parece um pedido de playlist. Descreva a música que você quer.',
  'ai.clarify.mixedSeeds':
    'Dá para começar por artistas, por uma música ou por gêneros, mas um de cada vez. Com qual vamos?',
  'ai.clarify.tooManyArtists':
    'Uma mistura pode usar até {limit} artistas e seu pedido cita {count}. Edite para manter os que você quer.',
  'ai.clarify.tooManyGenres':
    'Uma mistura pode usar até {limit} gêneros e seu pedido cita {count}. Edite para manter os que você quer.',
  'ai.clarify.singleArtist':
    'Descobrir parte de um único artista. Escolha um ou misture todos.',
  'ai.clarify.singleArtistOnly': 'Descobrir parte de um único artista. Escolha um.',
  'ai.clarify.singleTrack': 'Descobrir parte de uma única música. Escolha uma.',
  'ai.clarify.trackCount': 'As playlists podem ter até {limit} músicas.',
  'ai.clarify.ordering':
    'Não conseguimos ordenar as músicas assim com confiança. Escolha outra ordem:',
  'ai.clarify.unknownGenres':
    'Não reconhecemos estes gêneros: {names}. Tente outro nome.',
  'ai.clarify.ambiguousGenres':
    'Estes gêneros são amplos demais para uma única mistura: {names}. Cite um gênero ou estilo mais específico.',
  'ai.clarify.conflictingRegions':
    'Uma Fuselist pode usar uma única região, e seu pedido cita mais de uma: {names}. Edite-o para manter uma região.',
  'ai.clarify.unknownRegion':
    'Não conseguimos limitar os resultados a {names}. Edite o pedido com outra região ou sem região.',
  'ai.clarify.regionNotSupported':
    'Uma região ({names}) só vale para artistas que encontramos para você, não para os que você escolheu. Peça músicas parecidas com esse artista ou remova a região.',
  'ai.clarify.femaleVocalsNotSupported':
    'Os vocais femininos só valem para artistas que encontramos para você, não para os que você escolheu. Peça músicas parecidas com esse artista ou remova o filtro de vocais.',
  'ai.clarify.invalidReleaseRange':
    'Esse período ({names}) termina antes de começar. Informe os anos de novo.',
  'ai.option.discoverSimilarFiltered': 'Descobrir artistas parecidos com esse filtro',
  'ai.clarify.invalidDuration':
    'Essa duração não funciona. Peça uma duração de pelo menos um minuto.',
  'ai.clarify.optionsLabel': 'Escolha uma opção',
  'ai.clarify.orEdit': 'Ou edite seu pedido e envie de novo.',
  'ai.clarify.edit': 'Edite seu pedido e envie de novo.',
  'ai.option.useArtists': 'Usar só os artistas',
  'ai.option.useGenres': 'Usar só os gêneros',
  'ai.option.useSong': 'Usar só a música',
  'ai.option.discoverSimilar': 'Descobrir artistas parecidos dessa região',
  'ai.option.mixArtists': 'Misturar estes artistas',
  'ai.option.keepSeed': 'Começar por {name}',
  'ai.option.trackCount': 'Usar {count} músicas',
  'ai.category.duration': 'Duração',
  'ai.category.era': 'Época',
  'ai.category.energy': 'Energia',
  'ai.category.mood': 'Clima',
  'ai.category.activity': 'Atividade',
  'ai.category.tempo': 'Andamento',
  'ai.category.progression': 'Progressão',
  'ai.category.artist_attribute': 'Dados de artistas',
  'ai.category.genre_exclusion': 'Exclusão de gênero',
  'ai.category.other': 'Outro',
  'ai.summary.title': 'Foi isso que entendemos',
  'ai.summary.subtitle':
    'Soa bem? Se não, edite seu pedido.',
  'ai.summary.contextSubtitle': 'O pedido por trás desta Fuselist.',
  'ai.summary.contextSubtitlePublished': 'O pedido por trás desta playlist.',
  'ai.summary.basedOn': 'Baseado em',
  'ai.summary.genres': 'Gêneros',
  'ai.summary.region': 'Região',
  'ai.summary.vocals': 'Vocais',
  'ai.summary.femaleVocals': 'Femininos',
  'ai.summary.era': 'Época',
  'ai.summary.versions': 'Versões',
  'ai.summary.songs': 'Músicas',
  'ai.summary.duration': 'Duração',
  'ai.summary.durationValue': 'Cerca de {minutes} min',
  'ai.summary.mood': 'Clima',
  'ai.mood.happy': 'Alegre',
  'ai.mood.calm': 'Calmo',
  'ai.mood.energetic': 'Energético',
  'ai.mood.sad': 'Triste',
  'ai.mood.romantic': 'Romântico',
  'ai.mood.angry': 'Furioso',
  'ai.mood.dark': 'Sombrio',
  'ai.mood.nostalgic': 'Nostálgico',
  'ai.mood.dreamy': 'Onírico',
  'ai.summary.avoiding': 'Evitando',
  'ai.summary.trackBy': '{title}, de {artist}',
  'ai.summary.unmet': 'Não serão usados',
  'ai.summary.unmetHint':
    'Ainda não conseguimos usar esses detalhes, então eles não vão afetar esta Fuselist.',
  'ai.summary.unmetHintPublished':
    'Ainda não conseguimos usar esses detalhes, então eles não vão afetar esta playlist.',
  'ai.editRequest': 'Editar pedido',
  'ai.startOver': 'Começar de novo',
  'ai.createPlaylist': 'Criar Fuselist',
  'ai.createHint': 'Você vê as músicas antes de salvar qualquer coisa.',
  'ai.cancelEdit': 'Cancelar edição',
  'ai.restoring': 'Carregando seu pedido…',
  'ai.error.restoreFailed': 'Não foi possível carregar seu pedido anterior. Tente de novo ou envie-o outra vez.',
  'ai.generating.title': 'Unindo suas músicas…',
  'ai.generating.hint': 'Procurando as músicas que você descreveu',
  'ai.generating.stalled': 'Isso está demorando mais do que o normal.',
  'ai.generating.checkAgain': 'Verificar de novo',
  'ai.result.eyebrow': 'Sua Fuselist',
  'ai.result.titleLabel': 'Título da playlist',
  'ai.result.editTitle': 'Editar título',
  'ai.result.doneEditingTitle': 'Concluir',
  'ai.result.previewNote': 'Esta Fuselist não está salva no Spotify.',
  'ai.result.durationRequested': 'você pediu cerca de {minutes} min',
  'ai.unmet.title': 'Algumas preferências não puderam ser aplicadas por completo',
  'ai.unmet.trackCount': 'Você pediu {requested} músicas; esta Fuselist tem {actual}.',
  'ai.unmet.trackCountPublished': 'Você pediu {requested} músicas; esta playlist tem {actual}.',
  'ai.unmet.duration': 'Você pediu cerca de {requested} min; esta Fuselist dura {actual}.',
  'ai.unmet.durationPublished': 'Você pediu cerca de {requested} min; esta playlist dura {actual}.',
  'ai.moodNotApplied.title': 'Não aplicado',
  'ai.moodNotApplied.seed':
    'Esta Fuselist parte dos artistas ou da música que você citou. Por enquanto, só usamos o clima para escolher gêneros quando você não informa nenhum.',
  'ai.moodNotApplied.seedPublished': 'Esta playlist parte dos artistas ou da música que você citou. Por enquanto, só usamos o clima para escolher gêneros quando você não informa nenhum.',
  'ai.moodNotApplied.explicitGenre':
    'Você informou um gênero. Por enquanto, só usamos o clima para escolher gêneros quando você não informa nenhum.',
  'ai.generationError.title': 'Não conseguimos criar sua Fuselist',
  'ai.generationError.seedNotFound': 'Não encontramos {names} no Spotify.',
  'ai.generationError.seedNotFoundGeneric': 'Não encontramos no Spotify um dos artistas ou músicas que você citou.',
  'ai.generationError.seedNotFoundHint': 'Confira a grafia no seu pedido e envie de novo.',
  'ai.generationError.spotifyUnavailable': 'O Spotify não está respondendo agora. Tente de novo em alguns minutos.',
  'ai.generationError.discoveryUnavailable': 'Os dados de músicas relacionadas não estão disponíveis agora. Tente de novo em alguns minutos.',
  'ai.generationError.interrupted': 'A criação da sua Fuselist foi interrompida. Tente de novo.',
  'ai.generationError.failed': 'Não conseguimos terminar sua Fuselist. Tente de novo.',
  'ai.destination.spotifyTitle': 'Salvar no Spotify',
  'ai.destination.spotifyHint':
    'Será uma playlist privada com este título na sua conta do Spotify.',
  'ai.destination.spotifyHintLibrary':
    'Será uma playlist privada com este título no Spotify, e uma Melofusão na sua biblioteca.',
  'ai.destination.save': 'Salvar no Spotify',
  'ai.destination.saving': 'Salvando no Spotify…',
  'ai.destination.saved': 'Salva no Spotify',
  'ai.destination.savedHint': 'Agora é uma playlist na sua conta do Spotify. Boa escuta.',
  'ai.destination.savedHintLibrary':
    'Agora é uma playlist na sua conta do Spotify, e uma Melofusão na sua biblioteca.',
  'ai.destination.incompleteTitle': 'Não foi possível terminar de salvar no Spotify',
  'ai.destination.failed':
    'Não conseguimos salvar a playlist no Spotify. Tente de novo.',
  'ai.destination.outcomeUnknown':
    'Não conseguimos confirmar se a playlist foi salva. Confira sua conta do Spotify: ela pode já estar lá.',
  'ai.destination.reconnect':
    'O Spotify precisa que você se conecte de novo antes de salvar esta playlist. A seleção continua aqui.',
  'ai.refine.open':
    'Afinar',
  'ai.refine.openHint':
    'Mude o que quiser antes de salvar. Nada muda até você aplicar.',
  'ai.refine.title':
    'Afine sua Fuselist',
  'ai.refine.label':
    'O que você gostaria de mudar?',
  'ai.refine.hint':
    'Diga com suas palavras. Você vê a nova versão antes de qualquer mudança.',
  'ai.refine.placeholder':
    'Por exemplo: menos conhecida e sem Coldplay',
  'ai.refine.required':
    'Primeiro descreva o que você gostaria de mudar.',
  'ai.refine.examplesLabel':
    'Experimente um exemplo',
  'ai.refine.example.lessMainstream':
    'Deixe menos conhecida',
  'ai.refine.example.removeArtist':
    'Tire o Coldplay',
  'ai.refine.example.keepFirst':
    'Mantenha as cinco primeiras músicas',
  'ai.refine.example.trackCount':
    'Deixe com 20 músicas',
  'ai.refine.submit':
    'Ver como ficaria',
  'ai.refine.refining':
    'Afinando…',
  'ai.refine.cancel':
    'Cancelar',
  'ai.refine.keepHint':
    'Selecione músicas abaixo para mantê-las na posição atual.',
  'ai.refine.keepSelectedOne': '1 música selecionada para manter',
  'ai.refine.keepSelectedMany': '{count} músicas selecionadas para manter',
  'ai.refine.keptAlreadyOne': '1 música já mantida no lugar',
  'ai.refine.keptAlreadyMany': '{count} músicas já mantidas no lugar',
  'ai.refine.keepLabel':
    'Manter',
  'ai.refine.keepTrack':
    'Manter “{track}” no lugar',
  'ai.refine.kept':
    'Mantida',
  'ai.refine.keptTrack':
    '“{track}” é mantida no lugar por uma mudança anterior',
  'ai.refine.applied':
    'Pronto. Sua Fuselist está atualizada.',
  'ai.refine.dismissed':
    'Sua Fuselist não mudou.',
  'ai.refine.pendingDestination':
    'Aplique ou descarte as mudanças propostas antes de salvar.',
  'ai.refine.review.title':
    'Mudanças propostas',
  'ai.refine.review.settingsOnlySubtitle':
    'Nenhuma música mudaria. Aplique para manter esses ajustes e vamos respeitá-los nas próximas mudanças.',
  'ai.refine.review.unappliedMoodSubtitle':
    'Nenhuma música mudaria, porque esse clima não é usado para escolher músicas. Aplique para mantê-lo no seu pedido.',
  'ai.refine.review.subtitle':
    'Nada mudou ainda. Aplique as mudanças ou cancele para manter a Fuselist atual.',
  'ai.refine.review.apply':
    'Aplicar mudanças',
  'ai.refine.review.applying':
    'Aplicando mudanças…',
  'ai.refine.review.cancel':
    'Cancelar',
  'ai.refine.review.dismissing':
    'Descartando…',
  'ai.refine.review.proposedPlaylist':
    'Fuselist proposta',
  'ai.refine.review.proposedTrackList':
    'Músicas da Fuselist proposta',
  'ai.refine.review.notApplied':
    'Não aplicado',
  'ai.refine.review.notAppliedHint':
    'Ainda não conseguimos fazer essas partes, então elas não foram aplicadas.',
  'ai.refine.diff.settings':
    'Ajustes',
  'ai.refine.diff.noSongChanges':
    'Suas músicas atuais continuam iguais.',
  'ai.refine.diff.tracks':
    'Fuselist',
  'ai.refine.diff.to':
    'muda para',
  'ai.refine.diff.added':
    'Adicionadas',
  'ai.refine.diff.removed':
    'Removidas',
  'ai.refine.diff.moved':
    'Movidas',
  'ai.refine.diff.retained':
    'Sem mudanças',
  'ai.refine.diff.replacements':
    'Substituições',
  'ai.refine.diff.kept':
    'Mantidas no lugar',
  'ai.refine.diff.songCount':
    'Músicas',
  'ai.refine.diff.length':
    'Duração',
  'ai.refine.diff.movedFrom':
    'Movida da posição {from} para a {to}',
  'ai.refine.diff.addedItems':
    'Entra: {items}',
  'ai.refine.diff.removedItems':
    'Sai: {items}',
  'ai.refine.diff.notSet':
    'Não definido',
  'ai.refine.diff.noMood':
    'Sem clima',
  'ai.refine.diff.defaultOrder':
    'Ordem padrão',
  'ai.refine.diff.details':
    'Ver mudanças nas músicas',
  'ai.refine.field.kind':
    'Tipo',
  'ai.refine.field.artists':
    'Artistas',
  'ai.refine.field.genres':
    'Gêneros',
  'ai.refine.field.seedTracks':
    'Música de partida',
  'ai.refine.field.excludeArtists':
    'Artistas evitados',
  'ai.refine.field.excludeTracks':
    'Músicas evitadas',
  'ai.refine.kind.artist_mix':
    'Mistura de artistas',
  'ai.refine.kind.genre_mix':
    'Mistura de gêneros',
  'ai.refine.kind.discover_artist':
    'Descobrir a partir de um artista',
  'ai.refine.kind.discover_track':
    'Descobrir a partir de uma música',
  'ai.refine.failed.title':
    'Não foi possível preparar estas mudanças',
  'ai.refine.failed.hint':
    'Sua Fuselist não mudou.',
  'ai.refine.dismiss':
    'Descartar',
  'ai.refine.clarify.title':
    'Vamos tentar de outro jeito',
  'ai.refine.tryAgain':
    'Dizer de outro jeito',
  'ai.refine.continue':
    'Manter esta Fuselist',
  'ai.refine.unchanged.title':
    'Nenhuma mudança necessária',
  'ai.refine.unchanged.body':
    'Sua Fuselist já atende a isso, então não mudamos nada.',
  'ai.refine.clarify.conflicting':
    'Algumas dessas mudanças se contradizem. Tente descrevê-las de outro jeito.',
  'ai.refine.clarify.conflictingNamed':
    'Estas mudanças se contradizem entre si ou com as músicas que você está mantendo: {names}.',
  'ai.refine.clarify.conflictingLimit':
    'As músicas que você está mantendo não cabem em uma Fuselist de {limit} músicas.',
  'ai.refine.clarify.outOfRange':
    'Esta Fuselist tem {limit} músicas, então não dá para manter uma música além dessa posição.',
  'ai.refine.clarify.ambiguous':
    'Precisamos de um pouco mais de detalhe. Informe um número exato de músicas ou minutos, ou o que adicionar, remover ou manter.',
  'ai.refine.clarify.unsupported':
    'Ainda não conseguimos fazer esse tipo de mudança. Tente outra.',
  'ai.refine.clarify.genreExclusion':
    'Ainda não conseguimos excluir músicas por gênero de forma confiável, então não mudamos nada. Diga quais artistas ou músicas deixar de fora, ou escolha os gêneros que você quer.',
  'ai.refine.clarify.unsupportedNamed':
    'Ainda não conseguimos fazer estas mudanças: {items}. Tente outras.',
  'ai.refine.clarify.notARefinement':
    'Isso não parece uma mudança para esta Fuselist. Diga o que adicionar, remover ou manter.',
  'ai.refine.clarify.mixedSeeds':
    'Dá para começar por artistas, músicas ou gêneros, mas um de cada vez. Tente uma mudança que use só um.',
  'ai.refine.clarify.ordering':
    'Não conseguimos ordenar as músicas assim. Peça Artista A–Z, Título A–Z ou Aleatório.',
  'ai.refine.clarify.artistNotKept':
    'Não há músicas de {names} nesta Fuselist para manter.',
  'ai.refine.clarify.singleArtist':
    'Descobrir parte de um único artista. Cite só um ou peça uma mistura.',
  'ai.refine.clarify.singleTrack':
    'Descobrir parte de uma única música. Cite só uma.',
  'ai.refine.clarify.tooManyArtists':
    'Uma mistura pode usar até {limit} artistas e esta mudança usaria {count}. Tente com menos artistas.',
  'ai.refine.clarify.tooManyGenres':
    'Uma mistura pode usar até {limit} gêneros e esta mudança usaria {count}. Tente com menos gêneros.',
  'ai.refine.error.inProgress':
    'Já estamos afinando esta Fuselist. Aguarde um momento e tente de novo.',
  'ai.refine.error.limit':
    'Esta Fuselist não pode mais ser afinada. Salve-a assim ou comece de novo.',
  'ai.refine.error.superseded':
    'Esta Fuselist mudou enquanto líamos seu pedido. Tente de novo.',
  'ai.refine.error.unavailable':
    'Esta Fuselist já foi salva ou transferida, então não dá para afinar. Comece de novo para criar outra.',
  'ai.refine.error.pending':
    'Há uma mudança esperando sua revisão. Aplique ou descarte primeiro.',
  'ai.refine.error.stale':
    'Essa proposta ficou desatualizada. Carregamos a versão mais recente da sua Fuselist.',
  'ai.refine.error.generic':
    'Não conseguimos afinar esta Fuselist. Tente de novo.',
  'ai.refine.error.settle':
    'Não conseguimos atualizar sua Fuselist. Tente de novo.',
  'runStatus.label':
    'Criação de playlist',
  'runStatus.active.mix':
    'Criando sua mistura',
  'runStatus.active.discover':
    'Criando sua Fuselist do Descobrir',
  'runStatus.succeeded.mix':
    'Sua mistura está pronta',
  'runStatus.succeeded.discover':
    'Sua Fuselist do Descobrir está pronta',
  'runStatus.failed.mix':
    'Não foi possível criar sua mistura',
  'runStatus.failed.discover':
    'Não conseguimos criar sua Fuselist do Descobrir',
  'runStatus.busy.mix':
    'Espere sua mistura terminar antes de começar outra.',
  'runStatus.busy.discover':
    'Espere sua Fuselist do Descobrir terminar antes de começar outra.',
  'runStatus.viewProgress':
    'Ver progresso',
  'runStatus.viewPlaylist':
    'Ver playlist',
  'runStatus.viewDetails':
    'Ver detalhes',
  'runStatus.dismiss':
    'Fechar',
  'home.welcome': 'Boas-vindas, Melofuser.',
  'home.title': 'O que vamos unir hoje?',
  'home.subtitle':
    'Escolha por onde começar. Sem conectar o Spotify, o resultado é temporário e o Melofuse não o guarda.',
  'home.actionsLabel': 'Formas de criar',
  'home.mixDescription': 'Una os artistas ou gêneros que você ama.',
  'home.discoverDescription': 'Parta de um artista ou de uma música e descubra o que toca por perto.',
  'home.aiDescription': 'Conte o que você quer ouvir.',
  'home.connectTitle': 'Quer salvar suas playlists direto no Spotify?',
  'home.connectBody':
    'Conecte o Spotify para salvar playlists privadas na sua conta, ter uma biblioteca e ver suas estatísticas. As opções acima funcionam sem conectar.',
  'spotifyPreview.generate':
    'Criar Fuselist',
  'spotifyPreview.generating':
    'Criando…',
  'spotifyPreview.generateNew':
    'Criar de novo',
  'spotifyPreview.working':
    'Unindo suas músicas',
  'spotifyPreview.leaveNote':
    'Você pode passear por outras seções enquanto isso, só mantenha esta aba aberta. Nada é salvo no Spotify até você escolher Salvar no Spotify.',
  'spotifyPreview.eyebrow':
    'Fuselist · ainda não salva',
  'spotifyPreview.temporary':
    'Esta Fuselist é temporária. Ela só vira uma playlist na sua conta do Spotify quando você escolhe Salvar no Spotify.',
  'previewExpiry.minutes': 'Expira em {minutes} min',
  'previewExpiry.underOneMinute': 'Expira em menos de 1 min',
  'previewExpiry.expired': 'Esta Fuselist expirou. Crie uma nova para continuar.',
  'previewExpiry.aiSpotifyHint': 'Você pode continuar ouvindo, mas não dá mais para salvar nem afinar.',
  'previewExpiry.aiGuestHint': 'Não dá mais para afinar nem transferir.',
  'previewExpiry.aiGuestNoTransferHint': 'Não dá mais para afinar.',
  'spotifyPreview.readyAnnouncement':
    'Sua Fuselist está pronta, ainda não salva',
  'spotifyPreview.titleRequired':
    'Adicione um título para salvar esta playlist.',
  'spotifyPreview.recreateNote':
    'Mudar esses ajustes cria uma nova Fuselist. Esta fica aqui até a nova ficar pronta.',
  'spotifyPreview.confirming':
    'Confirmando se a playlist foi salva no Spotify…',
  'spotifyPreview.confirmingShort':
    'Confirmando…',
  'spotifyPreview.confirmingPaused':
    'O Melofuse ainda não conseguiu confirmar o salvamento. Verifique o status de novo e não salve outra vez até saber o resultado.',
  'spotifyPreview.checkStatus':
    'Verificar status',
  'spotifyPreview.expiredTitle':
    'Esta Fuselist expirou',
  'spotifyPreview.expired':
    'Guardamos as Fuselists não salvas por cerca de 30 minutos, e esta expirou. Você pode criá-la de novo com os mesmos ajustes, mas as músicas podem ser diferentes.',
  'spotifyPreview.unavailableTitle':
    'Esta Fuselist não está mais disponível',
  'spotifyPreview.unavailableMaybeSaved':
    'O Melofuse não encontra mais esta seleção nem consegue confirmar se ela foi salva. Se você estava salvando, confira suas playlists no Spotify antes de criar outra. Uma nova seleção pode ter músicas diferentes.',
  'spotifyPreview.lost':
    'Não encontramos mais esta Fuselist. Você pode criá-la de novo com os mesmos ajustes, mas as músicas podem ser diferentes.',
  'spotifyPreview.generateAgain':
    'Criar de novo',
  'spotifyPreview.regenerationFailed':
    'Não conseguimos criar uma nova Fuselist. Esta continua aqui.',
  'spotifyPreview.replaceTitle':
    'Substituir sua Fuselist não salva?',
  'spotifyPreview.replaceBody.mix':
    'Sua mistura ainda não está salva no Spotify. Se você criar esta nova, ela será descartada.',
  'spotifyPreview.replaceBody.discover':
    'Sua Fuselist do Descobrir ainda não está salva no Spotify. Se você criar esta nova, ela será descartada.',
  'spotifyPreview.replaceConfirm':
    'Substituir Fuselist',
  'spotifyPreview.replaceCancel':
    'Manter Fuselist',
  'spotifySave.reason.outcomeUnknown':
    'O Spotify não confirmou se a playlist foi criada, então ela pode existir na sua conta. Confira o Spotify. O Melofuse não vai tentar salvá-la de novo daqui.',
  'spotifySave.reason.tracksIncomplete':
    'A playlist existe no Spotify, mas podem faltar músicas. Abra no Spotify para conferir quais foram adicionadas.',
  'spotifySave.reason.libraryNotSaved':
    'A playlist está no Spotify com todas as músicas, mas o Melofuse não conseguiu adicioná-la à sua biblioteca.',
  'spotifySave.reason.interrupted':
    'O salvamento foi interrompido antes de o Melofuse conseguir confirmá-lo. A playlist pode existir na sua conta do Spotify, então confira lá antes de criar outra.',
  'runStatus.preview.mix':
    'Sua mistura está pronta · ainda não salva',
  'runStatus.preview.discover':
    'Sua Fuselist do Descobrir está pronta · ainda não salva',
  'runStatus.saving.mix':
    'Salvando sua mistura no Spotify',
  'runStatus.saving.discover':
    'Salvando sua playlist do Descobrir no Spotify',
  'runStatus.confirming.mix':
    'Confirmando que sua mistura foi salva',
  'runStatus.confirming.discover':
    'Confirmando que sua playlist do Descobrir foi salva',
  'runStatus.saved.mix':
    'Sua mistura está salva no Spotify',
  'runStatus.saved.discover':
    'Sua playlist do Descobrir está salva no Spotify',
  'runStatus.expired.mix':
    'Sua mistura não salva expirou',
  'runStatus.expired.discover':
    'Sua Fuselist não salva do Descobrir expirou',
  'runStatus.viewPreview':
    'Ver Fuselist',
  'restricted.title':
    'Criar playlists exige acesso autorizado ao Spotify',
  'restricted.guestBody':
    'No momento, o Melofuse só cria playlists para contas do Spotify autorizadas para esta integração. Se a sua for uma delas, conecte-a para continuar. Se você já tem uma conta do Melofuse, ao conectar também pode excluí-la.',
  'restricted.accountBody':
    'A conta do Spotify que você conectou não está autorizada a criar playlists no Melofuse. Você pode sair ou desconectar o Spotify pelo menu da conta.',
  'restricted.landingNote':
    'Atualmente, criar playlists exige uma conta do Spotify autorizada para o Melofuse.',
  'restricted.accessIntro':
    'Atualmente, criar playlists no Melofuse exige uma conta do Spotify autorizada para esta integração.',
  'restricted.accessWithoutBody':
    'Você pode conhecer o Melofuse, mas não pode criar playlists sem uma conta do Spotify autorizada.',
  'restricted.accessWithBody':
    'Criar playlists, salvá-las na sua conta do Spotify, usar sua biblioteca e ver suas estatísticas exige uma conta habilitada para esta integração.',
  'restricted.authRestricted':
    'Esta conta do Spotify não está habilitada para se conectar ao Melofuse. O Spotify limita quais contas podem se conectar a esta integração.',
  'restricted.authDenied':
    'Você não concluiu a conexão da sua conta do Spotify. Pode tentar de novo.',
  'restricted.authFailed':
    'Não foi possível conectar ao Spotify. Tente de novo em instantes.',
  'nav.createSection': 'Criar',
  'nav.mix': 'Misturar',
  'nav.libraryPlaylists': 'Melofusões',
  'nav.createMenu': 'Seções de Criar',
  'nav.libraryMenu': 'Seções da biblioteca',
  'account.connectedWithSpotify': 'Conectado ao Spotify',
  'landing.waysTitle': 'Jeitos de começar',
  'landing.exampleNote': 'Uma Melofusão de exemplo. Sem afiliação com os artistas citados.',
  'home.subtitleSpotify': 'Comece pelas músicas que você ama. Primeiro você vê a sua Fuselist, e nenhuma playlist é criada no Spotify até você salvar.',
  'home.recentTitle': 'Salvas recentemente',
  'home.recentViewAll': 'Ver biblioteca',
  'home.resumeAi': 'Seu pedido do Criar com IA',
  'home.resumeAiAction': 'Continuar',
  'reuse.loaded':
    'Estes ajustes vêm de uma receita salva. Nada é criado até você pedir.',
  'reuse.startFresh': 'Começar sem esta receita',
  'reuse.loading': 'Carregando a receita salva…',
  'reuse.unavailable': 'Esta receita não está disponível.',
  'reuse.unavailableHint':
    'Ela pode ter sido removida do Melofuse ou pertencer a outra conta.',
  'reuse.error': 'Não foi possível carregar a receita.',
  'reuse.retry': 'Tentar de novo',
  'reuse.genreUnavailable': 'Não está mais disponível',
  'reuse.exclusions': 'Exclusões',
  'reuse.removeExclusion': 'Remover {name}',
  'reuse.durationActive':
    'Miramos em cerca de {minutes} minutos, escolhendo entre a quantidade de músicas que você definiu.',
  'reuse.useSongCount': 'Usar a quantidade de músicas',
  'reuse.durationCleared':
    'A duração desejada foi removida. Agora o limite é a quantidade de músicas.',
  'reuse.durationResult': 'Ajustamos as músicas para cerca de {minutes} minutos.',
  'reuse.omittedSeeds':
    'Não conseguimos usar {names}. Todo o resto está incluído.',
  'recovery.update.title': 'Há uma nova versão do Melofuse',
  'recovery.update.body':
    'Publicamos uma atualização enquanto esta página estava aberta e ela não conseguiu terminar de carregar. Recarregue para continuar com a versão mais recente.',
  'recovery.update.reloading': 'Atualizando o Melofuse…',
  'recovery.updateBusy.body':
    'Publicamos uma atualização enquanto esta página estava aberta. Não recarregamos porque ainda estamos criando uma Fuselist. Volte para continuar acompanhando ou recarregue quando ela estiver pronta.',
  'recovery.offline.title': 'Você está sem conexão',
  'recovery.offline.body':
    'Não conseguimos carregar esta página. Verifique sua conexão e recarregue.',
  'recovery.unexpected.title': 'Não conseguimos mostrar esta página',
  'recovery.unexpected.body':
    'Algo deu errado do nosso lado. Tente de novo ou volte para Criar.',
  'recovery.fatal.body':
    'Algo deu errado e a página parou. Recarregue para continuar.',
  'recovery.apiUnavailable.title': 'Não conseguimos conectar agora',
  'recovery.apiUnavailable.body':
    'Não conseguimos falar com nossos servidores para verificar sua sessão. Tente de novo em instantes.',
  'recovery.reload': 'Recarregar página',
  'recovery.goBack': 'Voltar',
  'recovery.backToCreate': 'Voltar para Criar',
  'recovery.unsaved.title': 'Não conseguimos abrir essa página',
  'recovery.unsaved.updateBody':
    'Há uma nova versão do Melofuse e essa página não carregou. Suas alterações continuam aqui. Fique para concluí-las e depois recarregue. Se sair agora, elas serão perdidas.',
  'recovery.unsaved.offlineBody':
    'Parece que você está sem conexão e essa página não carregou. Suas alterações continuam aqui. Fique para concluí-las ou saia e elas serão perdidas.',
  'recovery.unsaved.leave': 'Sair mesmo assim',
}
