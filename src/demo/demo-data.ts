import {
  categories,
  localDate,
  storeSchema,
  type Farm,
  type LocalStore,
  type Order,
  type Product,
  type Slot,
} from "../lib/local-model";
import { DEMO_ICON_BY_CATEGORY, DEMO_REFERENCE_CROPS } from "./demo-assets";

export type DemoReview = {
  id: string;
  producerId: string;
  orderId?: string;
  rating: number;
  comment: string;
  createdAt: string;
};

export type DemoSandboxState = {
  store: LocalStore;
  reviews: DemoReview[];
  orderReplies: Record<string, string>;
};

export const DEMO_BUYER_ID = "demo-buyer-01";
export const DEMO_MANAGED_FARM_ID = "demo-farm-01";

function futureDateStr(daysAhead: number, base = new Date()): string {
  const next = new Date(base);
  next.setDate(next.getDate() + daysAhead);
  return localDate(next);
}

function relativeIso(daysAgo: number, base = new Date()): string {
  const dt = new Date(base);
  dt.setDate(dt.getDate() - daysAgo);
  return dt.toISOString();
}

function makeSlots(farmId: string, base: Date, offset: number): Slot[] {
  const d1 = futureDateStr(2 + (offset % 3), base);
  const d2 = futureDateStr(4 + (offset % 3), base);
  const d3 = futureDateStr(6 + (offset % 2), base);
  return [
    { id: `${farmId}-slot-1`, date: d1, start: "09:30", end: "12:30" },
    { id: `${farmId}-slot-2`, date: d2, start: "16:30", end: "19:00" },
    { id: `${farmId}-slot-3`, date: d3, start: "10:00", end: "13:00" },
  ];
}

