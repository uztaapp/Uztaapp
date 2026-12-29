export type ReportLanguage = "es" | "fr" | "en" | "eu";

export type ReportType =
  | "general"
  | "monthly_summary"
  | "producer_statement"
  | "operations_history"
  | "accounting"
  | "custom";

export interface ReportCopy {
  brandSubtitle: string;
  pageLabel: string;
  issuedLabel: string;
  periodLabel: string;
  numberLabel: string;
  versionLabel: string;
  languageLabel: string;
  hashLabel: string;
  commissionNotActive: string;
  commissionActiveLabel: string;
  examplesIncluded: string;
  examplesExcluded: string;
  noData: string;
  noExpenses: string;
  noOperations: string;
  noIncidents: string;
  noEvents: string;
  yes: string;
  no: string;
  unavailable: string;
  types: Record<ReportType, { title: string; short: string; desc: string }>;
  sections: {
    producers: string;
    products: string;
    orders: string;
    pickups: string;
    producerSales: string;
    platformRevenue: string;
    incidents: string;
    expenses: string;
    result: string;
    comparison: string;
    annualSummary: string;
    operations: string;
    reconciliation: string;
    evolution: string;
    producerInfo: string;
    limitations: string;
  };
  fields: {
    registered: string;
    active: string;
    inactive: string;
    total: string;
    published: string;
    available: string;
    received: string;
    pending: string;
    completed: string;
    cancelled: string;
    overdue: string;
    salesCount: string;
    voidedSales: string;
    grossSales: string;
    sellerNet: string;
    ownRevenue: string;
    commissionBase: string;
    commissionRegistered: string;
    commissionGenerated: string;
    commissionInvoiced: string;
    commissionCollected: string;
    commissionPending: string;
    adjustments: string;
    expensesRecorded: string;
    resultBeforeTax: string;
    cashResultBeforeTax: string;
    taxReserve: string;
    cashTaxReserve: string;
    estimatedAvailable: string;
    cashEstimatedAvailable: string;
    overflowOpen: string;
    overflowResolved: string;
    lowReviews: string;
    rateBps: string;
    location: string;
    sellerType: string;
    ecological: string;
    status: string;
    date: string;
    orderRef: string;
    saleRef: string;
    producer: string;
    buyerRef: string;
    productsList: string;
    amount: string;
    payment: string;
    commission: string;
    collectionStatus: string;
    description: string;
    category: string;
    reference: string;
    operationType: string;
    summary: string;
    month: string;
    year: string;
    qty: string;
    unitPrice: string;
    lineTotal: string;
    professional: string;
    privateSeller: string;
  };
  commissionStatus: {
    not_active: string;
    voided: string;
    no_sale: string;
    zero_rate: string;
    collected: string;
    partial: string;
    pending: string;
  };
  categories: Record<string, string>;
  opTypes: Record<string, string>;
  disclaimers: {
    monthlySummary: string;
    producerStatement: string;
    accounting: string;
    general: string;
    footer: string;
  };
  noteNoInvoices: string;
  noteSeparation: string;
  noteRateZero: string;
}

