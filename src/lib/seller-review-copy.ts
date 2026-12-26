import type { Language } from "./language";
import type { ProducerStatus } from "./producer-approval";

export type SellerReviewCopy = {
  statusLabels: Record<ProducerStatus, string>;
  modeLabels: {
    professional: string;
    private: string;
    legacy: string;
  };
  eventLabels: Record<string, string>;
  checklistLabels: Record<string, string>;
  actions: {
    needs_info: string;
    approved: string;
    rejected: string;
    suspended: string;
    revoked: string;
  };
  entry: {
    title: string;
    ctaNew: string;
    ctaRetry: string;
    ctaReply: string;
    ctaManage: string;
    ctaOrders: string;
    intro: string;
    pendingTitle: string;
    pendingBody: string;
    needsInfoTitle: string;
    needsInfoBody: string;
    approvedTitle: string;
    approvedBody: string;
    rejectedTitle: string;
    rejectedBody: string;
    suspendedTitle: string;
    suspendedBody: string;
    revokedTitle: string;
    revokedBody: string;
    reasonPrefix: string;
    checkStatus: string;
    disabledNote: string;
  };
  reply: {
    title: string;
    adminMessageLabel: string;
    replyLabel: string;
    replyPlaceholder: string;
    docsLabel: string;
    surplusLabel: string;
    submit: string;
    sending: string;
    success: string;
    error: string;
    validationError: string;
  };
  admin: {
    title: string;
    waitingHeading: string;
    needsInfoHeading: string;
    reviewedHeading: string;
    refresh: string;
    loading: string;
    emptyWaiting: string;
    updated: string;
    reviewButton: string;
    detailsButton: string;
    reserved: string;
    loadError: string;
    contactHeading: string;
    detailsHeading: string;
    consentHeading: string;
    acceptedAtLabel: string;
    versionLabel: string;
    commissionLabel: string;
    declarationsAccepted: string;
    declarationsPending: string;
    surplusLabel: string;
    docsLabel: string;
    productsLabel: string;
    websiteLabel: string;
    applicantReplyLabel: string;
    historyHeading: string;
    historyEmpty: string;
    historyLoading: string;
    internalNoteBadge: string;
    confirmChange: string;
    reasonLabelRequired: string;
    reasonLabelOptional: string;
    internalNoteLabel: string;
    internalNoteHint: string;
    checklistTitlePrivate: string;
    checklistTitlePro: string;
    checklistTitleLegacy: string;
    checklistRequiredHint: string;
    confirmButton: string;
    cancelButton: string;
    reasonRequiredError: string;
    checklistRequiredError: string;
  };
  guards: {
    modeLockedNote: string;
    privateCategoriesNote: string;
    privateCategoryError: string;
    suspendedOrdersNotice: string;
  };
};

