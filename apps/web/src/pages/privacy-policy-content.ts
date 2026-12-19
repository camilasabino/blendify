import type { Locale } from '@/i18n/messages'
import type { LegalDocument } from '@/components/legal/legal-document'

export const PRIVACY_POLICY_UPDATED = '2026-12-18'

export const SPOTIFY_APPS_URL = 'https://www.spotify.com/account/apps/'
export const SPOTIFY_PRIVACY_URL = 'https://www.spotify.com/legal/privacy-policy/'
export const LASTFM_PRIVACY_URL = 'https://www.last.fm/legal/privacy'
export const OPENAI_PRIVACY_URL = 'https://openai.com/policies/privacy-policy/'

export const PRIVACY_POLICY: Record<Locale, LegalDocument> = {
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated: {date}',
    intro:
      'Melofuse helps you discover music and build playlists, using catalog data from Spotify and recommendation data from Last.fm. This page explains what happens to information while you use it: what stays in your browser, what the Melofuse server stores, and what is sent to the services Melofuse depends on.',
    sections: [
      {
      title: 'Before you connect Spotify',
        body: [
          'You can read this Privacy Policy, the Terms of Use and the landing page without an account, and Melofuse creates nothing for you. Some features can also be available without connecting a Spotify account. When they are, the playlists you generate this way are not kept as account or database data: they live in your browser tab, as described under browser storage below, until you close the tab, create another one or connect Spotify. Short-lived request counters do exist, and they are described below.',
          'To build them, the Melofuse server sends the artist, track and genre names involved to Spotify and Last.fm as ordinary catalog lookups. Those requests carry no identifier for you.',
          'To keep the service available, Melofuse counts requests per client. Your IP address is the key for those counters in its cache; each counter expires on its own, at most about ten minutes after the last request it counted, and that cache keeps nothing on disk. Application logs record a short one-way hash of the key rather than the address.',
          'Melofuse asks you to accept the Terms of Use before it creates your account. If you accept before connecting Spotify, a short-lived cookie called melofuse_terms holds that acceptance until you finish signing in, and Melofuse then stores it with your account, as described below. If you do not accept, no account is created.',
        ],
      },
      {
        title: 'When you connect Spotify',
        body: [
          'Signing in happens on Spotify’s own authorization screen, so Melofuse never sees your Spotify password. Spotify then returns your profile and the tokens for the permissions you approved. From that point Melofuse stores:',
          [
            'your Spotify user ID, display name and profile image URL (Melofuse does not request or store your email address);',
            'the Spotify access token and refresh token, and when the access token expires — kept encrypted on the server, never sent to your browser, and used only to call Spotify on your behalf; Melofuse also records when and for which Spotify application you granted that access;',
            'the creations you choose to save in your Melofuse library. Each one keeps the title and description you saved, the original number of songs and total length, and the recipe used to build it. The recipe keeps the settings and the identifiers and names of the artists, genres and songs you started from, any names you asked to leave out, and a target length when that is what set the size. It does not keep the generated list of songs. When you add a cover, Melofuse keeps that image; the cover Melofuse prepares is drawn from the title, not from Spotify artwork. If the creation is published, Melofuse also keeps the Spotify playlist identifier and link, and the result of the latest check of whether that publication is still in your Spotify library;',
            'the version of the Terms of Use you accepted and when you accepted it;',
            'usage counters: how many mixes you have created, which artists and genres you started from, and how often.',
          ],
          'Your name and profile image are updated each time you sign in. If Spotify rejects the authorization Melofuse holds, both are removed until you sign in again. If your authorization was rejected before Melofuse started doing this, they can still be stored until Melofuse clears them or your account is deleted. Melofuse refreshes the Spotify access token when it expires and you use Melofuse, and it checks from time to time that your authorization still works. The title, description, counts, length, recipe and cover of a saved creation stay as they were when you saved them. Melofuse does not refresh those fields from Spotify.',
          'Home, your library and the page that shows a saved recipe are drawn from that record. Opening them does not ask Spotify for songs, covers or catalog data. When you choose to check whether a publication is still in your Spotify library, Melofuse reads only that fact for the playlists it published. It does not read their songs, their Spotify covers, or playlists it did not create, and it does not read your listening history or your saved tracks. A temporary error does not mark a publication as gone. Saving a creation and publishing it are separate: publishing writes a private playlist to your Spotify account, and the cover image if you added one. The Melofuse record can exist without that publication, and the publication can leave your Spotify library while the record remains.',
          'When you reuse a saved recipe in Mix or Discover, Melofuse may ask Spotify for the artwork of the artists or the song that are still selected, so those controls can show it. That artwork stays in the short-lived catalog cache described below and is not written into the saved recipe. Home, your library and the recipe page do not make that request. A reused recipe is generated only when you ask, and the new result can differ from the songs in the earlier creation.',
          'In Spotify Mode, generating a Mix or a Discover playlist creates nothing on Spotify. The result is a preview that the Melofuse server keeps in its cache, linked to your Melofuse account, for about 30 minutes after you generate it: the generated playlist and the settings used. Later steps do not extend that time. When you choose Save to Spotify, the server keeps the result of that save — its status and the link to the Spotify playlist — for about 24 hours after its last update, and the cache does not hold the title or the songs for that long. If you removed songs first, the save request tells the server which ones you kept, and the result of the save also records their positions in the preview. These entries are not deleted the moment you leave or log out; they expire on their own.',
        ],
      },
      {
        title: 'Create with AI',
        body: [
          'When Create with AI is available, you can describe the playlist you want in your own words and then ask for changes. Melofuse sends the text you write — your request and each change you ask for — to the AI model provider it is configured to use, which today is OpenAI. The provider turns the text into a structured summary: for example the artists, songs, genres, mood, length and ordering you asked for. When you ask for a change, Melofuse also sends the provider the structured summary of your current request, including which songs you asked to keep by their position in the list, so the change can be understood.',
          'The model provider receives nothing that comes from Spotify, Last.fm or Soundiiz: no playlist contents, song or artist data from those services, links or images, and never your Spotify account details or tokens. The model works only on the text you wrote and the structured summary of your request. Melofuse picks the songs itself after your request is interpreted, as it does for other mixes, and saving still follows the usual preview-and-confirm steps. Melofuse sends these requests with the option to keep responses for later retrieval turned off; the provider handles the requests it receives under its own terms and privacy policy, which today means OpenAI’s.',
          [
            'On the Melofuse server, a Create with AI session — your first request, its structured summary, the generated playlist, a proposed change waiting for your decision and, if you save or prepare a transfer, the result and its link, with the positions of the songs you kept if you removed any — is kept in the cache, linked to your Melofuse account if you are signed in, and expires about 30 minutes after you send your first request. Later steps do not extend that time.',
            'The text of each change you ask for is not kept once it has been interpreted; only its structured summary is, and that summary can quote the parts of your request Melofuse could not apply.',
            'No Create with AI conversation is written to the database. A Create with AI playlist reaches your Melofuse library only when you choose to keep the creation there, and then it is stored like any other saved creation, as described above. Publishing it to Spotify also updates your usage counters, as for other mixes.',
          ],
          'Operational logs for Create with AI record metadata only: which step ran, its result or error code, how long it took, which model and instruction version were used, and how many model requests and tokens it needed. They do not contain the text you write, its structured summary or the contents of your playlists. When an observability service is configured for the AI service (Langfuse is supported), it receives only that same kind of metadata, never the text you write, its structured summary or your playlists.',
        ],
      },
      {
        title: 'Cookies and browser storage',
        body: [
          [
            'melofuse_session — an HttpOnly, Secure cookie set on the Melofuse API domain. It holds a signed session token and expires 7 days after you sign in. Logging out clears it.',
            'oauth_state — a cookie that lasts 10 minutes and protects the Spotify sign-in against tampering.',
            'melofuse_terms — an HttpOnly, Secure cookie set only if you accept the Terms of Use before signing in. It holds a signed marker of the version you accepted, has no fixed expiry (your browser drops it when it closes), is valid for at most 24 hours and is removed once you sign in.',
            'Your language choice and your “save to library” preference are stored by your browser on your device only.',
            'When you use Create with AI, the tab’s session storage keeps a reference to your session, your first request, the playlist title you edit, the positions of the songs you remove and a short code that identifies the version of the playlist they belong to. It is cleared when you close the tab, start over or log out; the text of the changes you ask for is not stored there.',
            'When you generate a playlist without connecting Spotify, the tab’s session storage keeps that playlist, the settings used to generate it, the songs you remove and, if you prepare one, the Soundiiz transfer link, so a reload does not lose it. It holds no account or session information and is cleared when you close the tab, create another playlist or connect Spotify.',
            'In Spotify Mode, the tab’s session storage keeps a reference to your unsaved preview: its identifier and expiry time, the settings used, the playlist title you edit, your cover choice and the positions of the songs you remove. It does not keep the songs, Spotify tokens or session cookies, and it is cleared when you close the tab, create another playlist, log out or the preview expires.',
          ],
          'Melofuse sets no advertising cookies and runs no behavioral tracking system of its own. Site usage and page performance are measured through Cloudflare Web Analytics, which does not use cookies for that. You can delete or block cookies and clear site data in your browser settings. The session cookie is what keeps you signed in, so blocking it keeps you signed out; clearing a tab’s session storage only discards unsaved work in that tab.',
        ],
      },
      {
        title: 'Services Melofuse relies on',
        body: [
          [
            'Spotify — catalog search, sign-in, publishing playlists and playback during a preview. Artwork for songs and artists shown while you build a playlist, and your profile image, load from Spotify’s servers. The cover of a saved creation is an image Melofuse keeps and is loaded from Melofuse. When you open a published playlist, your browser goes to open.spotify.com, and Spotify can receive your IP address and set its own cookies, under its own policies. Playback of a published playlist happens in Spotify. During a generation preview, playback controls can list your active Spotify devices and start playback on the one you pick; those devices are used live and not stored.',
            'Last.fm — receives artist, track and genre names to find similar and popular music. No account, session or device information is sent with them.',
            'AI model provider — interprets the text you write in Create with AI, when that feature is available. Today the provider is OpenAI. It receives only that text and, for a change, the structured summary described above.',
            'AI observability — optional. When it is configured for the AI service, operational traces containing metadata only (which step ran, its result, timing, model and token counts) can be sent to the destination the operator chose; Langfuse is supported. They never include your text, its structured summary or your playlists.',
            'MusicBrainz — Melofuse’s genre list is built from a MusicBrainz data set that ships with Melofuse. Melofuse does not send MusicBrainz anything while you use it.',
            'Soundiiz — used when you transfer a playlist without connecting Spotify. When that transfer is available and you choose to start it, Melofuse sends Soundiiz the minimum metadata the transfer needs: the playlist title, its description when there is one, and for each track the title, the artists and the ISRC when one is known. If you removed songs first, only the ones you kept are sent. You pick the destination service on Soundiiz; Melofuse does not choose one for you and starts nothing on its own.',
            'Infrastructure — the site is served through Cloudflare, the API, database and cache run on Railway, and fonts are served from Melofuse’s own domain. These providers necessarily see the requests your browser and the API make, including IP addresses, and handle them under their own policies. Cloudflare also measures traffic and page performance across this domain with Cloudflare Web Analytics, which records page views and web-performance metrics such as Core Web Vitals. It runs without cookies and is not used to follow individual visitors across unrelated websites.',
          ],
          'Melofuse does not sell personal information and does not use it for advertising.',
        ],
      },
      {
        title: 'How long information is kept',
        body: [
          [
            'Your Spotify user ID, saved creations and their covers, usage counters and Terms of Use acceptance record stay until you remove them, disconnect Spotify or delete your account. Your Spotify tokens, display name and profile image are also removed earlier if Spotify rejects the authorization, except as described above for earlier rejections. Melofuse does not otherwise expire any of these on a schedule.',
            'When you delete your account, its records are removed from the live database right away. Melofuse then keeps one minimal marker for 7 days: the internal identifier of the account and the time of the deletion, with no name, Spotify ID, email address or other profile data. It is personal data, because it can be tied back to the account. Its only purpose is to keep a deleted account deleted — so that neither a restored backup nor a request that was still running can bring its data back — and Melofuse deletes it automatically once the 7 days have passed.',
            'Cache entries expire on their own: rate-limit counters within about ten minutes, catalog lookups after 5 to 30 minutes, Create with AI sessions about 30 minutes after the first request, Spotify Mode previews about 30 minutes after they are generated, the result of saving a preview about 24 hours after its last update, Last.fm results after up to 7 days. Nothing in that cache is written to disk.',
            'Playlists generated without signing in, playback device lists and transfer links are never written to the database.',
            'Operational logs record the metadata needed to run and diagnose the service, such as which provider operation or URL was called, the resulting status and how long it took. Those URLs are recorded with the search terms, names and IDs replaced by placeholders, so the artist, track and genre names that were looked up are not kept in them. Authentication credentials, session cookie values, Spotify tokens and application secrets are kept out of those logs. Cloudflare and Railway keep their own request logs.',
          ],
        ],
      },
      {
        title: 'Deleting your account and other controls',
        body: [
          'Logging out clears the session cookie in your browser; it does not remove anything stored on the server.',
          [
            'You can remove a saved creation from Melofuse without changing Spotify, and you can remove a publication from your Spotify library without deleting the Melofuse creation. You can also reset your usage statistics from the Stats page.',
            'Disconnect Spotify, in the account menu, asks you to confirm and then deletes your Melofuse user record together with your stored Spotify tokens, your saved playlists and your usage data, and ends your session. It also asks the cache to drop the previews and results linked to your account. You do not need to email anyone to do it.',
          ],
          'Disconnecting deletes the creations stored in Melofuse, including their covers, and does not delete your Spotify account. It does not remove or change playlists that are still in Spotify. Removing a publication from your Spotify library is a separate action, and neither disconnecting nor deleting your Melofuse account does it. Melofuse deletes the Spotify tokens it stored, but Spotify has no way for Melofuse to remove itself from your list of authorized apps: you can do that at spotify.com/account/apps. If you connect the same Spotify account again later, the previous library and stats are gone. If clearing the cache fails at that moment, the remaining preview and save-result entries expire on their own within the times described above.',
          'If you remove Melofuse at spotify.com/account/apps, Melofuse may find out the next time it tries to use your authorization or in its periodic check, but it cannot promise when, or that it will notice at all. Spotify does not say why an authorization stopped working, so Melofuse cannot tell a removal from an expiry. When Spotify rejects the authorization Melofuse holds, Melofuse removes the stored Spotify tokens, your display name and your profile image, keeps your account and asks you to reconnect; an unclear answer from Spotify never deletes an account. For a rejection that happened before Melofuse started removing the name and image, they can still be stored until Melofuse clears them or your account is deleted. What stays is your Spotify user ID, your library, including the identifiers and links of the playlists you published and the identifiers and names of the artists, genres and songs in your recipes, your stats and your Terms of Use acceptance. These are not deleted for that reason: they stay until your account is deleted. Disconnect Spotify deletes it right away, and you can also ask for deletion by writing to {email}. A temporary Spotify or network error never deletes anything.',
          'It is different when you tell Melofuse. If you write to {email} to say that you removed Melofuse at Spotify, or to ask Melofuse to disconnect or unlink your Spotify account, Melofuse deletes your whole Melofuse account within 5 days, provided it can confirm that the message is yours. That includes your saved creations and their covers, your library and your stats, not only what came from Spotify: they are lost and cannot be recovered. When Melofuse can reach you, it tells you this before deleting, but not answering does not stop the deletion. The same applies if Spotify explicitly informs Melofuse that you removed it; a rejected authorization on its own is not such a notice. If you have authorized Melofuse again after removing it, Melofuse does not delete your account for that earlier removal without asking you first. Playlists already saved to your Spotify account are not deleted or changed. You can start again: signing in with Spotify creates a new, empty account, although you may need to ask for access again first.',
          'To ask what Melofuse holds about you, to correct it or to have it deleted, write to {email}. Melofuse has no self-service data export. Your name and profile image come from Spotify, so correcting them in Spotify and signing in again updates them in Melofuse. Disconnect Spotify is available to any signed-in account, including one that cannot use Spotify features or has not accepted the current Terms of Use; signing in again with Spotify is enough to reach it.',
          'Deleting from inside the app is the quickest way, because signing in shows that the account is yours. If you cannot or do not want to sign in, for example because the Spotify account was closed, write to {email} and the request will be handled by hand. Before deleting anything, Melofuse checks that you control a contact it already associated with you, such as the address you used to ask for access; a Spotify ID, a display name or a browser cookie is not enough on its own. A deletion removes the whole account, including your saved creations. The application stores no email address for you, so Melofuse may not be able to verify who is asking, and it deletes an account only when it can.',
          'Encrypted backup copies of the database are kept outside the running service so it can be restored after a failure, for up to 5 days. They are not rewritten, so a copy made before your account was deleted, or before a rejected authorization removed your name and profile image, can still contain that data until it expires. A backup older than 5 days is not restored. When a backup is restored, Melofuse first checks it against the deletion markers it still holds and removes every account that was deleted after the backup was taken, and it also removes the stored Spotify tokens of every account, so everyone has to connect again. If those markers are missing or cannot be checked, for example because the database was lost completely, Melofuse does not restore personal data from a backup.',
        ],
      },
      {
        title: 'Security',
        body: [
          'Melofuse is served over HTTPS. Spotify tokens are encrypted at rest, stay on the server and are never exposed to the browser, and the session cookie is HttpOnly and Secure. Requests that change data are accepted only when they come from the Melofuse site, and the database and cache are reachable only over a private network. No service can promise perfect security; these are the measures in place.',
        ],
      },
      {
        title: 'Changes and contact',
        body: [
          'When this page changes in a way that affects what Melofuse does with your information, the date at the top changes with it. Melofuse is built and operated by Camila Sabino. It is an independent project and is not affiliated with, sponsored by or endorsed by Spotify. For privacy questions, write to {email}. The Terms of Use are published separately.',
        ],
      },
    ],
    resources: [
      { label: 'Terms of Use', href: '/terms' },
      { label: 'Manage apps connected to Spotify', href: SPOTIFY_APPS_URL },
      { label: 'Spotify Privacy Policy', href: SPOTIFY_PRIVACY_URL },
      { label: 'Last.fm Privacy Policy', href: LASTFM_PRIVACY_URL },
      { label: 'OpenAI Privacy Policy', href: OPENAI_PRIVACY_URL },
    ],
    contactLink: 'Email {email}',
  },
  es: {
    title: 'Política de privacidad',
    updated: 'Última actualización: {date}',
    intro:
      'Melofuse te ayuda a descubrir música y armar playlists, con datos del catálogo de Spotify y recomendaciones de Last.fm. Esta página explica qué pasa con la información mientras lo usas: qué queda en tu navegador, qué guarda el servidor de Melofuse y qué se envía a los servicios de los que depende.',
    sections: [
      {
      title: 'Antes de conectar Spotify',
        body: [
          'Puedes leer esta Política de privacidad, los Términos de uso y la página de inicio sin una cuenta, y Melofuse no crea nada a tu nombre. Algunas funciones también pueden estar disponibles sin conectar una cuenta de Spotify. Cuando lo están, las playlists que generas así no se conservan como datos de cuenta ni de base de datos: existen en la pestaña de tu navegador, como se describe más abajo en el almacenamiento del navegador, hasta que cierras la pestaña, creas otra o conectas Spotify. Sí existen contadores de solicitudes de corta duración, descritos más abajo.',
          'Para armarlas, el servidor de Melofuse envía a Spotify y a Last.fm los nombres de artistas, canciones y géneros involucrados, como consultas normales de catálogo. Esas consultas no llevan ningún identificador tuyo.',
          'Para mantener el servicio disponible, Melofuse cuenta las solicitudes por cliente. Tu dirección IP es la clave de esos contadores en su caché; cada contador expira por sí solo, a más tardar unos diez minutos después de la última solicitud que contó, y esa caché no guarda nada en disco. Los logs de la aplicación registran un hash corto e irreversible de la clave, no la dirección.',
          'Melofuse te pide aceptar los Términos de uso antes de crear tu cuenta. Si los aceptas antes de conectar Spotify, una cookie de corta duración llamada melofuse_terms conserva esa aceptación hasta que termines de iniciar sesión, y Melofuse la guarda entonces con tu cuenta, como se describe abajo. Si no los aceptas, no se crea ninguna cuenta.',
        ],
      },
      {
        title: 'Cuando conectas Spotify',
        body: [
          'El inicio de sesión ocurre en la pantalla de autorización de Spotify, así que Melofuse nunca ve tu contraseña. Spotify devuelve entonces tu perfil y los tokens de los permisos que aprobaste. Desde ese momento Melofuse guarda:',
          [
            'tu ID de usuario de Spotify, nombre visible y URL de imagen de perfil (Melofuse no pide ni guarda tu dirección de email);',
            'el token de acceso y el token de actualización de Spotify, y cuándo expira el token de acceso: quedan cifrados en el servidor, nunca se envían a tu navegador y solo se usan para llamar a Spotify en tu nombre; Melofuse también registra cuándo y para qué aplicación de Spotify diste ese acceso;',
            'las creaciones que eliges guardar en tu biblioteca de Melofuse. Cada una conserva el título y la descripción que guardaste, la cantidad original de canciones y la duración total, y la receta con la que se armó. La receta conserva los ajustes y los identificadores y nombres de los artistas, géneros y canciones de los que partiste, los nombres que pediste dejar fuera y una duración objetivo cuando fue eso lo que fijó el tamaño. No conserva la lista generada de canciones. Si agregas una portada, Melofuse guarda esa imagen; la portada que prepara Melofuse se dibuja a partir del título, no del arte de Spotify. Si la creación se publica, Melofuse también guarda el identificador y el enlace de la playlist de Spotify, y el resultado de la última comprobación de si esa publicación sigue en tu biblioteca de Spotify;',
            'la versión de los Términos de uso que aceptaste y cuándo los aceptaste;',
            'contadores de uso: cuántas mezclas creaste, qué artistas y géneros elegiste como punto de partida, y con qué frecuencia.',
          ],
          'Tu nombre e imagen de perfil se actualizan cada vez que inicias sesión. Si Spotify rechaza la autorización que tiene Melofuse, ambos se borran hasta que vuelvas a iniciar sesión. Si tu autorización fue rechazada antes de que Melofuse empezara a hacerlo, pueden seguir guardados hasta que Melofuse los limpie o se elimine tu cuenta. Melofuse renueva el token de acceso de Spotify cuando vence y usas Melofuse, y comprueba cada tanto que tu autorización siga funcionando. El título, la descripción, los conteos, la duración, la receta y la portada de una creación guardada quedan como estaban cuando la guardaste. Melofuse no refresca esos campos desde Spotify.',
          'Inicio, tu biblioteca y la página que muestra una receta guardada se arman con ese registro. Abrirlos no le pide a Spotify canciones, portadas ni datos de catálogo. Cuando eliges comprobar si una publicación sigue en tu biblioteca de Spotify, Melofuse lee solo ese dato de las playlists que publicó. No lee sus canciones, sus portadas de Spotify ni playlists que no creó, y no lee tu historial de escucha ni tus canciones guardadas. Un error temporal no marca una publicación como ausente. Guardar una creación y publicarla son cosas distintas: publicar escribe una playlist privada en tu cuenta de Spotify, y la portada si agregaste una. El registro de Melofuse puede existir sin esa publicación, y la publicación puede salir de tu biblioteca de Spotify mientras el registro permanece.',
          'Cuando reutilizas una receta guardada en Mezclar o Descubrir, Melofuse puede pedirle a Spotify el arte de los artistas o de la canción que siguen seleccionados, para mostrarlo en esos controles. Ese arte queda en la caché breve de catálogo que se describe abajo y no se escribe en la receta guardada. Inicio, tu biblioteca y la página de la receta no hacen esa consulta. Una receta reutilizada se genera solo cuando tú lo pides, y el resultado nuevo puede ser distinto de las canciones de la creación anterior.',
          'En el modo Spotify, generar una Mix o una playlist de Descubrir no crea nada en Spotify. El resultado es una vista previa que el servidor de Melofuse guarda en su caché, vinculada a tu cuenta de Melofuse, durante unos 30 minutos después de generarla: la playlist generada y los ajustes usados. Los pasos siguientes no extienden ese tiempo. Cuando eliges Guardar en Spotify, el servidor conserva el resultado de ese guardado —su estado y el enlace a la playlist de Spotify— unas 24 horas después de su última actualización, y la caché no guarda el título ni las canciones durante todo ese tiempo. Si antes quitaste canciones, la solicitud de guardado le indica al servidor cuáles conservaste, y el resultado del guardado registra también sus posiciones en la vista previa. Estas entradas no se borran en el momento en que sales o cierras sesión; caducan por sí solas.',
        ],
      },
      {
        title: 'Crear con IA',
        body: [
          'Cuando Crear con IA está disponible, puedes describir con tus palabras la playlist que quieres y después pedir cambios. Melofuse envía el texto que escribes —tu pedido y cada cambio que pides— al proveedor de modelos de IA que tiene configurado, que hoy es OpenAI. El proveedor lo convierte en un resumen estructurado: por ejemplo los artistas, canciones, géneros, estado de ánimo, duración y orden que pediste. Cuando pides un cambio, Melofuse también le envía al proveedor el resumen estructurado de tu pedido actual, incluidas las canciones que pediste conservar según su posición en la lista, para que el cambio se pueda entender.',
          'El proveedor del modelo no recibe nada que provenga de Spotify, Last.fm ni Soundiiz: ni contenido de playlists, ni datos de canciones o artistas de esos servicios, ni enlaces ni imágenes, y nunca los datos de tu cuenta de Spotify ni sus tokens. El modelo trabaja solo con el texto que escribiste y el resumen estructurado de tu pedido. Melofuse elige las canciones por su cuenta después de interpretar tu pedido, igual que en las demás mezclas, y guardar sigue los pasos habituales de vista previa y confirmación. Melofuse envía estas solicitudes con la opción de conservar las respuestas para consultarlas después desactivada; el proveedor trata las solicitudes que recibe según sus propios términos y su política de privacidad, que hoy son las de OpenAI.',
          [
            'En el servidor de Melofuse, una sesión de Crear con IA —tu primer pedido, su resumen estructurado, la playlist generada, un cambio propuesto que espera tu decisión y, si la guardas o preparas una transferencia, el resultado y su enlace, con las posiciones de las canciones que conservaste si quitaste alguna— se guarda en la caché, vinculada a tu cuenta de Melofuse si iniciaste sesión, y expira unos 30 minutos después de que envías tu primer pedido. Los pasos siguientes no extienden ese tiempo.',
            'El texto de cada cambio que pides no se conserva una vez interpretado; solo se conserva su resumen estructurado, que puede citar las partes de tu pedido que Melofuse no pudo aplicar.',
            'Ninguna conversación de Crear con IA se escribe en la base de datos. Una playlist de Crear con IA llega a tu biblioteca de Melofuse solo cuando eliges conservar la creación allí, y entonces se guarda como cualquier otra creación guardada, según se describe más arriba. Publicarla en Spotify también actualiza tus contadores de uso, igual que con las demás mezclas.',
          ],
          'Los logs operativos de Crear con IA registran solo metadatos: qué paso se ejecutó, su resultado o código de error, cuánto tardó, qué modelo y versión de instrucciones se usaron, y cuántas solicitudes al modelo y tokens necesitó. No contienen el texto que escribes, su resumen estructurado ni el contenido de tus playlists. Cuando se configura un servicio de observabilidad para el servicio de IA (Langfuse es compatible), recibe solo ese mismo tipo de metadatos, nunca el texto que escribes, su resumen estructurado ni tus playlists.',
        ],
      },
      {
        title: 'Cookies y almacenamiento del navegador',
        body: [
          [
            'melofuse_session: cookie HttpOnly y Secure en el dominio de la API de Melofuse. Contiene un token de sesión firmado y expira 7 días después de iniciar sesión. Cerrar sesión la elimina.',
            'oauth_state: cookie que dura 10 minutos y protege el inicio de sesión con Spotify contra manipulaciones.',
            'melofuse_terms: cookie HttpOnly y Secure que solo se crea si aceptas los Términos de uso antes de iniciar sesión. Contiene una marca firmada de la versión que aceptaste, no tiene fecha de caducidad fija (tu navegador la descarta al cerrarse), es válida como máximo 24 horas y se elimina cuando inicias sesión.',
            'Tu idioma y tu preferencia de “guardar en la biblioteca” los almacena tu navegador, solo en tu dispositivo.',
            'Cuando usas Crear con IA, el almacenamiento de sesión de la pestaña guarda una referencia a tu sesión, tu primer pedido, el título de playlist que editas, las posiciones de las canciones que quitas y un código corto que identifica la versión de la playlist a la que pertenecen. Se borra al cerrar la pestaña, empezar de nuevo o cerrar sesión; el texto de los cambios que pides no se guarda ahí.',
            'Cuando generas una playlist sin conectar Spotify, el almacenamiento de sesión de la pestaña guarda esa playlist, la configuración usada para generarla, las canciones que quitas y, si preparas una, el enlace de transferencia de Soundiiz, para que una recarga no la pierda. No contiene información de cuenta ni de sesión y se borra al cerrar la pestaña, crear otra playlist o conectar Spotify.',
            'En el modo Spotify, el almacenamiento de sesión de la pestaña guarda una referencia a tu vista previa sin guardar: su identificador y su hora de caducidad, los ajustes usados, el título que editas, tu elección de portada y las posiciones de las canciones que quitas. No guarda las canciones, los tokens de Spotify ni las cookies de sesión, y se borra al cerrar la pestaña, crear otra playlist, cerrar sesión o cuando la vista previa caduca.',
          ],
          'Melofuse no usa cookies de publicidad ni un sistema propio de rastreo de comportamiento. El uso del sitio y el rendimiento de las páginas se miden con Cloudflare Web Analytics, que para eso no usa cookies. Puedes eliminar o bloquear las cookies y borrar los datos del sitio desde la configuración de tu navegador. La cookie de sesión es la que mantiene tu sesión iniciada, así que bloquearla te mantiene sin sesión; borrar el almacenamiento de sesión de una pestaña solo descarta el trabajo sin guardar de esa pestaña.',
        ],
      },
      {
        title: 'Servicios de los que depende Melofuse',
        body: [
          [
            'Spotify: búsqueda en el catálogo, inicio de sesión, publicar playlists y reproducción durante una vista previa. El arte de canciones y artistas que se muestra mientras armas una playlist, y tu imagen de perfil, se cargan desde servidores de Spotify. La portada de una creación guardada es una imagen que conserva Melofuse y se carga desde Melofuse. Cuando abres una playlist publicada, tu navegador va a open.spotify.com, y Spotify puede recibir tu dirección IP y crear sus propias cookies, según sus propias políticas. La reproducción de una playlist publicada ocurre en Spotify. Durante la vista previa de una generación, los controles de reproducción pueden listar tus dispositivos activos de Spotify y empezar la reproducción en el que elijas; esos dispositivos se usan en el momento y no se guardan.',
            'Last.fm: recibe nombres de artistas, canciones y géneros para encontrar música similar y popular. No se envía información de cuenta, sesión ni dispositivos.',
            'Proveedor de modelos de IA: interpreta el texto que escribes en Crear con IA, cuando esa función está disponible. Hoy el proveedor es OpenAI. Recibe solo ese texto y, para un cambio, el resumen estructurado descrito más arriba.',
            'Observabilidad de IA: opcional. Cuando se configura para el servicio de IA, se pueden enviar trazas operativas que contienen solo metadatos (qué paso se ejecutó, su resultado, tiempos, modelo y cantidad de tokens) al destino que eligió el operador; Langfuse es compatible. Nunca incluyen tu texto, su resumen estructurado ni tus playlists.',
            'MusicBrainz: la lista de géneros de Melofuse se construye a partir de un conjunto de datos de MusicBrainz que se distribuye con Melofuse. Melofuse no le envía nada a MusicBrainz mientras lo usas.',
            'Soundiiz: se usa al transferir una playlist sin conectar Spotify. Cuando esa transferencia está disponible y eliges iniciarla, Melofuse le envía a Soundiiz los metadatos mínimos que necesita: el título de la playlist, su descripción cuando existe y, de cada canción, el título, los artistas y el ISRC cuando se conoce. Si antes quitaste canciones, solo se envían las que conservaste. El servicio de destino lo eliges en Soundiiz; Melofuse no lo elige por ti ni inicia nada por su cuenta.',
            'Infraestructura: el sitio se sirve a través de Cloudflare, la API, la base de datos y la caché funcionan en Railway, y las fuentes se sirven desde el propio dominio de Melofuse. Estos proveedores ven necesariamente las solicitudes que hacen tu navegador y la API, incluidas las direcciones IP, y las tratan según sus propias políticas. Cloudflare además mide el tráfico y el rendimiento de las páginas de este dominio con Cloudflare Web Analytics, que registra vistas de página y métricas de rendimiento web como los Core Web Vitals. Funciona sin cookies y no se usa para seguir a visitantes concretos por sitios ajenos.',
          ],
          'Melofuse no vende información personal ni la usa para publicidad.',
        ],
      },
      {
        title: 'Cuánto tiempo se conserva la información',
        body: [
          [
            'Tu ID de usuario de Spotify, las creaciones guardadas y sus portadas, los contadores de uso y el registro de aceptación de los Términos de uso se conservan hasta que los elimines, desconectes Spotify o elimines tu cuenta. Tus tokens de Spotify, tu nombre visible y tu imagen de perfil además se borran antes si Spotify rechaza la autorización, salvo lo indicado arriba para los rechazos anteriores. Fuera de eso, Melofuse no caduca ninguno de estos datos por calendario.',
            'Cuando eliminas tu cuenta, sus registros se borran enseguida de la base de datos activa. Después, Melofuse conserva durante 7 días una marca mínima: el identificador interno de la cuenta y el momento de la eliminación, sin nombre, ID de Spotify, correo electrónico ni otros datos de perfil. Es un dato personal, porque puede vincularse de vuelta a la cuenta. Su único fin es que una cuenta eliminada siga eliminada —que ni un respaldo restaurado ni una solicitud que todavía estaba en curso puedan hacer reaparecer sus datos—, y Melofuse la borra automáticamente al cumplirse los 7 días.',
            'Las entradas de la caché expiran por sí solas: los contadores de límite de uso en unos diez minutos, las consultas de catálogo entre 5 y 30 minutos, las sesiones de Crear con IA unos 30 minutos después del primer pedido, las vistas previas del modo Spotify unos 30 minutos después de generarlas, el resultado de guardar una vista previa unas 24 horas después de su última actualización, los resultados de Last.fm hasta 7 días. Nada de esa caché se escribe en disco.',
            'Las playlists generadas sin iniciar sesión, las listas de dispositivos de reproducción y los enlaces de transferencia nunca se escriben en la base de datos.',
            'Los logs operativos registran los metadatos necesarios para operar y diagnosticar el servicio, como qué operación o URL de proveedor se llamó, el estado resultante y cuánto tardó. Esas URLs se registran con los términos de búsqueda, nombres e IDs reemplazados por marcadores, así que no conservan los nombres de artistas, canciones y géneros consultados. Las credenciales de autenticación, los valores de la cookie de sesión, los tokens de Spotify y los secretos de la aplicación quedan fuera de esos logs. Cloudflare y Railway conservan sus propios logs de solicitudes.',
          ],
        ],
      },
      {
        title: 'Eliminar tu cuenta y otras opciones',
        body: [
          'Cerrar sesión elimina la cookie de sesión de tu navegador; no borra nada de lo guardado en el servidor.',
          [
            'Puedes quitar una creación guardada de Melofuse sin cambiar Spotify, y puedes quitar una publicación de tu biblioteca de Spotify sin borrar la creación de Melofuse. También puedes reiniciar tus estadísticas de uso desde la página de estadísticas.',
            'Desconectar Spotify, en el menú de cuenta, te pide confirmación y luego borra tu registro de usuario de Melofuse junto con los tokens de Spotify guardados, tus playlists guardadas y tus datos de uso, y cierra tu sesión. También pide a la caché que descarte las vistas previas y resultados vinculados a tu cuenta. No necesitas escribirle a nadie para hacerlo.',
          ],
          'Desconectar borra las creaciones guardadas en Melofuse, incluidas sus portadas, y no elimina tu cuenta de Spotify. No quita ni modifica las playlists que siguen en Spotify. Quitar una publicación de tu biblioteca de Spotify es una acción aparte, y ni desconectar ni eliminar tu cuenta de Melofuse lo hacen. Melofuse borra los tokens de Spotify que tenía guardados, pero Spotify no permite que Melofuse se quite solo de tu lista de apps autorizadas: eso lo haces tú en spotify.com/account/apps. Si vuelves a conectar la misma cuenta de Spotify, la biblioteca y las estadísticas anteriores ya no están. Si la limpieza de la caché falla en ese momento, las vistas previas y resultados de guardado que queden caducan por sí solos en los plazos descritos arriba.',
          'Si quitas Melofuse en spotify.com/account/apps, Melofuse puede enterarse la próxima vez que intenta usar tu autorización o en su revisión periódica, pero no puede prometer cuándo ni que lo detecte. Spotify no informa por qué dejó de funcionar una autorización, así que Melofuse no puede distinguir una baja de un vencimiento. Cuando Spotify rechaza la autorización que tiene Melofuse, Melofuse borra los tokens de Spotify guardados, tu nombre visible y tu imagen de perfil, conserva tu cuenta y te pide reconectar; una respuesta poco clara de Spotify nunca elimina una cuenta. En un rechazo ocurrido antes de que Melofuse empezara a borrar el nombre y la imagen, pueden seguir guardados hasta que Melofuse los limpie o se elimine tu cuenta. Quedan tu ID de usuario de Spotify, tu biblioteca, incluidos los identificadores y enlaces de las playlists que publicaste y los identificadores y nombres de los artistas, géneros y canciones de tus recetas, tus estadísticas y tu aceptación de los Términos de uso. No se eliminan por ese motivo: se conservan hasta que se elimine tu cuenta. Desconectar Spotify la elimina de inmediato, y también puedes pedir que se elimine escribiendo a {email}. Un error temporal de Spotify o de red nunca borra nada.',
          'Es distinto cuando lo informas. Si escribes a {email} para avisar que quitaste Melofuse en Spotify, o para pedir que Melofuse desconecte o desvincule tu cuenta de Spotify, Melofuse elimina tu cuenta completa de Melofuse en un plazo de 5 días, siempre que pueda confirmar que el mensaje es tuyo. Eso incluye tus creaciones guardadas y sus portadas, tu biblioteca y tus estadísticas, no solo lo que vino de Spotify: se pierden y no se pueden recuperar. Cuando puede contactarte, Melofuse te lo informa antes de borrar, pero no responder no detiene la eliminación. Lo mismo ocurre si Spotify informa expresamente a Melofuse que lo quitaste; una autorización rechazada, por sí sola, no es ese aviso. Si volviste a autorizar a Melofuse después de quitarlo, Melofuse no elimina tu cuenta por esa baja anterior sin consultarte antes. Las playlists que ya guardaste en tu cuenta de Spotify no se borran ni se modifican. Puedes empezar de nuevo: iniciar sesión con Spotify crea una cuenta nueva y vacía, aunque es posible que antes tengas que volver a pedir acceso.',
          'Para consultar qué datos tiene Melofuse sobre ti, corregirlos o pedir que se eliminen, escribe a {email}. Melofuse no tiene una función de exportación de datos por autoservicio. Tu nombre e imagen de perfil vienen de Spotify, así que corregirlos en Spotify e iniciar sesión de nuevo los actualiza en Melofuse. Desconectar Spotify está disponible para cualquier cuenta con sesión iniciada, incluso una que no puede usar las funciones de Spotify o que no aceptó los Términos de uso vigentes; basta con iniciar sesión de nuevo con Spotify para llegar a esa opción.',
          'Eliminar desde la aplicación es la vía más rápida, porque iniciar sesión demuestra que la cuenta es tuya. Si no puedes o no quieres iniciar sesión, por ejemplo porque la cuenta de Spotify se cerró, escribe a {email} y la solicitud se atenderá a mano. Antes de borrar nada, Melofuse comprueba que controlas un contacto que ya tenía asociado contigo, como la dirección con la que pediste acceso; un ID de Spotify, un nombre visible o una cookie del navegador no alcanzan por sí solos. La eliminación borra la cuenta completa, incluidas tus creaciones guardadas. La aplicación no guarda tu dirección de email, así que puede que Melofuse no logre verificar quién escribe, y solo elimina una cuenta cuando lo logra.',
          'Las copias de respaldo cifradas de la base de datos se conservan fuera del servicio en funcionamiento, hasta 5 días, para poder restaurarlo tras una falla. No se reescriben, así que una copia hecha antes de que se eliminara tu cuenta, o antes de que un rechazo de la autorización borrara tu nombre y tu imagen de perfil, puede contener esos datos hasta que caduque. Un respaldo de más de 5 días no se restaura. Cuando se restaura un respaldo, Melofuse primero lo contrasta con las marcas de eliminación que aún conserva y quita todas las cuentas eliminadas después de que se tomó, y además borra los tokens de Spotify guardados de todas las cuentas, así que todos tienen que conectarse de nuevo. Si esas marcas faltan o no pueden comprobarse, por ejemplo porque la base de datos se perdió por completo, Melofuse no restaura datos personales desde un respaldo.',
        ],
      },
      {
        title: 'Seguridad',
        body: [
          'Melofuse se sirve por HTTPS. Los tokens de Spotify se guardan cifrados, quedan en el servidor y nunca se exponen al navegador, y la cookie de sesión es HttpOnly y Secure. Las solicitudes que modifican datos solo se aceptan si vienen del sitio de Melofuse, y la base de datos y la caché solo son accesibles por una red privada. Ningún servicio puede prometer seguridad perfecta; estas son las medidas que hay.',
        ],
      },
      {
        title: 'Cambios y contacto',
        body: [
          'Cuando esta página cambie de una manera que afecte lo que Melofuse hace con tu información, la fecha de arriba cambia con ella. Melofuse lo construye y lo opera Camila Sabino. Es un proyecto independiente y no está afiliado, patrocinado ni respaldado por Spotify. Para consultas de privacidad, escribe a {email}. Los Términos de uso se publican por separado.',
        ],
      },
    ],
    resources: [
      { label: 'Términos de uso', href: '/terms' },
      { label: 'Gestionar apps conectadas a Spotify', href: SPOTIFY_APPS_URL },
      { label: 'Política de privacidad de Spotify', href: SPOTIFY_PRIVACY_URL },
      { label: 'Política de privacidad de Last.fm', href: LASTFM_PRIVACY_URL },
      { label: 'Política de privacidad de OpenAI', href: OPENAI_PRIVACY_URL },
    ],
    contactLink: 'Escribir a {email}',
  },
  pt: {
    title: 'Política de privacidade',
    updated: 'Última atualização: {date}',
    intro:
      'O Melofuse ajuda você a descobrir música e montar playlists, com dados do catálogo do Spotify e recomendações do Last.fm. Esta página explica o que acontece com as informações enquanto você o usa: o que fica no seu navegador, o que o servidor do Melofuse armazena e o que é enviado aos serviços dos quais ele depende.',
    sections: [
      {
      title: 'Antes de conectar o Spotify',
        body: [
          'Você pode ler esta Política de Privacidade, os Termos de Uso e a página inicial sem uma conta, e o Melofuse não cria nada em seu nome. Alguns recursos também podem estar disponíveis sem conectar uma conta do Spotify. Quando estão, as playlists que você gera assim não são guardadas como dados de conta nem de banco de dados: elas existem na aba do seu navegador, como descrito abaixo em armazenamento do navegador, até você fechar a aba, criar outra ou conectar o Spotify. Contadores de requisições de curta duração existem, sim, e estão descritos abaixo.',
          'Para montá-las, o servidor do Melofuse envia ao Spotify e ao Last.fm os nomes de artistas, músicas e gêneros envolvidos, como consultas comuns de catálogo. Essas consultas não levam nenhum identificador seu.',
          'Para manter o serviço disponível, o Melofuse conta as requisições por cliente. Seu endereço IP é a chave desses contadores no cache; cada contador expira sozinho, no máximo cerca de dez minutos depois da última requisição que contou, e esse cache não guarda nada em disco. Os logs da aplicação registram um hash curto e irreversível da chave, não o endereço.',
          'O Melofuse pede que você aceite os Termos de Uso antes de criar a sua conta. Se você aceitar antes de conectar o Spotify, um cookie de curta duração chamado melofuse_terms guarda esse aceite até você terminar de entrar, e o Melofuse o armazena então com a sua conta, como descrito abaixo. Se você não aceitar, nenhuma conta é criada.',
        ],
      },
      {
        title: 'Quando você conecta o Spotify',
        body: [
          'O login acontece na tela de autorização do próprio Spotify, então o Melofuse nunca vê sua senha. O Spotify devolve então seu perfil e os tokens das permissões que você aprovou. A partir daí o Melofuse armazena:',
          [
            'seu ID de usuário do Spotify, nome de exibição e URL da imagem de perfil (o Melofuse não pede nem guarda seu endereço de e-mail);',
            'o token de acesso e o token de atualização do Spotify, e quando o token de acesso expira: ficam criptografados no servidor, nunca são enviados ao seu navegador e servem apenas para chamar o Spotify em seu nome; o Melofuse também registra quando e para qual aplicativo do Spotify você deu esse acesso;',
            'as criações que você escolhe salvar na sua biblioteca do Melofuse. Cada uma guarda o título e a descrição que você salvou, a quantidade original de músicas e a duração total, e a receita usada para montá-la. A receita guarda as configurações e os identificadores e nomes dos artistas, gêneros e músicas de que você partiu, os nomes que você pediu para deixar de fora e uma duração alvo quando foi isso que definiu o tamanho. Ela não guarda a lista gerada de músicas. Se você adicionar uma capa, o Melofuse guarda essa imagem; a capa que o Melofuse prepara é desenhada a partir do título, não da arte do Spotify. Se a criação for publicada, o Melofuse também guarda o identificador e o link da playlist do Spotify, e o resultado da última verificação de se essa publicação ainda está na sua biblioteca do Spotify;',
            'a versão dos Termos de Uso que você aceitou e quando a aceitou;',
            'contadores de uso: quantas misturas você criou, quais artistas e gêneros escolheu como ponto de partida e com que frequência.',
          ],
          'Seu nome e sua imagem de perfil são atualizados a cada vez que você entra. Se o Spotify recusar a autorização que o Melofuse tem, os dois são apagados até você entrar de novo. Se a sua autorização foi recusada antes de o Melofuse começar a fazer isso, eles ainda podem estar guardados até o Melofuse limpá-los ou sua conta ser excluída. O Melofuse renova o token de acesso do Spotify quando ele expira e você usa o Melofuse, e verifica de tempos em tempos se a sua autorização continua funcionando. O título, a descrição, as contagens, a duração, a receita e a capa de uma criação salva permanecem como estavam quando você a salvou. O Melofuse não atualiza esses campos a partir do Spotify.',
          'O início, a sua biblioteca e a página que mostra uma receita salva são montados a partir desse registro. Abri-los não pede ao Spotify músicas, capas nem dados de catálogo. Quando você escolhe verificar se uma publicação ainda está na sua biblioteca do Spotify, o Melofuse lê apenas esse fato das playlists que publicou. Ele não lê as músicas delas, as capas do Spotify nem playlists que não criou, e não lê o seu histórico de audição nem as suas músicas salvas. Um erro temporário não marca uma publicação como ausente. Salvar uma criação e publicá-la são coisas distintas: publicar grava uma playlist privada na sua conta do Spotify, e a capa se você adicionou uma. O registro do Melofuse pode existir sem essa publicação, e a publicação pode sair da sua biblioteca do Spotify enquanto o registro permanece.',
          'Quando você reutiliza uma receita salva em Misturar ou Descobrir, o Melofuse pode pedir ao Spotify a arte dos artistas ou da música que continuam selecionados, para mostrá-la nesses controles. Essa arte fica no cache breve de catálogo descrito abaixo e não é gravada na receita salva. O início, a sua biblioteca e a página da receita não fazem essa consulta. Uma receita reutilizada só é gerada quando você pede, e o resultado novo pode ser diferente das músicas da criação anterior.',
          'No modo Spotify, gerar uma mistura ou uma playlist do Descobrir não cria nada no Spotify. O resultado é uma prévia que o servidor do Melofuse guarda no cache, vinculada à sua conta do Melofuse, por cerca de 30 minutos depois de gerá-la: a playlist gerada e as configurações usadas. As etapas seguintes não estendem esse tempo. Quando você escolhe Salvar no Spotify, o servidor guarda o resultado desse salvamento — o status e o link da playlist no Spotify — por cerca de 24 horas depois da última atualização, e o cache não guarda o título nem as músicas por todo esse tempo. Se você removeu músicas antes, o pedido de salvamento informa ao servidor quais você manteve, e o resultado do salvamento também registra as posições delas na prévia. Essas entradas não são apagadas no momento em que você sai ou encerra a sessão; elas expiram sozinhas.',
        ],
      },
      {
        title: 'Criar com IA',
        body: [
          'Quando o Criar com IA está disponível, você pode descrever com suas palavras a playlist que quer e depois pedir mudanças. O Melofuse envia o texto que você escreve — seu pedido e cada mudança que você pede — ao provedor de modelos de IA que ele tem configurado, que hoje é a OpenAI. O provedor o transforma em um resumo estruturado: por exemplo os artistas, músicas, gêneros, clima, duração e ordem que você pediu. Quando você pede uma mudança, o Melofuse também envia ao provedor o resumo estruturado do seu pedido atual, incluindo as músicas que você pediu para manter pela posição na lista, para que a mudança possa ser entendida.',
          'O provedor do modelo não recebe nada que venha do Spotify, do Last.fm ou do Soundiiz: nenhum conteúdo de playlists, dados de músicas ou artistas desses serviços, links ou imagens, e nunca os dados da sua conta do Spotify nem os tokens. O modelo trabalha apenas com o texto que você escreveu e o resumo estruturado do seu pedido. O Melofuse escolhe as músicas por conta própria depois de interpretar seu pedido, como nas outras mixagens, e salvar continua seguindo as etapas habituais de prévia e confirmação. O Melofuse envia essas requisições com a opção de guardar as respostas para consulta posterior desativada; o provedor trata as requisições que recebe conforme os próprios termos e a própria política de privacidade, que hoje são os da OpenAI.',
          [
            'No servidor do Melofuse, uma sessão do Criar com IA — seu primeiro pedido, o resumo estruturado, a playlist gerada, uma mudança proposta aguardando sua decisão e, se você salvar ou preparar uma transferência, o resultado e o link, com as posições das músicas que você manteve caso tenha removido alguma — fica no cache, vinculada à sua conta do Melofuse se você entrou, e expira cerca de 30 minutos depois que você envia seu primeiro pedido. As etapas seguintes não estendem esse tempo.',
            'O texto de cada mudança que você pede não é guardado depois de interpretado; só o resumo estruturado dela é guardado, e esse resumo pode citar as partes do seu pedido que o Melofuse não conseguiu aplicar.',
            'Nenhuma conversa do Criar com IA é gravada no banco de dados. Uma playlist do Criar com IA só chega à sua biblioteca do Melofuse quando você escolhe guardar a criação ali, e nesse caso ela é guardada como qualquer outra criação salva, conforme descrito acima. Publicá-la no Spotify também atualiza seus contadores de uso, como nas outras misturas.',
          ],
          'Os logs operacionais do Criar com IA registram apenas metadados: qual etapa foi executada, seu resultado ou código de erro, quanto tempo levou, qual modelo e versão de instruções foram usados e quantas requisições ao modelo e tokens foram necessários. Eles não contêm o texto que você escreve, o resumo estruturado dele nem o conteúdo das suas playlists. Quando um serviço de observabilidade é configurado para o serviço de IA (o Langfuse é compatível), ele recebe apenas esse mesmo tipo de metadados, nunca o texto que você escreve, o resumo estruturado dele nem as suas playlists.',
        ],
      },
      {
        title: 'Cookies e armazenamento do navegador',
        body: [
          [
            'melofuse_session: cookie HttpOnly e Secure no domínio da API do Melofuse. Contém um token de sessão assinado e expira 7 dias depois do login. Sair da conta o remove.',
            'oauth_state: cookie que dura 10 minutos e protege o login com o Spotify contra manipulação.',
            'melofuse_terms: cookie HttpOnly e Secure criado apenas se você aceitar os Termos de Uso antes de entrar. Contém uma marca assinada da versão que você aceitou, não tem data de expiração fixa (o navegador o descarta ao ser fechado), vale no máximo 24 horas e é removido quando você entra.',
            'Seu idioma e sua preferência de “salvar na biblioteca” são guardados pelo seu navegador, somente no seu dispositivo.',
            'Quando você usa o Criar com IA, o armazenamento de sessão da aba guarda uma referência à sua sessão, seu primeiro pedido, o título de playlist que você edita, as posições das músicas que você remove e um código curto que identifica a versão da playlist a que elas pertencem. Ele é apagado quando você fecha a aba, recomeça ou sai da conta; o texto das mudanças que você pede não é guardado ali.',
            'Quando você gera uma playlist sem conectar o Spotify, o armazenamento de sessão da aba guarda essa playlist, as configurações usadas para gerá-la, as músicas que você remove e, se você preparar uma, o link de transferência do Soundiiz, para que recarregar a página não a perca. Ele não contém informações de conta nem de sessão e é apagado quando você fecha a aba, cria outra playlist ou conecta o Spotify.',
            'No modo Spotify, o armazenamento de sessão da aba guarda uma referência à sua prévia não salva: o identificador e o horário de expiração, as configurações usadas, o título que você edita, sua escolha de capa e as posições das músicas que você remove. Ele não guarda as músicas, os tokens do Spotify nem os cookies de sessão, e é limpo quando você fecha a aba, cria outra playlist, encerra a sessão ou a prévia expira.',
          ],
          'O Melofuse não usa cookies de publicidade nem um sistema próprio de rastreamento de comportamento. O uso do site e o desempenho das páginas são medidos pelo Cloudflare Web Analytics, que para isso não usa cookies. Você pode excluir ou bloquear cookies e apagar os dados do site nas configurações do seu navegador. O cookie de sessão é o que mantém você conectado, então bloqueá-lo mantém você desconectado; limpar o armazenamento de sessão de uma aba só descarta o trabalho não salvo dessa aba.',
        ],
      },
      {
        title: 'Serviços dos quais o Melofuse depende',
        body: [
          [
            'Spotify: busca no catálogo, login, publicar playlists e reprodução durante uma prévia. A arte de músicas e artistas mostrada enquanto você monta uma playlist, e a sua imagem de perfil, são carregadas dos servidores do Spotify. A capa de uma criação salva é uma imagem que o Melofuse guarda e é carregada do Melofuse. Quando você abre uma playlist publicada, o seu navegador vai para open.spotify.com, e o Spotify pode receber o seu endereço IP e criar os próprios cookies, conforme as próprias políticas. A reprodução de uma playlist publicada acontece no Spotify. Durante a prévia de uma geração, os controles de reprodução podem listar os seus dispositivos ativos do Spotify e iniciar a reprodução no que você escolher; esses dispositivos são usados na hora e não são armazenados.',
            'Last.fm: recebe nomes de artistas, músicas e gêneros para encontrar música semelhante e popular. Nenhuma informação de conta, sessão ou dispositivo é enviada.',
            'Provedor de modelos de IA: interpreta o texto que você escreve no Criar com IA, quando esse recurso está disponível. Hoje o provedor é a OpenAI. Ele recebe apenas esse texto e, para uma mudança, o resumo estruturado descrito acima.',
            'Observabilidade de IA: opcional. Quando configurada para o serviço de IA, podem ser enviados traços operacionais contendo apenas metadados (qual etapa foi executada, seu resultado, tempos, modelo e quantidade de tokens) ao destino escolhido pelo operador; o Langfuse é compatível. Eles nunca incluem o seu texto, o resumo estruturado dele nem as suas playlists.',
            'MusicBrainz: a lista de gêneros do Melofuse é construída a partir de um conjunto de dados do MusicBrainz distribuído com o Melofuse. O Melofuse não envia nada ao MusicBrainz enquanto você o usa.',
            'Soundiiz: usado ao transferir uma playlist sem conectar o Spotify. Quando essa transferência está disponível e você escolhe iniciá-la, o Melofuse envia ao Soundiiz os metadados mínimos de que ela precisa: o título da playlist, a descrição quando existe e, de cada música, o título, os artistas e o ISRC quando conhecido. Se você removeu músicas antes, só as que manteve são enviadas. Você escolhe o serviço de destino no Soundiiz; o Melofuse não escolhe por você nem inicia nada sozinho.',
            'Infraestrutura: o site é servido pela Cloudflare, a API, o banco de dados e o cache rodam na Railway, e as fontes são servidas pelo próprio domínio do Melofuse. Esses provedores necessariamente veem as requisições que seu navegador e a API fazem, incluindo endereços IP, e as tratam conforme as próprias políticas. A Cloudflare também mede o tráfego e o desempenho das páginas deste domínio com o Cloudflare Web Analytics, que registra visualizações de página e métricas de desempenho web como os Core Web Vitals. Funciona sem cookies e não é usado para seguir visitantes específicos por sites não relacionados.',
          ],
          'O Melofuse não vende informações pessoais e não as usa para publicidade.',
        ],
      },
      {
        title: 'Por quanto tempo as informações ficam guardadas',
        body: [
          [
            'Seu ID de usuário do Spotify, as criações salvas e as capas delas, os contadores de uso e o registro de aceite dos Termos de Uso ficam guardados até você removê-los, desconectar o Spotify ou excluir sua conta. Seus tokens do Spotify, seu nome de exibição e sua imagem de perfil também são apagados antes se o Spotify recusar a autorização, exceto como descrito acima para recusas anteriores. Fora isso, o Melofuse não expira nenhum desses dados por calendário.',
            'Quando você exclui sua conta, os registros dela são apagados na hora do banco de dados ativo. Depois, o Melofuse guarda por 7 dias uma marca mínima: o identificador interno da conta e o momento da exclusão, sem nome, ID do Spotify, e-mail ou outros dados de perfil. É um dado pessoal, porque pode ser ligado de volta à conta. A única finalidade dela é manter excluída uma conta excluída — para que nem um backup restaurado nem uma solicitação que ainda estava em andamento tragam os dados dela de volta —, e o Melofuse a apaga automaticamente depois dos 7 dias.',
            'As entradas do cache expiram sozinhas: os contadores de limite de uso em cerca de dez minutos, as consultas de catálogo entre 5 e 30 minutos, as sessões do Criar com IA cerca de 30 minutos depois do primeiro pedido, as prévias do modo Spotify cerca de 30 minutos depois de geradas, o resultado de salvar uma prévia cerca de 24 horas depois da última atualização, os resultados do Last.fm em até 7 dias. Nada desse cache é gravado em disco.',
            'Playlists geradas sem login, listas de dispositivos de reprodução e links de transferência nunca são gravados no banco de dados.',
            'Os logs operacionais registram os metadados necessários para operar e diagnosticar o serviço, como qual operação ou URL de provedor foi chamada, o status resultante e quanto tempo levou. Essas URLs são registradas com os termos de busca, nomes e IDs substituídos por marcadores, então não guardam os nomes de artistas, músicas e gêneros consultados. As credenciais de autenticação, os valores do cookie de sessão, os tokens do Spotify e os segredos da aplicação ficam fora desses logs. A Cloudflare e a Railway mantêm os próprios logs de requisições.',
          ],
        ],
      },
      {
        title: 'Excluir sua conta e outras opções',
        body: [
          'Sair da conta remove o cookie de sessão do seu navegador; isso não apaga nada do que está guardado no servidor.',
          [
            'Você pode remover uma criação salva do Melofuse sem alterar o Spotify, e pode remover uma publicação da sua biblioteca do Spotify sem apagar a criação do Melofuse. Você também pode zerar suas estatísticas de uso na página de estatísticas.',
            'Desconectar o Spotify, no menu de conta, pede confirmação e então apaga seu registro de usuário do Melofuse junto com os tokens do Spotify guardados, suas playlists salvas e seus dados de uso, e encerra sua sessão. Também pede ao cache que descarte as prévias e resultados ligados à sua conta. Você não precisa escrever para ninguém para fazer isso.',
          ],
          'Desconectar apaga as criações guardadas no Melofuse, inclusive as capas, e não exclui a sua conta do Spotify. Não remove nem altera as playlists que continuam no Spotify. Remover uma publicação da sua biblioteca do Spotify é uma ação separada, e nem desconectar nem excluir a sua conta do Melofuse faz isso. O Melofuse apaga os tokens do Spotify que tinha guardado, mas o Spotify não permite que o Melofuse se remova sozinho da sua lista de apps autorizados: isso você faz em spotify.com/account/apps. Se você conectar a mesma conta do Spotify de novo, a biblioteca e as estatísticas anteriores não estão mais lá. Se a limpeza do cache falhar nesse momento, as prévias e resultados de salvamento que restarem expiram sozinhos nos prazos descritos acima.',
          'Se você remover o Melofuse em spotify.com/account/apps, o Melofuse pode descobrir na próxima vez que tentar usar sua autorização ou na verificação periódica, mas não pode prometer quando, nem que vá perceber. O Spotify não informa por que uma autorização deixou de funcionar, então o Melofuse não consegue distinguir uma remoção de uma expiração. Quando o Spotify recusa a autorização que o Melofuse tem, o Melofuse apaga os tokens do Spotify guardados, seu nome de exibição e sua imagem de perfil, mantém sua conta e pede que você reconecte; uma resposta pouco clara do Spotify nunca exclui uma conta. Em uma recusa ocorrida antes de o Melofuse começar a apagar o nome e a imagem, eles ainda podem estar guardados até o Melofuse limpá-los ou sua conta ser excluída. Ficam o seu ID de usuário do Spotify, a sua biblioteca, incluindo os identificadores e links das playlists que você publicou e os identificadores e nomes dos artistas, gêneros e músicas das suas receitas, as suas estatísticas e o seu aceite dos Termos de Uso. Eles não são excluídos por esse motivo: ficam guardados até que sua conta seja excluída. Desconectar o Spotify a exclui na hora, e você também pode pedir a exclusão escrevendo para {email}. Um erro temporário do Spotify ou de rede nunca apaga nada.',
          'É diferente quando você avisa o Melofuse. Se você escrever para {email} para informar que removeu o Melofuse no Spotify, ou para pedir que o Melofuse desconecte ou desvincule a sua conta do Spotify, o Melofuse exclui a sua conta inteira do Melofuse em até 5 dias, desde que consiga confirmar que a mensagem é sua. Isso inclui as suas criações salvas e as capas delas, a sua biblioteca e as suas estatísticas, não só o que veio do Spotify: elas são perdidas e não podem ser recuperadas. Quando consegue falar com você, o Melofuse avisa isso antes de apagar, mas não responder não interrompe a exclusão. O mesmo acontece se o Spotify informar expressamente ao Melofuse que você o removeu; uma autorização recusada, por si só, não é esse aviso. Se você autorizou o Melofuse de novo depois de removê-lo, o Melofuse não exclui a sua conta por essa remoção anterior sem consultar você antes. As playlists que você já salvou na sua conta do Spotify não são apagadas nem alteradas. Você pode começar de novo: entrar com o Spotify cria uma conta nova e vazia, embora talvez seja preciso pedir acesso novamente antes.',
          'Para saber quais dados o Melofuse tem sobre você, corrigi-los ou pedir que sejam excluídos, escreva para {email}. O Melofuse não tem uma função de exportação de dados por autoatendimento. Seu nome e sua imagem de perfil vêm do Spotify, então corrigi-los no Spotify e entrar de novo os atualiza no Melofuse. Desconectar o Spotify está disponível para qualquer conta conectada, inclusive uma que não pode usar os recursos do Spotify ou que não aceitou os Termos de Uso vigentes; basta entrar de novo com o Spotify para chegar a essa opção.',
          'Excluir pelo aplicativo é o caminho mais rápido, porque entrar demonstra que a conta é sua. Se você não consegue ou não quer entrar, por exemplo porque a conta do Spotify foi encerrada, escreva para {email} e o pedido será tratado manualmente. Antes de apagar qualquer coisa, o Melofuse confirma que você controla um contato que ele já tinha associado a você, como o endereço usado para pedir acesso; um ID do Spotify, um nome de exibição ou um cookie do navegador não bastam por si sós. A exclusão apaga a conta inteira, incluindo as criações salvas. O aplicativo não guarda o seu e-mail, então o Melofuse pode não conseguir verificar quem está pedindo, e só exclui uma conta quando consegue.',
          'As cópias de segurança criptografadas do banco de dados são mantidas fora do serviço em funcionamento, por até 5 dias, para que ele possa ser restaurado após uma falha. Elas não são reescritas, então uma cópia feita antes de sua conta ser excluída, ou antes de uma recusa da autorização apagar seu nome e sua imagem de perfil, pode conter esses dados até expirar. Um backup com mais de 5 dias não é restaurado. Quando um backup é restaurado, o Melofuse primeiro o confere com as marcas de exclusão que ainda guarda e remove toda conta excluída depois que ele foi feito, e também apaga os tokens do Spotify guardados de todas as contas, então todos precisam conectar de novo. Se essas marcas estiverem ausentes ou não puderem ser conferidas, por exemplo porque o banco de dados foi perdido por completo, o Melofuse não restaura dados pessoais a partir de um backup.',
        ],
      },
      {
        title: 'Segurança',
        body: [
          'O Melofuse é servido por HTTPS. Os tokens do Spotify ficam criptografados, no servidor, e nunca são expostos ao navegador, e o cookie de sessão é HttpOnly e Secure. As requisições que alteram dados só são aceitas quando vêm do site do Melofuse, e o banco de dados e o cache só são acessíveis por uma rede privada. Nenhum serviço pode prometer segurança perfeita; estas são as medidas existentes.',
        ],
      },
      {
        title: 'Alterações e contato',
        body: [
          'Quando esta página mudar de forma que afete o que o Melofuse faz com suas informações, a data no topo muda junto. O Melofuse é construído e operado por Camila Sabino. É um projeto independente e não é afiliado, patrocinado nem endossado pelo Spotify. Para dúvidas de privacidade, escreva para {email}. Os Termos de Uso são publicados separadamente.',
        ],
      },
    ],
    resources: [
      { label: 'Termos de Uso', href: '/terms' },
      { label: 'Gerenciar apps conectados ao Spotify', href: SPOTIFY_APPS_URL },
      { label: 'Política de privacidade do Spotify', href: SPOTIFY_PRIVACY_URL },
      { label: 'Política de privacidade do Last.fm', href: LASTFM_PRIVACY_URL },
      { label: 'Política de privacidade da OpenAI', href: OPENAI_PRIVACY_URL },
    ],
    contactLink: 'Enviar e-mail para {email}',
  },
}