const es: ReportCopy = {
  brandSubtitle: "Centro de informes internos",
  pageLabel: "Página",
  issuedLabel: "Fecha de emisión (UTC)",
  periodLabel: "Periodo",
  numberLabel: "Número único",
  versionLabel: "Versión",
  languageLabel: "Idioma",
  hashLabel: "Huella SHA-256",
  commissionNotActive: "COMISIÓN NO ACTIVADA",
  commissionActiveLabel: "Comisión activa",
  examplesIncluded: "Incluye registros de ejemplo",
  examplesExcluded: "Registros de ejemplo excluidos",
  noData: "Sin datos registrados en este periodo.",
  noExpenses: "Sin gastos registrados en este periodo.",
  noOperations: "Sin operaciones registradas para los filtros seleccionados.",
  noIncidents: "Sin incidencias registradas en este periodo.",
  noEvents: "Sin acontecimientos registrados en este periodo.",
  yes: "Sí",
  no: "No",
  unavailable: "No disponible",
  types: {
    general: {
      title: "INFORME GENERAL DE UZTA",
      short: "Informe general",
      desc: "Resumen ejecutivo de productores, catálogo, pedidos, recogidas, ventas, comisiones e incidencias.",
    },
    monthly_summary: {
      title: "MI RESUMEN MENSUAL",
      short: "Mi resumen mensual",
      desc: "Seguimiento económico interno mensual con ingresos propios, gastos, resultado, reserva fiscal orientativa y comparativa anual.",
    },
    producer_statement: {
      title: "EXTRACTO MENSUAL POR PRODUCTOR",
      short: "Extracto por productor",
      desc: "Detalle de pedidos, líneas históricas, recogidas, comisiones e incidencias de un productor concreto.",
    },
    operations_history: {
      title: "HISTORIAL DE OPERACIONES",
      short: "Historial de operaciones",
      desc: "Registro cronológico de acontecimientos reales: pedidos, cancelaciones, ventas, comisiones, incidencias y gastos.",
    },
    accounting: {
      title: "INFORME PARA GESTORÍA",
      short: "Informe para gestoría",
      desc: "Documento ordenado para conciliación con ingresos propios, comisiones, gastos y resumen anual.",
    },
    custom: {
      title: "INFORME PERSONALIZADO",
      short: "Informe personalizado",
      desc: "Selección flexible de periodo, productor, estado y bloques de información.",
    },
  },
  sections: {
    producers: "Productores",
    products: "Productos",
    orders: "Pedidos",
    pickups: "Recogidas",
    producerSales: "Ventas de productores (volumen bruto de la plataforma)",
    platformRevenue: "Ingresos propios de UZTA (comisiones)",
    incidents: "Incidencias registradas",
    expenses: "Gastos registrados",
    result: "Resultado y disponibilidad estimada",
    comparison: "Comparación con meses anteriores",
    annualSummary: "Resumen anual acumulado",
    operations: "Detalle de operaciones",
    reconciliation: "Líneas para conciliación (ventas y comisiones)",
    evolution: "Evolución temporal (6 meses)",
    producerInfo: "Identificación del productor",
    limitations: "Alcance y datos no disponibles",
  },
  fields: {
    registered: "Registrados",
    active: "Activos",
    inactive: "Pausados / inactivos",
    total: "Total",
    published: "Publicados",
    available: "Disponibles (con stock)",
    received: "Recibidos",
    pending: "Pendientes",
    completed: "Completados",
    cancelled: "Cancelados",
    overdue: "Pendientes vencidas",
    salesCount: "Ventas completadas",
    voidedSales: "Ventas anuladas",
    grossSales: "Ventas brutas de productores",
    sellerNet: "Neto de productores",
    ownRevenue: "Ingresos propios de UZTA",
    commissionBase: "Base de comisión",
    commissionRegistered: "Comisiones registradas",
    commissionGenerated: "Comisiones generadas",
    commissionInvoiced: "Comisiones facturadas",
    commissionCollected: "Comisiones cobradas",
    commissionPending: "Comisiones pendientes",
    adjustments: "Ajustes y devoluciones",
    expensesRecorded: "Gastos registrados",
    resultBeforeTax: "Resultado antes de impuestos (base registrada)",
    cashResultBeforeTax: "Resultado antes de impuestos (base cobrada)",
    taxReserve: "Reserva fiscal orientativa",
    cashTaxReserve: "Reserva fiscal orientativa (base cobrada)",
    estimatedAvailable: "Disponibilidad estimada (base registrada)",
    cashEstimatedAvailable: "Disponibilidad estimada (base cobrada)",
    overflowOpen: "Excesos de stock abiertos",
    overflowResolved: "Excesos de stock resueltos",
    lowReviews: "Reseñas bajas (1–2 ★)",
    rateBps: "Tipo configurado",
    location: "Localidad",
    sellerType: "Tipo",
    ecological: "Ecológico",
    status: "Estado",
    date: "Fecha",
    orderRef: "Pedido",
    saleRef: "Venta",
    producer: "Productor",
    buyerRef: "Comprador (ref.)",
    productsList: "Productos",
    amount: "Importe",
    payment: "Pago pref.",
    commission: "Comisión",
    collectionStatus: "Estado cobro",
    description: "Descripción",
    category: "Categoría",
    reference: "Referencia",
    operationType: "Tipo de operación",
    summary: "Resumen",
    month: "Mes",
    year: "Año",
    qty: "Cant.",
    unitPrice: "Precio unit.",
    lineTotal: "Subtotal",
    professional: "Profesional",
    privateSeller: "Particular",
  },
  commissionStatus: {
    not_active: "COMISIÓN NO ACTIVADA",
    voided: "Anulada",
    no_sale: "Sin venta",
    zero_rate: "0 % (inactiva)",
    collected: "Cobrada",
    partial: "Cobro parcial",
    pending: "Pendiente",
  },
  categories: {
    hosting: "Alojamiento e infraestructura",
    software: "Software y licencias",
    legal: "Legal y gestoría",
    marketing: "Difusión y marketing",
    fees: "Comisiones bancarias / tasas",
    hardware: "Equipamiento",
    other: "Otros",
  },
  opTypes: {
    order_created: "Pedido creado",
    order_cancelled: "Cancelación",
    sale_completed: "Venta completada",
    commission_collect: "Cobro comisión",
    commission_adjust: "Ajuste comisión",
    commission_void: "Anulación comisión",
    stock_overflow: "Exceso de stock",
    expense: "Gasto",
    audit: "Auditoría admin",
  },
  disclaimers: {
    monthlySummary:
      "Documento interno de seguimiento llamado exclusivamente «MI RESUMEN MENSUAL». No es una nómina ni un documento salarial, fiscal o contable oficial, y no incluye necesariamente impuestos ni cotizaciones sociales.",
    producerStatement:
      "Este documento refleja las operaciones registradas en UZTA. No acredita por sí mismo el pago bancario del comprador al productor ni sustituye una factura o justificante de pago.",
    accounting:
      "Documento interno de apoyo para conciliación. No constituye libro contable oficial, factura legal ni declaración tributaria. No se generan facturas ni pagos bancarios automáticos en esta versión de UZTA.",
    general:
      "Los importes de ventas corresponden al volumen bruto de los productores y se muestran separados de las comisiones o ingresos propios de UZTA.",
    footer: "UZTA · Documento interno generado desde datos registrados en PostgreSQL",
  },
  noteNoInvoices: "Facturación oficial no implementada en UZTA (no disponible).",
  noteSeparation:
    "Las ventas brutas de los productores no constituyen ingresos de UZTA.",
  noteRateZero:
    "Configuración actual: rate_bps = 0 y commercial_reviewed = false. Las comisiones permanecen desactivadas.",
};