const es: SellerReviewCopy = {
  statusLabels: {
    pending: "Pendiente",
    needs_info: "Información solicitada",
    approved: "Aprobado",
    rejected: "Rechazado",
    suspended: "Suspendido",
    revoked: "Revocado",
  },
  modeLabels: {
    professional: "Profesional · 3 % previsto",
    private: "Particular · 5 % previsto",
    legacy: "Vendedor existente",
  },
  eventLabels: {
    submitted: "Solicitud enviada",
    needs_info: "Información adicional solicitada",
    applicant_reply: "Respuesta del solicitante",
    approved: "Solicitud aprobada",
    rejected: "Solicitud rechazada",
    suspended: "Vendedor suspendido",
    revoked: "Permiso revocado",
    legacy_seeded: "Alta previa registrada",
  },
  checklistLabels: {
    own_production: "Confirmo que declara producción propia",
    genuine_surplus: "Confirmo que ofrece excedentes reales no comerciales",
    no_resale: "Confirmo que no revende productos de terceros",
    allowed_categories:
      "Confirmo que las categorías indicadas están permitidas (frutas y verduras frescas)",
    activity_verified: "He revisado la actividad profesional declarada",
    own_or_declared_origin: "Origen y tipo de producción coherentes",
    categories_coherent: "Categorías de producto acordes con la modalidad",
    info_reviewed: "He revisado toda la información necesaria de la solicitud",
  },
  actions: {
    needs_info: "Pedir información",
    approved: "Aprobar",
    rejected: "Rechazar",
    suspended: "Suspender",
    revoked: "Revocar permiso",
  },
  entry: {
    title: "Quiero ser productor",
    ctaNew: "Solicitar acceso en Vender en UZTA",
    ctaRetry: "Enviar nueva solicitud",
    ctaReply: "Responder solicitud de información",
    ctaManage: "Ir a mi tienda",
    ctaOrders: "Ver pedidos pendientes",
    intro:
      "Todas las solicitudes se gestionan mediante un único proceso con elección de modalidad y aceptación expresa de condiciones.",
    pendingTitle: "Tu solicitud está pendiente de aprobación",
    pendingBody:
      "El equipo de UZTA revisa tu solicitud manualmente. Cuando se apruebe, podrás crear tu tienda y publicar.",
    needsInfoTitle: "Necesitamos información adicional",
    needsInfoBody:
      "Revisa el mensaje del equipo de UZTA y envía tu respuesta para continuar la revisión.",
    approvedTitle: "Solicitud aprobada",
    approvedBody: "Tu cuenta está aprobada para vender en UZTA.",
    rejectedTitle: "Solicitud rechazada",
    rejectedBody:
      "Puedes revisar el motivo indicado y enviar una nueva solicitud cuando lo consideres oportuno.",
    suspendedTitle: "Tu cuenta de vendedor está suspendida temporalmente",
    suspendedBody:
      "No puedes publicar ni aceptar nuevos pedidos mientras dure la suspensión. Sigues pudiendo consultar tus pedidos pendientes.",
    revokedTitle: "Tu permiso de vendedor ha sido revocado",
    revokedBody:
      "Contacta con administración si necesitas revisar tu situación.",
    reasonPrefix: "Motivo",
    checkStatus: "Comprobar estado",
    disabledNote:
      "Las solicitudes estarán disponibles al activar la aprobación de productores.",
  },
  reply: {
    title: "Responder a la solicitud de información",
    adminMessageLabel: "Información solicitada por UZTA",
    replyLabel: "Tu respuesta",
    replyPlaceholder: "Explica o aclara los datos solicitados…",
    docsLabel: "Actualizar notas de verificación (opcional)",
    surplusLabel: "Actualizar justificación de excedente propio (opcional)",
    submit: "Enviar respuesta",
    sending: "Enviando respuesta…",
    success: "Respuesta enviada. Tu solicitud vuelve a estar en revisión.",
    error: "No se pudo enviar la respuesta. Inténtalo de nuevo.",
    validationError: "Escribe una respuesta antes de enviarla.",
  },
  admin: {
    title: "Solicitudes de productores",
    waitingHeading: "Pendientes de revisión",
    needsInfoHeading: "Esperando respuesta",
    reviewedHeading: "Solicitudes revisadas",
    refresh: "Actualizar",
    loading: "Cargando solicitudes…",
    emptyWaiting: "No hay solicitudes pendientes.",
    updated: "Solicitud actualizada.",
    reviewButton: "Revisar solicitud",
    detailsButton: "Consultar detalles",
    reserved: "Acceso reservado a administración.",
    loadError: "No se pudieron cargar las solicitudes.",
    contactHeading: "Contacto privado",
    detailsHeading: "Detalles de la solicitud",
    consentHeading: "Consentimiento y condiciones",
    acceptedAtLabel: "Fecha servidor",
    versionLabel: "Versión",
    commissionLabel: "Comisión mostrada (prevista)",
    declarationsAccepted: "7 declaraciones aceptadas",
    declarationsPending: "Sin registro estructurado (legacy)",
    surplusLabel: "Justificación de excedentes propios",
    docsLabel: "Documentación indicada",
    productsLabel: "Productos",
    websiteLabel: "Web o redes",
    applicantReplyLabel: "Última respuesta del solicitante",
    historyHeading: "Historial de eventos",
    historyEmpty: "Sin eventos registrados todavía.",
    historyLoading: "Cargando historial…",
    internalNoteBadge: "Nota interna (solo admin)",
    confirmChange: "Confirmar cambio de estado",
    reasonLabelRequired: "Motivo visible para el solicitante (obligatorio)",
    reasonLabelOptional: "Motivo visible para el solicitante (opcional)",
    internalNoteLabel: "Nota interna administrativa (privada, nunca visible para el solicitante)",
    internalNoteHint:
      "Solo los administradores de UZTA pueden consultar esta nota.",
    checklistTitlePrivate: "Checklist obligatorio — Particular (excedentes)",
    checklistTitlePro: "Checklist obligatorio — Productor profesional",
    checklistTitleLegacy: "Comprobación obligatoria — Vendedor existente",
    checklistRequiredHint:
      "Marca todas las comprobaciones antes de aprobar la solicitud.",
    confirmButton: "Confirmar",
    cancelButton: "Cancelar",
    reasonRequiredError: "Debes indicar un motivo para esta acción.",
    checklistRequiredError:
      "Debes completar todas las comprobaciones obligatorias antes de aprobar.",
  },
  guards: {
    modeLockedNote:
      "Modalidad fijada por tu solicitud aprobada. No se puede cambiar desde tu cuenta.",
    privateCategoriesNote:
      "Como particular, inicialmente solo puedes publicar frutas, verduras y hortalizas frescas sin transformar.",
    privateCategoryError:
      "Los particulares solo pueden publicar frutas, verduras y hortalizas frescas.",
    suspendedOrdersNotice:
      "Tu cuenta de vendedor está suspendida temporalmente: puedes consultar tus pedidos pendientes para resolver incidencias, pero no publicar productos, aceptar nuevas ventas ni completar entregas.",
  },
};