export function buildDemoFarms(now = new Date()): Farm[] {
  const defs: Array<{
    id: string;
    name: string;
    nameLanguage: "es" | "fr" | "eu" | "en";
    location: string;
    distance: string;
    description: string;
    ecological: boolean;
    euskoNotes: boolean;
    euskoDigital: boolean;
    sellerType: "professional" | "private";
    position: { lat: number; lng: number };
  }> = [
    {
      id: "demo-farm-01",
      name: "Caserío Mendiko",
      nameLanguage: "es",
      location: "Ustaritz",
      distance: "3 km",
      description:
        "Huerta familiar ficticia de demostración. Verduras de temporada recogidas el mismo día para venta directa.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: true,
      sellerType: "professional",
      position: { lat: 43.4, lng: -1.456 },
    },
    {
      id: "demo-farm-02",
      name: "Granja Larreko",
      nameLanguage: "es",
      location: "Villefranque",
      distance: "4 km",
      description:
        "Explotación ficticia dedicada a huevos camperos y aves de corral criadas al aire libre.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: false,
      sellerType: "professional",
      position: { lat: 43.437, lng: -1.452 },
    },
    {
      id: "demo-farm-03",
      name: "Huerta Erreka",
      nameLanguage: "es",
      location: "Bassussarry",
      distance: "5 km",
      description:
        "Pequeño cultivo local ficticio con verduras de hoja, hierbas aromáticas y flores cortadas.",
      ecological: false,
      euskoNotes: true,
      euskoDigital: false,
      sellerType: "private",
      position: { lat: 43.447, lng: -1.512 },
    },
    {
      id: "demo-farm-04",
      name: "Quesería Altzoki",
      nameLanguage: "es",
      location: "Itxassou",
      distance: "12 km",
      description:
        "Quesería artesanal ficticia de montaña. Elaboraciones lácteas de oveja y cabra para demostración.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: true,
      sellerType: "professional",
      position: { lat: 43.329, lng: -1.404 },
    },
    {
      id: "demo-farm-05",
      name: "Frutales Ezki",
      nameLanguage: "es",
      location: "Espelette",
      distance: "10 km",
      description:
        "Finca ficticia de frutales de temporada, mermeladas y conservas caseras sin aditivos.",
      ecological: false,
      euskoNotes: true,
      euskoDigital: true,
      sellerType: "professional",
      position: { lat: 43.34, lng: -1.448 },
    },
    {
      id: "demo-farm-06",
      name: "Obrador Bidegain",
      nameLanguage: "es",
      location: "Cambo-les-Bains",
      distance: "11 km",
      description:
        "Panadería rural ficticia con masa madre, harinas locales y repostería sencilla de fin de semana.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: false,
      sellerType: "professional",
      position: { lat: 43.357, lng: -1.402 },
    },
    {
      id: "demo-farm-07",
      name: "Colmenar Eztiola",
      nameLanguage: "eu",
      location: "Hasparren",
      distance: "16 km",
      description:
        "Proyecto apícola ficticio con miel de flores, castaño, propóleo y cera natural.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: true,
      sellerType: "professional",
      position: { lat: 43.384, lng: -1.304 },
    },
    {
      id: "demo-farm-08",
      name: "Carnes Iruko",
      nameLanguage: "es",
      location: "Saint-Jean-Pied-de-Luz",
      distance: "28 km",
      description:
        "Ganadería ficticia de pasto con lotes de carne fresca y embutidos curados para recogida bajo reserva.",
      ecological: false,
      euskoNotes: true,
      euskoDigital: false,
      sellerType: "professional",
      position: { lat: 43.164, lng: -1.238 },
    },
    {
      id: "demo-farm-09",
      name: "Bodega Mahasti Berri",
      nameLanguage: "eu",
      location: "Saint-Jean-de-Luz",
      distance: "18 km",
      description:
        "Bodega y sidrería ficticia de ejemplo con vinos atlánticos, sidra natural y vinagre de manzana.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: true,
      sellerType: "professional",
      position: { lat: 43.388, lng: -1.663 },
    },
    {
      id: "demo-farm-10",
      name: "Almazara Zelaia",
      nameLanguage: "es",
      location: "Bayonne",
      distance: "2 km",
      description:
        "Taller ficticio de aceites prensados en frío, semillas y frutos secos de origen local.",
      ecological: false,
      euskoNotes: false,
      euskoDigital: false,
      sellerType: "professional",
      position: { lat: 43.493, lng: -1.475 },
    },
    {
      id: "demo-farm-11",
      name: "Vivero Lorategi",
      nameLanguage: "eu",
      location: "Anglet",
      distance: "6 km",
      description:
        "Invernadero ficticio de plantel de huerta, aromáticas en maceta y ramos de temporada.",
      ecological: true,
      euskoNotes: true,
      euskoDigital: true,
      sellerType: "professional",
      position: { lat: 43.485, lng: -1.518 },
    },
    {
      id: "demo-farm-12",
      name: "Despensa Harea",
      nameLanguage: "es",
      location: "Biarritz",
      distance: "9 km",
      description:
        "Pequeño productor particular ficticio con conservas vegetales, infusiones y salsas artesanas.",
      ecological: false,
      euskoNotes: false,
      euskoDigital: false,
      sellerType: "private",
      position: { lat: 43.483, lng: -1.559 },
    },
  ];

  return defs.map((farm, index) => ({
    ...farm,
    descriptionLanguage: "es",
    catalogVisible: true,
    slots: makeSlots(farm.id, now, index),
  }));
}

type ProductSeed = {
  id: string;
  farmId: string;
  name: string;
  description: string;
  priceCents: number;
  unit: Product["unit"];
  stock: number;
  category: Product["category"];
  crop?: readonly [number, number, number, number];
  featured?: boolean;
  ecological?: boolean;
  availability?: Product["availability"];
  expectedAvailableOn?: string | null;
};

const ZERO_CROP = [0, 0, 0, 0] as const;