const fr: ReportCopy = {
  brandSubtitle: "Centre de rapports internes",
  pageLabel: "Page",
  issuedLabel: "Date d'émission (UTC)",
  periodLabel: "Période",
  numberLabel: "Numéro unique",
  versionLabel: "Version",
  languageLabel: "Langue",
  hashLabel: "Empreinte SHA-256",
  commissionNotActive: "COMMISSION NON ACTIVÉE",
  commissionActiveLabel: "Commission active",
  examplesIncluded: "Inclut des données d'exemple",
  examplesExcluded: "Données d'exemple exclues",
  noData: "Aucune donnée enregistrée sur cette période.",
  noExpenses: "Aucune dépense enregistrée sur cette période.",
  noOperations: "Aucune opération enregistrée pour les filtres choisis.",
  noIncidents: "Aucun incident enregistré sur cette période.",
  noEvents: "Aucun événement enregistré sur cette période.",
  yes: "Oui",
  no: "Non",
  unavailable: "Indisponible",
  types: {
    general: {
      title: "RAPPORT GÉNÉRAL UZTA",
      short: "Rapport général",
      desc: "Synthèse des producteurs, catalogue, commandes, retraits, ventes, commissions et incidents.",
    },
    monthly_summary: {
      title: "MON RÉSUMÉ MENSUEL",
      short: "Mon résumé mensuel",
      desc: "Suivi économique interne mensuel : revenus propres, dépenses, résultat, réserve fiscale indicative et comparaison annuelle.",
    },
    producer_statement: {
      title: "RELEVÉ MENSUEL PAR PRODUCTEUR",
      short: "Relevé par producteur",
      desc: "Détail des commandes, lignes historiques, retraits, commissions et incidents d'un producteur.",
    },
    operations_history: {
      title: "HISTORIQUE DES OPÉRATIONS",
      short: "Historique des opérations",
      desc: "Journal chronologique des événements réels : commandes, annulations, ventes, commissions, incidents et dépenses.",
    },
    accounting: {
      title: "RAPPORT POUR CABINET COMPTABLE",
      short: "Rapport comptable",
      desc: "Document structuré pour le rapprochement : revenus propres, commissions, dépenses et résumé annuel.",
    },
    custom: {
      title: "RAPPORT PERSONNALISÉ",
      short: "Rapport personnalisé",
      desc: "Sélection libre de période, producteur, statut et sections.",
    },
  },
  sections: {
    producers: "Producteurs",
    products: "Produits",
    orders: "Commandes",
    pickups: "Retraits",
    producerSales: "Ventes des producteurs (volume brut plateforme)",
    platformRevenue: "Revenus propres UZTA (commissions)",
    incidents: "Incidents enregistrés",
    expenses: "Dépenses enregistrées",
    result: "Résultat et disponibilité estimée",
    comparison: "Comparaison avec les mois précédents",
    annualSummary: "Résumé annuel cumulé",
    operations: "Détail des opérations",
    reconciliation: "Lignes de rapprochement (ventes et commissions)",
    evolution: "Évolution temporelle (6 mois)",
    producerInfo: "Identification du producteur",
    limitations: "Portée et données non disponibles",
  },
  fields: {
    registered: "Inscrits",
    active: "Actifs",
    inactive: "En pause / inactifs",
    total: "Total",
    published: "Publiés",
    available: "Disponibles (en stock)",
    received: "Reçues",
    pending: "En attente",
    completed: "Terminées",
    cancelled: "Annulées",
    overdue: "En retard",
    salesCount: "Ventes terminées",
    voidedSales: "Ventes annulées",
    grossSales: "Ventes brutes producteurs",
    sellerNet: "Net producteurs",
    ownRevenue: "Revenus propres UZTA",
    commissionBase: "Base de commission",
    commissionRegistered: "Commissions enregistrées",
    commissionGenerated: "Commissions générées",
    commissionInvoiced: "Commissions facturées",
    commissionCollected: "Commissions encaissées",
    commissionPending: "Commissions en attente",
    adjustments: "Ajustements et avoirs",
    expensesRecorded: "Dépenses enregistrées",
    resultBeforeTax: "Résultat avant impôts (base enregistrée)",
    cashResultBeforeTax: "Résultat avant impôts (base encaissée)",
    taxReserve: "Réserve fiscale indicative",
    cashTaxReserve: "Réserve fiscale indicative (encaissée)",
    estimatedAvailable: "Disponibilité estimée (enregistrée)",
    cashEstimatedAvailable: "Disponibilité estimée (encaissée)",
    overflowOpen: "Surplus de stock ouverts",
    overflowResolved: "Surplus de stock résolus",
    lowReviews: "Avis bas (1–2 ★)",
    rateBps: "Taux configuré",
    location: "Localité",
    sellerType: "Type",
    ecological: "Biologique",
    status: "Statut",
    date: "Date",
    orderRef: "Commande",
    saleRef: "Vente",
    producer: "Producteur",
    buyerRef: "Acheteur (réf.)",
    productsList: "Produits",
    amount: "Montant",
    payment: "Paiement préf.",
    commission: "Commission",
    collectionStatus: "Statut encais.",
    description: "Description",
    category: "Catégorie",
    reference: "Référence",
    operationType: "Type d'opération",
    summary: "Résumé",
    month: "Mois",
    year: "Année",
    qty: "Qté",
    unitPrice: "Prix unit.",
    lineTotal: "Sous-total",
    professional: "Professionnel",
    privateSeller: "Particulier",
  },
  commissionStatus: {
    not_active: "COMMISSION NON ACTIVÉE",
    voided: "Annulée",
    no_sale: "Sans vente",
    zero_rate: "0 % (inactive)",
    collected: "Encaissée",
    partial: "Partielle",
    pending: "En attente",
  },
  categories: {
    hosting: "Hébergement et infrastructure",
    software: "Logiciels et licences",
    legal: "Juridique et comptable",
    marketing: "Communication et marketing",
    fees: "Frais bancaires / taxes",
    hardware: "Matériel",
    other: "Autres",
  },
  opTypes: {
    order_created: "Commande créée",
    order_cancelled: "Annulation",
    sale_completed: "Vente terminée",
    commission_collect: "Encaissement comm.",
    commission_adjust: "Ajustement comm.",
    commission_void: "Annulation comm.",
    stock_overflow: "Surplus de stock",
    expense: "Dépense",
    audit: "Audit admin",
  },
  disclaimers: {
    monthlySummary:
      "Document interne de suivi intitulé uniquement « MON RÉSUMÉ MENSUEL ». Ce n'est ni un bulletin de paie ni un document salarial, fiscal ou comptable officiel, et il n'inclut pas nécessairement les impôts ni les cotisations sociales.",
    producerStatement:
      "Ce document reflète les opérations enregistrées dans UZTA. Il n'atteste pas par lui-même du paiement bancaire de l'acheteur au producteur et ne remplace pas une facture ni un justificatif de paiement.",
    accounting:
      "Document interne d'aide au rapprochement. Il ne constitue ni un livre comptable officiel, ni une facture légale, ni une déclaration fiscale.",
    general:
      "Les ventes correspondent au volume brut des producteurs et sont présentées séparément des commissions et revenus propres d'UZTA.",
    footer: "UZTA · Document interne généré à partir des données PostgreSQL",
  },
  noteNoInvoices: "Facturation officielle non implémentée dans UZTA (indisponible).",
  noteSeparation:
    "Les ventes brutes des producteurs ne constituent pas des revenus d'UZTA.",
  noteRateZero:
    "Configuration actuelle : rate_bps = 0 et commercial_reviewed = false. Les commissions restent désactivées.",
};

