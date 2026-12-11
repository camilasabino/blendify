import type { Locale } from '@/i18n/messages'

export const PRIVACY_POLICY_UPDATED = '2026-12-11'
export const PRIVACY_CONTACT_EMAIL = 'contacto@camilasabino.dev'

export const SPOTIFY_APPS_URL = 'https://www.spotify.com/account/apps/'
export const SPOTIFY_PRIVACY_URL = 'https://www.spotify.com/legal/privacy-policy/'
export const LASTFM_PRIVACY_URL = 'https://www.last.fm/legal/privacy'
export const OPENAI_PRIVACY_URL = 'https://openai.com/policies/privacy-policy/'

const POLICY_DATE_SEPARATOR: Record<Locale, string> = {
  en: '-',
  es: '/',
  pt: '/',
}

export function formatPolicyDate(iso: string, locale: Locale): string {
  const [year, month, day] = iso.split('-')
  const parts = locale === 'en' ? [month, day, year] : [day, month, year]
  return parts.join(POLICY_DATE_SEPARATOR[locale])
}

export type PrivacyBlock = string | readonly string[]

export type PrivacySection = Readonly<{
  title: string
  body: readonly PrivacyBlock[]
}>

export type PrivacyResource = Readonly<{
  label: string
  href: string
}>

export type PrivacyPolicy = Readonly<{
  title: string
  updated: string
  intro: string
  sections: readonly PrivacySection[]
  resources: readonly PrivacyResource[]
  contactLink: string
}>