const fr: SellerReviewCopy = {
  statusLabels: {
    pending: "En attente",
    needs_info: "Informations demandées",
    approved: "Approuvé",
    rejected: "Refusé",
    suspended: "Suspendu",
    revoked: "Révoqué",
  },
  modeLabels: {
    professional: "Professionnel · 3 % prévu",
    private: "Particulier · 5 % prévu",
    legacy: "Vendeur existant",
  },
  eventLabels: {
    submitted: "Demande envoyée",
    needs_info: "Informations complémentaires demandées",
    applicant_reply: "Réponse du demandeur",
    approved: "Demande approuvée",
    rejected: "Demande refusée",
    suspended: "Vendeur suspendu",
    revoked: "Autorisation révoquée",
    legacy_seeded: "Ancienne inscription enregistrée",
  },
  checklistLabels: {
    own_production: "Je confirme qu’il s’agit de sa propre production",
    genuine_surplus: "Je confirme des surplus réels non commerciaux",
    no_resale: "Je confirme l’absence de revente de produits tiers",
    allowed_categories:
      "Je confirme que les catégories proposées sont autorisées (fruits et légumes frais)",
    activity_verified: "J’ai vérifié l’activité professionnelle déclarée",
    own_or_declared_origin: "Origine et type de production cohérents",
    categories_coherent: "Catégories cohérentes avec la modalité",
    info_reviewed: "J’ai vérifié toutes les informations nécessaires",
  },
  actions: {
    needs_info: "Demander des infos",
    approved: "Approuver",
    rejected: "Refuser",
    suspended: "Suspendre",
    revoked: "Révoquer",
  },
  entry: {
    title: "Devenir vendeur",
    ctaNew: "Faire la demande dans Vendre sur UZTA",
    ctaRetry: "Envoyer une nouvelle demande",
    ctaReply: "Répondre à la demande d’informations",
    ctaManage: "Aller à ma boutique",
    ctaOrders: "Voir les commandes en attente",
    intro:
      "Toutes les demandes passent par un parcours unique avec choix de modalité et acceptation expresse des conditions.",
    pendingTitle: "Votre demande est en attente d’approbation",
    pendingBody:
      "L’équipe UZTA examine votre demande manuellement. Une fois approuvée, vous pourrez créer votre boutique.",
    needsInfoTitle: "Informations complémentaires requises",
    needsInfoBody:
      "Consultez le message de l’équipe UZTA et envoyez votre réponse pour poursuivre l’examen.",
    approvedTitle: "Demande approuvée",
    approvedBody: "Votre compte est autorisé à vendre sur UZTA.",
    rejectedTitle: "Demande refusée",
    rejectedBody:
      "Vous pouvez consulter le motif et déposer une nouvelle demande.",
    suspendedTitle: "Votre compte vendeur est temporairement suspendu",
    suspendedBody:
      "Vous ne pouvez plus publier ni recevoir de nouvelles commandes pendant la suspension, mais vous pouvez consulter vos commandes en attente.",
    revokedTitle: "Votre autorisation de vendeur a été révoquée",
    revokedBody:
      "Contactez l’administration si vous souhaitez réexaminer votre situation.",
    reasonPrefix: "Motif",
    checkStatus: "Vérifier le statut",
    disabledNote:
      "Les demandes seront disponibles dès l’activation de l’approbation des producteurs.",
  },
  reply: {
    title: "Répondre à la demande d’informations",
    adminMessageLabel: "Informations demandées par UZTA",
    replyLabel: "Votre réponse",
    replyPlaceholder: "Expliquez ou précisez les éléments demandés…",
    docsLabel: "Mettre à jour les notes de vérification (optionnel)",
    surplusLabel: "Mettre à jour la justification de surplus (optionnel)",
    submit: "Envoyer la réponse",
    sending: "Envoi en cours…",
    success: "Réponse envoyée. Votre demande est de nouveau en cours d’examen.",
    error: "Impossible d’envoyer la réponse. Veuillez réessayer.",
    validationError: "Saisissez une réponse avant de l’envoyer.",
  },
  admin: {
    title: "Demandes de vendeurs",
    waitingHeading: "En attente d’examen",
    needsInfoHeading: "En attente de réponse",
    reviewedHeading: "Demandes examinées",
    refresh: "Actualiser",
    loading: "Chargement des demandes…",
    emptyWaiting: "Aucune demande en attente.",
    updated: "Demande mise à jour.",
    reviewButton: "Examiner la demande",
    detailsButton: "Consulter les détails",
    reserved: "Accès réservé à l’administration.",
    loadError: "Impossible de charger les demandes.",
    contactHeading: "Contact privé",
    detailsHeading: "Détails de la demande",
    consentHeading: "Consentement et conditions",
    acceptedAtLabel: "Date serveur",
    versionLabel: "Version",
    commissionLabel: "Commission affichée (prévue)",
    declarationsAccepted: "7 déclarations acceptées",
    declarationsPending: "Sans enregistrement structuré (legacy)",
    surplusLabel: "Justification des surplus propres",
    docsLabel: "Documentation indiquée",
    productsLabel: "Produits",
    websiteLabel: "Site ou réseaux",
    applicantReplyLabel: "Dernière réponse du demandeur",
    historyHeading: "Historique des événements",
    historyEmpty: "Aucun événement enregistré.",
    historyLoading: "Chargement de l’historique…",
    internalNoteBadge: "Note interne (admin uniquement)",
    confirmChange: "Confirmer le changement de statut",
    reasonLabelRequired: "Motif visible par le demandeur (obligatoire)",
    reasonLabelOptional: "Motif visible par le demandeur (optionnel)",
    internalNoteLabel: "Note interne administrative (privée, jamais visible par le demandeur)",
    internalNoteHint: "Seuls les administrateurs UZTA peuvent voir cette note.",
    checklistTitlePrivate: "Vérification obligatoire — Particulier (surplus)",
    checklistTitlePro: "Vérification obligatoire — Producteur professionnel",
    checklistTitleLegacy: "Vérification obligatoire — Vendeur existant",
    checklistRequiredHint:
      "Cochez toutes les vérifications avant d’approuver la demande.",
    confirmButton: "Confirmer",
    cancelButton: "Annuler",
    reasonRequiredError: "Un motif est obligatoire pour cette action.",
    checklistRequiredError:
      "Toutes les vérifications obligatoires doivent être cochées avant d’approuver.",
  },
  guards: {
    modeLockedNote:
      "Modalité fixée par votre demande approuvée. Non modifiable depuis votre compte.",
    privateCategoriesNote:
      "En tant que particulier, vous ne pouvez proposer que des fruits et légumes frais non transformés.",
    privateCategoryError:
      "Les particuliers ne peuvent publier que des fruits et légumes frais.",
    suspendedOrdersNotice:
      "Votre compte vendeur est suspendu temporairement : vous pouvez consulter vos commandes en attente pour gérer les incidents, sans publier ni accepter de nouvelles ventes.",
  },
};

