import type { Language } from "./language";

export type LegalCopy = {
  title: string;
  updated: string;
  draftBanner: string;
  privacyLinkLabel: string;
  pendingTitle: string;
  pendingItems: string[];
  sections: [string, string][];
};

export const termsCopy: Record<Language, LegalCopy> = {
  es: {
    title: "Condiciones de uso",
    updated: "Borrador actualizado el",
    draftBanner:
      "PROPUESTA PENDIENTE DE REVISIÓN JURÍDICA. Estas condiciones no están legalmente aprobadas ni sustituyen el asesoramiento profesional antes de abrir UZTA al público.",
    privacyLinkLabel: "Consultar Política de privacidad",
    pendingTitle: "Datos y puntos que requieren revisión jurídica antes de publicar",
    pendingItems: [
      "Identidad jurídica completa del titular o empresa (forma jurídica, nombre legal o razón social si procede).",
      "Domicilio postal y, en su caso, número de registro o identificación fiscal aplicable.",
      "Canal oficial de soporte adicional (teléfono o formulario) y horario de atención, si se habilita.",
      "Revisión de obligaciones de información precontractual, consumo y derecho de desistimiento (incluidas excepciones para productos perecederos) en Francia y España.",
      "Evaluación de si procede designar un mediador de consumo y cláusulas de resolución de conflictos y fuero aplicable.",
      "Validación de cláusulas de limitación de responsabilidad, retirada de contenidos y futura activación de comisiones o pagos.",
    ],
    sections: [
      [
        "1. Naturaleza de UZTA y objeto",
        "UZTA es una plataforma digital destinada a conectar productores y vendedores locales con compradores cercanos para descubrir productos y coordinar reservas con recogida presencial. UZTA no produce, almacena, vende, garantiza sanitariamente ni transporta los productos publicados. La relación de compraventa, cuando se produzca, se establece directamente entre el comprador y el productor.",
      ],
      [
        "2. Registro, cuentas y responsabilidades de los usuarios",
        "El catálogo público puede consultarse sin cuenta. Para guardar favoritos, realizar reservas, enviar mensajes asociados a un pedido o solicitar acceso como productor es necesario disponer de una cuenta. Cada usuario debe facilitar datos veraces, mantener la confidencialidad de sus credenciales y utilizar la plataforma de forma lícita y respetuosa. Las cuentas de productor están sujetas a aprobación previa. UZTA puede suspender o limitar el acceso ante un uso abusivo, fraudulento o contrario a estas condiciones [pendiente de revisión jurídica: procedimiento de notificación y recurso].",
      ],
      [
        "3. Publicación y exactitud de productos, precios y disponibilidad",
        "Cada productor es responsable de la veracidad, legalidad y actualización de sus fichas de tienda, descripciones, fotografías, ingredientes o alérgenos cuando correspondan, precios, unidades, disponibilidad (disponible, próximamente o agotado) y horarios de recogida. Las sugerencias generadas por IA a partir de fotografías y las traducciones automáticas asistidas por Google Gemini tienen carácter meramente orientativo y deben ser verificadas antes de publicar o reservar.",
      ],
      [
        "4. Reservas, recogidas, cancelaciones y reclamaciones",
        "Una reserva realizada en UZTA solicita apartar los productos seleccionados para su recogida en la franja acordada, sujeto a disponibilidad real. No constituye por sí misma un pago en línea. Las cancelaciones se rigen por el estado del pedido y las opciones mostradas en la aplicación. Cualquier incidencia sobre calidad, cantidad, precio final o recogida debe comunicarse primero entre comprador y productor mediante la mensajería del pedido o el contacto facilitado, sin perjuicio de poder informar a UZTA en caso de incidencia técnica o abuso [pendiente de revisión jurídica: efectos contractuales exactos de la reserva y reglas de no presentación].",
      ],
      [
        "5. Ausencia de procesamiento de pagos por UZTA",
        "Actualmente UZTA no procesa tarjetas bancarias, transferencias ni pagos en línea. Las indicaciones de importe y la preferencia Euros/Eusko tienen carácter informativo y el pago real se acuerda y realiza directamente entre comprador y productor fuera de la plataforma. Si en el futuro se incorporan servicios de pago o comisiones por encima del 0 %, estas condiciones deberán revisarse legalmente y comunicarse con antelación antes de su activación.",
      ],
      [
        "6. Responsabilidades de productores y compradores",
        "Los productores son responsables de cumplir la normativa fiscal, sanitaria, de etiquetado, seguridad alimentaria, trazabilidad y protección de consumidores que les resulte aplicable según su actividad y territorio. Los compradores se comprometen a revisar las condiciones de cada producto, respetar las franjas de recogida reservadas y comunicar cualquier cancelación con la mayor antelación posible. [Pendiente de revisión jurídica: alcance exacto de la responsabilidad del intermediario y deberes de verificación.]",
      ],
      [
        "7. Contenidos publicados y propiedad intelectual",
        "Los usuarios conservan la titularidad de los textos, fotografías y valoraciones que publican, y declaran disponer de los derechos o permisos necesarios para compartirlos en UZTA. No está permitido publicar material ilícito, engañoso, difamatorio ni que vulnere derechos de terceros. Al publicar contenido, el usuario autoriza su visualización técnica en la plataforma y su traducción automática cuando corresponda para ofrecer el servicio en los idiomas disponibles.",
      ],
      [
        "8. Funcionamiento de la plataforma y posibles interrupciones",
        "UZTA puede actualizar, mejorar, limitar o suspender temporalmente determinadas funciones por mantenimiento, seguridad, evolución del proyecto o incidencias de proveedores externos (como servicios de alojamiento, base de datos, mapas o IA). Aunque se procura un funcionamiento estable, no se garantiza disponibilidad continua ni ausencia absoluta de errores. [Pendiente de revisión jurídica: alcance de las exclusiones y garantías legales.]",
      ],
      [
        "9. Contacto y gestión de incidencias",
        "Para incidencias técnicas, dudas sobre el uso de la plataforma o comunicaciones relacionadas con contenidos abusivos, el contacto actual es uzta.app@gmail.com. [Pendiente antes de publicar: completar domicilio postal, identificación legal y, si procede, horario o canal adicional de soporte.]",
      ],
      [
        "10. Legislación aplicable y resolución de conflictos",
        "[Pendiente de revisión jurídica obligatoria antes del lanzamiento: determinar la legislación aplicable, los tribunales competentes, las garantías imperativas de las personas consumidoras y, en su caso, el mecanismo de mediación de consumo para operaciones en Francia y España. Este borrador no establece ningún fuero ni cláusula jurídica definitiva.]",
      ],
    ],
  },
  fr: {
    title: "Conditions d’utilisation",
    updated: "Projet mis à jour le",
    draftBanner:
      "PROJET EN ATTENTE DE RELECTURE JURIDIQUE. Ces conditions ne sont pas juridiquement approuvées et ne remplacent pas un conseil professionnel avant l’ouverture d’UZTA au public.",
    privacyLinkLabel: "Consulter la Politique de confidentialité",
    pendingTitle:
      "Informations et points nécessitant une validation juridique avant publication",
    pendingItems: [
      "Identité juridique complète du responsable ou de l’entité (forme juridique, nom légal ou dénomination sociale le cas échéant).",
      "Adresse postale et, le cas échéant, numéro d’immatriculation ou d’identification fiscale applicable.",
      "Canal de support complémentaire éventuel (téléphone ou formulaire) et horaires de réponse.",
      "Vérification des obligations d’information précontractuelle, de droit de la consommation et de rétractation (y compris les exceptions pour les denrées périssables) en France et en Espagne.",
      "Évaluation de la désignation d’un médiateur de la consommation ainsi que des règles de règlement des litiges et de compétence juridictionnelle.",
      "Validation des clauses de limitation de responsabilité, de modération des contenus et d’éventuelle activation future de commissions ou de paiements.",
    ],
    sections: [
      [
        "1. Nature d’UZTA et objet",
        "UZTA est une plateforme numérique destinée à mettre en relation des producteurs et vendeurs locaux avec des acheteurs proches pour découvrir des produits et organiser des réservations avec retrait sur place. UZTA ne produit, ne stocke, ne vend, ne garantit pas sur le plan sanitaire et ne transporte pas les produits publiés. Lorsqu’une vente a lieu, elle est conclue directement entre l’acheteur et le producteur.",
      ],
      [
        "2. Inscription, comptes et responsabilités des utilisateurs",
        "Le catalogue public est consultable sans compte. Un compte est nécessaire pour enregistrer des favoris, effectuer des réservations, échanger des messages liés à une commande ou demander un accès producteur. Chaque utilisateur doit fournir des informations exactes, préserver la confidentialité de ses identifiants et utiliser le service de manière licite et respectueuse. Les comptes producteurs sont soumis à approbation préalable. UZTA peut suspendre ou restreindre un accès en cas d’usage abusif, frauduleux ou contraire aux présentes conditions [à valider juridiquement : procédure de notification et de recours].",
      ],
      [
        "3. Publication et exactitude des produits, prix et disponibilités",
        "Chaque producteur est responsable de l’exactitude, de la légalité et de la mise à jour de sa fiche boutique, de ses descriptions, photos, ingrédients ou allergènes le cas échéant, prix, unités, disponibilités (disponible, prochainement ou épuisé) et horaires de retrait. Les suggestions générées par IA à partir de photos et les traductions automatiques assistées par Google Gemini sont purement indicatives et doivent être vérifiées avant publication ou réservation.",
      ],
      [
        "4. Réservations, retraits, annulations et réclamations",
        "Une réservation sur UZTA demande de mettre de côté les produits choisis pour un retrait dans le créneau sélectionné, sous réserve de disponibilité réelle. Elle ne vaut pas paiement en ligne. Les annulations suivent l’état de la commande et les options proposées dans l’application. Toute question relative à la qualité, la quantité, le prix final ou le retrait doit d’abord être traitée entre l’acheteur et le producteur via la messagerie de commande ou le contact indiqué, sans empêcher de signaler un problème technique ou un abus à UZTA [à valider juridiquement : portée contractuelle exacte de la réservation et absence au retrait].",
      ],
      [
        "5. Absence de traitement des paiements par UZTA",
        "Actuellement, UZTA ne traite ni cartes bancaires, ni virements, ni paiements en ligne. Les montants affichés et la préférence Euros/Eusko sont informatifs ; le paiement effectif est convenu et effectué directement entre l’acheteur et le producteur hors plateforme. Si des services de paiement ou des commissions supérieures à 0 % sont activés ultérieurement, les présentes conditions devront faire l’objet d’une révision juridique et d’une information préalable.",
      ],
      [
        "6. Responsabilités des producteurs et des acheteurs",
        "Les producteurs sont tenus de respecter la réglementation fiscale, sanitaire, d’étiquetage, de sécurité alimentaire, de traçabilité et de protection des consommateurs applicable à leur activité et à leur territoire. Les acheteurs s’engagent à vérifier les informations de chaque produit, à respecter les créneaux de retrait réservés et à prévenir au plus tôt en cas d’annulation. [À valider juridiquement : étendue exacte de la responsabilité d’intermédiation et obligations de vérification.]",
      ],
      [
        "7. Contenus publiés et propriété intellectuelle",
        "Les utilisateurs conservent leurs droits sur les textes, photos et avis qu’ils publient et déclarent disposer des autorisations nécessaires pour les diffuser sur UZTA. Tout contenu illicite, trompeur, diffamatoire ou portant atteinte aux droits de tiers est interdit. En publiant un contenu, l’utilisateur autorise son affichage technique sur la plateforme et sa traduction automatique le cas échéant pour les langues disponibles.",
      ],
      [
        "8. Fonctionnement de la plateforme et interruptions possibles",
        "UZTA peut mettre à jour, modifier, limiter ou interrompre temporairement certaines fonctions pour maintenance, sécurité, évolution du service ou incident chez un prestataire externe (hébergement, base de données, cartes ou IA). Un fonctionnement continu et totalement exempt d’erreurs ne peut être garanti. [À valider juridiquement : portée des exclusions et garanties légales.]",
      ],
      [
        "9. Contact et gestion des incidents",
        "Pour tout incident technique, question d’utilisation ou signalement de contenu abusif, le contact actuel est uzta.app@gmail.com. [À compléter avant publication : adresse postale, identification légale et, le cas échéant, horaires ou canal de support supplémentaire.]",
      ],
      [
        "10. Droit applicable et règlement des litiges",
        "[Validation juridique obligatoire avant mise en ligne : définir le droit applicable, les juridictions compétentes, les droits impératifs des consommateurs et, le cas échéant, le dispositif de médiation de la consommation applicable en France et en Espagne. Ce projet ne fixe ni clause de compétence ni disposition juridique définitive.]",
      ],
    ],
  },
  en: {
    title: "Terms of use",
    updated: "Draft updated on",
    draftBanner:
      "PROPOSAL PENDING LEGAL REVIEW. These terms are not legally approved and do not replace professional legal advice before opening UZTA to the public.",
    privacyLinkLabel: "View Privacy policy",
    pendingTitle:
      "Details and clauses requiring legal review before publication",
    pendingItems: [
      "Full legal identity of the operator or company (legal form, legal name or business name if applicable).",
      "Postal address and, where applicable, registration or tax identification number.",
      "Additional official support channel (phone or form) and support hours, if offered.",
      "Review of pre-contractual disclosure, consumer-law and withdrawal-right obligations (including perishable-goods exceptions) in France and Spain.",
      "Assessment of whether a consumer mediation service must be designated, plus dispute-resolution and jurisdiction clauses.",
      "Validation of liability limitations, content moderation procedures and any future introduction of fees or online payments.",
    ],
    sections: [
      [
        "1. Nature of UZTA and purpose",
        "UZTA is a digital platform designed to connect local producers and sellers with nearby buyers to discover products and coordinate reservations for in-person collection. UZTA does not produce, store, sell, certify for food safety or deliver listed products. Any sale takes place directly between the buyer and the producer.",
      ],
      [
        "2. Registration, accounts and user responsibilities",
        "The public catalogue can be browsed without an account. An account is required to save favorites, place reservations, send order messages or apply as a producer. Users must provide accurate information, keep their credentials secure and use the platform lawfully and respectfully. Producer accounts require prior approval. UZTA may suspend or restrict access in case of abuse, fraud or breach of these terms [pending legal review: notice and appeal procedure].",
      ],
      [
        "3. Listings and accuracy of products, prices and availability",
        "Each producer is responsible for the accuracy, legality and timeliness of their shop profile, descriptions, photographs, ingredients or allergens where applicable, prices, units, availability (available, upcoming or sold out) and pickup hours. AI-generated photo suggestions and automated translations powered by Google Gemini are informational only and must be checked before publishing or reserving.",
      ],
      [
        "4. Reservations, collections, cancellations and complaints",
        "A reservation on UZTA requests that selected items be set aside for collection during the chosen slot, subject to actual availability. It does not constitute an online payment. Cancellations follow the order status and options shown in the app. Any issue regarding quality, quantity, final price or pickup should first be addressed between buyer and producer through order messaging or the provided contact, while still allowing users to report technical issues or abuse to UZTA [pending legal review: exact contractual effect of reservations and no-show rules].",
      ],
      [
        "5. No payment processing by UZTA",
        "UZTA does not currently process bank cards, transfers or online payments. Displayed totals and Euros/Eusko preferences are informational; actual payment is agreed and completed directly between buyer and producer outside the platform. If payment services or commissions above 0% are introduced in the future, these terms must undergo legal review and advance notice before activation.",
      ],
      [
        "6. Responsibilities of producers and buyers",
        "Producers must comply with all tax, health, labelling, food-safety, traceability and consumer-protection rules applicable to their activity and territory. Buyers agree to review product details, respect reserved pickup slots and cancel as early as possible when unable to attend. [Pending legal review: exact scope of intermediary liability and verification duties.]",
      ],
      [
        "7. User content and intellectual property",
        "Users retain ownership of the text, photographs and reviews they submit and confirm they hold the necessary rights or permissions to share them on UZTA. Unlawful, misleading, defamatory or infringing content is prohibited. By publishing content, users authorize its technical display on the platform and automated translation where needed to support available languages.",
      ],
      [
        "8. Platform operation and potential interruptions",
        "UZTA may update, modify, restrict or temporarily suspend features for maintenance, security, development or outages affecting external providers (such as hosting, database, mapping or AI services). While stable operation is sought, uninterrupted or completely error-free availability cannot be guaranteed. [Pending legal review: scope of disclaimers and statutory guarantees.]",
      ],
      [
        "9. Contact and incident handling",
        "For technical issues, usage questions or reports of abusive content, the current contact is uzta.app@gmail.com. [To be completed before launch: postal address, legal identification and, if applicable, support hours or extra channels.]",
      ],
      [
        "10. Governing law and dispute resolution",
        "[Mandatory legal review before launch: establish governing law, competent courts, mandatory consumer protections and, where applicable, consumer mediation mechanisms for France and Spain. This draft does not establish any definitive jurisdiction or binding legal clause.]",
      ],
    ],
  },
  eu: {
    title: "Erabilera baldintzak",
    updated: "Zirriborroaren eguneratze-data",
    draftBanner:
      "LEGE-BERRIKUSPENAREN ZAIN DAGOEN PROPOSAMENA. Baldintza hauek ez daude legalki onartuta eta ez dute aholkularitza profesionala ordezkatzen UZTA publikoari ireki aurretik.",
    privacyLinkLabel: "Ikusi Pribatutasun-politika",
    pendingTitle:
      "Argitaratu aurretik lege-berrikuspena behar duten datu eta puntuak",
    pendingItems: [
      "Titularraren edo enpresaren nortasun juridiko osoa (forma juridikoa, legezko izena edo sozietate-izena, hala dagokionean).",
      "Posta-helbidea eta, hala dagokionean, erregistro- edo zerga-identifikazio zenbakia.",
      "Laguntzarako kanal osagarri ofiziala (telefonoa edo formularioa) eta arreta-ordutegia, gaitzen bada.",
      "Kontratu aurreko informazio-, kontsumo- eta atzera egiteko eskubidearen betebeharren berrikuspena (produktu galkorrentzako salbuespenak barne) Frantzian eta Espainian.",
      "Kontsumoko bitartekaritza izendatu behar den aztertzea, baita gatazkak ebazteko eta eskumena zehazteko klausulak ere.",
      "Erantzukizun-mugen, edukiak moderatzeko prozeduren eta etorkizuneko komisio edo ordainketen balidazioa.",
    ],
    sections: [
      [
        "1. UZTAren izaera eta helburua",
        "UZTA tokiko ekoizleak eta saltzaileak inguruko erosleekin harremanetan jartzeko plataforma digitala da, produktuak ezagutzeko eta bertatik bertarako bilketarako erreserbak koordinatzeko. UZTAk ez ditu argitaratutako produktuak ekoizten, biltegiratzen, saltzen, osasun-bermatzen edo garraiatzen. Salerosketa-harremana, gertatzen denean, zuzenean eroslearen eta ekoizlearen artean ezartzen da.",
      ],
      [
        "2. Erregistroa, kontuak eta erabiltzaileen erantzukizunak",
        "Katalogo publikoa konturik gabe ikus daiteke. Gogokoak gordetzeko, erreserbak egiteko, eskaerari lotutako mezuak bidaltzeko edo ekoizle gisa eskaera egiteko kontu bat behar da. Erabiltzaile bakoitzak datu egiazkoak eman, kredentzialak isilpean gorde eta plataforma legez eta errespetuz erabili behar du. Ekoizle-kontuek aurretiazko onarpena behar dute. UZTAk sarbidea eten edo muga dezake erabilera gehiegizkoa, iruzurrezkoa edo baldintza hauen aurkakoa bada [lege-berrikuspenaren zain: jakinarazpen- eta errekurtso-prozedura].",
      ],
      [
        "3. Produktuen, prezioen eta eskuragarritasunaren zehaztasuna",
        "Ekoizle bakoitza da bere denda-fitxaren, deskribapenen, argazkien, osagai edo alergenoen (hala dagokionean), prezioen, unitateen, eskuragarritasunaren (eskuragarri, laster edo agortuta) eta bilketa-ordutegien egiazkotasun, legezkotasun eta eguneraketaren arduraduna. Argazkietatik AA bidez sortutako iradokizunak eta Google Geminiren bidezko itzulpen automatikoak orientagarriak baino ez dira, eta argitaratu edo erreserbatu aurretik egiaztatu behar dira.",
      ],
      [
        "4. Erreserbak, bilketak, ezeztatzeak eta erreklamazioak",
        "Uztako erreserba batek aukeratutako produktuak zehaztutako tartean biltzeko gordetzeko eskaera egiten du, benetako eskuragarritasunaren arabera. Ez du berez online ordainketarik ekartzen. Ezeztatzeak eskaeraren egoeraren eta aplikazioan erakusten diren aukeren araberakoak dira. Kalitateari, kopuruari, azken prezioari edo bilketari buruzko edozein gorabehera lehenik eroslearen eta ekoizlearen artean argitu behar da eskaerako mezularitzaren bidez edo emandako kontaktuan, arazo teknikoak edo abusuak UZTAri jakinarazteko aukera kaltetu gabe [lege-berrikuspenaren zain: erreserbaren eragin kontratuala eta ez agertzearen arauak].",
      ],
      [
        "5. UZTAk ez du ordainketarik prozesatzen",
        "Une honetan UZTAk ez ditu banku-txartelak, transferentziak edo online ordainketak prozesatzen. Erakutsitako zenbatekoak eta Euro/Eusko lehentasuna informatiboak dira; benetako ordainketa zuzenean eroslearen eta ekoizlearen artean adosten eta egiten da plataformatik kanpo. Etorkizunean ordainketa-zerbitzuak edo % 0tik gorako komisioak gehitzen badira, baldintza hauek legalki berrikusi eta aldez aurretik jakinarazi beharko dira.",
      ],
      [
        "6. Ekoizleen eta erosleen erantzukizunak",
        "Ekoizleek beren jarduerari eta lurraldeari dagozkien zerga-, osasun-, etiketatze-, elikagai-segurtasun-, trazabilitate- eta kontsumitzaileen babes-arauak bete behar dituzte. Erosleek produktu bakoitzaren xehetasunak berrikusteko, erreserbatutako bilketa-tarteak errespetatzeko eta ezeztatzeak ahalik eta lehen jakinarazteko konpromisoa hartzen dute. [Lege-berrikuspenaren zain: bitartekariaren erantzukizun-esparru zehatza eta egiaztapen-betebeharrak.]",
      ],
      [
        "7. Argitaratutako edukiak eta jabetza intelektuala",
        "Erabiltzaileek argitaratzen dituzten testu, argazki eta balorazioen jabetza mantentzen dute, eta UZTAren bidez partekatzeko beharrezko eskubide edo baimenak dituztela adierazten dute. Debekatuta dago eduki legez kanpoko, engainagarri, difamatorio edo hirugarrenen eskubideak urratzen dituena argitaratzea. Edukia argitaratzean, erabiltzaileak plataforman teknikoki erakustea eta eskuragarri dauden hizkuntzetara automatikoki itzultzea baimentzen du, hala dagokionean.",
      ],
      [
        "8. Plataformaren funtzionamendua eta etenaldi posibleak",
        "UZTAk zenbait funtzio eguneratu, aldatu, mugatu edo aldi baterako eten ditzake mantentze-lanengatik, segurtasunagatik, proiektuaren bilakaeragatik edo kanpoko hornitzaileen gorabeherengatik (ostatatzea, datu-basea, mapak edo AA). Funtzionamendu egonkorra bilatzen den arren, ezin da etenik gabeko edo erabateko akatsik gabeko erabilgarritasuna bermatu. [Lege-berrikuspenaren zain: bazterketen eta legezko bermeen irismena.]",
      ],
      [
        "9. Kontaktua eta gorabeheren kudeaketa",
        "Arazo teknikoetarako, erabilerari buruzko zalantzetarako edo eduki desegokiak jakinarazteko, egungo kontaktua uzta.app@gmail.com da. [Argitaratu aurretik osatzeke: posta-helbidea, legezko identifikazioa eta, hala dagokionean, ordutegia edo laguntza-kanal osagarria.]",
      ],
      [
        "10. Legeria aplikagarria eta gatazken ebazpena",
        "[Lege-berrikuspen nahitaezkoa argitaratu aurretik: zehaztu aplikatu beharreko legeria, auzitegi eskudunak, kontsumitzaileen nahitaezko bermeak eta, hala dagokionean, Frantziako eta Espainiako kontsumoko bitartekaritza-mekanismoa. Zirriborro honek ez du behin betiko jurisdikzio edo klausula juridikorik ezartzen.]",
      ],
    ],
  },
};