export function buildDemoProducts(now = new Date()): Product[] {
  const upcomingDate = futureDateStr(9, now);
  const seeds: ProductSeed[] = [
    // Farm 01 — Caserío Mendiko (Ustaritz)
    { id: "demo-prod-01", farmId: "demo-farm-01", name: "Tomates de huerta", description: "Variedad carnosa recogida en su punto para ensalada o salsa.", priceCents: 280, unit: "kg", stock: 24, category: "Verduras", crop: DEMO_REFERENCE_CROPS.tomates, featured: true, ecological: true },
    { id: "demo-prod-02", farmId: "demo-farm-01", name: "Zanahorias frescas", description: "Manojo tierno recién arrancado de tierra ligera.", priceCents: 220, unit: "kg", stock: 18, category: "Verduras", crop: DEMO_REFERENCE_CROPS.zanahorias, featured: true, ecological: true },
    { id: "demo-prod-03", farmId: "demo-farm-01", name: "Lechuga batavia", description: "Pieza crujiente lavada con agua de manantial.", priceCents: 150, unit: "unidad", stock: 30, category: "Verduras", crop: DEMO_REFERENCE_CROPS.lechuga, featured: true, ecological: true },
    { id: "demo-prod-04", farmId: "demo-farm-01", name: "Patatas nuevas", description: "Piel fina ideal para cocer o asar al horno.", priceCents: 190, unit: "kg", stock: 35, category: "Verduras", crop: DEMO_REFERENCE_CROPS.patatas, ecological: true },
    { id: "demo-prod-05", farmId: "demo-farm-01", name: "Calabacín verde", description: "Recolección diaria de tamaño medio y sabor suave.", priceCents: 240, unit: "kg", stock: 0, category: "Verduras", availability: "upcoming", expectedAvailableOn: upcomingDate, ecological: true },

    // Farm 02 — Granja Larreko (Villefranque)
    { id: "demo-prod-06", farmId: "demo-farm-02", name: "Huevos camperos", description: "Docena de gallinas criadas en pradera con alimentación variada.", priceCents: 360, unit: "docena", stock: 16, category: "Huevos", crop: DEMO_REFERENCE_CROPS.huevos, featured: true, ecological: true },
    { id: "demo-prod-07", farmId: "demo-farm-02", name: "Huevos XL de caserío", description: "Yema intensa y cáscara firme, recogidos a diario.", priceCents: 420, unit: "docena", stock: 10, category: "Huevos", crop: DEMO_REFERENCE_CROPS.huevos, ecological: true },
    { id: "demo-prod-08", farmId: "demo-farm-02", name: "Pollo campero entero", description: "Ave criada durante 100 días en semilibertad (aprox. 2 kg).", priceCents: 1490, unit: "unidad", stock: 7, category: "Aves", featured: true, ecological: true },
    { id: "demo-prod-09", farmId: "demo-farm-02", name: "Pechuga de pollo de corral", description: "Corte fresco envasado para recogida en frío.", priceCents: 1380, unit: "kg", stock: 9, category: "Aves", ecological: true },
    { id: "demo-prod-10", farmId: "demo-farm-02", name: "Caldo casero de ave", description: "Tarro de 750 ml cocinado a fuego lento con verduras.", priceCents: 490, unit: "unidad", stock: 14, category: "Conservas" },

    // Farm 03 — Huerta Erreka (Bassussarry)
    { id: "demo-prod-11", farmId: "demo-farm-03", name: "Cogollos de lechuga", description: "Pack de dos cogollos prietos de huerta familiar.", priceCents: 180, unit: "unidad", stock: 22, category: "Verduras", crop: DEMO_REFERENCE_CROPS.lechuga },
    { id: "demo-prod-12", farmId: "demo-farm-03", name: "Ramo de flores silvestres", description: "Selección semanal del jardín con flores frescas.", priceCents: 850, unit: "unidad", stock: 8, category: "Flores", featured: true },
    { id: "demo-prod-13", farmId: "demo-farm-03", name: "Perejil y cebollino", description: "Manojo recién cortado de hierbas aromáticas.", priceCents: 160, unit: "unidad", stock: 19, category: "Plantas" },
    { id: "demo-prod-14", farmId: "demo-farm-03", name: "Zanahorias de colores", description: "Surtido pequeño de zanahoria naranja, morada y amarilla.", priceCents: 260, unit: "kg", stock: 12, category: "Verduras", crop: DEMO_REFERENCE_CROPS.zanahorias },
    { id: "demo-prod-15", farmId: "demo-farm-03", name: "Lavanda seca en atado", description: "Atado aromático para hogar o infusión ambiental.", priceCents: 450, unit: "unidad", stock: 15, category: "Flores" },

    // Farm 04 — Quesería Altzoki (Itxassou)
    { id: "demo-prod-16", farmId: "demo-farm-04", name: "Queso de cabra curado", description: "Pieza de 250 g elaborada con leche cruda de pasto.", priceCents: 625, unit: "unidad", stock: 16, category: "Lácteos", crop: DEMO_REFERENCE_CROPS.queso, featured: true, ecological: true },
    { id: "demo-prod-17", farmId: "demo-farm-04", name: "Queso de oveja semicurado", description: "Textura cremosa y sabor equilibrado de montaña.", priceCents: 1950, unit: "kg", stock: 11, category: "Lácteos", crop: DEMO_REFERENCE_CROPS.queso, ecological: true },
    { id: "demo-prod-18", farmId: "demo-farm-04", name: "Yogur natural de oveja", description: "Pack de 4 tarros de cristal con fermento suave.", priceCents: 440, unit: "unidad", stock: 20, category: "Lácteos", ecological: true },
    { id: "demo-prod-19", farmId: "demo-farm-04", name: "Cuajada tradicional", description: "Postre lácteo fresco para tomar solo o con miel.", priceCents: 380, unit: "unidad", stock: 0, category: "Lácteos", availability: "sold_out", ecological: true },
    { id: "demo-prod-20", farmId: "demo-farm-04", name: "Mantequilla de granja", description: "Pastilla de 250 g batida a baja temperatura.", priceCents: 420, unit: "unidad", stock: 13, category: "Lácteos", ecological: true },

    // Farm 05 — Frutales Ezki (Espelette)
    { id: "demo-prod-21", farmId: "demo-farm-05", name: "Manzanas reinetas", description: "Equilibrio ácido-dulce, ideales para mesa o compota.", priceCents: 290, unit: "kg", stock: 28, category: "Frutas", featured: true },
    { id: "demo-prod-22", farmId: "demo-farm-05", name: "Peras de temporada", description: "Jugosas y aromáticas, recolectadas en la zona baja.", priceCents: 320, unit: "kg", stock: 22, category: "Frutas" },
    { id: "demo-prod-23", farmId: "demo-farm-05", name: "Kiwis del valle", description: "Cosecha local de pulpa firme y toque fresco.", priceCents: 390, unit: "kg", stock: 19, category: "Frutas" },
    { id: "demo-prod-24", farmId: "demo-farm-05", name: "Mermelada de cereza", description: "Tarro de 280 g con fruta troceada y poca azúcar.", priceCents: 480, unit: "unidad", stock: 17, category: "Conservas" },
    { id: "demo-prod-25", farmId: "demo-farm-05", name: "Compota de manzana", description: "Sin azúcares añadidos, lista para desayuno o postre.", priceCents: 390, unit: "unidad", stock: 24, category: "Conservas" },

    // Farm 06 — Obrador Bidegain (Cambo-les-Bains)
    { id: "demo-prod-26", farmId: "demo-farm-06", name: "Pan de hogaza rural", description: "Fermentación lenta de 24 h con masa madre natural.", priceCents: 460, unit: "unidad", stock: 18, category: "Pan", featured: true, ecological: true },
    { id: "demo-prod-27", farmId: "demo-farm-06", name: "Pan de centeno y nueces", description: "Miga densa y corteza crujiente, 600 g.", priceCents: 520, unit: "unidad", stock: 12, category: "Pan", ecological: true },
    { id: "demo-prod-28", farmId: "demo-farm-06", name: "Pan de espelta integral", description: "Molido en piedra, ideal para tostadas matinales.", priceCents: 490, unit: "unidad", stock: 10, category: "Pan", ecological: true },
    { id: "demo-prod-29", farmId: "demo-farm-06", name: "Bollo de maíz dulce", description: "Receta casera suave para meriendas y desayunos.", priceCents: 340, unit: "unidad", stock: 15, category: "Pan" },
    { id: "demo-prod-30", farmId: "demo-farm-06", name: "Bizcocho de manzana", description: "Horneado la mañana de recogida con fruta de cercanía.", priceCents: 750, unit: "unidad", stock: 6, category: "Otros" },

    // Farm 07 — Colmenar Eztiola (Hasparren)
    { id: "demo-prod-31", farmId: "demo-farm-07", name: "Miel de flores 500 g", description: "Cosecha de primavera de praderas altas, sin filtrar.", priceCents: 750, unit: "unidad", stock: 21, category: "Miel", featured: true, ecological: true },
    { id: "demo-prod-32", farmId: "demo-farm-07", name: "Miel de castaño 500 g", description: "Color ámbar oscuro y aroma amaderado persistente.", priceCents: 840, unit: "unidad", stock: 14, category: "Miel", ecological: true },
    { id: "demo-prod-33", farmId: "demo-farm-07", name: "Miel de acacia 250 g", description: "Textura líquida y dulzor ligero para yogures o té.", priceCents: 520, unit: "unidad", stock: 16, category: "Miel", ecological: true },
    { id: "demo-prod-34", farmId: "demo-farm-07", name: "Polen fresco local", description: "Tarro de 180 g recogido en floración estival.", priceCents: 690, unit: "unidad", stock: 9, category: "Miel", ecological: true },
    { id: "demo-prod-35", farmId: "demo-farm-07", name: "Velas de cera de abeja", description: "Par de velas moldeadas a mano, aroma natural.", priceCents: 650, unit: "unidad", stock: 11, category: "Otros" },

    // Farm 08 — Carnes Iruko (Saint-Jean-Pied-de-Luz)
    { id: "demo-prod-36", farmId: "demo-farm-08", name: "Carne picada de ternera", description: "Picada al momento en bandejas de 500 g.", priceCents: 1290, unit: "kg", stock: 14, category: "Carne", featured: true },
    { id: "demo-prod-37", farmId: "demo-farm-08", name: "Chuleta de pasto", description: "Corte grueso madurado 18 días para brasa o plancha.", priceCents: 2450, unit: "kg", stock: 8, category: "Carne" },
    { id: "demo-prod-38", farmId: "demo-farm-08", name: "Lomo de cerdo fresco", description: "Corte limpio de crianza extensiva.", priceCents: 1180, unit: "kg", stock: 10, category: "Carne" },
    { id: "demo-prod-39", farmId: "demo-farm-08", name: "Chorizo casero curado", description: "Pieza de 350 g con curación natural al aire.", priceCents: 680, unit: "unidad", stock: 18, category: "Carne" },
    { id: "demo-prod-40", farmId: "demo-farm-08", name: "Pechuga de pato", description: "Pieza fresca de granja pequeña para cocina lenta.", priceCents: 1990, unit: "kg", stock: 5, category: "Aves" },

    // Farm 09 — Bodega Mahasti Berri (Saint-Jean-de-Luz)
    { id: "demo-prod-41", farmId: "demo-farm-09", name: "Vino blanco atlántico", description: "Botella 75 cl, perfil mineral con notas cítricas.", priceCents: 1150, unit: "unidad", stock: 26, category: "Vino", featured: true, ecological: true },
    { id: "demo-prod-42", farmId: "demo-farm-09", name: "Vino tinto joven", description: "Botella 75 cl, crianza breve en depósito de acero.", priceCents: 1090, unit: "unidad", stock: 20, category: "Vino", ecological: true },
    { id: "demo-prod-43", farmId: "demo-farm-09", name: "Vino rosado de mesa", description: "Botella 75 cl, fresco y ligero para comidas al sol.", priceCents: 980, unit: "unidad", stock: 18, category: "Vino", ecological: true },
    { id: "demo-prod-44", farmId: "demo-farm-09", name: "Sidra natural artesanal", description: "Botella 75 cl elaborada con manzanas del entorno.", priceCents: 460, unit: "unidad", stock: 30, category: "Vino" },
    { id: "demo-prod-45", farmId: "demo-farm-09", name: "Zumo de manzana turbio", description: "Botella de 1 L sin conservantes ni azúcares.", priceCents: 370, unit: "unidad", stock: 22, category: "Frutas" },

    // Farm 10 — Almazara Zelaia (Bayonne)
    { id: "demo-prod-46", farmId: "demo-farm-10", name: "Aceite de colza en frío", description: "Botella de 500 ml ideal para aliños y verduras.", priceCents: 680, unit: "unidad", stock: 20, category: "Aceite", featured: true },
    { id: "demo-prod-47", farmId: "demo-farm-10", name: "Aceite de girasol virgen", description: "Botella de 500 ml con sabor suave a semilla tostada.", priceCents: 590, unit: "unidad", stock: 18, category: "Aceite" },
    { id: "demo-prod-48", farmId: "demo-farm-10", name: "Aceite de nuez 250 ml", description: "Prensado artesanal en frío para ensaladas y quesos.", priceCents: 920, unit: "unidad", stock: 12, category: "Aceite" },
    { id: "demo-prod-49", farmId: "demo-farm-10", name: "Nueces peladas locales", description: "Bolsa de 400 g secadas de forma natural.", priceCents: 640, unit: "unidad", stock: 16, category: "Otros" },
    { id: "demo-prod-50", farmId: "demo-farm-10", name: "Crema de avellana tostada", description: "Tarro de 200 g elaborado solo con fruto molido.", priceCents: 580, unit: "unidad", stock: 11, category: "Otros" },

    // Farm 11 — Vivero Lorategi (Anglet)
    { id: "demo-prod-51", farmId: "demo-farm-11", name: "Plantón de tomate", description: "Pack de 6 macetas listas para trasplantar a huerto.", priceCents: 450, unit: "unidad", stock: 24, category: "Plantas", featured: true, ecological: true },
    { id: "demo-prod-52", farmId: "demo-farm-11", name: "Maceta de romero", description: "Planta aromática resistente para balcón o jardín.", priceCents: 360, unit: "unidad", stock: 20, category: "Plantas", ecological: true },
    { id: "demo-prod-53", farmId: "demo-farm-11", name: "Maceta de albahaca", description: "Hojas frescas y olorosas para cocina de verano.", priceCents: 320, unit: "unidad", stock: 18, category: "Plantas", ecological: true },
    { id: "demo-prod-54", farmId: "demo-farm-11", name: "Ramo de girasoles", description: "Cinco tallos frescos recién cortados del cultivo.", priceCents: 690, unit: "unidad", stock: 10, category: "Flores" },
    { id: "demo-prod-55", farmId: "demo-farm-11", name: "Plantón de lechuga", description: "Bandeja de 8 cepellones para cultivo escalonado.", priceCents: 340, unit: "unidad", stock: 26, category: "Plantas", ecological: true },

    // Farm 12 — Despensa Harea (Biarritz)
    { id: "demo-prod-56", farmId: "demo-farm-12", name: "Salsa de tomate casera", description: "Tarro de 500 g cocinado con cebolla y albahaca.", priceCents: 440, unit: "unidad", stock: 22, category: "Conservas", crop: DEMO_REFERENCE_CROPS.tomates, featured: true },
    { id: "demo-prod-57", farmId: "demo-farm-12", name: "Crema de calabaza", description: "Tarro de 650 ml lista para calentar y servir.", priceCents: 470, unit: "unidad", stock: 15, category: "Conservas" },
    { id: "demo-prod-58", farmId: "demo-farm-12", name: "Encurtido de zanahoria", description: "Tarro de 320 g crujiente con vinagre suave de manzana.", priceCents: 410, unit: "unidad", stock: 13, category: "Conservas", crop: DEMO_REFERENCE_CROPS.zanahorias },
    { id: "demo-prod-59", farmId: "demo-farm-12", name: "Infusión de hierbas", description: "Bote de 60 g con menta, verbena y manzanilla.", priceCents: 520, unit: "unidad", stock: 19, category: "Otros" },
    { id: "demo-prod-60", farmId: "demo-farm-12", name: "Huevos de codorniz", description: "Estuche de 12 unidades de producción limitada.", priceCents: 390, unit: "docena", stock: 0, category: "Huevos", availability: "sold_out" },
  ];

  // Guarantee all 14 real categories are represented in the demo dataset.
  const presentCategories = new Set(seeds.map((s) => s.category));
  for (const cat of categories) {
    if (!presentCategories.has(cat)) {
      throw new Error(`Demo dataset missing category: ${cat}`);
    }
  }

  return seeds.map((s) => ({
    id: s.id,
    farmId: s.farmId,
    name: s.name,
    description: s.description,
    priceCents: s.priceCents,
    unit: s.unit,
    stock: s.stock,
    category: s.category,
    crop: s.crop ? [...s.crop] : [...ZERO_CROP],
    featured: !!s.featured,
    active: true,
    catalogVisible: true,
    ecological: s.ecological,
    availability: s.availability ?? (s.stock === 0 ? "sold_out" : "available"),
    expectedAvailableOn: s.expectedAvailableOn ?? null,
  }));
}