const en: SellerReviewCopy = {
  statusLabels: {
    pending: "Pending",
    needs_info: "Information requested",
    approved: "Approved",
    rejected: "Rejected",
    suspended: "Suspended",
    revoked: "Revoked",
  },
  modeLabels: {
    professional: "Professional · 3% planned",
    private: "Private seller · 5% planned",
    legacy: "Existing seller",
  },
  eventLabels: {
    submitted: "Application submitted",
    needs_info: "Additional information requested",
    applicant_reply: "Applicant reply",
    approved: "Application approved",
    rejected: "Application rejected",
    suspended: "Seller suspended",
    revoked: "Permission revoked",
    legacy_seeded: "Previous account recorded",
  },
  checklistLabels: {
    own_production: "Confirmed own production declared",
    genuine_surplus: "Confirmed genuine non-commercial surplus",
    no_resale: "Confirmed no resale of third-party products",
    allowed_categories:
      "Confirmed offered categories are allowed (fresh fruits and vegetables)",
    activity_verified: "Reviewed declared professional activity",
    own_or_declared_origin: "Origin and production type are coherent",
    categories_coherent: "Product categories match this modality",
    info_reviewed: "Reviewed all required application information",
  },
  actions: {
    needs_info: "Request info",
    approved: "Approve",
    rejected: "Reject",
    suspended: "Suspend",
    revoked: "Revoke access",
  },
  entry: {
    title: "Become a seller",
    ctaNew: "Apply in Sell on UZTA",
    ctaRetry: "Submit a new application",
    ctaReply: "Reply to info request",
    ctaManage: "Go to my shop",
    ctaOrders: "View pending orders",
    intro:
      "All seller applications go through a single process with modality selection and explicit acceptance of the terms.",
    pendingTitle: "Your application is pending approval",
    pendingBody:
      "The UZTA team reviews applications manually. Once approved, you can create your shop and publish.",
    needsInfoTitle: "Additional information needed",
    needsInfoBody:
      "Review the message from UZTA and send your reply to continue review.",
    approvedTitle: "Application approved",
    approvedBody: "Your account is approved to sell on UZTA.",
    rejectedTitle: "Application rejected",
    rejectedBody:
      "Review the reason below and submit a new application when ready.",
    suspendedTitle: "Your seller account is temporarily suspended",
    suspendedBody:
      "You cannot publish or accept new orders while suspended, but you can still review pending orders.",
    revokedTitle: "Your seller permission has been revoked",
    revokedBody: "Contact administration if you need your status reviewed.",
    reasonPrefix: "Reason",
    checkStatus: "Check status",
    disabledNote:
      "Applications will be available once producer approval is enabled.",
  },
  reply: {
    title: "Reply to the information request",
    adminMessageLabel: "Information requested by UZTA",
    replyLabel: "Your reply",
    replyPlaceholder: "Explain or clarify the requested details…",
    docsLabel: "Update verification notes (optional)",
    surplusLabel: "Update own-surplus justification (optional)",
    submit: "Send reply",
    sending: "Sending reply…",
    success: "Reply sent. Your application is back under review.",
    error: "Could not send reply. Please try again.",
    validationError: "Please enter a reply before sending.",
  },
  admin: {
    title: "Producer applications",
    waitingHeading: "Pending review",
    needsInfoHeading: "Awaiting reply",
    reviewedHeading: "Reviewed applications",
    refresh: "Refresh",
    loading: "Loading applications…",
    emptyWaiting: "No pending applications.",
    updated: "Application updated.",
    reviewButton: "Review application",
    detailsButton: "View details",
    reserved: "Restricted to administration.",
    loadError: "Could not load applications.",
    contactHeading: "Private contact",
    detailsHeading: "Application details",
    consentHeading: "Consent and terms",
    acceptedAtLabel: "Server date",
    versionLabel: "Version",
    commissionLabel: "Shown commission (planned)",
    declarationsAccepted: "7 declarations accepted",
    declarationsPending: "No structured record (legacy)",
    surplusLabel: "Own surplus justification",
    docsLabel: "Verification notes",
    productsLabel: "Products",
    websiteLabel: "Website or social links",
    applicantReplyLabel: "Latest applicant reply",
    historyHeading: "Event history",
    historyEmpty: "No events recorded yet.",
    historyLoading: "Loading history…",
    internalNoteBadge: "Internal note (admin only)",
    confirmChange: "Confirm status change",
    reasonLabelRequired: "Reason visible to applicant (required)",
    reasonLabelOptional: "Reason visible to applicant (optional)",
    internalNoteLabel: "Internal admin note (private, never shown to applicant)",
    internalNoteHint: "Only UZTA administrators can read this note.",
    checklistTitlePrivate: "Mandatory checklist — Private seller (surplus)",
    checklistTitlePro: "Mandatory checklist — Professional producer",
    checklistTitleLegacy: "Mandatory check — Existing seller",
    checklistRequiredHint:
      "Complete every check before approving this application.",
    confirmButton: "Confirm",
    cancelButton: "Cancel",
    reasonRequiredError: "A reason is required for this action.",
    checklistRequiredError:
      "You must complete all mandatory checks before approving.",
  },
  guards: {
    modeLockedNote:
      "Modality locked by your approved application. It cannot be changed from your account.",
    privateCategoriesNote:
      "As a private seller, you may initially publish only fresh, unprocessed fruits and vegetables.",
    privateCategoryError:
      "Private sellers can only publish fresh fruits and vegetables.",
    suspendedOrdersNotice:
      "Your seller account is temporarily suspended: you may view pending orders to handle incidents, but publishing, new sales, and completing deliveries are disabled.",
  },
};