const en: ReportCopy = {
  brandSubtitle: "Internal reporting center",
  pageLabel: "Page",
  issuedLabel: "Issued at (UTC)",
  periodLabel: "Period",
  numberLabel: "Unique number",
  versionLabel: "Version",
  languageLabel: "Language",
  hashLabel: "SHA-256 fingerprint",
  commissionNotActive: "COMMISSION NOT ACTIVE",
  commissionActiveLabel: "Commission active",
  examplesIncluded: "Includes example records",
  examplesExcluded: "Example records excluded",
  noData: "No data recorded for this period.",
  noExpenses: "No expenses recorded for this period.",
  noOperations: "No operations recorded for the selected filters.",
  noIncidents: "No incidents recorded for this period.",
  noEvents: "No events recorded for this period.",
  yes: "Yes",
  no: "No",
  unavailable: "Unavailable",
  types: {
    general: {
      title: "UZTA GENERAL REPORT",
      short: "General report",
      desc: "Executive overview of producers, catalogue, orders, pickups, sales, commissions, and incidents.",
    },
    monthly_summary: {
      title: "MY MONTHLY SUMMARY",
      short: "My monthly summary",
      desc: "Internal monthly tracking with platform revenue, expenses, result, configurable tax reserve estimate, and annual comparison.",
    },
    producer_statement: {
      title: "MONTHLY PRODUCER STATEMENT",
      short: "Producer statement",
      desc: "Detailed orders, historical lines, pickups, commissions, and incidents for a single producer.",
    },
    operations_history: {
      title: "OPERATIONS HISTORY",
      short: "Operations history",
      desc: "Chronological log of real recorded events: orders, cancellations, sales, commissions, incidents, and expenses.",
    },
    accounting: {
      title: "ACCOUNTING REPORT",
      short: "Accounting report",
      desc: "Structured reconciliation summary with own revenue, commissions, expenses, and annual totals.",
    },
    custom: {
      title: "CUSTOM REPORT",
      short: "Custom report",
      desc: "Flexible selection of period, producer, order status, and report sections.",
    },
  },
  sections: {
    producers: "Producers",
    products: "Products",
    orders: "Orders",
    pickups: "Pickups",
    producerSales: "Producer sales (gross platform volume)",
    platformRevenue: "UZTA own revenue (commissions)",
    incidents: "Recorded incidents",
    expenses: "Recorded expenses",
    result: "Result and estimated availability",
    comparison: "Comparison with previous months",
    annualSummary: "Annual cumulative summary",
    operations: "Operations breakdown",
    reconciliation: "Reconciliation lines (sales and commissions)",
    evolution: "Timeline (6 months)",
    producerInfo: "Producer identification",
    limitations: "Scope and unavailable data",
  },
  fields: {
    registered: "Registered",
    active: "Active",
    inactive: "Paused / inactive",
    total: "Total",
    published: "Published",
    available: "Available (in stock)",
    received: "Received",
    pending: "Pending",
    completed: "Completed",
    cancelled: "Cancelled",
    overdue: "Overdue pending",
    salesCount: "Completed sales",
    voidedSales: "Voided sales",
    grossSales: "Gross producer sales",
    sellerNet: "Producer net",
    ownRevenue: "UZTA own revenue",
    commissionBase: "Commission base",
    commissionRegistered: "Registered commissions",
    commissionGenerated: "Generated commissions",
    commissionInvoiced: "Invoiced commissions",
    commissionCollected: "Collected commissions",
    commissionPending: "Pending commissions",
    adjustments: "Adjustments and refunds",
    expensesRecorded: "Recorded expenses",
    resultBeforeTax: "Result before taxes (accrual basis)",
    cashResultBeforeTax: "Result before taxes (cash basis)",
    taxReserve: "Indicative tax reserve",
    cashTaxReserve: "Indicative tax reserve (cash basis)",
    estimatedAvailable: "Estimated availability (accrual basis)",
    cashEstimatedAvailable: "Estimated availability (cash basis)",
    overflowOpen: "Open stock overflows",
    overflowResolved: "Resolved stock overflows",
    lowReviews: "Low reviews (1–2 ★)",
    rateBps: "Configured rate",
    location: "Location",
    sellerType: "Type",
    ecological: "Organic",
    status: "Status",
    date: "Date",
    orderRef: "Order",
    saleRef: "Sale",
    producer: "Producer",
    buyerRef: "Buyer (ref.)",
    productsList: "Products",
    amount: "Amount",
    payment: "Pref. payment",
    commission: "Commission",
    collectionStatus: "Collection status",
    description: "Description",
    category: "Category",
    reference: "Reference",
    operationType: "Operation type",
    summary: "Summary",
    month: "Month",
    year: "Year",
    qty: "Qty",
    unitPrice: "Unit price",
    lineTotal: "Subtotal",
    professional: "Professional",
    privateSeller: "Private",
  },
  commissionStatus: {
    not_active: "COMMISSION NOT ACTIVE",
    voided: "Voided",
    no_sale: "No sale",
    zero_rate: "0% (inactive)",
    collected: "Collected",
    partial: "Partial",
    pending: "Pending",
  },
  categories: {
    hosting: "Hosting & infrastructure",
    software: "Software & licenses",
    legal: "Legal & accounting",
    marketing: "Outreach & marketing",
    fees: "Bank fees / charges",
    hardware: "Hardware",
    other: "Other",
  },
  opTypes: {
    order_created: "Order created",
    order_cancelled: "Cancellation",
    sale_completed: "Sale completed",
    commission_collect: "Commission collected",
    commission_adjust: "Commission adjustment",
    commission_void: "Commission void",
    stock_overflow: "Stock overflow",
    expense: "Expense",
    audit: "Admin audit",
  },
  disclaimers: {
    monthlySummary:
      "Internal tracking document titled exclusively 'MY MONTHLY SUMMARY'. It is not a payslip, payroll statement, tax return, or official accounting document, and does not necessarily include taxes or social contributions.",
    producerStatement:
      "This document reflects operations recorded in UZTA. It does not by itself prove bank payment from the buyer to the producer and does not replace an invoice or payment receipt.",
    accounting:
      "Internal reconciliation aid. It is not an official ledger, legal invoice, or tax filing. Automatic invoicing and payouts are not active in this version of UZTA.",
    general:
      "Sales figures represent gross producer volume and are shown strictly separate from UZTA's own commissions or revenue.",
    footer: "UZTA · Internal document generated from PostgreSQL records",
  },
  noteNoInvoices: "Official invoicing is not implemented in UZTA (unavailable).",
  noteSeparation:
    "Gross producer sales are not UZTA platform revenue.",
  noteRateZero:
    "Current configuration: rate_bps = 0 and commercial_reviewed = false. Commissions remain inactive.",
};

