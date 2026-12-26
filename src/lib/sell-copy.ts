import type { Language } from "./language";
import type { AcceptanceKey } from "./sell-application";

export type SellCopy = {
  pageTitle: string;
  navLabel: string;
  homeCtaTitle: string;
  homeCtaText: string;
  homeCtaButton: string;
  eyebrow: string;
  heroTitle: string;
  heroLead: string;
  heroApplyCta: string;
  heroCompareCta: string;
  draftBanner: string;
  whatIsTitle: string;
  whatIsBody: string;
  benefitsTitle: string;
  benefits: [string, string][];
  howTitle: string;
  howSteps: [string, string][];
  modalitiesTitle: string;
  modalitiesLead: string;
  legalAdmissionNote: string;
  pro: {
    badge: string;
    title: string;
    rateLabel: string;
    summary: string;
    examplesTitle: string;
    examples: string[];
    legalReqsTitle: string;
    legalReqs: string[];
    uztaReqsTitle: string;
    uztaReqs: string[];
    cta: string;
  };
  priv: {
    badge: string;
    title: string;
    rateLabel: string;
    summary: string;
    examplesTitle: string;
    examples: string[];
    excludedTitle: string;
    excludedText: string;
    legalReqsTitle: string;
    legalReqs: string[];
    uztaReqsTitle: string;
    uztaReqs: string[];
    cta: string;
  };
  commissionsTitle: string;
  commissionsLead: string;
  commissionsNote: string;
  approvalTitle: string;
  approvalLead: string;
  approvalStates: {
    key: "pending" | "needs_info" | "approved" | "rejected" | "suspended";
    label: string;
    description: string;
    availability: "active" | "planned";
  }[];
  approvalActiveTag: string;
  approvalPlannedTag: string;
  approvalPrivateNote: string;
  responsibilityTitle: string;
  responsibilityDraftTag: string;
  responsibilityIntro: string;
  responsibilityItems: string[];
  responsibilityIncident: string;
  responsibilityModeration: string;
  responsibilityLegalNote: string;
  formTitle: string;
  formLead: string;
  formFields: {
    modeLabel: string;
    modePro: string;
    modePrivate: string;
    fullName: string;
    farmNamePro: string;
    farmNamePrivate: string;
    email: string;
    phone: string;
    municipality: string;
    activity: string;
    activityProPlaceholder: string;
    activityPrivatePlaceholder: string;
    products: string;
    productsProPlaceholder: string;
    productsPrivatePlaceholder: string;
    description: string;
    surplusJustification: string;
    surplusHint: string;
    website: string;
    documentationPro: string;
    documentationPrivate: string;
    documentationHint: string;
    docsPrivacyWarning: string;
    acceptanceTitle: string;
    acceptanceVersionLabel: string;
    acceptances: Record<AcceptanceKey, string>;
    submitButton: string;
    submittingButton: string;
    persistenceNote: string;
    demoNote: string;
    demoSuccess: string;
    signedOutNote: string;
    signedOutLink: string;
    serverSuccess: string;
    serverError: string;
    validationError: string;
    fieldErrors: Record<string, string>;
    existingStatus: {
      pendingTitle: string;
      pendingBody: string;
      approvedTitle: string;
      approvedBody: string;
      approvedLink: string;
      rejectedNotice: string;
      revokedTitle: string;
      revokedBody: string;
    };
    approvalsDisabledNote: string;
  };
  faqTitle: string;
  faq: [string, string][];
  contactTitle: string;
  contactText: string;
  termsLink: string;
  privacyLink: string;
};

