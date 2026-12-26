import type { Language } from "./language";
export const privacyCopy: Record<
  Language,
  {
    title: string;
    updated: string;
    draft: string;
    pending: string;
    providers: string;
    sections: string[][];
  }
> = {
  es: {
    title: "Política de privacidad",
    updated: "Actualizada el",
    draft:
      "Borrador pendiente de revisión jurídica y aprobación del responsable. No sustituye asesoramiento legal.",
    pending:
      "La política de privacidad actualizada está pendiente de revisión y aprobación antes de abrir el servicio al público. Para consultas de privacidad, escribe a uzta.app@gmail.com.",
    providers: "Información de los proveedores",
    sections: [
      [
        "Responsable y contacto",
        "Cristian Martinez, persona física establecida en Francia, es el responsable del tratamiento de los datos de UZTA. Contacto para privacidad y ejercicio de derechos: uzta.app@gmail.com. [Pendiente de revisión jurídica: confirmar si procede añadir domicilio postal, forma jurídica o datos registrales antes de la apertura pública.]",
      ],
      [
        "Datos personales que recogemos",
        "Tratamos los datos que facilitas al crear o editar tu cuenta y perfil: correo electrónico, nombre, identificadores de acceso, idioma y localidad; así como los datos de tiendas, productos, fotografías de productos, ubicación pública declarada por el productor, favoritos, pedidos y reservas, mensajes de recogida y valoraciones. Si eliges iniciar sesión con Google, recibimos la identidad, el correo y los datos básicos de perfil que Google facilita, incluida la fotografía si la devuelve. Los proveedores de infraestructura y seguridad pueden tratar direcciones IP y registros técnicos de acceso, seguridad y errores.",
      ],
      [
        "Finalidades y bases jurídicas",
        "Utilizamos los datos para gestionar cuentas y autenticación, mostrar perfiles y publicaciones, calcular la proximidad cuando se facilita ubicación, guardar favoritos y tramitar reservas y comunicaciones asociadas al pedido (ejecución del servicio solicitado). La seguridad de la plataforma, prevención de abusos y gestión de incidencias responden a la protección del servicio. La geolocalización del dispositivo es opcional y solo se utiliza si concedes permiso. [Pendiente de revisión jurídica: validar formalmente la base jurídica aplicable a cada finalidad (RGPD), incluidas posibles obligaciones legales de conservación o comunicación.]",
      ],
      [
        "Datos obligatorios y opcionales",
        "Sin los datos necesarios para identificar tu cuenta y tramitar una reserva no podremos ofrecer esas funciones. La descripción, las fotografías, los mensajes, las valoraciones y la geolocalización automática del dispositivo son opcionales. Puedes explorar el catálogo público sin crear una cuenta.",
      ],
      [
        "Información pública, fotografías y destinatarios",
        "Las fichas de productores, productos, fotografías publicadas y la ubicación pública que un vendedor declara pueden ser consultadas por cualquier visitante. Para los vendedores particulares se muestra una ubicación aproximada. Las fotografías de productos se almacenan en Supabase Storage y se muestran en el catálogo público. Las valoraciones y sus comentarios pueden ser públicos; UZTA no muestra el correo electrónico del comprador en la reseña. Los pedidos y reservas son accesibles para el comprador, el productor correspondiente y la administración autorizada según sus funciones. Los favoritos son privados de la cuenta.",
      ],
      [
        "Infraestructura, proveedores y transferencias",
        "UZTA utiliza Supabase para autenticación, base de datos, almacenamiento de fotografías y funciones servidor (Edge Functions). Cloudflare Workers aloja y distribuye la aplicación web principal (uzta.uzta-app.workers.dev). Vercel mantiene un alojamiento web alternativo y una función servidor para identificación de productos (uzta-nu.vercel.app y api/identify-product.js). Google interviene solo si eliges iniciar sesión con Google. Google Gemini interviene en dos funciones: (1) identificación opcional de un producto a partir de la fotografía optimizada y el idioma cuando el productor la solicita (sin enviar su correo ni sus pedidos; no publica el producto automáticamente), y (2) traducción automática del nombre y la descripción públicos de productos activos al idioma solicitado (es, fr, en, eu). En ambas llamadas se solicita no almacenar la interacción (store: false); el tratamiento final depende de las condiciones de la cuenta de Google configurada. Al cargar mapas, OpenStreetMap recibe las solicitudes técnicas de tu navegador, incluida la IP. Estos proveedores pueden tratar datos fuera de la UE: consulta sus condiciones publicadas sobre ubicaciones y garantías aplicables, como las cláusulas contractuales tipo cuando procedan. [Pendiente de revisión jurídica: verificar DPAs firmados, regiones activas y si deben detallarse destinatarios adicionales.]",
      ],
      [
        "Conservación y eliminación de datos",
        "Los datos de cuenta, favoritos y el historial de pedidos se mantienen mientras la cuenta permanezca activa o hasta una solicitud de supresión procedente. Las publicaciones y sus fotografías permanecen visibles mientras el productor las mantenga activas. Actualmente no existe borrado automático por inactividad. Tras una solicitud válida, se eliminarán o anonimizarán los datos que dejen de ser necesarios, salvo aquellos cuya conservación limitada sea necesaria para gestionar una incidencia o reclamación concreta pendiente o por una obligación legal aplicable. Los registros técnicos y copias de seguridad siguen los ciclos propios de cada proveedor; una supresión no implica el borrado inmediato de todas las copias. [Pendiente de revisión jurídica: fijar plazos concretos de conservación y documentar el procedimiento completo de eliminación de cuenta.]",
      ],
      [
        "Cookies, almacenamiento local, sessionStorage y pagos",
        "UZTA no integra cookies publicitarias ni analítica de comportamiento. Utiliza almacenamiento técnico del navegador para funcionar: en localStorage guarda la sesión de autenticación de Supabase, la preferencia de idioma, el tamaño del texto, el estado del aviso de bienvenida, la caché del catálogo, la cesta, los recibos de reservas pendientes, las marcas de respuestas leídas y los datos del modo local/demo; en sessionStorage guarda el origen de navegación, el indicador de intento de geolocalización, una caché temporal de enlaces firmados de fotografías, el respaldo del aviso de bienvenida y el borrador de elecciones de recogida multiproveedor. La geolocalización del dispositivo solo se solicita con tu permiso y no se almacena de forma permanente en el servidor. Borrar estos datos puede cerrar tu sesión o vaciar tu cesta. UZTA no procesa tarjetas ni pagos en línea; las referencias a Euros/Eusko, ventas declaradas y comisiones registradas no acreditan por sí mismas un pago real.",
      ],
      [
        "Tus derechos y cómo ejercerlos",
        "Puedes solicitar acceso, rectificación, supresión, limitación, oposición y portabilidad cuando correspondan escribiendo a uzta.app@gmail.com. Cuando un tratamiento dependa de tu consentimiento puedes retirarlo sin afectar a usos anteriores lícitos, y puedes revocar el permiso de ubicación en tu navegador o dispositivo. Solo se pedirá información adicional de identidad si es estrictamente necesaria para proteger la cuenta. Puedes presentar una reclamación ante la CNIL (cnil.fr) o ante la autoridad de protección de datos de tu residencia habitual. UZTA no toma decisiones automatizadas con efectos jurídicos o similares sobre ti.",
      ],
      [
        "Cambios en esta política",
        "La fecha indicada arriba identifica la versión de este texto. Antes de abrir el servicio al público o de introducir cambios relevantes en finalidades, proveedores o pagos, esta política deberá revisarse y comunicarse de forma adecuada.",
      ],
    ],
  },
  fr: {
    title: "Politique de confidentialité",
    updated: "Mise à jour le",
    draft:
      "Projet en attente de relecture juridique et d’approbation du responsable. Ne remplace pas un conseil juridique.",
    pending:
      "La politique de confidentialité mise à jour est en attente de relecture et d’approbation avant l’ouverture au public. Pour toute question : uzta.app@gmail.com.",
    providers: "Informations des prestataires",
    sections: [
      [
        "Responsable et contact",
        "Cristian Martinez, personne physique établie en France, est responsable du traitement des données d’UZTA. Contact pour la confidentialité et l’exercice de vos droits : uzta.app@gmail.com. [À valider juridiquement : confirmer s’il convient d’ajouter une adresse postale, une forme juridique ou un numéro d’identification avant l’ouverture au public.]",
      ],
      [
        "Données personnelles collectées",
        "Nous traitons les données fournies lors de la création ou modification de votre compte et profil : adresse e-mail, nom, identifiants de connexion, langue et localité ; ainsi que les données des boutiques, produits, photographies de produits, localisation publique déclarée par le producteur, favoris, commandes et réservations, messages de collecte et avis. Si vous choisissez la connexion avec Google, nous recevons l’identité, l’adresse e-mail et les informations de profil de base transmises par Google, y compris la photo si elle est fournie. Les prestataires d’infrastructure et de sécurité peuvent traiter des adresses IP et des journaux techniques d’accès, de sécurité et d’erreurs.",
      ],
      [
        "Finalités et bases juridiques",
        "Les données servent à gérer les comptes et l’authentification, afficher les profils et annonces, calculer la proximité lorsque vous indiquez ou autorisez une localisation, enregistrer les favoris et traiter les réservations et échanges liés aux commandes (exécution du service demandé). La sécurité de la plateforme, la prévention des abus et la gestion des incidents visent à protéger le service. La géolocalisation de l’appareil est facultative et nécessite votre autorisation. [À valider juridiquement : confirmer formellement la base légale de chaque finalité au titre du RGPD, y compris toute obligation légale de conservation ou de communication.]",
      ],
      [
        "Données obligatoires et facultatives",
        "Sans les informations nécessaires à l’identification du compte et au traitement d’une réservation, ces fonctionnalités ne sont pas accessibles. La description, les photographies, les messages, les avis et la géolocalisation automatique de l’appareil sont facultatifs. Le catalogue public peut être consulté sans compte.",
      ],
      [
        "Informations publiques, photographies et destinataires",
        "Les fiches des producteurs, produits, photos publiées et la localisation publique déclarée par un vendeur sont visibles par tout visiteur. Les vendeurs particuliers affichent une localisation approximative. Les photographies de produits sont stockées dans Supabase Storage et affichées dans le catalogue public. Les avis et commentaires peuvent être publics ; l’adresse e-mail de l’acheteur n’est pas affichée dans l’avis. Les commandes et réservations sont accessibles à l’acheteur, au producteur concerné et à l’administration autorisée selon ses fonctions. Les favoris sont privés.",
      ],
      [
        "Infrastructure, prestataires et transferts",
        "UZTA utilise Supabase pour l’authentification, la base de données, le stockage des photographies et les fonctions serveur (Edge Functions). Cloudflare Workers héberge et distribue l’application web principale (uzta.uzta-app.workers.dev). Vercel assure un hébergement web alternatif et une fonction serveur d’identification de produits (uzta-nu.vercel.app et api/identify-product.js). Google intervient uniquement si vous choisissez la connexion Google. Google Gemini intervient dans deux cas : (1) identification facultative d’un produit à partir de la photographie optimisée et de la langue à la demande du producteur (sans e-mail ni commandes ; aucune publication automatique), et (2) traduction automatique du nom et de la description publics des produits actifs vers la langue choisie (es, fr, en, eu). Pour ces deux appels, nous demandons de ne pas enregistrer l’interaction (store: false) ; le traitement final dépend des conditions du compte Google configuré. Le chargement des cartes transmet à OpenStreetMap les requêtes techniques du navigateur, dont l’IP. Ces prestataires peuvent traiter des données hors de l’UE ; leurs conditions publiées précisent les lieux et garanties applicables, notamment les clauses contractuelles types le cas échéant. [À valider juridiquement : vérifier les DPA signés, les régions actives et la liste exacte des sous-traitants.]",
      ],
      [
        "Conservation et suppression des données",
        "Les données du compte, les favoris et l’historique des commandes sont conservés tant que le compte reste actif ou jusqu’à une demande d’effacement justifiée. Les annonces et leurs photos restent visibles tant que le producteur les maintient publiées. Il n’existe actuellement pas de suppression automatique pour inactivité. Après une demande valide, les données qui ne sont plus nécessaires sont supprimées ou anonymisées, sauf celles dont la conservation limitée reste indispensable pour une réclamation concrète en cours ou une obligation légale applicable. Les journaux techniques et sauvegardes suivent les cycles propres à chaque prestataire ; une suppression n’efface pas instantanément toutes les sauvegardes. [À valider juridiquement : définir des durées de conservation précises et documenter la procédure complète de suppression de compte.]",
      ],
      [
        "Cookies, stockage local, sessionStorage et paiements",
        "UZTA n’intègre ni cookies publicitaires ni mesure d’audience comportementale. L’application utilise le stockage technique du navigateur : localStorage conserve la session d’authentification Supabase, la langue, la taille du texte, l’état de l’écran d’accueil, le cache du catalogue, le panier, les reçus de réservations en attente, les marqueurs de réponses lues et les données du mode local/démo ; sessionStorage conserve l’origine de navigation, l’indicateur de tentative de géolocalisation, un cache temporaire des liens signés de photos, le secours de l’écran d’accueil et le brouillon des créneaux multi-producteurs. La géolocalisation n’est demandée qu’avec votre autorisation et n’est pas stockée durablement sur le serveur. Effacer ces données peut fermer la session ou vider le panier. UZTA ne traite ni cartes bancaires ni paiements en ligne ; les préférences Euros/Eusko, ventes déclarées et commissions enregistrées ne prouvent pas à elles seules un paiement réel.",
      ],
      [
        "Vos droits et modalités d’exercice",
        "Vous pouvez demander l’accès, la rectification, l’effacement, la limitation, l’opposition et la portabilité lorsque ces droits s’appliquent en écrivant à uzta.app@gmail.com. Vous pouvez retirer votre consentement lorsque le traitement repose sur celui-ci sans porter atteinte aux traitements antérieurs licites, et retirer l’autorisation de localisation dans votre navigateur ou appareil. Un justificatif d’identité n’est demandé que s’il est strictement nécessaire pour protéger le compte. Vous pouvez introduire une réclamation auprès de la CNIL (cnil.fr) ou de l’autorité de votre résidence habituelle. UZTA ne prend aucune décision automatisée produisant des effets juridiques ou similaires à votre égard.",
      ],
      [
        "Modifications de cette politique",
        "La date affichée ci-dessus identifie la version du texte. Avant toute ouverture au public ou évolution majeure des finalités, prestataires ou paiements, cette politique devra être révisée et portée à la connaissance des utilisateurs de manière adaptée.",
      ],
    ],
  },
  en: {
    title: "Privacy policy",
    updated: "Updated on",
    draft:
      "Draft pending legal review and controller approval. Does not constitute legal advice.",
    pending:
      "This updated privacy policy is pending review and approval before public launch. Privacy contact: uzta.app@gmail.com.",
    providers: "Provider information",
    sections: [
      [
        "Controller and contact",
        "Cristian Martinez, an individual established in France, is the data controller for UZTA. Privacy and rights contact: uzta.app@gmail.com. [Pending legal review: confirm whether postal address, legal form or registration details must be added before public launch.]",
      ],
      [
        "Personal data we collect",
        "We process details provided when creating or editing your account and profile: email address, name, sign-in identifiers, language and locality; plus shop details, products, product photographs, seller-declared public location, favorites, orders and reservations, collection messages and reviews. If you choose Google sign-in, we receive identity, email and basic profile details returned by Google, including a photo if supplied. Infrastructure and security providers may process IP addresses and technical access, security and error logs.",
      ],
      [
        "Purposes and legal bases",
        "We use data to manage accounts and authentication, display profiles and listings, calculate proximity when location is provided or permitted, save favorites and process reservations and order communications (providing the requested service). Platform security, abuse prevention and incident handling protect the service. Device geolocation is optional and requires your permission. [Pending legal review: formally confirm the GDPR legal basis for each purpose, including any legal retention or disclosure obligations.]",
      ],
      [
        "Required and optional data",
        "Without details required to identify your account and process a reservation, those features cannot be provided. Descriptions, photographs, messages, reviews and automatic device geolocation are optional. You can browse the public catalogue without creating an account.",
      ],
      [
        "Public information, photographs and recipients",
        "Producer profiles, products, published photographs and the public location declared by a seller can be viewed by visitors. Individual sellers display an approximate location. Product photographs are stored in Supabase Storage and shown in the public catalogue. Reviews and comments may be public; the buyer’s email address is not shown in a review. Orders and reservations are accessible to the buyer, the relevant producer and authorized administration according to their roles. Favorites are private to the account.",
      ],
      [
        "Infrastructure, providers and transfers",
        "UZTA uses Supabase for authentication, database, photograph storage and server functions (Edge Functions). Cloudflare Workers hosts and delivers the primary web application (uzta.uzta-app.workers.dev). Vercel provides an alternative web hosting deployment and a server function for product identification (uzta-nu.vercel.app and api/identify-product.js). Google is involved only if you choose Google sign-in. Google Gemini is used for two features: (1) optional product identification from the optimized photo and language when requested by a producer (without email or orders; it does not auto-publish the product), and (2) automatic translation of public active product names and descriptions into the requested language (es, fr, en, eu). Both calls request that interactions are not stored (store: false); final handling depends on the configured Google account terms. Loading maps sends browser technical requests, including IP, to OpenStreetMap. Providers may process data outside the EU; their published terms explain locations and applicable safeguards, including standard contractual clauses where relevant. [Pending legal review: verify signed DPAs, active regions and any additional recipients.]",
      ],
      [
        "Retention and deletion",
        "Account data, favorites and order history remain while the account stays active or until a valid erasure request is completed. Listings and their photographs remain visible while the producer keeps them active. There is currently no automatic deletion for inactivity. Following a valid request, unnecessary data will be deleted or anonymized, except data whose restricted retention is needed for a specific pending claim or applicable legal obligation. Technical logs and backups follow each provider’s retention cycle; deletion does not instantly erase every backup. [Pending legal review: establish exact retention periods and document the full account-deletion process.]",
      ],
      [
        "Cookies, localStorage, sessionStorage and payments",
        "UZTA does not integrate advertising cookies or behavioral analytics. It relies on technical browser storage: localStorage stores the Supabase authentication session, language preference, text size, welcome notice state, catalogue cache, basket, pending reservation receipts, read-reply markers and local/demo data; sessionStorage stores navigation origin, geolocation attempt flag, temporary cache of signed photo links, welcome fallback and multi-producer pickup choice drafts. Device geolocation is requested only with your permission and is not permanently stored on the server. Clearing browser storage may sign you out or empty your basket. UZTA does not process cards or online payments; Euros/Eusko preferences, declared sales and recorded commissions do not themselves verify an actual payment.",
      ],
      [
        "Your rights and how to exercise them",
        "You may request access, rectification, erasure, restriction, objection and portability where applicable by writing to uzta.app@gmail.com. Where processing relies on consent, you may withdraw it without affecting lawful prior processing, and revoke location permission in your browser or device. Additional identity details are requested only if strictly needed to protect the account. You may lodge a complaint with the CNIL (cnil.fr) or the supervisory authority where you habitually reside. UZTA makes no automated decisions with legal or similarly significant effects about you.",
      ],
      [
        "Changes to this policy",
        "The date above identifies this version. Before public launch or any significant change to purposes, providers or payments, this policy should be reviewed and communicated appropriately.",
      ],
    ],
  },
  eu: {
    title: "Pribatutasun-politika",
    updated: "Eguneratze-data",
    draft:
      "Lege-berrikuspenaren eta arduradunaren onarpenaren zain dagoen zirriborroa. Ez du lege-aholkularitza ordezkatzen.",
    pending:
      "Eguneratutako pribatutasun-politika berrikuspenaren eta onarpenaren zain dago zerbitzua publikoari ireki aurretik. Pribatutasunerako kontaktua: uzta.app@gmail.com.",
    providers: "Hornitzaileen informazioa",
    sections: [
      [
        "Arduraduna eta kontaktua",
        "Cristian Martinez, Frantzian kokatutako pertsona fisikoa, UZTAko datu pertsonalen tratamenduaren arduraduna da. Pribatutasuna eta eskubideak: uzta.app@gmail.com. [Lege-berrikuspenaren zain: baieztatu posta-helbidea, forma juridikoa edo erregistro-datuak gehitu behar diren publikoari ireki aurretik.]",
      ],
      [
        "Jasotzen ditugun datu pertsonalak",
        "Kontua eta profila sortzean edo editatzean ematen dituzun datuak tratatzen ditugu: posta elektronikoa, izena, sarbide-identifikatzaileak, hizkuntza eta herria; baita denden, produktuen, produktuen argazkien, ekoizleak adierazitako kokapen publikoaren, gogokoen, eskaeren eta erreserben, bilketa-mezuen eta balorazioen datuak ere. Google bidez sartzea hautatzen baduzu, Googlek emandako identitatea, posta elektronikoa eta oinarrizko profila jasotzen ditugu, argazkia barne ematen badu. Azpiegitura- eta segurtasun-hornitzaileek IP helbideak eta sarbide-, segurtasun- eta errore-erregistro teknikoak trata ditzakete.",
      ],
      [
        "Helburuak eta oinarri juridikoak",
        "Datuak kontuak eta autentifikazioa kudeatzeko, profilak eta argitalpenak erakusteko, kokapena ematen edo baimentzen denean hurbiltasuna kalkulatzeko, gogokoak gordetzeko eta erreserbak zein eskaerari lotutako komunikazioak tramitatzeko erabiltzen dira (eskatutako zerbitzua ematea). Plataformaren segurtasuna, gehiegikerien prebentzioa eta gorabeheren kudeaketa zerbitzua babestera bideratuta daude. Gailuaren geolokalizazioa aukerakoa da eta baimena behar du. [Lege-berrikuspenaren zain: baieztatu formalki helburu bakoitzaren DBEO oinarri juridikoa, baita kontserbazio- edo komunikazio-betebehar legal posibleak ere.]",
      ],
      [
        "Nahitaezko eta aukerako datuak",
        "Kontua identifikatzeko eta erreserba bat tramitatzeko beharrezko daturik gabe ezin dira funtzio horiek eskaini. Deskribapena, argazkiak, mezuak, balorazioak eta gailuaren geolokalizazio automatikoa aukerakoak dira. Katalogo publikoa konturik gabe ikus daiteke.",
      ],
      [
        "Informazio publikoa, argazkiak eta hartzaileak",
        "Ekoizleen fitxak, produktuak, argitaratutako argazkiak eta saltzaileak adierazitako kokapen publikoa edozein bisitarik ikus ditzake. Partikularrek gutxi gorabeherako kokapena erakusten dute. Produktuen argazkiak Supabase Storagen gordetzen dira eta katalogo publikoan erakusten dira. Balorazioak eta iruzkinak publikoak izan daitezke; eroslearen posta elektronikoa ez da balorazioan erakusten. Eskaerak eta erreserbak erosleak, dagokion ekoizleak eta baimendutako administrazioak ikus ditzakete, beren eginkizunen arabera. Gogokoak kontuaren pribatuak dira.",
      ],
      [
        "Azpiegitura, hornitzaileak eta transferentziak",
        "UZTAk Supabase erabiltzen du autentifikaziorako, datu-baserako, argazkien biltegiratzerako eta zerbitzari-funtzioetarako (Edge Functions). Cloudflare Workersek web-aplikazio nagusia ostatatu eta banatzen du (uzta.uzta-app.workers.dev). Vercelek ordezko web-ostatatzea eta produktuak identifikatzeko zerbitzari-funtzio bat eskaintzen ditu (uzta-nu.vercel.app eta api/identify-product.js). Googlek soilik parte hartzen du Google bidez sartzea aukeratzen baduzu. Google Geminik bi funtziotan parte hartzen du: (1) ekoizleak hala eskatzen duenean optimizatutako argazkitik eta hizkuntzatik produktua aukeran identifikatzea (posta elektronikorik edo eskaerarik bidali gabe; ez du produktua automatikoki argitaratzen), eta (2) produktu aktiboen izen eta deskribapen publikoak eskatutako hizkuntzara (es, fr, en, eu) automatikoki itzultzea. Bi deietan interakzioa ez gordetzeko eskatzen da (store: false); azken tratamendua konfiguratutako Google kontuaren baldintzen araberakoa da. Mapak kargatzean nabigatzaileak eskaera teknikoak bidaltzen dizkio OpenStreetMapi, IP helbidea barne. Hornitzaile horiek EBtik kanpo trata ditzakete datuak; argitaratutako baldintzek kokapenak eta aplikagarriak diren bermeak azaltzen dituzte, kontratu-klausula estandarrak barne, hala dagokionean. [Lege-berrikuspenaren zain: egiaztatu sinatutako DPA akordioak, eskualde aktiboak eta hartzaile gehigarriak.]",
      ],
      [
        "Kontserbazioa eta datuen ezabatzea",
        "Kontuaren datuak, gogokoak eta eskaeren historia kontua aktibo dagoen bitartean edo bidezko ezabatze-eskaera bat bete arte gordetzen dira. Argitalpenak eta beren argazkiak ekoizleak aktibo mantentzen dituen bitartean daude ikusgai. Une honetan ez dago jarduerarik ezagatik ezabatze automatikorik. Eskaera baliozko baten ondoren, beharrezkoak ez diren datuak ezabatu edo anonimizatuko dira, erreklamazio zehatz bati edo legezko betebehar aplikagarri bati erantzuteko mugatuta gorde behar direnak izan ezik. Erregistro teknikoek eta babes-kopiek hornitzaile bakoitzaren zikloak jarraitzen dituzte; ezabatzeak ez ditu kopia guztiak berehala kentzen. [Lege-berrikuspenaren zain: zehaztu kontserbazio-epeak eta dokumentatu kontua ezabatzeko prozedura osoa.]",
      ],
      [
        "Cookieak, localStorage, sessionStorage eta ordainketak",
        "UZTAk ez du publizitate-cookierik edo portaera-analitikarik integratzen. Funtzionatzeko nabigatzailearen biltegiratze teknikoa erabiltzen du: localStoragen Supabase saioa, hizkuntza, testuaren tamaina, ongietorri-oharraren egoera, katalogoaren cachea, saskia, zain dauden erreserben ordainagiriak, irakurritako erantzunen markak eta demo/tokiko moduko datuak gordetzen ditu; sessionStoragen nabigazio-jatorria, geolokalizazio-saiakeraren adierazlea, sinatutako argazki-esteken aldi baterako cachea, ongietorri-oharraren babeskopia eta ekoizle anitzeko bilketa-aukeren zirriborroa. Gailuaren geolokalizazioa zure baimenarekin bakarrik eskatzen da eta ez da zerbitzarian modu iraunkorrean gordetzen. Datu horiek ezabatzeak saioa itxi edo saskia hustu dezake. UZTAk ez ditu txartelak edo online ordainketak prozesatzen; Euro/Eusko lehentasunek, adierazitako salmentek eta erregistratutako komisioek ez dute berez benetako ordainketarik egiaztatzen.",
      ],
      [
        "Zure eskubideak eta horiek nola baliatu",
        "Sarbidea, zuzenketa, ezabatzea, mugaketa, aurka egitea eta eramangarritasuna eska ditzakezu, dagokionean, uzta.app@gmail.com helbidera idatziz. Tratamendua baimenean oinarritzen bada, baimena ken dezakezu aurreko legezko erabilerei eragin gabe, eta kokapen-baimena nabigatzailean edo gailuan ken dezakezu. Identitateari buruzko informazio gehigarria kontua babesteko behar-beharrezkoa denean bakarrik eskatuko da. CNILen (cnil.fr) edo ohiko bizilekuko datuak babesteko agintaritzan erreklamazioa jar dezakezu. UZTAk ez du zuri buruzko ondorio juridiko edo antzekoak dituen erabaki automatizaturik hartzen.",
      ],
      [
        "Politika honen aldaketak",
        "Goiko datak bertsio hau identifikatzen du. Zerbitzua publikoari ireki aurretik edo helburuetan, hornitzaileetan edo ordainketetan aldaketa esanguratsuak egin aurretik, politika hau berrikusi eta behar bezala jakinarazi beharko da.",
      ],
    ],
  },
};