export function buildDemoIconMap(products: Product[]): Record<string, string> {
  return Object.fromEntries(
    products.map((product) => [
      product.id,
      DEMO_ICON_BY_CATEGORY[product.category],
    ]),
  );
}

export function buildDemoReviews(now = new Date()): DemoReview[] {
  const entries: Array<[string, number, string, number]> = [
    ["demo-farm-01", 5, "Tomates con mucho sabor y recogida muy puntual.", 3],
    ["demo-farm-01", 5, "Todo fresco y bien preparado en caja de cartón.", 11],
    ["demo-farm-01", 4, "Zanahorias muy buenas, repetiré la próxima semana.", 24],
    ["demo-farm-02", 5, "Huevos con yema espectacular y trato muy amable.", 5],
    ["demo-farm-02", 5, "El pollo campero estaba tierno y sabroso.", 19],
    ["demo-farm-03", 4, "Flores frescas que duraron más de diez días.", 7],
    ["demo-farm-03", 4, "Hierbas aromáticas recién cortadas, excelente aroma.", 32],
    ["demo-farm-04", 5, "El queso de cabra curado tiene una textura magnífica.", 4],
    ["demo-farm-04", 5, "Yogures muy cremosos, perfectos con miel.", 15],
    ["demo-farm-04", 5, "Buen horario de recogida y explicación detallada.", 28],
    ["demo-farm-05", 4, "Manzanas reinetas muy equilibradas para repostería.", 9],
    ["demo-farm-05", 5, "La mermelada de cereza sabe a fruta de verdad.", 21],
    ["demo-farm-06", 5, "El pan aguanta tierno varios días, gran corteza.", 2],
    ["demo-farm-06", 4, "Hogaza muy rica, conviene reservar pronto.", 14],
    ["demo-farm-07", 5, "Miel de castaño con carácter y muy bien envasada.", 12],
    ["demo-farm-08", 5, "Buena maduración en la chuleta, recogida sencilla.", 18],
    ["demo-farm-09", 4, "Sidra natural muy agradable y bien fría.", 26],
    ["demo-farm-10", 5, "El aceite de nuez da un toque especial a las ensaladas.", 16],
    ["demo-farm-11", 5, "Plantones fuertes y bien enraizados para el huerto.", 8],
    ["demo-farm-12", 4, "Salsa de tomate casera muy lograda, sin exceso de sal.", 13],
  ];

  return entries.map(([producerId, rating, comment, daysAgo], index) => ({
    id: `demo-rev-${String(index + 1).padStart(2, "0")}`,
    producerId,
    rating,
    comment,
    createdAt: relativeIso(daysAgo, now),
  }));
}