const eu: ReportCopy = {
  brandSubtitle: "Barne txostenen zentroa",
  pageLabel: "Orrialdea",
  issuedLabel: "Jaulkipen-data (UTC)",
  periodLabel: "Aldia",
  numberLabel: "Zenbaki bakarra",
  versionLabel: "Bertsioa",
  languageLabel: "Hizkuntza",
  hashLabel: "SHA-256 aztarna",
  commissionNotActive: "KOMISIOA EZ DAGO AKTIBATUTA",
  commissionActiveLabel: "Komisioa aktibo",
  examplesIncluded: "Adibide-erregistroak barne",
  examplesExcluded: "Adibide-erregistroak kanpo",
  noData: "Ez dago daturik erregistratuta aldi honetan.",
  noExpenses: "Ez dago gasturik erregistratuta aldi honetan.",
  noOperations: "Ez dago eragiketarik hautatutako iragazkietarako.",
  noIncidents: "Ez dago gorabeherarik erregistratuta aldi honetan.",
  noEvents: "Ez dago gertakaririk erregistratuta aldi honetan.",
  yes: "Bai",
  no: "Ez",
  unavailable: "Ez dago erabilgarri",
  types: {
    general: {
      title: "UZTA TXOSTEN OROKORRA",
      short: "Txosten orokorra",
      desc: "Ekoizleen, katalogoaren, eskaeren, jasoketen, salmenten, komisioen eta gorabeheren laburpena.",
    },
    monthly_summary: {
      title: "NIRE HILEROKO LABURPENA",
      short: "Nire hileroko laburpena",
      desc: "Hileroko barne-jarraipen ekonomikoa: diru-sarrera propioak, gastuak, emaitza, zerga-erreserba orientagarria eta urteko alderaketa.",
    },
    producer_statement: {
      title: "EKOIZLEAREN HILEROKO LABURPENA",
      short: "Ekoizlearen laburpena",
      desc: "Ekoizle baten eskaerak, lerro historikoak, jasoketak, komisioak eta gorabeherak.",
    },
    operations_history: {
      title: "ERAGIKETEN HISTORIALA",
      short: "Eragiketen historiala",
      desc: "Benetan erregistratutako gertakarien erregistro kronologikoa.",
    },
    accounting: {
      title: "GESTORIARAKO TXOSTENA",
      short: "Gestoriarako txostena",
      desc: "Kontziliaziorako agiri ordenatua: diru-sarrera propioak, komisioak, gastuak eta urteko laburpena.",
    },
    custom: {
      title: "TXOSTEN PERTSONALIZATUA",
      short: "Txosten pertsonalizatua",
      desc: "Aldiaren, ekoizlearen, egoeraren eta atalen hautaketa malgua.",
    },
  },
  sections: {
    producers: "Ekoizleak",
    products: "Produktuak",
    orders: "Eskaerak",
    pickups: "Jasoketak",
    producerSales: "Ekoizleen salmentak (plataformaren bolumen gordina)",
    platformRevenue: "UZTAren diru-sarrera propioak (komisioak)",
    incidents: "Erregistratutako gorabeherak",
    expenses: "Erregistratutako gastuak",
    result: "Emaitza eta aurreikusitako erabilgarritasuna",
    comparison: "Aurreko hilabeteekiko alderaketa",
    annualSummary: "Urteko laburpen metatua",
    operations: "Eragiketen xehetasuna",
    reconciliation: "Kontziliazio-lerroak (salmentak eta komisioak)",
    evolution: "Denbora-bilakaera (6 hilabete)",
    producerInfo: "Ekoizlearen identifikazioa",
    limitations: "Irismena eta eskuragarri ez dauden datuak",
  },
  fields: {
    registered: "Erregistratuak",
    active: "Aktiboak",
    inactive: "Pausatuak / ez-aktiboak",
    total: "Guztira",
    published: "Argitaratuak",
    available: "Eskuragarri (stockarekin)",
    received: "Jasotakoak",
    pending: "Zain",
    completed: "Osatuak",
    cancelled: "Ezeztatuak",
    overdue: "Iraungita zain",
    salesCount: "Osatutako salmentak",
    voidedSales: "Baliogabetutako salmentak",
    grossSales: "Ekoizleen salmenta gordinak",
    sellerNet: "Ekoizleen garbia",
    ownRevenue: "UZTAren diru-sarrera propioak",
    commissionBase: "Komisioaren oinarria",
    commissionRegistered: "Erregistratutako komisioak",
    commissionGenerated: "Sortutako komisioak",
    commissionInvoiced: "Fakturatutako komisioak",
    commissionCollected: "Kobratutako komisioak",
    commissionPending: "Kobratzeko zain",
    adjustments: "Doikuntzak eta itzulketak",
    expensesRecorded: "Erregistratutako gastuak",
    resultBeforeTax: "Zergen aurreko emaitza (oinarri erregistratua)",
    cashResultBeforeTax: "Zergen aurreko emaitza (kobratutako oinarria)",
    taxReserve: "Zerga-erreserba orientagarria",
    cashTaxReserve: "Zerga-erreserba orientagarria (kobratua)",
    estimatedAvailable: "Aurreikusitako erabilgarritasuna",
    cashEstimatedAvailable: "Aurreikusitako erabilgarritasuna (kobratua)",
    overflowOpen: "Irekita dauden stock-soberakinak",
    overflowResolved: "Ebatzitako stock-soberakinak",
    lowReviews: "Iritzi baxuak (1–2 ★)",
    rateBps: "Konfiguratutako tasa",
    location: "Herria",
    sellerType: "Mota",
    ecological: "Ekologikoa",
    status: "Egoera",
    date: "Data",
    orderRef: "Eskaera",
    saleRef: "Salmenta",
    producer: "Ekoizlea",
    buyerRef: "Eroslea (err.)",
    productsList: "Produktuak",
    amount: "Zenbatekoa",
    payment: "Ordainketa hob.",
    commission: "Komisioa",
    collectionStatus: "Kobrantza-egoera",
    description: "Deskribapena",
    category: "Kategoria",
    reference: "Erreferentzia",
    operationType: "Eragiketa mota",
    summary: "Laburpena",
    month: "Hilabetea",
    year: "Urtea",
    qty: "Kop.",
    unitPrice: "Unitate-prezioa",
    lineTotal: "Azpitotala",
    professional: "Profesionala",
    privateSeller: "Partikularra",
  },
  commissionStatus: {
    not_active: "KOMISIOA EZ DAGO AKTIBATUTA",
    voided: "Baliogabetua",
    no_sale: "Salmentarik gabe",
    zero_rate: "% 0 (ez-aktibo)",
    collected: "Kobratua",
    partial: "Partziala",
    pending: "Zain",
  },
  categories: {
    hosting: "Ostatatzea eta azpiegitura",
    software: "Softwarea eta lizentziak",
    legal: "Legezkoa eta gestoria",
    marketing: "Hedapena eta marketina",
    fees: "Banku-komisioak / tasak",
    hardware: "Ekipamendua",
    other: "Beste batzuk",
  },
  opTypes: {
    order_created: "Eskaera sortua",
    order_cancelled: "Ezeztapena",
    sale_completed: "Salmenta osatua",
    commission_collect: "Komisio-kobrantza",
    commission_adjust: "Komisio-doikuntza",
    commission_void: "Komisio-baliogabetzea",
    stock_overflow: "Stock-soberakina",
    expense: "Gastua",
    audit: "Admin auditoria",
  },
  disclaimers: {
    monthlySummary:
      "«NIRE HILEROKO LABURPENA» izeneko barne-jarraipeneko dokumentua. Ez da nomina bat, ezta soldata-, zerga- edo kontabilitate-agiri ofiziala ere, eta ez ditu nahitaez zergak edo kotizazioak barne hartzen.",
    producerStatement:
      "Dokumentu honek UZTAn erregistratutako eragiketak islatzen ditu. Ez du berez egiaztatzen erosleak ekoizleari egindako banku-ordainketa, eta ez du faktura edo ordainagiri bat ordezkatzen.",
    accounting:
      "Kontziliaziorako barne-dokumentua. Ez da kontabilitate-liburu ofiziala, legezko faktura edo zerga-aitorpena.",
    general:
      "Salmenta-zenbatekoak ekoizleen bolumen gordinari dagozkio eta UZTAren komisioetatik edo diru-sarrera propioetatik bereizita erakusten dira.",
    footer: "UZTA · PostgreSQLko datuekin sortutako barne-dokumentua",
  },
  noteNoInvoices: "Fakturazio ofiziala ez dago inplementatuta UZTAn (ez dago erabilgarri).",
  noteSeparation:
    "Ekoizleen salmenta gordinak ez dira UZTAren diru-sarrerak.",
  noteRateZero:
    "Egungo konfigurazioa: rate_bps = 0 eta commercial_reviewed = false. Komisioak ez daude aktibatuta.",
};

export const reportCopyByLang: Record<ReportLanguage, ReportCopy> = { es, fr, en, eu };

export function getReportCopy(lang: ReportLanguage): ReportCopy {
  return reportCopyByLang[lang] ?? es;
}