const eu: SellerReviewCopy = {
  statusLabels: {
    pending: "Zain",
    needs_info: "Informazioa eskatuta",
    approved: "Onartua",
    rejected: "Baztertua",
    suspended: "Bertan behera utzia",
    revoked: "Kendua",
  },
  modeLabels: {
    professional: "Profesionala · % 3 aurreikusia",
    private: "Partikularra · % 5 aurreikusia",
    legacy: "Dagoen saltzailea",
  },
  eventLabels: {
    submitted: "Eskaera bidalia",
    needs_info: "Informazio gehigarria eskatuta",
    applicant_reply: "Eskatzailearen erantzuna",
    approved: "Eskaera onartua",
    rejected: "Eskaera baztertua",
    suspended: "Saltzailea bertan behera utzia",
    revoked: "Baimena kendua",
    legacy_seeded: "Aurreko alta erregistratuta",
  },
  checklistLabels: {
    own_production: "Bere ekoizpen propioa dela egiaztatzen dut",
    genuine_surplus: "Merkataritzakoak ez diren benetako soberakinak direla egiaztatzen dut",
    no_resale: "Hirugarrenen produkturik ez duela birsaltzen egiaztatzen dut",
    allowed_categories:
      "Proposatutako kategoriak baimenduta daudela egiaztatzen dut (fruta eta barazki freskoak)",
    activity_verified: "Adierazitako jarduera profesionala berrikusi dut",
    own_or_declared_origin: "Jatorria eta ekoizpen mota koherenteak dira",
    categories_coherent: "Kategoriak modalitatearekin bat datoz",
    info_reviewed: "Eskaeraren beharrezko informazio guztia berrikusi dut",
  },
  actions: {
    needs_info: "Informazioa eskatu",
    approved: "Onartu",
    rejected: "Baztertu",
    suspended: "Bertan behera utzi",
    revoked: "Baimena kendu",
  },
  entry: {
    title: "Ekoizle izan nahi dut",
    ctaNew: "Eskatu sarbidea UZTAn saldu atalean",
    ctaRetry: "Bidali eskaera berria",
    ctaReply: "Erantzun informazio-eskaerari",
    ctaManage: "Joan nire dendara",
    ctaOrders: "Ikusi zain dauden eskaerak",
    intro:
      "Eskaera guztiak prozesu bakarretik igarotzen dira, modalitatea hautatuz eta baldintzak espresuki onartuz.",
    pendingTitle: "Zure eskaera onarpenaren zain dago",
    pendingBody:
      "UZTA taldeak eskuz berrikusten du zure eskaera. Onartzen denean, denda sortu ahal izango duzu.",
    needsInfoTitle: "Informazio gehigarria behar dugu",
    needsInfoBody:
      "Berrikusi UZTAren mezua eta bidali erantzuna berrikuspenarekin jarraitzeko.",
    approvedTitle: "Eskaera onartua",
    approvedBody: "Zure kontuak UZTAn saltzeko baimena du.",
    rejectedTitle: "Eskaera baztertua",
    rejectedBody: "Arrazoia kontsultatu eta eskaera berria bidal dezakezu.",
    suspendedTitle: "Zure saltzaile kontua aldi baterako bertan behera utzita dago",
    suspendedBody:
      "Ezin duzu argitaratu edo eskaera berririk onartu, baina zain dauden eskaerak kontsulta ditzakezu.",
    revokedTitle: "Zure saltzaile baimena kendu da",
    revokedBody: "Jarri harremanetan administrazioarekin egoera berrikusteko.",
    reasonPrefix: "Arrazoia",
    checkStatus: "Egiaztatu egoera",
    disabledNote:
      "Eskaerak erabilgarri egongo dira ekoizleen onarpena aktibatzean.",
  },
  reply: {
    title: "Erantzun informazio-eskaerari",
    adminMessageLabel: "UZTAk eskatutako informazioa",
    replyLabel: "Zure erantzuna",
    replyPlaceholder: "Azaldu edo argitu eskatutako datuak…",
    docsLabel: "Eguneratu egiaztapen oharrak (aukerakoa)",
    surplusLabel: "Eguneratu soberakin propioen justifikazioa (aukerakoa)",
    submit: "Bidali erantzuna",
    sending: "Erantzuna bidaltzen…",
    success: "Erantzuna bidalia. Zure eskaera berrikuspenean dago berriro.",
    error: "Ezin izan da erantzuna bidali. Saiatu berriro.",
    validationError: "Idatzi erantzun bat bidali aurretik.",
  },
  admin: {
    title: "Ekoizleen eskaerak",
    waitingHeading: "Berrikuspenaren zain",
    needsInfoHeading: "Erantzunaren zain",
    reviewedHeading: "Berrikusitako eskaerak",
    refresh: "Eguneratu",
    loading: "Eskaerak kargatzen…",
    emptyWaiting: "Ez dago eskaerarik zain.",
    updated: "Eskaera eguneratu da.",
    reviewButton: "Berrikusi eskaera",
    detailsButton: "Ikusi xehetasunak",
    reserved: "Administraziorako sarbidea soilik.",
    loadError: "Ezin izan dira eskaerak kargatu.",
    contactHeading: "Harremanetarako datu pribatuak",
    detailsHeading: "Eskaeraren xehetasunak",
    consentHeading: "Adostasuna eta baldintzak",
    acceptedAtLabel: "Zerbitzari data",
    versionLabel: "Bertsioa",
    commissionLabel: "Erakutsitako komisioa (aurreikusia)",
    declarationsAccepted: "7 adierazpen onartuta",
    declarationsPending: "Erregistro egituraturik gabe (legacy)",
    surplusLabel: "Soberakin propioen justifikazioa",
    docsLabel: "Adierazitako dokumentazioa",
    productsLabel: "Produktuak",
    websiteLabel: "Webgunea edo sareak",
    applicantReplyLabel: "Eskatzailearen azken erantzuna",
    historyHeading: "Gertaeren historia",
    historyEmpty: "Ez dago gertaerarik oraindik.",
    historyLoading: "Historia kargatzen…",
    internalNoteBadge: "Barne oharra (admin soilik)",
    confirmChange: "Berretsi egoera aldaketa",
    reasonLabelRequired: "Eskatzailearentzat ikusgai dagoen arrazoia (derrigorrezkoa)",
    reasonLabelOptional: "Eskatzailearentzat ikusgai dagoen arrazoia (aukerakoa)",
    internalNoteLabel: "Barne ohar administratiboa (pribatua, inoiz ez eskatzailearentzat ikusgai)",
    internalNoteHint: "UZTAko administratzaileek bakarrik ikus dezakete ohar hau.",
    checklistTitlePrivate: "Derrigorrezko egiaztapena — Partikularra (soberakinak)",
    checklistTitlePro: "Derrigorrezko egiaztapena — Ekoizle profesionala",
    checklistTitleLegacy: "Derrigorrezko egiaztapena — Dagoen saltzailea",
    checklistRequiredHint:
      "Markatu egiaztapen guztiak eskaera onartu aurretik.",
    confirmButton: "Berretsi",
    cancelButton: "Utzi",
    reasonRequiredError: "Arrazoi bat adierazi behar duzu ekintza honetarako.",
    checklistRequiredError:
      "Egiaztapen derrigorrezko guztiak bete behar dituzu onartu aurretik.",
  },
  guards: {
    modeLockedNote:
      "Onartutako eskaerak finkatutako modalitatea. Ezin da zure kontutik aldatu.",
    privateCategoriesNote:
      "Partikular gisa, hasieran fruta eta barazki freskoak soilik argitaratu ditzakezu.",
    privateCategoryError:
      "Partikularrek fruta eta barazki freskoak soilik argitaratu ditzakete.",
    suspendedOrdersNotice:
      "Zure saltzaile kontua bertan behera utzita dago: zain dauden eskaerak ikus ditzakezu gorabeherak konpontzeko, baina ezin duzu argitaratu, salmenta berririk onartu edo entregak amaitu.",
  },
};

export const sellerReviewCopy: Record<Language, SellerReviewCopy> = {
  es,
  fr,
  en,
  eu,
};