export function buildDemoOrders(
  farms: Farm[],
  products: Product[],
  now = new Date(),
): Order[] {
  const byFarm = (farmId: string) =>
    products.filter((p) => p.farmId === farmId && p.stock > 0);
  const toLine = (p: Product, quantity: number) => ({
    productId: p.id,
    name: p.name,
    priceCents: p.priceCents,
    unit: p.unit,
    quantity,
    crop: [...p.crop],
  });

  const orders: Order[] = [];
  const statuses: Order["status"][] = [
    "Pendiente",
    "Completado",
    "Completado",
    "Cancelado",
    "Pendiente",
    "Completado",
  ];

  // 24 varied orders distributed across all 12 demo producers.
  for (let i = 0; i < 24; i++) {
    const farm = farms[i % farms.length]!;
    const farmProducts = byFarm(farm.id);
    const first = farmProducts[0] ?? products.find((p) => p.farmId === farm.id)!;
    const second = farmProducts[1];
    const status = statuses[i % statuses.length]!;
    const lines = [
      toLine(first, (i % 2) + 1),
      ...(second && i % 3 !== 0 ? [toLine(second, 1)] : []),
    ];
    const isPending = status === "Pendiente";
    const pickupDate = isPending
      ? futureDateStr(2 + (i % 5), now)
      : futureDateStr(-(3 + i), now);
    const createdAt = relativeIso(isPending ? i % 3 : 5 + i, now);
    const useEusko =
      farm.euskoNotes && i % 3 === 1 ? "EUSKO" : ("EUR" as const);

    orders.push({
      id: `demo-order-${String(i + 1).padStart(2, "0")}`,
      customerId: DEMO_BUYER_ID,
      farmId: farm.id,
      farmName: farm.name,
      createdAt,
      pickup: {
        id: `demo-pickup-${String(i + 1).padStart(2, "0")}`,
        date: pickupDate,
        start: i % 2 === 0 ? "10:00" : "17:00",
        end: i % 2 === 0 ? "12:00" : "19:00",
      },
      message:
        i % 4 === 0
          ? "Preferiblemente piezas de tamaño mediano, gracias."
          : "",
      status,
      cancelledAt: status === "Cancelado" ? relativeIso(2 + i, now) : null,
      cancelledBy: status === "Cancelado" ? "buyer" : null,
      paymentPreference: useEusko,
      euskoNotesAccepted: !!farm.euskoNotes,
      euskoDigitalAccepted: !!farm.euskoDigital,
      lines,
      example: true,
    });
  }

  return orders;
}

export function seedDemoSandbox(now = new Date()): DemoSandboxState {
  const farms = buildDemoFarms(now);
  const products = buildDemoProducts(now);
  const reviews = buildDemoReviews(now);
  const orders = buildDemoOrders(farms, products, now);

  const store = storeSchema.parse({
    version: 1,
    revision: 0,
    profile: {
      name: "Comprador Demo",
      email: "demo@example.invalid",
      location: "Bayonne",
      language: "Español",
    },
    sessionActive: true,
    farms,
    products,
    quantities: {
      "demo-prod-01": 2,
      "demo-prod-02": 1,
      "demo-prod-06": 1,
    },
    favorites: ["demo-prod-01", "demo-prod-16", "demo-prod-26"],
    sellerFavorites: ["demo-farm-01", "demo-farm-04"],
    orders,
    message: "",
  });

  const orderReplies: Record<string, string> = {
    "demo-order-01":
      "Perfecto, preparamos tu pedido con piezas medianas para la franja elegida.",
    "demo-order-02": "¡Muchas gracias por tu visita!",
  };

  return { store, reviews, orderReplies };
}