export const PRIVACY_POLICY: Record<Locale, PrivacyPolicy> = {
  en: {
    title: 'Privacy Policy',
    updated: 'Last updated: {date}',
    intro:
      'Blendify helps you discover music and build playlists, using catalog data from Spotify and recommendation data from Last.fm. This page explains what happens to information while you use it: what stays in your browser, what the Blendify server stores, and what is sent to the services Blendify depends on.',
    sections: [
      {
        title: 'Using Blendify without signing in',
        body: [
          'You can search the catalog and generate playlists without connecting a Spotify account. Blendify does not create an account for you, and the playlists you generate this way are not kept as account or database data: they live in your browser tab, as described under browser storage below, until you close the tab, create another one or connect Spotify. Short-lived request counters do exist, and they are described below.',
          'To build them, the Blendify server sends the artist, track and genre names involved to Spotify and Last.fm as ordinary catalog lookups. Those requests carry no identifier for you.',
          'To keep the service available, Blendify counts requests per client. Your IP address is the key for those counters in its cache; each counter expires on its own, at most about ten minutes after the last request it counted, and that cache keeps nothing on disk. Application logs record a short one-way hash of the key rather than the address.',
        ],
      },
      {
        title: 'When you connect Spotify',
        body: [
          'Signing in happens on Spotify’s own authorization screen, so Blendify never sees your Spotify password. Spotify then returns your profile and the tokens for the permissions you approved. From that point Blendify stores:',
          [
            'your Spotify user ID, display name and profile image URL (Blendify does not request or store your email address);',
            'the Spotify access token and refresh token, and when the access token expires — kept encrypted on the server, never sent to your browser, and used only to call Spotify on your behalf; Blendify also records when and for which Spotify application you granted that access, so it can tell when it has expired or been withdrawn;',
            'the playlists you choose to save to your Blendify library: name, description, number of songs and total length, the settings used to build them, including the names of the artists, genres and songs you started from, and the Spotify link;',
            'usage counters: how many mixes you have created, which artists and genres you started from, and how often.',
          ],
          'Blendify reads the IDs of the playlists in your Spotify account so it can tell which of the playlists it created are still there. The saved library does not include the song list: when you open a saved playlist, Blendify asks Spotify for its current songs, and when you view your library it asks for the cover images of the playlists it created. It keeps both in its cache for a short time. It does not read your listening history or your saved tracks, and it does not read the contents of playlists it did not create. When you save a mix to Spotify, Blendify writes that private playlist — and its cover image, if you add one — to your Spotify account. Playback controls list your active Spotify devices and start playback on the one you pick; those devices are used live and not stored.',
          'In Spotify Mode, generating a Mix or a Discover playlist creates nothing on Spotify. The result is a preview that the Blendify server keeps in its cache, linked to your Blendify account, for about 30 minutes after you generate it: the generated playlist and the settings used. Later steps do not extend that time. When you choose Save to Spotify, the server keeps the result of that save — its status and the link to the Spotify playlist — for about 24 hours after its last update, and the cache does not hold the title or the songs for that long. These entries are not deleted the moment you leave or log out; they expire on their own.',
        ],
      },
      {
        title: 'Create with AI',
        body: [
          'When Create with AI is available, you can describe the playlist you want in your own words and then ask for changes. Blendify sends the text you write — your request and each change you ask for — to OpenAI, which turns it into a structured summary: for example the artists, songs, genres, mood, length and ordering you asked for. When you ask for a change, Blendify also sends OpenAI the structured summary of your current request, including which songs you asked to keep by their position in the list, so the change can be understood.',
          'OpenAI receives nothing that comes from Spotify, Last.fm or Soundiiz: no playlist contents, song or artist data from those services, links or images, and never your Spotify account details or tokens. Blendify picks the songs itself after your request is interpreted, as it does for other mixes. Blendify sends these requests with OpenAI’s option to keep responses for later retrieval turned off; OpenAI handles the requests it receives under its own terms and privacy policy.',
          [
            'On the Blendify server, a Create with AI session — your first request, its structured summary, the generated playlist, a proposed change waiting for your decision and, if you prepare one, the destination link — is kept in the cache, linked to your Blendify account if you are signed in, and expires about 30 minutes after you send your first request. Later steps do not extend that time.',
            'The text of each change you ask for is not kept once it has been interpreted; only its structured summary is, and that summary can quote the parts of your request Blendify could not apply.',
            'No Create with AI conversation is written to the database. A Create with AI playlist reaches your Blendify library only if you save it to Spotify, and then it is stored like any other mix, as described above. Saving it to Spotify also updates your usage counters, as for other mixes.',
          ],
          'Operational logs for Create with AI record metadata only: which step ran, its result or error code, how long it took, which model and instruction version were used, and how many model requests and tokens it needed. They do not contain the text you write, its structured summary or the contents of your playlists.',
        ],
      },
      {
        title: 'Cookies and browser storage',
        body: [
          [
            'blendify_session — an HttpOnly, Secure cookie set on the Blendify API domain. It holds a signed session token and expires 7 days after you sign in. Logging out clears it.',
            'oauth_state — a cookie that lasts 10 minutes and protects the Spotify sign-in against tampering.',
            'Your language choice and your “save to library” preference are stored by your browser on your device only.',
            'When you use Create with AI, the tab’s session storage keeps a reference to your session, your first request and the playlist title you edit. It is cleared when you close the tab, start over or log out; the text of the changes you ask for is not stored there.',
            'When you generate a playlist without connecting Spotify, the tab’s session storage keeps that playlist, the settings used to generate it and, if you prepare one, the Soundiiz transfer link, so a reload does not lose it. It holds no account or session information and is cleared when you close the tab, create another playlist or connect Spotify.',
            'In Spotify Mode, the tab’s session storage keeps a reference to your unsaved preview: its identifier and expiry time, the settings used, the playlist title you edit and your cover choice. It does not keep the songs, Spotify tokens or session cookies, and it is cleared when you close the tab, create another playlist, log out or the preview expires.',
          ],
          'Blendify sets no advertising cookies and runs no behavioral tracking system of its own. Site usage and page performance are measured through Cloudflare Web Analytics, which does not use cookies for that.',
        ],
      },
      {
        title: 'Services Blendify relies on',
        body: [
          [
            'Spotify — catalog search, sign-in, saving playlists and playback control. Cover art and profile images load directly from Spotify’s servers.',
            'Last.fm — receives artist, track and genre names to find similar and popular music. No account, session or device information is sent with them.',
            'OpenAI — interprets the text you write in Create with AI, when that feature is available. It receives only that text and, for a change, the structured summary described above.',
            'Soundiiz — used when you transfer a playlist without connecting Spotify. When that transfer is available and you choose to start it, Blendify sends Soundiiz the minimum metadata the transfer needs: the playlist title, its description when there is one, and for each track the title, the artists and the ISRC when one is known. You pick the destination service on Soundiiz; Blendify does not choose one for you and starts nothing on its own.',
            'Infrastructure — the site is served through Cloudflare, the API, database and cache run on Railway, and fonts load from Google Fonts. These providers necessarily see the requests your browser and the API make, including IP addresses, and handle them under their own policies. Cloudflare also measures traffic and page performance across this domain with Cloudflare Web Analytics, which records page views and web-performance metrics such as Core Web Vitals. It runs without cookies and is not used to follow individual visitors across unrelated websites.',
          ],
          'Blendify does not sell personal information and does not use it for advertising.',
        ],
      },
      {
        title: 'How long information is kept',
        body: [
          [
            'Your profile, Spotify tokens, saved playlists and usage counters stay until you remove them, disconnect Spotify or delete your account, or until Blendify deletes the account after Spotify access is withdrawn, as described below. Blendify does not otherwise expire them on a schedule.',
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
            'You can remove individual playlists from your Blendify library whenever you want, and reset your usage statistics from the Stats page.',
            'Disconnect Spotify, in the account menu, asks you to confirm and then deletes your Blendify user record together with your stored Spotify tokens, your saved playlists and your usage data, and ends your session. It also asks the cache to drop the previews and results linked to your account. You do not need to email anyone to do it.',
          ],
          'Disconnecting does not delete your Spotify account and does not remove or change playlists already saved to Spotify. Blendify deletes the Spotify tokens it stored, but Spotify has no way for Blendify to remove itself from your list of authorized apps: you can do that at spotify.com/account/apps. If you connect the same Spotify account again later, the previous library and stats are gone. If clearing the cache fails at that moment, the remaining preview and save-result entries expire on their own within the times described above.',
          'If you remove Blendify at spotify.com/account/apps, Blendify finds out the next time it tries to use your authorization, or in its periodic check. Spotify does not say why an authorization stopped working, so Blendify cannot tell a removal from an expiry. In either case it removes the stored Spotify tokens, keeps your account and asks you to reconnect. Your library and stats are not deleted for that reason: they stay until you use Disconnect Spotify, which deletes them right away. A temporary Spotify or network error never deletes anything.',
          'Encrypted backup copies of the database are kept outside the running service so it can be restored after a failure, for up to 5 days. They are not rewritten, so a copy made before you deleted your account can still contain data from that time until it expires. If a backup is ever restored, an account deleted since it was taken can reappear without its Spotify tokens, and you can delete it again.',
        ],
      },
      {
        title: 'Security',
        body: [
          'Blendify is served over HTTPS. Spotify tokens are encrypted at rest, stay on the server and are never exposed to the browser, and the session cookie is HttpOnly and Secure. Requests that change data are accepted only when they come from the Blendify site, and the database and cache are reachable only over a private network. No service can promise perfect security; these are the measures in place.',
        ],
      },
      {
        title: 'Changes and contact',
        body: [
          'When this page changes in a way that affects what Blendify does with your information, the date at the top changes with it. Blendify is built and operated by Camila Sabino. For privacy questions, write to {email}.',
        ],
      },
    ],
    resources: [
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
      'Blendify te ayuda a descubrir música y armar playlists, con datos del catálogo de Spotify y recomendaciones de Last.fm. Esta página explica qué pasa con la información mientras lo usas: qué queda en tu navegador, qué guarda el servidor de Blendify y qué se envía a los servicios de los que depende.',
    sections: [
      {
        title: 'Usar Blendify sin iniciar sesión',
        body: [
          'Puedes buscar en el catálogo y generar playlists sin conectar una cuenta de Spotify. Blendify no te crea una cuenta y las playlists que generas así no se conservan como datos de cuenta ni de base de datos: existen en la pestaña de tu navegador, como se describe más abajo en el almacenamiento del navegador, hasta que cierras la pestaña, creas otra o conectas Spotify. Sí existen contadores de solicitudes de corta duración, descritos más abajo.',
          'Para armarlas, el servidor de Blendify envía a Spotify y a Last.fm los nombres de artistas, canciones y géneros involucrados, como consultas normales de catálogo. Esas consultas no llevan ningún identificador tuyo.',
          'Para mantener el servicio disponible, Blendify cuenta las solicitudes por cliente. Tu dirección IP es la clave de esos contadores en su caché; cada contador expira por sí solo, a más tardar unos diez minutos después de la última solicitud que contó, y esa caché no guarda nada en disco. Los logs de la aplicación registran un hash corto e irreversible de la clave, no la dirección.',
        ],
      },
      {
        title: 'Cuando conectas Spotify',
        body: [
          'El inicio de sesión ocurre en la pantalla de autorización de Spotify, así que Blendify nunca ve tu contraseña. Spotify devuelve entonces tu perfil y los tokens de los permisos que aprobaste. Desde ese momento Blendify guarda:',
          [
            'tu ID de usuario de Spotify, nombre visible y URL de imagen de perfil (Blendify no pide ni guarda tu dirección de email);',
            'el token de acceso y el token de actualización de Spotify, y cuándo expira el token de acceso: quedan cifrados en el servidor, nunca se envían a tu navegador y solo se usan para llamar a Spotify en tu nombre; Blendify también registra cuándo y para qué aplicación de Spotify diste ese acceso, para saber si venció o fue retirado;',
            'las playlists que eliges guardar en tu biblioteca de Blendify: nombre, descripción, cantidad de canciones y duración total, la configuración con la que se armaron, incluidos los nombres de los artistas, géneros y canciones de los que partiste, y el enlace de Spotify;',
            'contadores de uso: cuántas mezclas creaste, qué artistas y géneros elegiste como punto de partida, y con qué frecuencia.',
          ],
          'Blendify lee los IDs de las playlists de tu cuenta de Spotify para saber cuáles de las que creó siguen ahí. La biblioteca guardada no incluye la lista de canciones: cuando abres una playlist guardada, Blendify le pide a Spotify sus canciones actuales, y cuando miras tu biblioteca le pide las portadas de las playlists que creó. Conserva ambas en su caché durante poco tiempo. No lee tu historial de escucha ni tus canciones guardadas, y no lee el contenido de playlists que no creó. Cuando guardas una mezcla en Spotify, Blendify escribe esa playlist privada —y su portada, si agregas una— en tu cuenta de Spotify. Los controles de reproducción listan tus dispositivos activos de Spotify y empiezan la reproducción en el que elijas; esos dispositivos se usan en el momento y no se guardan.',
          'En el modo Spotify, generar una Mix o una playlist de Descubrir no crea nada en Spotify. El resultado es una vista previa que el servidor de Blendify guarda en su caché, vinculada a tu cuenta de Blendify, durante unos 30 minutos después de generarla: la playlist generada y los ajustes usados. Los pasos siguientes no extienden ese tiempo. Cuando eliges Guardar en Spotify, el servidor conserva el resultado de ese guardado —su estado y el enlace a la playlist de Spotify— unas 24 horas después de su última actualización, y la caché no guarda el título ni las canciones durante todo ese tiempo. Estas entradas no se borran en el momento en que sales o cierras sesión; caducan por sí solas.',
        ],
      },
      {
        title: 'Crear con IA',
        body: [
          'Cuando Crear con IA está disponible, puedes describir con tus palabras la playlist que quieres y después pedir cambios. Blendify envía el texto que escribes —tu pedido y cada cambio que pides— a OpenAI, que lo convierte en un resumen estructurado: por ejemplo los artistas, canciones, géneros, estado de ánimo, duración y orden que pediste. Cuando pides un cambio, Blendify también le envía a OpenAI el resumen estructurado de tu pedido actual, incluidas las canciones que pediste conservar según su posición en la lista, para que el cambio se pueda entender.',
          'OpenAI no recibe nada que provenga de Spotify, Last.fm ni Soundiiz: ni contenido de playlists, ni datos de canciones o artistas de esos servicios, ni enlaces ni imágenes, y nunca los datos de tu cuenta de Spotify ni sus tokens. Blendify elige las canciones por su cuenta después de interpretar tu pedido, igual que en las demás mezclas. Blendify envía estas solicitudes con la opción de OpenAI de conservar las respuestas para consultarlas después desactivada; OpenAI trata las solicitudes que recibe según sus propios términos y su política de privacidad.',
          [
            'En el servidor de Blendify, una sesión de Crear con IA —tu primer pedido, su resumen estructurado, la playlist generada, un cambio propuesto que espera tu decisión y, si preparas uno, el enlace de destino— se guarda en la caché, vinculada a tu cuenta de Blendify si iniciaste sesión, y expira unos 30 minutos después de que envías tu primer pedido. Los pasos siguientes no extienden ese tiempo.',
            'El texto de cada cambio que pides no se conserva una vez interpretado; solo se conserva su resumen estructurado, que puede citar las partes de tu pedido que Blendify no pudo aplicar.',
            'Ninguna conversación de Crear con IA se escribe en la base de datos. Una playlist de Crear con IA llega a tu biblioteca de Blendify solo si la guardas en Spotify, y entonces se guarda como cualquier otra mezcla, según se describe más arriba. Guardarla en Spotify también actualiza tus contadores de uso, igual que con las demás mezclas.',
          ],
          'Los logs operativos de Crear con IA registran solo metadatos: qué paso se ejecutó, su resultado o código de error, cuánto tardó, qué modelo y versión de instrucciones se usaron, y cuántas solicitudes al modelo y tokens necesitó. No contienen el texto que escribes, su resumen estructurado ni el contenido de tus playlists.',
        ],
      },
      {
        title: 'Cookies y almacenamiento del navegador',
        body: [
          [
            'blendify_session: cookie HttpOnly y Secure en el dominio de la API de Blendify. Contiene un token de sesión firmado y expira 7 días después de iniciar sesión. Cerrar sesión la elimina.',
            'oauth_state: cookie que dura 10 minutos y protege el inicio de sesión con Spotify contra manipulaciones.',
            'Tu idioma y tu preferencia de “guardar en la biblioteca” los almacena tu navegador, solo en tu dispositivo.',
            'Cuando usas Crear con IA, el almacenamiento de sesión de la pestaña guarda una referencia a tu sesión, tu primer pedido y el título de playlist que editas. Se borra al cerrar la pestaña, empezar de nuevo o cerrar sesión; el texto de los cambios que pides no se guarda ahí.',
            'Cuando generas una playlist sin conectar Spotify, el almacenamiento de sesión de la pestaña guarda esa playlist, la configuración usada para generarla y, si preparas una, el enlace de transferencia de Soundiiz, para que una recarga no la pierda. No contiene información de cuenta ni de sesión y se borra al cerrar la pestaña, crear otra playlist o conectar Spotify.',
            'En el modo Spotify, el almacenamiento de sesión de la pestaña guarda una referencia a tu vista previa sin guardar: su identificador y su hora de caducidad, los ajustes usados, el título que editas y tu elección de portada. No guarda las canciones, los tokens de Spotify ni las cookies de sesión, y se borra al cerrar la pestaña, crear otra playlist, cerrar sesión o cuando la vista previa caduca.',
          ],
          'Blendify no usa cookies de publicidad ni un sistema propio de rastreo de comportamiento. El uso del sitio y el rendimiento de las páginas se miden con Cloudflare Web Analytics, que para eso no usa cookies.',
        ],
      },
      {
        title: 'Servicios de los que depende Blendify',
        body: [
          [
            'Spotify: búsqueda en el catálogo, inicio de sesión, guardar playlists y control de reproducción. Las portadas y las imágenes de perfil se cargan desde servidores de Spotify.',
            'Last.fm: recibe nombres de artistas, canciones y géneros para encontrar música similar y popular. No se envía información de cuenta, sesión ni dispositivos.',
            'OpenAI: interpreta el texto que escribes en Crear con IA, cuando esa función está disponible. Recibe solo ese texto y, para un cambio, el resumen estructurado descrito más arriba.',
            'Soundiiz: se usa al transferir una playlist sin conectar Spotify. Cuando esa transferencia está disponible y eliges iniciarla, Blendify le envía a Soundiiz los metadatos mínimos que necesita: el título de la playlist, su descripción cuando existe y, de cada canción, el título, los artistas y el ISRC cuando se conoce. El servicio de destino lo eliges en Soundiiz; Blendify no lo elige por ti ni inicia nada por su cuenta.',
            'Infraestructura: el sitio se sirve a través de Cloudflare, la API, la base de datos y la caché funcionan en Railway, y las fuentes se cargan desde Google Fonts. Estos proveedores ven necesariamente las solicitudes que hacen tu navegador y la API, incluidas las direcciones IP, y las tratan según sus propias políticas. Cloudflare además mide el tráfico y el rendimiento de las páginas de este dominio con Cloudflare Web Analytics, que registra vistas de página y métricas de rendimiento web como los Core Web Vitals. Funciona sin cookies y no se usa para seguir a visitantes concretos por sitios ajenos.',
          ],
          'Blendify no vende información personal ni la usa para publicidad.',
        ],
      },
      {
        title: 'Cuánto tiempo se conserva la información',
        body: [
          [
            'Tu perfil, los tokens de Spotify, las playlists guardadas y los contadores de uso se conservan hasta que los elimines, desconectes Spotify o elimines tu cuenta, o hasta que Blendify elimine la cuenta tras el retiro del acceso a Spotify, como se explica abajo. Fuera de eso, Blendify no los caduca por calendario.',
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
            'Puedes eliminar playlists de tu biblioteca de Blendify cuando quieras y reiniciar tus estadísticas de uso desde la página de estadísticas.',
            'Desconectar Spotify, en el menú de cuenta, te pide confirmación y luego borra tu registro de usuario de Blendify junto con los tokens de Spotify guardados, tus playlists guardadas y tus datos de uso, y cierra tu sesión. También pide a la caché que descarte las vistas previas y resultados vinculados a tu cuenta. No necesitas escribirle a nadie para hacerlo.',
          ],
          'Desconectar no elimina tu cuenta de Spotify ni borra ni modifica las playlists ya guardadas en Spotify. Blendify borra los tokens de Spotify que tenía guardados, pero Spotify no permite que Blendify se quite solo de tu lista de apps autorizadas: eso lo haces tú en spotify.com/account/apps. Si vuelves a conectar la misma cuenta de Spotify, la biblioteca y las estadísticas anteriores ya no están. Si la limpieza de la caché falla en ese momento, las vistas previas y resultados de guardado que queden caducan por sí solos en los plazos descritos arriba.',
          'Si quitas Blendify en spotify.com/account/apps, Blendify se entera la próxima vez que intenta usar tu autorización o en su revisión periódica. Spotify no informa por qué dejó de funcionar una autorización, así que Blendify no puede distinguir una baja de un vencimiento. En ambos casos borra los tokens de Spotify guardados, conserva tu cuenta y te pide reconectar. Tu biblioteca y tus estadísticas no se eliminan por ese motivo: se conservan hasta que uses Desconectar Spotify, que las elimina de inmediato. Un error temporal de Spotify o de red nunca borra nada.',
          'Las copias de respaldo cifradas de la base de datos se conservan fuera del servicio en funcionamiento, hasta 5 días, para poder restaurarlo tras una falla. No se reescriben, así que una copia hecha antes de que elimines tu cuenta puede contener datos de ese momento hasta que caduque. Si alguna vez se restaura un respaldo, una cuenta eliminada desde que se tomó puede reaparecer sin sus tokens de Spotify, y puedes eliminarla de nuevo.',
        ],
      },
      {
        title: 'Seguridad',
        body: [
          'Blendify se sirve por HTTPS. Los tokens de Spotify se guardan cifrados, quedan en el servidor y nunca se exponen al navegador, y la cookie de sesión es HttpOnly y Secure. Las solicitudes que modifican datos solo se aceptan si vienen del sitio de Blendify, y la base de datos y la caché solo son accesibles por una red privada. Ningún servicio puede prometer seguridad perfecta; estas son las medidas que hay.',
        ],
      },
      {
        title: 'Cambios y contacto',
        body: [
          'Cuando esta página cambie de una manera que afecte lo que Blendify hace con tu información, la fecha de arriba cambia con ella. Blendify lo construye y lo opera Camila Sabino. Para consultas de privacidad, escribe a {email}.',
        ],
      },
    ],
    resources: [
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
      'O Blendify ajuda você a descobrir música e montar playlists, com dados do catálogo do Spotify e recomendações do Last.fm. Esta página explica o que acontece com as informações enquanto você o usa: o que fica no seu navegador, o que o servidor do Blendify armazena e o que é enviado aos serviços dos quais ele depende.',
    sections: [
      {
        title: 'Usar o Blendify sem entrar',
        body: [
          'Você pode pesquisar o catálogo e gerar playlists sem conectar uma conta do Spotify. O Blendify não cria uma conta para você, e as playlists que você gera assim não são guardadas como dados de conta nem de banco de dados: elas existem na aba do seu navegador, como descrito abaixo em armazenamento do navegador, até você fechar a aba, criar outra ou conectar o Spotify. Contadores de requisições de curta duração existem, sim, e estão descritos abaixo.',
          'Para montá-las, o servidor do Blendify envia ao Spotify e ao Last.fm os nomes de artistas, músicas e gêneros envolvidos, como consultas comuns de catálogo. Essas consultas não levam nenhum identificador seu.',
          'Para manter o serviço disponível, o Blendify conta as requisições por cliente. Seu endereço IP é a chave desses contadores no cache; cada contador expira sozinho, no máximo cerca de dez minutos depois da última requisição que contou, e esse cache não guarda nada em disco. Os logs da aplicação registram um hash curto e irreversível da chave, não o endereço.',
        ],
      },
      {
        title: 'Quando você conecta o Spotify',
        body: [
          'O login acontece na tela de autorização do próprio Spotify, então o Blendify nunca vê sua senha. O Spotify devolve então seu perfil e os tokens das permissões que você aprovou. A partir daí o Blendify armazena:',
          [
            'seu ID de usuário do Spotify, nome de exibição e URL da imagem de perfil (o Blendify não pede nem guarda seu endereço de e-mail);',
            'o token de acesso e o token de atualização do Spotify, e quando o token de acesso expira: ficam criptografados no servidor, nunca são enviados ao seu navegador e servem apenas para chamar o Spotify em seu nome; o Blendify também registra quando e para qual aplicativo do Spotify você deu esse acesso, para saber se ele expirou ou foi retirado;',
            'as playlists que você escolhe salvar na sua biblioteca do Blendify: nome, descrição, quantidade de músicas e duração total, a configuração usada para montá-las, incluindo os nomes dos artistas, gêneros e músicas de que você partiu, e o link do Spotify;',
            'contadores de uso: quantas misturas você criou, quais artistas e gêneros escolheu como ponto de partida e com que frequência;',
          ],
          'O Blendify lê os IDs das playlists da sua conta do Spotify para saber quais das que ele criou ainda estão lá. A biblioteca salva não inclui a lista de músicas: quando você abre uma playlist salva, o Blendify pede ao Spotify as músicas atuais, e quando você vê sua biblioteca pede as capas das playlists que ele criou. Ele guarda ambas no cache por pouco tempo. Ele não lê seu histórico de audição nem suas músicas salvas, e não lê o conteúdo de playlists que não criou. Quando você salva uma mistura no Spotify, o Blendify grava essa playlist privada — e a capa, se você adicionar uma — na sua conta do Spotify. Os controles de reprodução listam seus dispositivos ativos do Spotify e iniciam a reprodução no que você escolher; esses dispositivos são usados na hora e não são armazenados.',
          'No modo Spotify, gerar uma mistura ou uma playlist do Descobrir não cria nada no Spotify. O resultado é uma prévia que o servidor do Blendify guarda no cache, vinculada à sua conta do Blendify, por cerca de 30 minutos depois de gerá-la: a playlist gerada e as configurações usadas. As etapas seguintes não estendem esse tempo. Quando você escolhe Salvar no Spotify, o servidor guarda o resultado desse salvamento — o status e o link da playlist no Spotify — por cerca de 24 horas depois da última atualização, e o cache não guarda o título nem as músicas por todo esse tempo. Essas entradas não são apagadas no momento em que você sai ou encerra a sessão; elas expiram sozinhas.',
        ],
      },
      {
        title: 'Criar com IA',
        body: [
          'Quando o Criar com IA está disponível, você pode descrever com suas palavras a playlist que quer e depois pedir mudanças. O Blendify envia o texto que você escreve — seu pedido e cada mudança que você pede — à OpenAI, que o transforma em um resumo estruturado: por exemplo os artistas, músicas, gêneros, clima, duração e ordem que você pediu. Quando você pede uma mudança, o Blendify também envia à OpenAI o resumo estruturado do seu pedido atual, incluindo as músicas que você pediu para manter pela posição na lista, para que a mudança possa ser entendida.',
          'A OpenAI não recebe nada que venha do Spotify, do Last.fm ou do Soundiiz: nenhum conteúdo de playlists, dados de músicas ou artistas desses serviços, links ou imagens, e nunca os dados da sua conta do Spotify nem os tokens. O Blendify escolhe as músicas por conta própria depois de interpretar seu pedido, como nas outras mixagens. O Blendify envia essas requisições com a opção da OpenAI de guardar as respostas para consulta posterior desativada; a OpenAI trata as requisições que recebe conforme os próprios termos e a própria política de privacidade.',
          [
            'No servidor do Blendify, uma sessão do Criar com IA — seu primeiro pedido, o resumo estruturado, a playlist gerada, uma mudança proposta aguardando sua decisão e, se você preparar um, o link de destino — fica no cache, vinculada à sua conta do Blendify se você entrou, e expira cerca de 30 minutos depois que você envia seu primeiro pedido. As etapas seguintes não estendem esse tempo.',
            'O texto de cada mudança que você pede não é guardado depois de interpretado; só o resumo estruturado dela é guardado, e esse resumo pode citar as partes do seu pedido que o Blendify não conseguiu aplicar.',
            'Nenhuma conversa do Criar com IA é gravada no banco de dados. Uma playlist do Criar com IA só chega à sua biblioteca do Blendify se você a salvar no Spotify, e nesse caso ela é guardada como qualquer outra mistura, conforme descrito acima. Salvá-la no Spotify também atualiza seus contadores de uso, como nas outras misturas.',
          ],
          'Os logs operacionais do Criar com IA registram apenas metadados: qual etapa foi executada, o resultado ou código de erro, quanto tempo levou, qual modelo e versão de instruções foram usados e quantas requisições ao modelo e tokens foram necessários. Eles não contêm o texto que você escreve, o resumo estruturado nem o conteúdo das suas playlists.',
        ],
      },
      {
        title: 'Cookies e armazenamento do navegador',
        body: [
          [
            'blendify_session: cookie HttpOnly e Secure no domínio da API do Blendify. Contém um token de sessão assinado e expira 7 dias depois do login. Sair da conta o remove.',
            'oauth_state: cookie que dura 10 minutos e protege o login com o Spotify contra manipulação.',
            'Seu idioma e sua preferência de “salvar na biblioteca” são guardados pelo seu navegador, somente no seu dispositivo.',
            'Quando você usa o Criar com IA, o armazenamento de sessão da aba guarda uma referência à sua sessão, seu primeiro pedido e o título de playlist que você edita. Ele é apagado quando você fecha a aba, recomeça ou sai da conta; o texto das mudanças que você pede não é guardado ali.',
            'Quando você gera uma playlist sem conectar o Spotify, o armazenamento de sessão da aba guarda essa playlist, as configurações usadas para gerá-la e, se você preparar uma, o link de transferência do Soundiiz, para que recarregar a página não a perca. Ele não contém informações de conta nem de sessão e é apagado quando você fecha a aba, cria outra playlist ou conecta o Spotify.',
            'No modo Spotify, o armazenamento de sessão da aba guarda uma referência à sua prévia não salva: o identificador e o horário de expiração, as configurações usadas, o título que você edita e sua escolha de capa. Ele não guarda as músicas, os tokens do Spotify nem os cookies de sessão, e é limpo quando você fecha a aba, cria outra playlist, encerra a sessão ou a prévia expira.',
          ],
          'O Blendify não usa cookies de publicidade nem um sistema próprio de rastreamento de comportamento. O uso do site e o desempenho das páginas são medidos com o Cloudflare Web Analytics, que para isso não usa cookies.',
        ],
      },
      {
        title: 'Serviços dos quais o Blendify depende',
        body: [
          [
            'Spotify: busca no catálogo, login, salvar playlists e controle de reprodução. As capas e as imagens de perfil são carregadas dos servidores do Spotify.',
            'Last.fm: recebe nomes de artistas, músicas e gêneros para encontrar música semelhante e popular. Nenhuma informação de conta, sessão ou dispositivo é enviada.',
            'OpenAI: interpreta o texto que você escreve no Criar com IA, quando esse recurso está disponível. Recebe apenas esse texto e, para uma mudança, o resumo estruturado descrito acima.',
            'Soundiiz: usado ao transferir uma playlist sem conectar o Spotify. Quando essa transferência está disponível e você escolhe iniciá-la, o Blendify envia ao Soundiiz os metadados mínimos de que ela precisa: o título da playlist, a descrição quando existe e, de cada música, o título, os artistas e o ISRC quando conhecido. Você escolhe o serviço de destino no Soundiiz; o Blendify não escolhe por você nem inicia nada sozinho.',
            'Infraestrutura: o site é servido pela Cloudflare, a API, o banco de dados e o cache rodam na Railway, e as fontes são carregadas do Google Fonts. Esses provedores necessariamente veem as requisições que seu navegador e a API fazem, incluindo endereços IP, e as tratam conforme as próprias políticas. A Cloudflare também mede o tráfego e o desempenho das páginas deste domínio com o Cloudflare Web Analytics, que registra visualizações de página e métricas de desempenho web como os Core Web Vitals. Funciona sem cookies e não é usado para seguir visitantes específicos por sites não relacionados.',
          ],
          'O Blendify não vende informações pessoais e não as usa para publicidade.',
        ],
      },
      {
        title: 'Por quanto tempo as informações ficam guardadas',
        body: [
          [
            'Seu perfil, os tokens do Spotify, as playlists salvas e os contadores de uso ficam até você removê-los, desconectar o Spotify ou excluir sua conta, ou até o Blendify excluir a conta depois que o acesso ao Spotify for retirado, como explicado abaixo. Fora isso, o Blendify não os expira por calendário.',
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
            'Você pode remover playlists da sua biblioteca do Blendify quando quiser e zerar suas estatísticas de uso na página de estatísticas.',
            'Desconectar o Spotify, no menu de conta, pede confirmação e então apaga seu registro de usuário do Blendify junto com os tokens do Spotify guardados, suas playlists salvas e seus dados de uso, e encerra sua sessão. Também pede ao cache que descarte as prévias e resultados ligados à sua conta. Você não precisa escrever para ninguém para fazer isso.',
          ],
          'Desconectar não exclui sua conta do Spotify nem remove ou altera as playlists já salvas no Spotify. O Blendify apaga os tokens do Spotify que tinha guardado, mas o Spotify não permite que o Blendify se remova sozinho da sua lista de apps autorizados: isso você faz em spotify.com/account/apps. Se você conectar a mesma conta do Spotify de novo, a biblioteca e as estatísticas anteriores não estão mais lá. Se a limpeza do cache falhar nesse momento, as prévias e resultados de salvamento que restarem expiram sozinhos nos prazos descritos acima.',
          'Se você remover o Blendify em spotify.com/account/apps, o Blendify descobre na próxima vez que tentar usar sua autorização ou na sua verificação periódica. O Spotify não informa por que uma autorização deixou de funcionar, então o Blendify não consegue distinguir uma remoção de uma expiração. Nos dois casos, apaga os tokens do Spotify guardados, mantém sua conta e pede que você reconecte. Sua biblioteca e suas estatísticas não são excluídas por esse motivo: ficam guardadas até você usar Desconectar o Spotify, que as exclui na hora. Um erro temporário do Spotify ou de rede nunca apaga nada.',
          'As cópias de segurança criptografadas do banco de dados são mantidas fora do serviço em funcionamento, por até 5 dias, para que ele possa ser restaurado após uma falha. Elas não são reescritas, então uma cópia feita antes de você excluir sua conta pode conter dados daquele momento até expirar. Se um backup for restaurado algum dia, uma conta excluída desde que ele foi feito pode reaparecer sem os tokens do Spotify, e você pode excluí-la de novo.',
        ],
      },
      {
        title: 'Segurança',
        body: [
          'O Blendify é servido por HTTPS. Os tokens do Spotify ficam criptografados, no servidor, e nunca são expostos ao navegador, e o cookie de sessão é HttpOnly e Secure. As requisições que alteram dados só são aceitas quando vêm do site do Blendify, e o banco de dados e o cache só são acessíveis por uma rede privada. Nenhum serviço pode prometer segurança perfeita; estas são as medidas existentes.',
        ],
      },
      {
        title: 'Alterações e contato',
        body: [
          'Quando esta página mudar de forma que afete o que o Blendify faz com suas informações, a data no topo muda junto. O Blendify é construído e operado por Camila Sabino. Para dúvidas de privacidade, escreva para {email}.',
        ],
      },
    ],
    resources: [
      { label: 'Gerenciar apps conectados ao Spotify', href: SPOTIFY_APPS_URL },
      { label: 'Política de privacidade do Spotify', href: SPOTIFY_PRIVACY_URL },
      { label: 'Política de privacidade do Last.fm', href: LASTFM_PRIVACY_URL },
      { label: 'Política de privacidade da OpenAI', href: OPENAI_PRIVACY_URL },
    ],
    contactLink: 'Enviar e-mail para {email}',
  },
}
