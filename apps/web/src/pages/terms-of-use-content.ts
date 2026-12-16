import type { Locale } from '@/i18n/messages'
import type { LegalDocument } from '@/components/legal/legal-document'
import { SPOTIFY_APPS_URL } from './privacy-policy-content'

export const TERMS_OF_USE_EFFECTIVE = '2026-12-14'

export const SPOTIFY_TERMS_URL = 'https://www.spotify.com/legal/end-user-agreement/'

export const TERMS_OF_USE: Record<Locale, LegalDocument> = {
  en: {
    title: 'Terms of Use',
    updated: 'Version {version} · Effective {date}',
    intro:
      'These Terms of Use are the agreement between you and Melofuse for using the Melofuse application. Please read them together with the Privacy Policy. You accept them by ticking the box that asks for your acceptance, and by using Melofuse afterwards.',
    sections: [
      {
        title: 'Who provides Melofuse',
        body: [
          'Melofuse is an independent, free and non-commercial application, built and operated by Camila Sabino. It is not operated by a registered company. In these terms, “Melofuse”, “we” and “us” mean Camila Sabino in that capacity.',
          'Melofuse is not affiliated with, sponsored by or endorsed by Spotify. Spotify and other names mentioned here belong to their owners.',
        ],
      },
      {
        title: 'Accepting this agreement',
        body: [
          'You need to accept these terms before you create a Melofuse account or use the features they cover. If you do not accept them, you can still read this page, the Privacy Policy and the landing page, and nothing is created for you.',
          'Melofuse records which version of these terms you accepted and when. If a later version changes them in a material way, you will be asked to accept the new version before you keep using Melofuse. You must have the legal capacity to enter into this agreement where you live and meet the requirements Spotify sets for its own accounts.',
        ],
      },
      {
        title: 'What Melofuse does',
        body: [
          'Melofuse helps you build playlists from music you already know. It combines catalog data from Spotify with discovery data from Last.fm, lets you preview a result, and, when you choose, saves it as a private playlist in your Spotify account. Depending on what is available to your account, it also offers Create with AI, a Library of the creations you saved in Melofuse, usage statistics and playback controls. That Library is Melofuse’s record of those creations, not a copy of your Spotify library. Reusing a saved recipe starts a new generation when you ask for one, and it does not promise the same songs. Whether a published playlist is still in your Spotify library depends on Spotify. Listening to a published playlist happens in Spotify. The playback controls shown while you preview a generation remain available on the same conditions as before.',
          'Features can differ between accounts and over time. Some can be limited to certain accounts, or be unavailable, for technical, operational or provider-related reasons. Melofuse is currently free; these terms do not include any subscription, payment or refund provisions.',
        ],
      },
      {
        title: 'Your Spotify account',
        body: [
          'To save playlists and use account features, you connect your own Spotify account through Spotify’s authorization screen. Melofuse never sees your Spotify password. Your use of Spotify remains governed by Spotify’s own terms and policies, and you are responsible for complying with them.',
          'Playlists you save to Spotify are stored by Spotify in your account. Disconnecting Melofuse does not delete them. Removing a creation from Melofuse deletes that Melofuse record and does not change Spotify. Removing a publication from Spotify takes it out of your Spotify library and leaves the Melofuse creation in place. You can withdraw Melofuse’s access at any time at spotify.com/account/apps.',
        ],
      },
      {
        title: 'Acceptable use',
        body: [
          'Use Melofuse lawfully and in good faith, for your own personal, non-commercial listening. You agree not to:',
          [
            'try to bypass, disable or overload Melofuse’s access restrictions, request limits, quotas or security measures, or the limits of a service Melofuse relies on;',
            'use bots, scripts or other automated means to extract data from Melofuse or to use it in bulk;',
            'try to access another person’s account, data or session, or interfere with the service or with other people’s use of it;',
            'use Melofuse, or content obtained through it, to infringe the rights of others, or in a way that Spotify’s or another provider’s terms do not allow;',
            'submit unlawful content, or content you have no right to submit, to Create with AI.',
          ],
        ],
      },
      {
        title: 'Spotify’s platform and content',
        body: [
          'Because Melofuse works with Spotify, the following provisions apply. Spotify is a third-party beneficiary of them, as explained below.',
          [
            'No warranties on Spotify’s behalf. Neither Melofuse nor anyone else makes any warranty, promise or representation on Spotify’s behalf. To the maximum extent permitted by law, all implied warranties and conditions concerning Spotify’s platform, service and content, including merchantability, fitness for a particular purpose and non-infringement, are excluded as against Spotify.',
            'No alteration or derivative works. You may not modify or alter Spotify’s platform, service or content, or create derivative works from them, and you may not use Melofuse to do so.',
            'No reverse engineering. You may not reverse engineer, decompile or disassemble Spotify’s platform or service, or try to discover their source code, except to the extent that applicable law allows this despite this restriction.',
            'Responsibility for Melofuse. Melofuse, not Spotify, is responsible for Melofuse, its features and content, and for any claim you have about them. To the extent permitted by law, Spotify is not liable to you for Melofuse or for anything arising from your use of it, and you may not hold Spotify responsible for it.',
            'Spotify’s right to enforce. Spotify is an intended third-party beneficiary of this agreement and may enforce it directly against you.',
          ],
          'These provisions concern Spotify’s platform, service and content only. They do not limit what the law or the license published with Melofuse’s own source code allows you to do with that code, and they do not apply to your own text or to your own choices.',
        ],
      },
      {
        title: 'Third-party services',
        body: [
          'Melofuse depends on services run by others: Spotify, Last.fm, an AI model provider for Create with AI, a playlist transfer service when that option is available, and the hosting providers described in the Privacy Policy. Each of them has its own terms and policies, which apply to what they do. Melofuse does not control them and is not responsible for their availability, content or behavior, or for changes they make or restrictions they apply, including to the access Melofuse has to them.',
        ],
      },
      {
        title: 'Intellectual property',
        body: [
          'Spotify content, including track and artist names, metadata, cover art and images, belongs to Spotify, its licensors or the music rights holders. Melofuse claims no ownership of it and shows it only as Spotify and the other providers allow. Playlists you save in Spotify remain subject to Spotify’s terms.',
          'The Melofuse name, design and software belong to their author. The terms that apply to Melofuse’s source code are the ones published with it in its repository, and these terms do not grant you any additional right to it.',
          'You keep whatever rights you have in the text you write. By submitting it you allow Melofuse to process it, and to pass it to the AI model provider, only to provide the feature you asked for, as the Privacy Policy describes.',
        ],
      },
      {
        title: 'Availability and limits',
        body: [
          'Melofuse is provided as it is and as available, without a promise of uninterrupted or error-free operation. Spotify and other providers impose limits, and results, playlists and features can be delayed, incomplete, restricted or unavailable because of them. Melofuse may change, suspend or end any feature, or the whole service, and may limit access by account, region or volume of use.',
        ],
      },
      {
        title: 'Disconnecting and ending your use',
        body: [
          'You can stop using Melofuse at any time. “Disconnect Spotify”, in the account menu, deletes your Melofuse account after you confirm, as the Privacy Policy explains; you can also remove Melofuse’s access at spotify.com/account/apps. Your Spotify account and the playlists already saved to it are not deleted.',
          'Melofuse may suspend or end your access if you break these terms, if your use puts the service, other people or a provider relationship at risk, if the law or a provider requires it, or if the service or a feature is discontinued. Provisions that by their nature should continue after your use ends, including the Spotify-specific provisions, continue to apply.',
        ],
      },
      {
        title: 'Warranties and liability',
        body: [
          'To the maximum extent permitted by law, Melofuse gives no warranty of any kind, express or implied, including merchantability, fitness for a particular purpose, accuracy and non-infringement, and is not liable for indirect, incidental or consequential losses, lost data or lost profits, or for losses caused by third-party services or by your use of Melofuse against these terms.',
          'Nothing in these terms excludes or limits a right or liability that cannot be excluded or limited by law, and nothing in them removes the mandatory rights you have as a consumer or user where you live.',
        ],
      },
      {
        title: 'Changes to this agreement',
        body: [
          'The version and effective date appear at the top of this page. When these terms change in a material way, the version changes and you will be asked to accept the new one before you keep using Melofuse. Corrections that do not affect your rights or obligations can be published without a new version.',
        ],
      },
      {
        title: 'Contact',
        body: [
          'For questions about these terms, write to {email}. Melofuse is built and operated by Camila Sabino.',
        ],
      },
    ],
    resources: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Spotify Terms of Use', href: SPOTIFY_TERMS_URL },
      { label: 'Manage apps connected to Spotify', href: SPOTIFY_APPS_URL },
    ],
    contactLink: 'Email {email}',
  },
  es: {
    title: 'Términos de uso',
    updated: 'Versión {version} · En vigor desde el {date}',
    intro:
      'Estos Términos de uso son el acuerdo entre tú y Melofuse para usar la aplicación Melofuse. Léelos junto con la Política de privacidad. Los aceptas al marcar la casilla que pide tu aceptación y al usar Melofuse después.',
    sections: [
      {
        title: 'Quién ofrece Melofuse',
        body: [
          'Melofuse es una aplicación independiente, gratuita y sin fines comerciales, creada y operada por Camila Sabino. No la opera una empresa registrada. En estos términos, “Melofuse”, “nosotros” y “nos” se refieren a Camila Sabino en esa condición.',
          'Melofuse no está afiliado, patrocinado ni respaldado por Spotify. Spotify y los demás nombres mencionados aquí pertenecen a sus titulares.',
        ],
      },
      {
        title: 'Aceptación de este acuerdo',
        body: [
          'Debes aceptar estos términos antes de crear una cuenta de Melofuse o usar las funciones que cubren. Si no los aceptas, igual puedes leer esta página, la Política de privacidad y la página de inicio, y no se crea nada a tu nombre.',
          'Melofuse registra qué versión de estos términos aceptaste y cuándo. Si una versión posterior los cambia de forma sustancial, se te pedirá aceptar la nueva versión antes de seguir usando Melofuse. Debes tener capacidad legal para celebrar este acuerdo donde vives y cumplir los requisitos que Spotify fija para sus propias cuentas.',
        ],
      },
      {
        title: 'Qué hace Melofuse',
        body: [
          'Melofuse te ayuda a armar playlists a partir de música que ya conoces. Combina datos de catálogo de Spotify con datos de descubrimiento de Last.fm, te deja previsualizar un resultado y, cuando tú lo eliges, lo guarda como playlist privada en tu cuenta de Spotify. Según lo que esté disponible para tu cuenta, también ofrece Crear con IA, una Biblioteca con las creaciones que guardaste en Melofuse, estadísticas de uso y controles de reproducción. Esa Biblioteca es el registro de Melofuse de esas creaciones, no una copia de tu biblioteca de Spotify. Reutilizar una receta guardada inicia una generación nueva cuando tú lo pides, y no promete las mismas canciones. Que una playlist publicada siga en tu biblioteca de Spotify depende de Spotify. Escuchar una playlist publicada ocurre en Spotify. Los controles de reproducción que aparecen mientras previsualizas una generación siguen disponibles en las mismas condiciones de antes.',
          'Las funciones pueden diferir entre cuentas y cambiar con el tiempo. Algunas pueden estar limitadas a ciertas cuentas o no estar disponibles por motivos técnicos, operativos o de los proveedores. Melofuse es gratuito por ahora; estos términos no incluyen suscripciones, pagos ni reembolsos.',
        ],
      },
      {
        title: 'Tu cuenta de Spotify',
        body: [
          'Para guardar playlists y usar las funciones de cuenta, conectas tu propia cuenta de Spotify desde la pantalla de autorización de Spotify. Melofuse nunca ve tu contraseña de Spotify. Tu uso de Spotify sigue regido por los términos y políticas de Spotify, y eres responsable de cumplirlos.',
          'Las playlists que guardas en Spotify las almacena Spotify en tu cuenta. Desconectar Melofuse no las elimina. Quitar una creación de Melofuse borra ese registro de Melofuse y no cambia Spotify. Quitar una publicación de Spotify la saca de tu biblioteca de Spotify y deja la creación de Melofuse en su lugar. Puedes retirar el acceso de Melofuse en cualquier momento en spotify.com/account/apps.',
        ],
      },
      {
        title: 'Uso aceptable',
        body: [
          'Usa Melofuse de forma lícita y de buena fe, para tu escucha personal y sin fines comerciales. Te comprometes a no:',
          [
            'intentar eludir, desactivar o sobrecargar las restricciones de acceso, los límites de solicitudes, las cuotas o las medidas de seguridad de Melofuse, ni los límites de un servicio del que Melofuse depende;',
            'usar bots, scripts u otros medios automatizados para extraer datos de Melofuse o usarlo de forma masiva;',
            'intentar acceder a la cuenta, los datos o la sesión de otra persona, ni interferir con el servicio o con el uso que otras personas hacen de él;',
            'usar Melofuse, o el contenido obtenido a través de él, para infringir derechos de terceros o de una manera que los términos de Spotify o de otro proveedor no permiten;',
            'enviar a Crear con IA contenido ilícito o sobre el que no tengas derecho.',
          ],
        ],
      },
      {
        title: 'La plataforma y el contenido de Spotify',
        body: [
          'Como Melofuse funciona con Spotify, se aplican las siguientes disposiciones. Spotify es beneficiario tercero de ellas, como se explica abajo.',
          [
            'Sin garantías en nombre de Spotify. Ni Melofuse ni nadie otorga garantía, promesa o declaración alguna en nombre de Spotify. En la máxima medida que permita la ley, se excluyen frente a Spotify todas las garantías y condiciones implícitas sobre la plataforma, el servicio y el contenido de Spotify, incluidas las de comerciabilidad, idoneidad para un fin particular y no infracción.',
            'Sin alteraciones ni obras derivadas. No puedes modificar ni alterar la plataforma, el servicio o el contenido de Spotify, ni crear obras derivadas a partir de ellos, ni usar Melofuse para hacerlo.',
            'Sin ingeniería inversa. No puedes aplicar ingeniería inversa, descompilar ni desensamblar la plataforma o el servicio de Spotify, ni intentar descubrir su código fuente, salvo en la medida en que la ley aplicable lo permita pese a esta restricción.',
            'Responsabilidad por Melofuse. Melofuse, y no Spotify, es responsable de Melofuse, de sus funciones y su contenido, y de cualquier reclamo que tengas sobre ellos. En la medida que permita la ley, Spotify no responde ante ti por Melofuse ni por nada que surja de su uso, y no puedes responsabilizar a Spotify por ello.',
            'Derecho de Spotify a exigir su cumplimiento. Spotify es beneficiario tercero previsto de este acuerdo y puede exigirte su cumplimiento directamente.',
          ],
          'Estas disposiciones se refieren solo a la plataforma, el servicio y el contenido de Spotify. No limitan lo que la ley o la licencia publicada junto con el código fuente de Melofuse te permiten hacer con ese código, y no se aplican a tus propios textos ni a tus propias decisiones.',
        ],
      },
      {
        title: 'Servicios de terceros',
        body: [
          'Melofuse depende de servicios que operan otros: Spotify, Last.fm, un proveedor de modelos de IA para Crear con IA, un servicio de transferencia de playlists cuando esa opción está disponible y los proveedores de infraestructura que describe la Política de privacidad. Cada uno tiene sus propios términos y políticas, que se aplican a lo que hace. Melofuse no los controla y no responde por su disponibilidad, contenido o comportamiento, ni por los cambios o restricciones que apliquen, incluidos los del acceso que Melofuse tiene a ellos.',
        ],
      },
      {
        title: 'Propiedad intelectual',
        body: [
          'El contenido de Spotify, incluidos los nombres de canciones y artistas, los metadatos, las portadas y las imágenes, pertenece a Spotify, a sus licenciantes o a los titulares de los derechos musicales. Melofuse no reclama su propiedad y solo lo muestra como Spotify y los demás proveedores lo permiten. Las playlists que guardas en Spotify siguen sujetas a los términos de Spotify.',
          'El nombre, el diseño y el software de Melofuse pertenecen a su autora. Los términos que se aplican al código fuente de Melofuse son los publicados junto con él en su repositorio, y estos términos no te otorgan ningún derecho adicional sobre él.',
          'Conservas los derechos que tengas sobre los textos que escribes. Al enviarlos, permites que Melofuse los procese, y que los pase al proveedor del modelo de IA, solo para ofrecer la función que pediste, como describe la Política de privacidad.',
        ],
      },
      {
        title: 'Disponibilidad y límites',
        body: [
          'Melofuse se ofrece tal cual y según disponibilidad, sin prometer un funcionamiento ininterrumpido ni libre de errores. Spotify y otros proveedores imponen límites, y por ellos los resultados, las playlists y las funciones pueden demorarse, quedar incompletos, restringirse o no estar disponibles. Melofuse puede cambiar, suspender o dar de baja cualquier función, o todo el servicio, y puede limitar el acceso por cuenta, región o volumen de uso.',
        ],
      },
      {
        title: 'Desconexión y fin del uso',
        body: [
          'Puedes dejar de usar Melofuse en cualquier momento. “Desconectar Spotify”, en el menú de la cuenta, elimina tu cuenta de Melofuse después de que lo confirmes, como explica la Política de privacidad; también puedes retirar el acceso de Melofuse en spotify.com/account/apps. Tu cuenta de Spotify y las playlists que ya guardaste en ella no se eliminan.',
          'Melofuse puede suspender o terminar tu acceso si incumples estos términos, si tu uso pone en riesgo el servicio, a otras personas o la relación con un proveedor, si la ley o un proveedor lo exige, o si el servicio o una función se discontinúa. Las disposiciones que por su naturaleza deben seguir vigentes cuando termina tu uso, incluidas las específicas de Spotify, siguen aplicándose.',
        ],
      },
      {
        title: 'Garantías y responsabilidad',
        body: [
          'En la máxima medida que permita la ley, Melofuse no ofrece garantía de ningún tipo, expresa o implícita, incluidas las de comerciabilidad, idoneidad para un fin particular, exactitud y no infracción, y no responde por pérdidas indirectas, incidentales o consecuentes, por pérdida de datos o de ganancias, ni por pérdidas causadas por servicios de terceros o por usar Melofuse en contra de estos términos.',
          'Nada en estos términos excluye o limita un derecho o una responsabilidad que la ley no permita excluir o limitar, y nada en ellos elimina los derechos imperativos que tienes como consumidor o usuario donde vives.',
        ],
      },
      {
        title: 'Cambios en este acuerdo',
        body: [
          'La versión y la fecha de vigencia aparecen al comienzo de esta página. Cuando estos términos cambian de forma sustancial, cambia la versión y se te pedirá aceptar la nueva antes de seguir usando Melofuse. Las correcciones que no afectan tus derechos u obligaciones pueden publicarse sin una versión nueva.',
        ],
      },
      {
        title: 'Contacto',
        body: [
          'Para consultas sobre estos términos, escribe a {email}. Melofuse es creado y operado por Camila Sabino.',
        ],
      },
    ],
    resources: [
      { label: 'Política de privacidad', href: '/privacy' },
      { label: 'Términos de uso de Spotify', href: SPOTIFY_TERMS_URL },
      { label: 'Gestionar las apps conectadas a Spotify', href: SPOTIFY_APPS_URL },
    ],
    contactLink: 'Escribir a {email}',
  },
  pt: {
    title: 'Termos de Uso',
    updated: 'Versão {version} · Em vigor desde {date}',
    intro:
      'Estes Termos de Uso são o acordo entre você e o Melofuse para usar o aplicativo Melofuse. Leia-os junto com a Política de Privacidade. Você os aceita ao marcar a caixa que pede o seu aceite e ao usar o Melofuse depois disso.',
    sections: [
      {
        title: 'Quem oferece o Melofuse',
        body: [
          'O Melofuse é um aplicativo independente, gratuito e sem fins comerciais, criado e operado por Camila Sabino. Ele não é operado por uma empresa registrada. Nestes termos, “Melofuse”, “nós” e “nos” se referem a Camila Sabino nessa condição.',
          'O Melofuse não é afiliado, patrocinado nem endossado pelo Spotify. Spotify e os demais nomes citados aqui pertencem aos seus titulares.',
        ],
      },
      {
        title: 'Aceite deste acordo',
        body: [
          'Você precisa aceitar estes termos antes de criar uma conta no Melofuse ou usar os recursos que eles cobrem. Se não aceitar, ainda pode ler esta página, a Política de Privacidade e a página inicial, e nada é criado em seu nome.',
          'O Melofuse registra qual versão destes termos você aceitou e quando. Se uma versão posterior os alterar de forma relevante, será pedido que você aceite a nova versão antes de continuar usando o Melofuse. Você deve ter capacidade legal para firmar este acordo onde mora e cumprir os requisitos que o Spotify estabelece para as próprias contas.',
        ],
      },
      {
        title: 'O que o Melofuse faz',
        body: [
          'O Melofuse ajuda você a montar playlists a partir de músicas que você já conhece. Ele combina dados de catálogo do Spotify com dados de descoberta do Last.fm, permite visualizar um resultado e, quando você escolhe, o salva como playlist privada na sua conta do Spotify. Conforme o que estiver disponível para a sua conta, também oferece Criar com IA, uma Biblioteca com as criações que você salvou no Melofuse, estatísticas de uso e controles de reprodução. Essa Biblioteca é o registro do Melofuse dessas criações, não uma cópia da sua biblioteca do Spotify. Reutilizar uma receita salva inicia uma geração nova quando você pede, e não promete as mesmas músicas. Se uma playlist publicada continua na sua biblioteca do Spotify depende do Spotify. Ouvir uma playlist publicada acontece no Spotify. Os controles de reprodução mostrados enquanto você visualiza uma geração continuam disponíveis nas mesmas condições de antes.',
          'Os recursos podem variar entre contas e mudar com o tempo. Alguns podem ser limitados a certas contas ou ficar indisponíveis por motivos técnicos, operacionais ou dos provedores. O Melofuse é gratuito atualmente; estes termos não incluem assinaturas, pagamentos nem reembolsos.',
        ],
      },
      {
        title: 'Sua conta do Spotify',
        body: [
          'Para salvar playlists e usar os recursos da conta, você conecta a sua própria conta do Spotify pela tela de autorização do Spotify. O Melofuse nunca vê a sua senha do Spotify. O seu uso do Spotify continua regido pelos termos e políticas do Spotify, e você é responsável por cumpri-los.',
          'As playlists que você salva no Spotify ficam armazenadas pelo Spotify na sua conta. Desconectar o Melofuse não as exclui. Remover uma criação do Melofuse apaga esse registro do Melofuse e não altera o Spotify. Remover uma publicação do Spotify a tira da sua biblioteca do Spotify e deixa a criação do Melofuse no lugar. Você pode retirar o acesso do Melofuse a qualquer momento em spotify.com/account/apps.',
        ],
      },
      {
        title: 'Uso aceitável',
        body: [
          'Use o Melofuse de forma lícita e de boa-fé, para a sua audição pessoal e sem fins comerciais. Você concorda em não:',
          [
            'tentar contornar, desativar ou sobrecarregar as restrições de acesso, os limites de requisições, as cotas ou as medidas de segurança do Melofuse, nem os limites de um serviço do qual o Melofuse depende;',
            'usar bots, scripts ou outros meios automatizados para extrair dados do Melofuse ou usá-lo em massa;',
            'tentar acessar a conta, os dados ou a sessão de outra pessoa, nem interferir no serviço ou no uso que outras pessoas fazem dele;',
            'usar o Melofuse, ou o conteúdo obtido por meio dele, para violar direitos de terceiros ou de uma forma que os termos do Spotify ou de outro provedor não permitem;',
            'enviar ao Criar com IA conteúdo ilícito ou sobre o qual você não tenha direito.',
          ],
        ],
      },
      {
        title: 'A plataforma e o conteúdo do Spotify',
        body: [
          'Como o Melofuse funciona com o Spotify, aplicam-se as disposições a seguir. O Spotify é beneficiário terceiro delas, como explicado abaixo.',
          [
            'Sem garantias em nome do Spotify. Nem o Melofuse nem ninguém dá garantia, promessa ou declaração alguma em nome do Spotify. Na máxima medida permitida pela lei, todas as garantias e condições implícitas sobre a plataforma, o serviço e o conteúdo do Spotify, incluindo comercialização, adequação a uma finalidade específica e não violação, ficam excluídas em relação ao Spotify.',
            'Sem alteração nem obras derivadas. Você não pode modificar ou alterar a plataforma, o serviço ou o conteúdo do Spotify, nem criar obras derivadas a partir deles, nem usar o Melofuse para fazê-lo.',
            'Sem engenharia reversa. Você não pode fazer engenharia reversa, descompilar ou desmontar a plataforma ou o serviço do Spotify, nem tentar descobrir o código-fonte deles, exceto na medida em que a lei aplicável permita isso apesar desta restrição.',
            'Responsabilidade pelo Melofuse. O Melofuse, e não o Spotify, é responsável pelo Melofuse, por seus recursos e conteúdo e por qualquer reclamação que você tenha sobre eles. Na medida permitida pela lei, o Spotify não responde perante você pelo Melofuse nem por nada que decorra do uso dele, e você não pode responsabilizar o Spotify por isso.',
            'Direito do Spotify de exigir o cumprimento. O Spotify é beneficiário terceiro pretendido deste acordo e pode exigir o cumprimento dele diretamente de você.',
          ],
          'Estas disposições dizem respeito apenas à plataforma, ao serviço e ao conteúdo do Spotify. Elas não limitam o que a lei ou a licença publicada com o código-fonte do próprio Melofuse permitem que você faça com esse código, e não se aplicam aos seus próprios textos nem às suas próprias escolhas.',
        ],
      },
      {
        title: 'Serviços de terceiros',
        body: [
          'O Melofuse depende de serviços operados por outras pessoas: Spotify, Last.fm, um provedor de modelos de IA para o Criar com IA, um serviço de transferência de playlists quando essa opção está disponível e os provedores de infraestrutura descritos na Política de Privacidade. Cada um tem os próprios termos e políticas, que se aplicam ao que faz. O Melofuse não os controla e não responde pela disponibilidade, conteúdo ou comportamento deles, nem por mudanças ou restrições que apliquem, inclusive ao acesso que o Melofuse tem a eles.',
        ],
      },
      {
        title: 'Propriedade intelectual',
        body: [
          'O conteúdo do Spotify, incluindo nomes de músicas e artistas, metadados, capas e imagens, pertence ao Spotify, aos seus licenciantes ou aos titulares dos direitos musicais. O Melofuse não reivindica a propriedade dele e só o exibe como o Spotify e os demais provedores permitem. As playlists que você salva no Spotify continuam sujeitas aos termos do Spotify.',
          'O nome, o design e o software do Melofuse pertencem à sua autora. Os termos que se aplicam ao código-fonte do Melofuse são os publicados com ele em seu repositório, e estes termos não concedem a você nenhum direito adicional sobre ele.',
          'Você mantém os direitos que tiver sobre os textos que escreve. Ao enviá-los, você permite que o Melofuse os processe, e os repasse ao provedor do modelo de IA, apenas para oferecer o recurso que você pediu, como descreve a Política de Privacidade.',
        ],
      },
      {
        title: 'Disponibilidade e limites',
        body: [
          'O Melofuse é oferecido como está e conforme disponível, sem prometer funcionamento ininterrupto nem livre de erros. O Spotify e outros provedores impõem limites, e por causa deles resultados, playlists e recursos podem atrasar, ficar incompletos, ser restringidos ou ficar indisponíveis. O Melofuse pode alterar, suspender ou encerrar qualquer recurso, ou todo o serviço, e pode limitar o acesso por conta, região ou volume de uso.',
        ],
      },
      {
        title: 'Desconexão e fim do uso',
        body: [
          'Você pode parar de usar o Melofuse a qualquer momento. “Desconectar o Spotify”, no menu da conta, exclui a sua conta do Melofuse depois que você confirma, como explica a Política de Privacidade; você também pode retirar o acesso do Melofuse em spotify.com/account/apps. A sua conta do Spotify e as playlists já salvas nela não são excluídas.',
          'O Melofuse pode suspender ou encerrar o seu acesso se você descumprir estes termos, se o seu uso colocar em risco o serviço, outras pessoas ou a relação com um provedor, se a lei ou um provedor exigir, ou se o serviço ou um recurso for descontinuado. As disposições que, por sua natureza, devem continuar valendo depois do fim do uso, incluindo as específicas do Spotify, continuam a se aplicar.',
        ],
      },
      {
        title: 'Garantias e responsabilidade',
        body: [
          'Na máxima medida permitida pela lei, o Melofuse não dá garantia de nenhum tipo, expressa ou implícita, incluindo comercialização, adequação a uma finalidade específica, exatidão e não violação, e não responde por perdas indiretas, incidentais ou consequentes, por perda de dados ou de lucros, nem por perdas causadas por serviços de terceiros ou pelo uso do Melofuse contra estes termos.',
          'Nada nestes termos exclui ou limita um direito ou uma responsabilidade que a lei não permita excluir ou limitar, e nada neles retira os direitos imperativos que você tem como consumidor ou usuário onde mora.',
        ],
      },
      {
        title: 'Alterações deste acordo',
        body: [
          'A versão e a data de vigência aparecem no topo desta página. Quando estes termos mudarem de forma relevante, a versão muda e será pedido que você aceite a nova antes de continuar usando o Melofuse. Correções que não afetam seus direitos ou obrigações podem ser publicadas sem uma nova versão.',
        ],
      },
      {
        title: 'Contato',
        body: [
          'Para dúvidas sobre estes termos, escreva para {email}. O Melofuse é criado e operado por Camila Sabino.',
        ],
      },
    ],
    resources: [
      { label: 'Política de Privacidade', href: '/privacy' },
      { label: 'Termos de Uso do Spotify', href: SPOTIFY_TERMS_URL },
      { label: 'Gerenciar os apps conectados ao Spotify', href: SPOTIFY_APPS_URL },
    ],
    contactLink: 'Escrever para {email}',
  },
}