export const sellCopy: Record<Language, SellCopy> = {
  es: {
    pageTitle: "Vender en UZTA",
    navLabel: "Vender en UZTA",
    homeCtaTitle: "¿Vendes productos locales?",
    homeCtaText:
      "Profesionales (3 % previsto) y particulares con excedentes (5 % previsto). Revisión manual antes de publicar.",
    homeCtaButton: "Ver requisitos y solicitar acceso",
    eyebrow: "Incorporación de vendedores",
    heroTitle: "Vende tu producto local directamente en tu zona",
    heroLead:
      "UZTA conecta explotaciones profesionales y pequeños huertos con excedentes con compradores cercanos. Toda cuenta vendedora pasa por revisión manual antes de publicar.",
    heroApplyCta: "Solicitar acceso",
    heroCompareCta: "Ver modalidades y comisiones",
    draftBanner:
      "Borrador pendiente de revisión jurídica en Francia y España. Los requisitos definitivos, las comisiones y el tratamiento de datos pueden ajustarse antes del lanzamiento público.",
    whatIsTitle: "¿Qué es UZTA?",
    whatIsBody:
      "Una plataforma digital de cercanía pensada para descubrir productos locales y coordinar reservas con recogida presencial directamente con quien los produce. Sin envíos masivos ni intermediarios comerciales.",
    benefitsTitle: "¿Qué ofrece a los vendedores?",
    benefits: [
      [
        "Escaparate local",
        "Tu ficha pública muestra tus productos, ubicación, horarios y historia ante compradores cercanos.",
      ],
      [
        "Reservas ordenadas",
        "Recibe solicitudes con cantidad, precio orientativo y franja de recogida para evitar desperdicio.",
      ],
      [
        "Control del stock",
        "Actualiza disponibilidad (disponible, próximamente o agotado) y retira productos cuando lo necesites.",
      ],
      [
        "Trato directo",
        "Coordina la recogida y resuelve dudas directamente con el comprador, en ES, FR, EN y EU.",
      ],
    ],
    howTitle: "¿Cómo funciona la plataforma?",
    howSteps: [
      [
        "1. Solicitas acceso",
        "Eliges tu modalidad, describes tu producción, indicas la documentación disponible y aceptas las condiciones.",
      ],
      [
        "2. Revisión manual",
        "El equipo de UZTA verifica la información. Ninguna solicitud concede permiso automático para vender.",
      ],
      [
        "3. Publicas y organizas",
        "Una vez aprobado, creas tu tienda, publicas productos con stock y defines tus franjas de recogida.",
      ],
      [
        "4. Reserva y entrega",
        "El comprador reserva, recoges la preparación y el pago se realiza directamente en la entrega.",
      ],
    ],
    modalitiesTitle: "Dos modalidades de vendedores",
    modalitiesLead:
      "Diferenciamos la actividad profesional de la cesión ocasional de excedentes de huertos particulares.",
    legalAdmissionNote:
      "La admisión siempre estará sujeta al cumplimiento de los requisitos legales aplicables en Francia o España según la actividad y el territorio.",
    pro: {
      badge: "Profesional",
      title: "Productores profesionales",
      rateLabel: "3 % previsto",
      summary:
        "Agricultores, ganaderos, apicultores y explotaciones que producen alimentos como actividad profesional.",
      examplesTitle: "Quién encaja en esta modalidad",
      examples: [
        "Explotaciones agrícolas y ganaderas",
        "Apicultores, queserías y obradores propios",
        "Productores locales con actividad declarada",
      ],
      legalReqsTitle: "Requisitos legales aplicables (orientativo)",
      legalReqs: [
        "Cumplimiento de la normativa fiscal, sanitaria, alimentaria y de trazabilidad aplicable a su actividad.",
        "Obligaciones de etiquetado, información de alérgenos y protección de consumidores vigentes.",
      ],
      uztaReqsTitle: "Información que UZTA solicita para verificar",
      uztaReqs: [
        "Identificación del responsable y de la explotación",
        "Ubicación, actividad y detalle de los productos",
        "Descripción de la documentación disponible según la actividad",
      ],
      cta: "Elegir modalidad profesional",
    },
    priv: {
      badge: "Particular",
      title: "Particulares con excedentes",
      rateLabel: "5 % previsto",
      summary:
        "Exclusivamente personas con huertos o pequeñas producciones propias que ocasionalmente generan excedentes y quieren darles salida.",
      examplesTitle: "Condiciones obligatorias",
      examples: [
        "Solo productos de tu propia producción",
        "Excedentes reales y ocasionales",
        "No producir para desarrollar una actividad comercial habitual",
        "Prohibido comprar a terceros para revender",
        "Inicialmente solo frutas, verduras y hortalizas frescas sin transformar",
      ],
      excludedTitle: "Productos excluidos inicialmente",
      excludedText:
        "Huevos, miel, conservas, lácteos, carne y otros productos con requisitos sanitarios específicos quedan excluidos de esta modalidad hasta una revisión posterior.",
      legalReqsTitle: "Requisitos legales aplicables (orientativo)",
      legalReqs: [
        "Respeto de la normativa fiscal, sanitaria y de venta ocasional aplicable en Francia o España.",
        "Cumplimiento de los límites legales para particulares sin actividad profesional registrada.",
      ],
      uztaReqsTitle: "Información que UZTA solicita para verificar",
      uztaReqs: [
        "Identificación personal y ubicación del huerto o lugar de cultivo",
        "Descripción de lo que cultivas",
        "Justificación razonable de que son excedentes propios y controles adicionales para descartar reventa",
      ],
      cta: "Elegir modalidad particular",
    },
    commissionsTitle: "Comisiones previstas",
    commissionsLead:
      "Condiciones económicas previstas cuando el sistema comercial esté aprobado y activado:",
    commissionsNote:
      "Todavía no existe un sistema automático de cobro ni de liquidación de comisiones. Actualmente UZTA no procesa pagos en línea y el importe se acuerda directamente entre comprador y vendedor en la recogida. Antes de activar comisiones efectivas se definirá y comunicará el sistema de cálculo y liquidación, previa revisión jurídica.",
    approvalTitle: "Aprobación manual obligatoria",
    approvalLead:
      "Todas las cuentas vendedoras requieren validación humana antes de poder publicar productos o recibir reservas. Ninguna solicitud concede permisos automáticos.",
    approvalStates: [
      {
        key: "pending",
        label: "Pendiente",
        description: "Solicitud recibida, en espera de revisión por el equipo.",
        availability: "active",
      },
      {
        key: "needs_info",
        label: "Necesita información adicional",
        description:
          "Falta algún detalle o aclaración para completar la verificación.",
        availability: "planned",
      },
      {
        key: "approved",
        label: "Aprobado",
        description: "Cuenta autorizada para crear su tienda y publicar.",
        availability: "active",
      },
      {
        key: "rejected",
        label: "Rechazado",
        description:
          "No cumple los criterios actuales. Se puede volver a solicitar si cambia la situación.",
        availability: "active",
      },
      {
        key: "suspended",
        label: "Suspendido",
        description:
          "Permiso detenido temporalmente por incidencia, revisión o incumplimiento.",
        availability: "planned",
      },
    ],
    approvalActiveTag: "Activo hoy en Supabase",
    approvalPlannedTag: "Previsto (requiere migración)",
    approvalPrivateNote:
      "Las solicitudes de particulares pasan por controles adicionales para comprobar que se trata exclusivamente de excedentes frescos de producción propia y descartar la reventa. En el esquema actual de Supabase, los estados activos son Pendiente, Aprobado, Rechazado y Revocado.",
    responsibilityTitle: "Responsabilidad sobre los productos",
    responsibilityDraftTag:
      "Borrador pendiente de revisión jurídica en Francia y España",
    responsibilityIntro:
      "UZTA es una plataforma digital intermediaria que conecta vendedores y compradores. UZTA no produce, cultiva, transforma, manipula, almacena, envasa, transporta ni inspecciona físicamente los productos ofrecidos.",
    responsibilityItems: [
      "Procedencia de los productos.",
      "Calidad y seguridad.",
      "Conservación y manipulación.",
      "Información facilitada al comprador.",
      "Composición y alérgenos.",
      "Cumplimiento de la normativa alimentaria.",
      "Preparación y entrega.",
      "Daños o perjuicios derivados de sus productos, en la medida en que legalmente le corresponda.",
    ],
    responsibilityIncident:
      "El vendedor debe comunicar inmediatamente cualquier incidencia, riesgo sanitario o retirada de productos.",
    responsibilityModeration:
      "UZTA podrá retirar publicaciones, suspender productos o bloquear cuentas cuando existan indicios de incumplimiento o riesgos para los compradores.",
    responsibilityLegalNote:
      "Estas cláusulas tienen carácter informativo y de borrador: no pretenden excluir las responsabilidades legales propias que pudieran corresponder a UZTA conforme a la normativa aplicable.",
    formTitle: "Formulario de solicitud",
    formLead:
      "Completa los datos según tu modalidad. Los campos se adaptan automáticamente.",
    formFields: {
      modeLabel: "Modalidad",
      modePro: "Productor profesional (3 % previsto)",
      modePrivate: "Particular con excedentes (5 % previsto)",
      fullName: "Nombre y apellidos",
      farmNamePro: "Nombre de la explotación o marca",
      farmNamePrivate: "Nombre del huerto o espacio (opcional)",
      email: "Correo electrónico",
      phone: "Teléfono de contacto",
      municipality: "Municipio y ubicación",
      activity: "Actividad",
      activityProPlaceholder: "Ej.: Horticultura, apicultura, quesería…",
      activityPrivatePlaceholder: "Ej.: Huerto familiar, frutales domésticos…",
      products: "Productos que deseas ofrecer",
      productsProPlaceholder: "Ej.: Tomates, miel, queso de oveja, pan…",
      productsPrivatePlaceholder:
        "Solo frutas, verduras y hortalizas frescas sin transformar",
      description: "Descripción de tu producción",
      surplusJustification:
        "Justificación de producción propia y excedentes reales",
      surplusHint:
        "Explica brevemente el tamaño de tu huerto, la época de excedente y por qué se trata de una salida ocasional sin reventa.",
      website: "Página web o redes sociales (opcional)",
      documentationPro: "Documentación disponible para verificar tu actividad",
      documentationPrivate:
        "Información adicional para verificar que no hay reventa",
      documentationHint:
        "No inventamos documentos universales: indica aquí qué acreditaciones o pruebas puedes aportar según tu caso (por ejemplo, registro de explotación, ficha profesional o fotos del huerto).",
      docsPrivacyWarning:
        "Por seguridad, no incluyas ni envíes todavía documentos de identidad escaneados ni datos bancarios. Cuando se habilite un canal privado en Supabase se te indicará si hace falta aportar alguno.",
      acceptanceTitle: "Aceptación expresa obligatoria",
      acceptanceVersionLabel: "Versión del borrador",
      acceptances: {
        truthful: "Declaro que toda la información proporcionada es verdadera.",
        meetsRequirements:
          "Declaro que cumplo los requisitos de la modalidad seleccionada.",
        productResponsibility:
          "Asumo la responsabilidad sobre los productos que ofrezco.",
        legalCompliance:
          "Declaro cumplir la normativa legal, fiscal y alimentaria aplicable a mi actividad.",
        understandsPlatform:
          "Conozco el funcionamiento de UZTA como plataforma intermediaria de reservas y recogida directa.",
        acceptsCommission:
          "Acepto la comisión prevista correspondiente a mi modalidad: {rate} % (aún sin cobro automático).",
        understandsHandling:
          "Conozco mis obligaciones de preparación, conservación, información de alérgenos y entrega.",
      },
      submitButton: "Enviar solicitud de incorporación",
      submittingButton: "Enviando solicitud…",
      persistenceNote:
        "En la versión actual de Supabase se envían los datos esenciales de la solicitud (actividad, localidad, modalidad, productos, justificación, documentación indicada y registro de aceptación) a la cola de revisión manual existente. El teléfono, el correo adicional de contacto, la subida de archivos y los nuevos estados esperan autorización de una migración de base de datos.",
      demoNote:
        "Estás en modo demostración. Puedes probar y validar el formulario, pero no se guardará nada en el servidor ni se concederá ningún permiso.",
      demoSuccess:
        "Formulario validado en modo demostración. No se ha guardado ninguna solicitud ni concedido acceso de vendedor; el envío real requiere iniciar sesión en tu cuenta de UZTA.",
      signedOutNote:
        "Para enviar una solicitud real necesitas iniciar sesión con tu cuenta de UZTA.",
      signedOutLink: "Iniciar sesión en Perfil",
      serverSuccess:
        "Solicitud enviada a la cola de revisión manual. Ningún permiso se activa hasta que administración la apruebe.",
      serverError:
        "No se pudo enviar la solicitud. Comprueba tu conexión e inténtalo de nuevo.",
      validationError:
        "Revisa los campos obligatorios y marca todas las casillas de aceptación expresa.",
      fieldErrors: {
        fullName: "Indica tu nombre y apellidos.",
        farmName: "Indica el nombre de la explotación.",
        email: "Introduce un correo electrónico válido.",
        phone: "Introduce un teléfono de contacto válido.",
        municipality: "Indica el municipio y la ubicación.",
        activity: "Indica tu actividad.",
        products: "Indica qué productos deseas ofrecer.",
        description: "Describe tu producción (mínimo 10 caracteres).",
        surplusJustification:
          "Explica por qué son excedentes propios (mínimo 10 caracteres).",
        website: "La URL debe empezar por http:// o https://.",
        documentation: "Indica cómo puedes verificar tu actividad o huerto.",
        acceptances:
          "Debes aceptar expresamente las siete declaraciones antes de enviar.",
      },
      existingStatus: {
        pendingTitle: "Tu solicitud está pendiente de aprobación",
        pendingBody:
          "El equipo de UZTA la revisará manualmente. No necesitas enviar otra solicitud.",
        approvedTitle: "Tu cuenta ya está aprobada para vender",
        approvedBody:
          "Puedes gestionar tu tienda, productos y franjas de recogida desde tu panel.",
        approvedLink: "Ir a mi panel",
        rejectedNotice:
          "Tu solicitud anterior fue rechazada. Puedes actualizar la información y enviar una nueva.",
        revokedTitle: "Tu permiso de vendedor está revocado o suspendido",
        revokedBody:
          "Por el momento no puedes enviar una nueva solicitud. Contacta con administración para aclaraciones.",
      },
      approvalsDisabledNote:
        "El envío de solicitudes no está habilitado en este entorno.",
    },
    faqTitle: "Preguntas frecuentes",
    faq: [
      [
        "¿Quién puede vender en UZTA?",
        "Productores profesionales (agricultores, ganaderos, apicultores y explotaciones alimentarias) y particulares con huertos propios que tengan excedentes reales y ocasionales de frutas, verduras y hortalizas frescas sin transformar.",
      ],
      [
        "¿Cómo solicito incorporarme?",
        "Rellena el formulario de esta página con tu modalidad, producción, ubicación y aceptación expresa. Necesitarás una cuenta de UZTA para enviarla.",
      ],
      [
        "¿Cuánto cuesta vender?",
        "Las condiciones económicas previstas son del 3 % para profesionales y del 5 % para particulares. Todavía no existe un sistema automático de cobro ni de liquidación.",
      ],
      [
        "¿Cómo se aprueba una solicitud?",
        "Todas las solicitudes se revisan manualmente por el equipo de UZTA. Las cuentas de particulares tienen comprobaciones adicionales para descartar la reventa.",
      ],
      [
        "¿Puedo vender productos que no produzco?",
        "No. En particular, la modalidad de particulares prohíbe expresamente comprar a terceros para revender y solo admite producción propia fresca sin transformar.",
      ],
      [
        "¿Cómo funcionan las reservas?",
        "El comprador elige productos y franja horaria de recogida. La reserva solicita apartar esas cantidades; no constituye un pago en línea.",
      ],
      [
        "¿Quién prepara y entrega los productos?",
        "El propio vendedor prepara, conserva y entrega los productos al comprador en la franja y el lugar acordados.",
      ],
      [
        "¿Quién responde si un producto está en mal estado?",
        "El vendedor responde por la calidad, seguridad, conservación, información y daños derivados de sus productos en la medida en que legalmente le corresponda, y debe avisar de inmediato ante cualquier incidencia o riesgo.",
      ],
      [
        "¿Qué ocurre si un pedido se cancela?",
        "La reserva pasa a estado cancelado y el stock se restaura según el estado real de disponibilidad del producto.",
      ],
      [
        "¿Cómo puedo darme de baja?",
        "Puedes retirar tus productos desde tu panel y solicitar la baja de tu cuenta vendedora escribiendo a uzta.app@gmail.com.",
      ],
    ],
    contactTitle: "Contacto con UZTA",
    contactText:
      "Si tienes dudas sobre requisitos, modalidades o el estado de tu solicitud, escríbenos a:",
    termsLink: "Consultar Condiciones de uso (borrador)",
    privacyLink: "Consultar Política de privacidad",
  },
  fr: {
    pageTitle: "Vendre sur UZTA",
    navLabel: "Vendre sur UZTA",
    homeCtaTitle: "Vous vendez des produits locaux ?",
    homeCtaText:
      "Professionnels (3 % prévu) et particuliers avec surplus (5 % prévu). Validation manuelle avant publication.",
    homeCtaButton: "Voir les conditions et demander l’accès",
    eyebrow: "Inscription des vendeurs",
    heroTitle: "Vendez votre production locale directement près de chez vous",
    heroLead:
      "UZTA met en relation les exploitations professionnelles et les petits potagers ayant des surplus avec des acheteurs proches. Chaque compte vendeur fait l’objet d’une validation manuelle.",
    heroApplyCta: "Faire une demande",
    heroCompareCta: "Voir les modalités et commissions",
    draftBanner:
      "Projet en attente de relecture juridique en France et en Espagne. Les conditions définitives, les commissions et le traitement des données pourront être ajustés avant l’ouverture publique.",
    whatIsTitle: "Qu’est-ce qu’UZTA ?",
    whatIsBody:
      "Une plateforme numérique de proximité pour découvrir des produits locaux et organiser des réservations avec retrait sur place directement auprès de ceux qui les produisent.",
    benefitsTitle: "Ce qu’UZTA offre aux vendeurs",
    benefits: [
      [
        "Vitrine locale",
        "Votre fiche publique présente vos produits, votre localité, vos horaires et votre activité aux acheteurs proches.",
      ],
      [
        "Réservations organisées",
        "Recevez des demandes avec quantité, prix indicatif et créneau de retrait pour limiter le gaspillage.",
      ],
      [
        "Maîtrise du stock",
        "Mettez à jour la disponibilité (disponible, prochainement ou épuisé) et retirez un produit à tout moment.",
      ],
      [
        "Contact direct",
        "Organisez le retrait et répondez aux questions directement avec l’acheteur en ES, FR, EN et EU.",
      ],
    ],
    howTitle: "Comment fonctionne la plateforme ?",
    howSteps: [
      [
        "1. Demande d’accès",
        "Vous choisissez votre modalité, décrivez votre production, indiquez les justificatifs disponibles et acceptez les conditions.",
      ],
      [
        "2. Validation manuelle",
        "L’équipe UZTA vérifie les informations. Aucune demande n’ouvre automatiquement le droit de vendre.",
      ],
      [
        "3. Publication",
        "Une fois approuvé, vous créez votre boutique, publiez vos produits avec stock et définissez vos créneaux.",
      ],
      [
        "4. Réservation et retrait",
        "L’acheteur réserve, vous préparez la commande et le règlement s’effectue directement lors du retrait.",
      ],
    ],
    modalitiesTitle: "Deux modalités de vendeurs",
    modalitiesLead:
      "Nous distinguons l’activité professionnelle de la cession occasionnelle de surplus de jardins particuliers.",
    legalAdmissionNote:
      "L’admission reste toujours soumise au respect des obligations légales applicables en France ou en Espagne selon l’activité et le territoire.",
    pro: {
      badge: "Professionnel",
      title: "Producteurs professionnels",
      rateLabel: "3 % prévu",
      summary:
        "Agriculteurs, éleveurs, apiculteurs et exploitations produisant des denrées alimentaires à titre professionnel.",
      examplesTitle: "Qui correspond à cette modalité",
      examples: [
        "Exploitations agricoles et d’élevage",
        "Apiculteurs, fromageries et ateliers propres",
        "Producteurs locaux ayant une activité déclarée",
      ],
      legalReqsTitle: "Obligations légales applicables (indicatif)",
      legalReqs: [
        "Respect des règles fiscales, sanitaires, alimentaires et de traçabilité propres à l’activité.",
        "Obligations d’étiquetage, d’information sur les allergènes et de protection des consommateurs.",
      ],
      uztaReqsTitle: "Informations demandées par UZTA pour vérifier",
      uztaReqs: [
        "Identification du responsable et de l’exploitation",
        "Localité, activité et description des produits",
        "Description des justificatifs disponibles selon l’activité",
      ],
      cta: "Choisir la modalité professionnelle",
    },
    priv: {
      badge: "Particulier",
      title: "Particuliers avec surplus",
      rateLabel: "5 % prévu",
      summary:
        "Exclusivement des personnes disposant d’un potager ou d’une petite production propre générant occasionnellement des surplus.",
      examplesTitle: "Conditions obligatoires",
      examples: [
        "Uniquement des produits de votre propre production",
        "Surplus réels et occasionnels",
        "Ne pas produire pour exercer une activité commerciale habituelle",
        "Interdiction d’acheter à des tiers pour revendre",
        "Initialement uniquement fruits et légumes frais non transformés",
      ],
      excludedTitle: "Produits initialement exclus",
      excludedText:
        "Œufs, miel, conserves, produits laitiers, viande et autres denrées soumises à des exigences spécifiques sont exclus de cette modalité jusqu’à réexamen ultérieur.",
      legalReqsTitle: "Obligations légales applicables (indicatif)",
      legalReqs: [
        "Respect des règles fiscales, sanitaires et de vente occasionnelle applicables en France ou en Espagne.",
        "Respect des limites légales applicables aux particuliers non professionnels.",
      ],
      uztaReqsTitle: "Informations demandées par UZTA pour vérifier",
      uztaReqs: [
        "Identification personnelle et localisation du potager ou lieu de culture",
        "Description de vos cultures",
        "Justification raisonnable de surplus propres et vérifications complémentaires contre la revente",
      ],
      cta: "Choisir la modalité particulier",
    },
    commissionsTitle: "Commissions prévues",
    commissionsLead:
      "Conditions économiques envisagées lorsque le cadre commercial aura été validé et activé :",
    commissionsNote:
      "Il n’existe pas encore de système automatique de prélèvement ou de règlement des commissions. UZTA ne traite actuellement aucun paiement en ligne et le règlement a lieu directement entre l’acheteur et le vendeur au retrait. Le mode de calcul et de règlement sera défini et communiqué après validation juridique.",
    approvalTitle: "Approbation manuelle obligatoire",
    approvalLead:
      "Tous les comptes vendeurs nécessitent une validation humaine avant de publier des produits ou de recevoir des réservations. Aucune autorisation n’est accordée automatiquement.",
    approvalStates: [
      {
        key: "pending",
        label: "En attente",
        description: "Demande reçue, en cours de file d’examen par l’équipe.",
        availability: "active",
      },
      {
        key: "needs_info",
        label: "Informations complémentaires requises",
        description:
          "Un détail ou une précision manque pour finaliser la vérification.",
        availability: "planned",
      },
      {
        key: "approved",
        label: "Approuvé",
        description: "Compte autorisé à créer sa boutique et publier.",
        availability: "active",
      },
      {
        key: "rejected",
        label: "Refusé",
        description:
          "Ne remplit pas les critères actuels. Une nouvelle demande reste possible.",
        availability: "active",
      },
      {
        key: "suspended",
        label: "Suspendu",
        description:
          "Autorisation suspendue temporairement pour incident, contrôle ou manquement.",
        availability: "planned",
      },
    ],
    approvalActiveTag: "Actif dans Supabase",
    approvalPlannedTag: "Prévu (migration requise)",
    approvalPrivateNote:
      "Les demandes de particuliers font l’objet de contrôles supplémentaires pour confirmer qu’il s’agit uniquement de surplus frais de production propre et écarter la revente. Dans le schéma Supabase actuel, les statuts actifs sont En attente, Approuvé, Refusé et Révoqué.",
    responsibilityTitle: "Responsabilité relative aux produits",
    responsibilityDraftTag:
      "Projet en attente de relecture juridique en France et en Espagne",
    responsibilityIntro:
      "UZTA est une plateforme numérique intermédiaire mettant en relation vendeurs et acheteurs. UZTA ne produit, ne cultive, ne transforme, ne manipule, ne stocke, ne conditionne, ne transporte et n’inspecte pas physiquement les produits proposés.",
    responsibilityItems: [
      "Origine des produits.",
      "Qualité et sécurité.",
      "Conservation et manipulation.",
      "Informations fournies à l’acheteur.",
      "Composition et allergènes.",
      "Respect de la réglementation alimentaire.",
      "Préparation et remise.",
      "Dommages ou préjudices causés par leurs produits, dans la mesure où la loi les y soumet.",
    ],
    responsibilityIncident:
      "Le vendeur doit signaler immédiatement tout incident, risque sanitaire ou rappel de produit.",
    responsibilityModeration:
      "UZTA pourra retirer des annonces, suspendre des produits ou bloquer des comptes en cas d’indice de non-conformité ou de risque pour les acheteurs.",
    responsibilityLegalNote:
      "Ces textes sont des projets informatifs : ils n’ont pas pour objet d’exclure les responsabilités légales propres pouvant incomber à UZTA selon la loi applicable.",
    formTitle: "Formulaire de demande",
    formLead:
      "Complétez les champs selon votre modalité. Le formulaire s’adapte automatiquement.",
    formFields: {
      modeLabel: "Modalité",
      modePro: "Producteur professionnel (3 % prévu)",
      modePrivate: "Particulier avec surplus (5 % prévu)",
      fullName: "Nom et prénom",
      farmNamePro: "Nom de l’exploitation ou marque",
      farmNamePrivate: "Nom du potager ou lieu (facultatif)",
      email: "Adresse e-mail",
      phone: "Téléphone de contact",
      municipality: "Commune et localisation",
      activity: "Activité",
      activityProPlaceholder: "Ex. : Maraîchage, apiculture, fromagerie…",
      activityPrivatePlaceholder: "Ex. : Potager familial, verger domestique…",
      products: "Produits que vous souhaitez proposer",
      productsProPlaceholder: "Ex. : Tomates, miel, fromage de brebis, pain…",
      productsPrivatePlaceholder:
        "Uniquement fruits et légumes frais non transformés",
      description: "Description de votre production",
      surplusJustification:
        "Justification de production propre et de surplus réels",
      surplusHint:
        "Expliquez brièvement la taille de votre potager, la période de surplus et pourquoi il s’agit d’une vente occasionnelle sans revente.",
      website: "Site web ou réseaux sociaux (facultatif)",
      documentationPro: "Justificatifs disponibles pour vérifier votre activité",
      documentationPrivate:
        "Informations complémentaires pour écarter toute revente",
      documentationHint:
        "Aucun document universel n’est inventé : indiquez ici ce que vous pouvez fournir selon votre situation (numéro/registre d’exploitation, page pro ou photos du potager).",
      docsPrivacyWarning:
        "Par sécurité, n’envoyez pas encore de pièces d’identité scannées ni de données bancaires. Lorsqu’un espace privé sécurisé sera activé dans Supabase, nous vous l’indiquerons.",
      acceptanceTitle: "Acceptation expresse obligatoire",
      acceptanceVersionLabel: "Version du projet",
      acceptances: {
        truthful: "Je déclare que toutes les informations fournies sont exactes.",
        meetsRequirements:
          "Je déclare remplir les conditions de la modalité choisie.",
        productResponsibility:
          "J’assume la responsabilité des produits que je propose.",
        legalCompliance:
          "Je déclare respecter la réglementation légale, fiscale et alimentaire applicable.",
        understandsPlatform:
          "Je connais le fonctionnement d’UZTA en tant que plateforme intermédiaire de réservations et retrait direct.",
        acceptsCommission:
          "J’accepte la commission prévue pour ma modalité : {rate} % (sans prélèvement automatique à ce jour).",
        understandsHandling:
          "Je connais mes obligations de préparation, conservation, allergènes et remise.",
      },
      submitButton: "Envoyer ma demande",
      submittingButton: "Envoi en cours…",
      persistenceNote:
        "Avec la version actuelle de Supabase, les informations essentielles de la demande (activité, commune, modalité, produits, justification, justificatifs indiqués et mention d’acceptation) sont transmises à la file de révision manuelle existante. Le téléphone, l’e-mail de contact dédié, l’envoi de fichiers et les nouveaux statuts attendent l’autorisation d’une migration.",
      demoNote:
        "Vous êtes en mode démonstration. Vous pouvez tester la validation du formulaire, mais rien ne sera enregistré sur un serveur ni aucune autorisation accordée.",
      demoSuccess:
        "Formulaire validé en mode démonstration. Aucune demande n’a été enregistrée ni aucun accès accordé ; l’envoi réel nécessite une connexion à votre compte UZTA.",
      signedOutNote:
        "Pour envoyer une vraie demande, vous devez vous connecter à votre compte UZTA.",
      signedOutLink: "Se connecter dans Profil",
      serverSuccess:
        "Demande envoyée dans la file de validation manuelle. Aucune autorisation n’est active avant approbation.",
      serverError:
        "Impossible d’envoyer la demande. Vérifiez votre connexion et réessayez.",
      validationError:
        "Vérifiez les champs obligatoires et cochez toutes les cases d’acceptation.",
      fieldErrors: {
        fullName: "Indiquez vos nom et prénom.",
        farmName: "Indiquez le nom de l’exploitation.",
        email: "Saisissez une adresse e-mail valide.",
        phone: "Saisissez un numéro de téléphone valide.",
        municipality: "Indiquez la commune et la localisation.",
        activity: "Indiquez votre activité.",
        products: "Précisez les produits proposés.",
        description: "Décrivez votre production (10 caractères minimum).",
        surplusJustification:
          "Expliquez pourquoi il s’agit de surplus propres (10 caractères minimum).",
        website: "L’URL doit commencer par http:// ou https://.",
        documentation:
          "Indiquez comment vous pouvez vérifier votre activité ou potager.",
        acceptances:
          "Vous devez accepter expressément les sept déclarations avant l’envoi.",
      },
      existingStatus: {
        pendingTitle: "Votre demande est en attente d’approbation",
        pendingBody:
          "L’équipe UZTA va l’examiner manuellement. Inutile d’en envoyer une nouvelle.",
        approvedTitle: "Votre compte est déjà approuvé pour vendre",
        approvedBody:
          "Vous pouvez gérer votre boutique, vos produits et vos créneaux depuis votre tableau de bord.",
        approvedLink: "Aller à mon tableau de bord",
        rejectedNotice:
          "Votre demande précédente a été refusée. Vous pouvez mettre à jour vos informations et en soumettre une nouvelle.",
        revokedTitle: "Votre autorisation de vendeur est révoquée ou suspendue",
        revokedBody:
          "Vous ne pouvez pas soumettre de nouvelle demande pour le moment. Contactez l’administration.",
      },
      approvalsDisabledNote:
        "L’envoi des demandes n’est pas activé dans cet environnement.",
    },
    faqTitle: "Questions fréquentes",
    faq: [
      [
        "Qui peut vendre sur UZTA ?",
        "Les producteurs professionnels (agriculteurs, éleveurs, apiculteurs, exploitations alimentaires) et les particuliers ayant un potager propre avec des surplus réels et occasionnels de fruits et légumes frais non transformés.",
      ],
      [
        "Comment demander à rejoindre UZTA ?",
        "Remplissez le formulaire de cette page en précisant votre modalité, votre production, votre localisation et votre acceptation expresse. Un compte UZTA est requis pour l’envoi.",
      ],
      [
        "Combien coûte la vente ?",
        "Les conditions économiques prévues sont de 3 % pour les professionnels et de 5 % pour les particuliers. Aucun système de prélèvement ou de règlement automatique n’est encore actif.",
      ],
      [
        "Comment une demande est-elle approuvée ?",
        "Toutes les demandes sont examinées manuellement par l’équipe UZTA. Les particuliers font l’objet de contrôles supplémentaires pour écarter la revente.",
      ],
      [
        "Puis-je vendre des produits que je ne produis pas ?",
        "Non. La modalité particuliers interdit notamment d’acheter à des tiers pour revendre et n’accepte que des produits frais non transformés issus de votre propre culture.",
      ],
      [
        "Comment fonctionnent les réservations ?",
        "L’acheteur choisit des produits et un créneau de retrait. La réservation demande de mettre ces quantités de côté et ne constitue pas un paiement en ligne.",
      ],
      [
        "Qui prépare et remet les produits ?",
        "Le vendeur prépare, conserve et remet directement les produits à l’acheteur au lieu et sur le créneau convenus.",
      ],
      [
        "Qui répond si un produit est en mauvais état ?",
        "Le vendeur répond de la qualité, sécurité, conservation, information et des dommages liés à ses produits dans les limites légales, et doit signaler immédiatement tout incident ou risque.",
      ],
      [
        "Que se passe-t-il si une commande est annulée ?",
        "La réservation passe au statut annulé et le stock est restauré selon la disponibilité réelle du produit.",
      ],
      [
        "Comment me désinscrire ?",
        "Vous pouvez retirer vos produits depuis votre tableau de bord et demander la fermeture de votre accès vendeur à uzta.app@gmail.com.",
      ],
    ],
    contactTitle: "Contacter UZTA",
    contactText:
      "Pour toute question sur les conditions, modalités ou le suivi de votre demande :",
    termsLink: "Consulter les Conditions d’utilisation (projet)",
    privacyLink: "Consulter la Politique de confidentialité",
  },
  en: {
    pageTitle: "Sell on UZTA",
    navLabel: "Sell on UZTA",
    homeCtaTitle: "Do you sell local products?",
    homeCtaText:
      "Professionals (3% planned) and individuals with surplus (5% planned). Manual review before listing.",
    homeCtaButton: "View requirements and apply",
    eyebrow: "Seller onboarding",
    heroTitle: "Sell your local produce directly in your area",
    heroLead:
      "UZTA connects professional farms and small home gardens with genuine surplus to nearby buyers. Every seller account requires manual approval before listing products.",
    heroApplyCta: "Apply to sell",
    heroCompareCta: "Compare seller types and fees",
    draftBanner:
      "Draft pending legal review in France and Spain. Final requirements, commissions, and data handling may be updated before public launch.",
    whatIsTitle: "What is UZTA?",
    whatIsBody:
      "A local digital platform built to discover nearby food producers and coordinate reservations for direct pickup from the person who grew or made it.",
    benefitsTitle: "What UZTA offers sellers",
    benefits: [
      [
        "Local storefront",
        "Your public profile showcases your products, locality, pickup times, and story to nearby buyers.",
      ],
      [
        "Organized reservations",
        "Receive requests with quantities, indicative pricing, and pickup slots to reduce waste.",
      ],
      [
        "Stock control",
        "Update availability (available, upcoming, or sold out) and withdraw items whenever needed.",
      ],
      [
        "Direct contact",
        "Coordinate pickup and answer buyer questions directly in ES, FR, EN, and EU.",
      ],
    ],
    howTitle: "How the platform works",
    howSteps: [
      [
        "1. Submit your application",
        "Choose your seller type, describe what you produce, list available verification details, and accept the declarations.",
      ],
      [
        "2. Manual review",
        "The UZTA team reviews your submission. No application grants automatic selling permissions.",
      ],
      [
        "3. Publish your catalog",
        "Once approved, create your shop, publish products with stock, and set your pickup windows.",
      ],
      [
        "4. Reservation & pickup",
        "Buyers reserve online, you prepare the order, and payment happens directly at pickup.",
      ],
    ],
    modalitiesTitle: "Two seller types",
    modalitiesLead:
      "We distinguish professional food production from occasional surplus from private home gardens.",
    legalAdmissionNote:
      "Admission is always subject to compliance with applicable legal requirements in France or Spain depending on activity and territory.",
    pro: {
      badge: "Professional",
      title: "Professional producers",
      rateLabel: "3% planned",
      summary:
        "Farmers, livestock producers, beekeepers, and agricultural businesses producing food professionally.",
      examplesTitle: "Who fits this category",
      examples: [
        "Agricultural and livestock farms",
        "Beekeepers, dairies, and farm workshops",
        "Local producers with a registered activity",
      ],
      legalReqsTitle: "Applicable legal requirements (guidance)",
      legalReqs: [
        "Compliance with applicable tax, hygiene, food safety, and traceability obligations.",
        "Applicable labelling, allergen disclosure, and consumer protection rules.",
      ],
      uztaReqsTitle: "Information UZTA requests for verification",
      uztaReqs: [
        "Identification of the responsible person and farm/business",
        "Location, activity, and product details",
        "Description of supporting documentation available for your activity",
      ],
      cta: "Choose professional",
    },
    priv: {
      badge: "Individual",
      title: "Individuals with surplus",
      rateLabel: "5% planned",
      summary:
        "Exclusively people with home gardens or small personal plots who occasionally generate genuine surplus.",
      examplesTitle: "Mandatory conditions",
      examples: [
        "Only products from your own production",
        "Genuine, occasional surplus",
        "Not growing specifically as a regular commercial business",
        "No buying from third parties to resell",
        "Initially only fresh, unprocessed fruit and vegetables",
      ],
      excludedTitle: "Initially excluded products",
      excludedText:
        "Eggs, honey, preserves, dairy, meat, and other products with specific hygiene requirements are excluded from this category until further review.",
      legalReqsTitle: "Applicable legal requirements (guidance)",
      legalReqs: [
        "Compliance with applicable tax, food safety, and occasional-sale rules in France or Spain.",
        "Compliance with legal limits for private individuals without a registered business.",
      ],
      uztaReqsTitle: "Information UZTA requests for verification",
      uztaReqs: [
        "Personal identification and garden or plot location",
        "Description of what you grow",
        "Reasonable explanation of own surplus and extra checks to rule out resale",
      ],
      cta: "Choose individual",
    },
    commissionsTitle: "Planned commissions",
    commissionsLead:
      "Expected commercial terms once the commission framework is approved and activated:",
    commissionsNote:
      "There is no automated fee collection or settlement system yet. UZTA does not currently process online payments; payment is settled directly between buyer and seller at pickup. Before activating any fee, calculation and settlement rules will be defined and shared after legal review.",
    approvalTitle: "Mandatory manual approval",
    approvalLead:
      "Every seller account must pass human review before listing products or receiving reservations. No application grants automatic access.",
    approvalStates: [
      {
        key: "pending",
        label: "Pending",
        description: "Application received and waiting for team review.",
        availability: "active",
      },
      {
        key: "needs_info",
        label: "Needs more information",
        description: "Additional details are needed to finish verification.",
        availability: "planned",
      },
      {
        key: "approved",
        label: "Approved",
        description: "Account authorized to create a shop and publish listings.",
        availability: "active",
      },
      {
        key: "rejected",
        label: "Rejected",
        description:
          "Does not meet current criteria. You may reapply if circumstances change.",
        availability: "active",
      },
      {
        key: "suspended",
        label: "Suspended",
        description:
          "Access temporarily paused due to an incident, review, or breach.",
        availability: "planned",
      },
    ],
    approvalActiveTag: "Active in Supabase",
    approvalPlannedTag: "Planned (migration needed)",
    approvalPrivateNote:
      "Individual applications undergo extra checks to verify genuine home-grown fresh surplus and rule out resale. In the current Supabase schema, active statuses are Pending, Approved, Rejected, and Revoked.",
    responsibilityTitle: "Product responsibility",
    responsibilityDraftTag:
      "Draft pending legal review in France and Spain",
    responsibilityIntro:
      "UZTA is an intermediary digital platform connecting sellers and buyers. UZTA does not produce, grow, process, handle, store, package, transport, or physically inspect offered products.",
    responsibilityItems: [
      "Origin of the products.",
      "Quality and safety.",
      "Storage and handling.",
      "Information provided to the buyer.",
      "Ingredients and allergens.",
      "Compliance with food safety regulations.",
      "Preparation and handover.",
      "Loss or damage caused by their products, to the extent legally applicable.",
    ],
    responsibilityIncident:
      "Sellers must immediately report any incident, safety risk, or product recall.",
    responsibilityModeration:
      "UZTA may remove listings, suspend products, or block accounts whenever there are signs of non-compliance or risk to buyers.",
    responsibilityLegalNote:
      "These clauses are informational drafts and do not purport to exclude any mandatory legal responsibilities that may apply to UZTA.",
    formTitle: "Application form",
    formLead:
      "Complete the fields for your seller type. The form adapts automatically.",
    formFields: {
      modeLabel: "Seller type",
      modePro: "Professional producer (3% planned)",
      modePrivate: "Individual with surplus (5% planned)",
      fullName: "Full name",
      farmNamePro: "Farm or business name",
      farmNamePrivate: "Garden or plot name (optional)",
      email: "Email address",
      phone: "Contact phone",
      municipality: "Municipality and location",
      activity: "Activity",
      activityProPlaceholder: "E.g., Market gardening, beekeeping, dairy…",
      activityPrivatePlaceholder: "E.g., Home garden, family fruit trees…",
      products: "Products you want to offer",
      productsProPlaceholder: "E.g., Tomatoes, honey, sheep cheese, bread…",
      productsPrivatePlaceholder:
        "Fresh, unprocessed fruit and vegetables only",
      description: "Description of your production",
      surplusJustification:
        "Justification of own production and genuine surplus",
      surplusHint:
        "Briefly describe your garden size, surplus season, and why this is occasional without resale.",
      website: "Website or social media (optional)",
      documentationPro: "Documentation available to verify your activity",
      documentationPrivate: "Additional details to rule out resale",
      documentationHint:
        "We do not invent universal mandatory files: note here what proof you can provide for your case (e.g., farm registration, professional page, or garden photos).",
      docsPrivacyWarning:
        "For your security, do not include or send scanned ID documents or bank details yet. We will let you know once a private upload channel is enabled in Supabase.",
      acceptanceTitle: "Mandatory express acceptance",
      acceptanceVersionLabel: "Draft version",
      acceptances: {
        truthful: "I confirm that all information provided is truthful.",
        meetsRequirements:
          "I confirm that I meet the requirements for my selected seller type.",
        productResponsibility:
          "I take responsibility for the products I offer.",
        legalCompliance:
          "I comply with applicable legal, tax, and food safety rules.",
        understandsPlatform:
          "I understand how UZTA works as an intermediary reservation and direct-pickup platform.",
        acceptsCommission:
          "I accept the planned commission for my seller type: {rate}% (no automated billing yet).",
        understandsHandling:
          "I understand my obligations regarding preparation, storage, allergens, and handover.",
      },
      submitButton: "Submit application",
      submittingButton: "Submitting…",
      persistenceNote:
        "With the current Supabase schema, core fields (activity, locality, type, products, justification, noted documentation, and consent stamp) are sent to the existing manual review queue. Phone, extra contact email, file uploads, and extended statuses await authorization for a database migration.",
      demoNote:
        "You are in demo mode. You can test and validate the form, but nothing is saved to a server and no permissions are granted.",
      demoSuccess:
        "Form validated in demo mode. No application was saved and no seller access was granted; real submission requires signing in to your UZTA account.",
      signedOutNote:
        "You need to sign in to your UZTA account to submit a real application.",
      signedOutLink: "Sign in on Profile",
      serverSuccess:
        "Application sent to the manual review queue. No permissions activate until administration approves it.",
      serverError:
        "Could not send the application. Check your connection and try again.",
      validationError:
        "Check all required fields and tick every express acceptance box.",
      fieldErrors: {
        fullName: "Enter your full name.",
        farmName: "Enter your farm or business name.",
        email: "Enter a valid email address.",
        phone: "Enter a valid contact phone number.",
        municipality: "Enter your municipality and location.",
        activity: "Enter your activity.",
        products: "List the products you want to offer.",
        description: "Describe your production (at least 10 characters).",
        surplusJustification:
          "Explain why this is genuine own surplus (at least 10 characters).",
        website: "URL must start with http:// or https://.",
        documentation: "Note how you can verify your activity or garden.",
        acceptances:
          "You must expressly accept all seven statements before submitting.",
      },
      existingStatus: {
        pendingTitle: "Your application is awaiting approval",
        pendingBody:
          "The UZTA team will review it manually. You do not need to submit another one.",
        approvedTitle: "Your account is already approved to sell",
        approvedBody:
          "You can manage your shop, products, and pickup windows from your dashboard.",
        approvedLink: "Go to my dashboard",
        rejectedNotice:
          "Your previous application was rejected. You may update your details and submit a new one.",
        revokedTitle: "Your seller access is revoked or suspended",
        revokedBody:
          "You cannot submit a new application right now. Contact administration for details.",
      },
      approvalsDisabledNote:
        "Application submission is not enabled in this environment.",
    },
    faqTitle: "Frequently asked questions",
    faq: [
      [
        "Who can sell on UZTA?",
        "Professional producers (farmers, livestock breeders, beekeepers, food businesses) and private individuals with home gardens generating genuine, occasional surplus of fresh, unprocessed fruit and vegetables.",
      ],
      [
        "How do I apply?",
        "Fill in the form on this page with your seller type, production details, location, and express acceptance. A UZTA account is required to submit.",
      ],
      [
        "How much does it cost to sell?",
        "Planned fees are 3% for professionals and 5% for individuals. No automated billing or settlement system is active yet.",
      ],
      [
        "How is an application approved?",
        "Every application is manually reviewed by the UZTA team. Individual applications go through extra checks to rule out resale.",
      ],
      [
        "Can I sell products I did not produce?",
        "No. In particular, the individual category strictly forbids buying from third parties to resell and allows only fresh, unprocessed own produce.",
      ],
      [
        "How do reservations work?",
        "Buyers choose products and a pickup slot. A reservation requests holding those quantities; it is not an online payment.",
      ],
      [
        "Who prepares and hands over the products?",
        "The seller prepares, stores, and hands over the products directly to the buyer at the agreed time and place.",
      ],
      [
        "Who is responsible if a product is defective?",
        "The seller is responsible for quality, safety, storage, product information, and resulting damages to the extent legally applicable, and must report any incident or risk immediately.",
      ],
      [
        "What happens if an order is cancelled?",
        "The reservation status becomes cancelled and stock is restored based on the product's actual availability.",
      ],
      [
        "How can I leave as a seller?",
        "You can withdraw your listings from your dashboard and request seller deactivation by emailing uzta.app@gmail.com.",
      ],
    ],
    contactTitle: "Contact UZTA",
    contactText:
      "If you have questions about requirements, seller types, or your application status:",
    termsLink: "View Terms of use (draft)",
    privacyLink: "View Privacy policy",
  },
  eu: {
    pageTitle: "UZTAn saldu",
    navLabel: "UZTAn saldu",
    homeCtaTitle: "Tokiko produktuak saltzen dituzu?",
    homeCtaText:
      "Profesionalak (% 3 aurreikusia) eta soberakinak dituzten partikularrak (% 5 aurreikusia). Eskuzko berrikuspena argitaratu aurretik.",
    homeCtaButton: "Baldintzak ikusi eta sarbidea eskatu",
    eyebrow: "Saltzaileen sarrera",
    heroTitle: "Saldu zure tokiko produktua zuzenean zure inguruan",
    heroLead:
      "UZTAk ustiategi profesionalak eta benetako soberakinak dituzten baratze txikiak hurbileko erosleekin lotzen ditu. Saltzaile kontu guztiak eskuz berrikusten dira argitaratu aurretik.",
    heroApplyCta: "Sarbidea eskatu",
    heroCompareCta: "Modalitateak eta komisioak ikusi",
    draftBanner:
      "Frantzian eta Espainian berrikuspen juridikoaren zain dagoen zirriborroa. Behin betiko baldintzak, komisioak eta datuen tratamendua aldatu daitezke irekiera publikoaren aurretik.",
    whatIsTitle: "Zer da UZTA?",
    whatIsBody:
      "Hurbileko produktuak ezagutzeko eta ekoizlearengan zuzenean jasotzeko erreserbak antolatzeko plataforma digitala da UZTA.",
    benefitsTitle: "Zer eskaintzen die saltzaileei?",
    benefits: [
      [
        "Tokiko erakusleihoa",
        "Zure fitxa publikoak produktuak, kokapena, ordutegia eta jarduera erakusten dizkie inguruko erosleei.",
      ],
      [
        "Erreserba antolatuak",
        "Jaso eskaerak kopuru, prezio orientagarri eta jasotze tartearekin, xahutzea murrizteko.",
      ],
      [
        "Izakinen kontrola",
        "Eguneratu eskuragarritasuna (eskuragarri, laster edo agortuta) eta erretiratu produktuak nahi duzunean.",
      ],
      [
        "Harreman zuzena",
        "Antolatu jasotzea eta erantzun zalantzak zuzenean eroslearekin ES, FR, EN eta EU hizkuntzetan.",
      ],
    ],
    howTitle: "Nola funtzionatzen du plataformak?",
    howSteps: [
      [
        "1. Eskaera bidali",
        "Aukeratu modalitatea, azaldu zure ekoizpena, adierazi eskuragarri duzun dokumentazioa eta onartu baldintzak.",
      ],
      [
        "2. Eskuzko berrikuspena",
        "UZTAko taldeak informazioa egiaztatzen du. Eskaera batek ere ez du saltzeko baimen automatikorik ematen.",
      ],
      [
        "3. Argitaratu",
        "Onartutakoan, sortu denda, argitaratu produktuak izakinekin eta zehaztu jasotze tarteak.",
      ],
      [
        "4. Erreserba eta entrega",
        "Erosleak erreserbatzen du, zuk prestatzen duzu eta ordainketa zuzenean entregatzean egiten da.",
      ],
    ],
    modalitiesTitle: "Bi saltzaile modalitate",
    modalitiesLead:
      "Jarduera profesionala eta baratze partikularretako noizbehinkako soberakinen salmenta bereizten ditugu.",
    legalAdmissionNote:
      "Onarpena beti dago jardueraren eta lurraldearen arabera Frantzian edo Espainian aplikagarri diren legezko baldintzak betetzearen menpe.",
    pro: {
      badge: "Profesionala",
      title: "Ekoizle profesionalak",
      rateLabel: "% 3 aurreikusia",
      summary:
        "Elikagaiak jarduera profesional gisa ekoizten dituzten nekazariak, abeltzainak, erlezainak eta ustiategiak.",
      examplesTitle: "Nork har dezake parte modalitate honetan",
      examples: [
        "Nekazaritza eta abeltzaintza ustiategiak",
        "Erlezainak, gaztandegiak eta tailer propioak",
        "Jarduera erregistratua duten tokiko ekoizleak",
      ],
      legalReqsTitle: "Aplikagarri diren legezko baldintzak (orientagarria)",
      legalReqs: [
        "Dagokion zerga, osasun, elikagai segurtasun eta trazabilitate araudia betetzea.",
        "Etiketatze, alergeno informazio eta kontsumitzaileen babes betebeharrak.",
      ],
      uztaReqsTitle: "UZTAk egiaztatzeko eskatzen duen informazioa",
      uztaReqs: [
        "Arduradunaren eta ustiategiaren identifikazioa",
        "Kokapena, jarduera eta produktuen xehetasuna",
        "Jardueraren arabera eskuragarri dagoen dokumentazioaren deskribapena",
      ],
      cta: "Modalitate profesionala aukeratu",
    },
    priv: {
      badge: "Partikularra",
      title: "Soberakinak dituzten partikularrak",
      rateLabel: "% 5 aurreikusia",
      summary:
        "Soilik baratze edo ekoizpen txiki propioak dituzten eta noizean behin benetako soberakinak sortzen dituzten pertsonak.",
      examplesTitle: "Nahitaezko baldintzak",
      examples: [
        "Zure ekoizpen propioko produktuak soilik",
        "Benetako eta noizbehinkako soberakinak",
        "Ez ekoitzi ohiko jarduera komertzial bat garatzeko",
        "Hirugarrenei erostea eta birsaltzea debekatuta dago",
        "Hasieran soilik fruta eta barazki fresko eraldatu gabeak",
      ],
      excludedTitle: "Hasieran baztertutako produktuak",
      excludedText:
        "Arrautzak, eztia, kontserbak, esnekiak, haragia eta baldintza bereziak dituzten beste produktu batzuk modalitate honetatik kanpo geratzen dira gerora berrikusi arte.",
      legalReqsTitle: "Aplikagarri diren legezko baldintzak (orientagarria)",
      legalReqs: [
        "Frantzian edo Espainian aplikagarri diren zerga, osasun eta noizbehinkako salmenta arauak betetzea.",
        "Jarduera profesionalik gabeko partikularrentzako legezko mugak errespetatzea.",
      ],
      uztaReqsTitle: "UZTAk egiaztatzeko eskatzen duen informazioa",
      uztaReqs: [
        "Identifikazio pertsonala eta baratzearen kokapena",
        "Landatzen duzunaren deskribapena",
        "Soberakin propioen arrazoizko justifikazioa eta birsalmenta baztertzeko kontrol gehigarriak",
      ],
      cta: "Modalitate partikularra aukeratu",
    },
    commissionsTitle: "Aurreikusitako komisioak",
    commissionsLead:
      "Merkataritza esparrua onartu eta aktibatzen denean aurreikusten diren baldintza ekonomikoak:",
    commissionsNote:
      "Oraindik ez dago komisioak automatikoki kobratzeko edo likidatzeko sistemarik. UZTAk ez du lineako ordainketarik kudeatzen eta ordainketa zuzenean egiten da jasotzean eroslearen eta saltzailearen artean. Komisioak aktibatu aurretik kalkulu eta likidazio sistema zehaztu eta jakinaraziko da berrikuspen juridikoaren ondoren.",
    approvalTitle: "Eskuzko onarpen derrigorrezkoa",
    approvalLead:
      "Saltzaile kontu guztiek gizakien berrikuspena behar dute produktuak argitaratu edo erreserbak jaso aurretik. Eskaera batek ere ez du baimen automatikorik ematen.",
    approvalStates: [
      {
        key: "pending",
        label: "Zain",
        description: "Eskaera jasota, taldearen berrikuspenaren zain.",
        availability: "active",
      },
      {
        key: "needs_info",
        label: "Informazio gehigarria behar du",
        description:
          "Egiaztapena amaitzeko xehetasun edo argibideren bat falta da.",
        availability: "planned",
      },
      {
        key: "approved",
        label: "Onartua",
        description: "Denda sortzeko eta argitaratzeko baimendutako kontua.",
        availability: "active",
      },
      {
        key: "rejected",
        label: "Baztertua",
        description:
          "Ez ditu egungo irizpideak betetzen. Egoera aldatuz gero berriro eska daiteke.",
        availability: "active",
      },
      {
        key: "suspended",
        label: "Etenda",
        description:
          "Gorabehera, berrikuspen edo ez-betetzeagatik behin-behinean etendako baimena.",
        availability: "planned",
      },
    ],
    approvalActiveTag: "Aktibo Supabasen",
    approvalPlannedTag: "Aurreikusia (migrazioa behar du)",
    approvalPrivateNote:
      "Partikularren eskaerek kontrol gehigarriak pasatzen dituzte ekoizpen propioko soberakin freskoak direla egiaztatzeko eta birsalmenta baztertzeko. Egungo Supabase eskeman aktibo dauden egoerak Zain, Onartua, Baztertua eta Kendua dira.",
    responsibilityTitle: "Produktuen gaineko erantzukizuna",
    responsibilityDraftTag:
      "Frantzian eta Espainian berrikuspen juridikoaren zain dagoen zirriborroa",
    responsibilityIntro:
      "UZTA saltzaileak eta erosleak lotzen dituen bitarteko plataforma digitala da. UZTAk ez ditu eskainitako produktuak ekoizten, landatzen, eraldatzen, manipulatzen, biltegiratzen, ontziratzen, garraiatzen edo fisikoki ikuskatzen.",
    responsibilityItems: [
      "Produktuen jatorria.",
      "Kalitatea eta segurtasuna.",
      "Kontserbazioa eta manipulazioa.",
      "Erosleari emandako informazioa.",
      "Osagaiak eta alergenoak.",
      "Elikagai segurtasun araudia betetzea.",
      "Prestaketa eta entrega.",
      "Bere produktuek eragindako kalteak, legez dagokion neurrian.",
    ],
    responsibilityIncident:
      "Saltzaileak berehala jakinarazi behar du edozein gorabehera, arrisku edo produktu erretiratze.",
    responsibilityModeration:
      "UZTAk argitalpenak erretiratu, produktuak eten edo kontuak blokeatu ahal izango ditu ez-betetze zantzuak edo erosleentzako arriskuak daudenean.",
    responsibilityLegalNote:
      "Testu hauek zirriborro informatiboak dira: ez dute helburu UZTAri legez dagozkion erantzukizun propioak baztertzea.",
    formTitle: "Eskaera inprimakia",
    formLead:
      "Bete eremuak zure modalitatearen arabera. Inprimakia automatikoki egokitzen da.",
    formFields: {
      modeLabel: "Modalitatea",
      modePro: "Ekoizle profesionala (% 3 aurreikusia)",
      modePrivate: "Soberakinak dituen partikularra (% 5 aurreikusia)",
      fullName: "Izen-abizenak",
      farmNamePro: "Ustiategiaren edo markaren izena",
      farmNamePrivate: "Baratzearen edo tokiaren izena (aukerakoa)",
      email: "Helbide elektronikoa",
      phone: "Harremanetarako telefonoa",
      municipality: "Udalerria eta kokapena",
      activity: "Jarduera",
      activityProPlaceholder: "Adib.: Baratzegintza, erlezaintza, gaztandegia…",
      activityPrivatePlaceholder: "Adib.: Familiako baratzea, fruta arbolak…",
      products: "Eskaini nahi dituzun produktuak",
      productsProPlaceholder: "Adib.: Tomateak, eztia, ardi gazta, ogia…",
      productsPrivatePlaceholder:
        "Soilik fruta eta barazki fresko eraldatu gabeak",
      description: "Zure ekoizpenaren deskribapena",
      surplusJustification:
        "Ekoizpen propioaren eta benetako soberakinen justifikazioa",
      surplusHint:
        "Azaldu labur zure baratzearen tamaina, soberakin garaia eta zergatik den noizbehinkakoa eta birsalmentarik gabea.",
      website: "Webgunea edo sare sozialak (aukerakoa)",
      documentationPro: "Jarduera egiaztatzeko eskuragarri duzun dokumentazioa",
      documentationPrivate: "Birsalmenta baztertzeko informazio gehigarria",
      documentationHint:
        "Ez dugu dokumentu unibertsalik asmatzen: adierazi hemen zure kasuaren arabera zer froga eman dezakezun (ustiategiko erregistroa, orri profesionala edo baratzearen argazkiak).",
      docsPrivacyWarning:
        "Segurtasunagatik, ez bidali oraingoz nortasun agirien eskaneorik edo banku daturik. Supabasen kanal pribatua aktibatzean jakinaraziko dizugu.",
      acceptanceTitle: "Nahitaezko berariazko onarpena",
      acceptanceVersionLabel: "Zirriborroaren bertsioa",
      acceptances: {
        truthful: "Emandako informazio guztia egiazkoa dela adierazten dut.",
        meetsRequirements:
          "Aukeratutako modalitatearen baldintzak betetzen ditudala adierazten dut.",
        productResponsibility:
          "Eskaintzen ditudan produktuen erantzukizuna neure gain hartzen dut.",
        legalCompliance:
          "Aplikagarri den legezko, zerga eta elikagai araudia betetzen dut.",
        understandsPlatform:
          "Badakit UZTA erreserba eta zuzeneko jasotzerako bitarteko plataforma dela.",
        acceptsCommission:
          "Onartzen dut nire modalitateari dagokion aurreikusitako komisioa: % {rate} (oraindik kobratze automatikorik gabe).",
        understandsHandling:
          "Ezagutzen ditut prestaketa, kontserbazio, alergeno eta entrega betebeharrak.",
      },
      submitButton: "Eskaera bidali",
      submittingButton: "Bidaltzen…",
      persistenceNote:
        "Egungo Supabase bertsioan eskaeraren oinarrizko datuak (jarduera, herria, modalitatea, produktuak, justifikazioa, adierazitako dokumentazioa eta onarpen marka) dauden eskuzko berrikuspen ilarara bidaltzen dira. Telefonoa, aparteko posta elektronikoa, fitxategi igoera eta egoera berriak datu-baseko migrazio baimenaren zain daude.",
      demoNote:
        "Demo moduan zaude. Inprimakia probatu eta balioztatu dezakezu, baina ez da ezer zerbitzarian gordeko eta ez da baimenik emango.",
      demoSuccess:
        "Inprimakia demo moduan balioztatuta. Ez da eskaerarik gorde eta ez da saltzaile sarbiderik eman; benetako bidalketak zure UZTA kontuan saioa hastea eskatzen du.",
      signedOutNote:
        "Benetako eskaera bidaltzeko zure UZTA kontuan saioa hasi behar duzu.",
      signedOutLink: "Saioa hasi Profilean",
      serverSuccess:
        "Eskaera eskuzko berrikuspen ilarara bidali da. Ez da baimenik aktibatuko administrazioak onartu arte.",
      serverError:
        "Ezin izan da eskaera bidali. Egiaztatu konexioa eta saiatu berriro.",
      validationError:
        "Egiaztatu derrigorrezko eremuak eta markatu berariazko onarpen lauki guztiak.",
      fieldErrors: {
        fullName: "Idatzi zure izen-abizenak.",
        farmName: "Idatzi ustiategiaren izena.",
        email: "Idatzi baliozko helbide elektroniko bat.",
        phone: "Idatzi harremanetarako baliozko telefono bat.",
        municipality: "Idatzi udalerria eta kokapena.",
        activity: "Idatzi zure jarduera.",
        products: "Zehaztu eskaini nahi dituzun produktuak.",
        description: "Deskribatu zure ekoizpena (gutxienez 10 karaktere).",
        surplusJustification:
          "Azaldu zergatik diren soberakin propioak (gutxienez 10 karaktere).",
        website: "URLak http:// edo https:// bidez hasi behar du.",
        documentation:
          "Adierazi nola egiaztatu dezakezun zure jarduera edo baratzea.",
        acceptances:
          "Zazpi adierazpenak berariaz onartu behar dituzu bidali aurretik.",
      },
      existingStatus: {
        pendingTitle: "Zure eskaera onartzeko zain dago",
        pendingBody:
          "UZTAko taldeak eskuz berrikusiko du. Ez duzu beste eskaera bat bidali behar.",
        approvedTitle: "Zure kontua dagoeneko onartuta dago saltzeko",
        approvedBody:
          "Zure denda, produktuak eta jasotze tarteak paneletik kudea ditzakezu.",
        approvedLink: "Nire panelera joan",
        rejectedNotice:
          "Aurreko eskaera baztertua izan zen. Datuak eguneratu eta berri bat bidal dezakezu.",
        revokedTitle: "Zure saltzaile baimena kenduta edo etenda dago",
        revokedBody:
          "Une honetan ezin duzu eskaera berririk bidali. Jarri harremanetan administrazioarekin.",
      },
      approvalsDisabledNote:
        "Eskaeren bidalketa ez dago aktibatuta ingurune honetan.",
    },
    faqTitle: "Maiz egiten diren galderak",
    faq: [
      [
        "Nork sal dezake UZTAn?",
        "Ekoizle profesionalek (nekazariak, abeltzainak, erlezainak, elikagai ustiategiak) eta fruta eta barazki fresko eraldatu gabeen benetako eta noizbehinkako soberakinak dituzten partikularrek.",
      ],
      [
        "Nola eskatzen dut sartzea?",
        "Bete orri honetako inprimakia zure modalitatea, ekoizpena, kokapena eta berariazko onarpenarekin. Bidaltzeko UZTA kontu bat behar duzu.",
      ],
      [
        "Zenbat balio du saltzeak?",
        "Aurreikusitako baldintza ekonomikoak % 3 dira profesionalentzat eta % 5 partikularrentzat. Oraindik ez dago kobratze edo likidazio sistema automatikorik.",
      ],
      [
        "Nola onartzen da eskaera bat?",
        "Eskaera guztiak UZTAko taldeak eskuz berrikusten ditu. Partikularren kasuan kontrol gehigarriak egiten dira birsalmenta baztertzeko.",
      ],
      [
        "Sal al ditzaket nik ekoizten ez ditudan produktuak?",
        "Ez. Batez ere, partikularren modalitateak berariaz debekatzen du hirugarrenei erosi eta birsaltzea, eta ekoizpen propioko produktu fresko eraldatu gabeak baino ez ditu onartzen.",
      ],
      [
        "Nola funtzionatzen dute erreserbek?",
        "Erosleak produktuak eta jasotze tartea aukeratzen ditu. Erreserbak kopuru horiek gordetzea eskatzen du; ez da lineako ordainketa bat.",
      ],
      [
        "Nork prestatu eta entregatzen ditu produktuak?",
        "Saltzaileak berak prestatu, kontserbatu eta entregatzen dizkio produktuak erosleari adostutako tarte eta tokian.",
      ],
      [
        "Nork erantzuten du produktua egoera txarrean badago?",
        "Saltzaileak erantzuten du kalitateaz, segurtasunaz, kontserbazioaz, informazioaz eta produktuek eragindako kalteez legez dagokion neurrian, eta berehala jakinarazi behar du edozein gorabehera edo arrisku.",
      ],
      [
        "Zer gertatzen da eskaera bat bertan behera uzten bada?",
        "Erreserba bertan behera geratzen da eta izakinak produktuaren benetako eskuragarritasunaren arabera berrezartzen dira.",
      ],
      [
        "Nola eman dezaket baja?",
        "Zure produktuak paneletik erretira ditzakezu eta saltzaile kontuaren baja uzta.app@gmail.com helbidera idatziz eska dezakezu.",
      ],
    ],
    contactTitle: "UZTArekin harremanetan jarri",
    contactText:
      "Baldintzen, modalitateen edo eskaeraren egoerari buruzko zalantzarik baduzu:",
    termsLink: "Erabilera baldintzak ikusi (zirriborroa)",
    privacyLink: "Pribatutasun politika ikusi",
  },
};
