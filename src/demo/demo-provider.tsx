import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { AppContext } from "../app-context";
import { Modal } from "../components/presentation";
import { messageText, t, useLanguage } from "../lib/language";
import {
  storeSchema,
  transition,
  type Command,
  type LocalStore,
} from "../lib/local-model";
import type { ReviewComment, ReviewSummary } from "../lib/reviews";
import { DEMO_STORAGE_KEY } from "./demo-access";
import {
  DEMO_PHOTO_BY_CATEGORY,
  DEMO_REFERENCE_CROPS,
  DemoAssetsContext,
  type DemoAssetsValue,
} from "./demo-assets";
import {
  buildDemoIconMap,
  DEMO_BUYER_ID,
  DEMO_MANAGED_FARM_ID,
  seedDemoSandbox,
  type DemoReview,
  type DemoSandboxState,
} from "./demo-data";
import {
  DemoOrderRepliesContext,
  DemoReviewsContext,
  type DemoReviewsContextValue,
} from "./demo-reviews-context";
import { createContext, useContext } from "react";

type DemoControlsValue = {
  resetDemo: () => void;
};

const DemoControlsContext = createContext<DemoControlsValue | null>(null);

export function useDemoControls(): DemoControlsValue | null {
  return useContext(DemoControlsContext);
}

function readSandbox(): DemoSandboxState {
  try {
    const raw = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return seedDemoSandbox();
    const parsed = JSON.parse(raw) as Partial<DemoSandboxState>;
    const store = storeSchema.parse(parsed.store);
    const reviews = Array.isArray(parsed.reviews)
      ? (parsed.reviews as DemoReview[]).filter(
          (r) =>
            r &&
            typeof r.id === "string" &&
            typeof r.producerId === "string" &&
            typeof r.rating === "number" &&
            r.rating >= 1 &&
            r.rating <= 5 &&
            typeof r.comment === "string" &&
            typeof r.createdAt === "string",
        )
      : [];
    const orderReplies =
      parsed.orderReplies && typeof parsed.orderReplies === "object"
        ? (parsed.orderReplies as Record<string, string>)
        : {};
    return { store, reviews, orderReplies };
  } catch {
    return seedDemoSandbox();
  }
}

function writeSandbox(state: DemoSandboxState): void {
  try {
    window.sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Keep working in memory if sessionStorage is unavailable or full.
  }
}

function applyDemoCommand(previous: LocalStore, command: Command): LocalStore {
  if (command.type === "complete") {
    const next = structuredClone(previous);
    const order = next.orders.find((o) => o.id === command.id);
    if (!order) throw Error("Pedido desconocido.");
    if (order.status === "Cancelado") {
      throw Error("No se puede completar una reserva cancelada.");
    }
    order.status = "Completado";
    next.revision += 1;
    return storeSchema.parse(next);
  }
  if (command.type === "cancel") {
    const next = structuredClone(previous);
    const order = next.orders.find((o) => o.id === command.id);
    if (!order) throw Error("Reserva no disponible.");
    if (order.status === "Cancelado") return previous;
    if (order.status !== "Pendiente") {
      throw Error("No se puede cancelar una reserva completada.");
    }
    order.status = "Cancelado";
    order.cancelledAt = new Date().toISOString();
    order.cancelledBy = "buyer";
    for (const line of order.lines) {
      const product = next.products.find((p) => p.id === line.productId);
      if (product) {
        product.stock += line.quantity;
        if (product.stock > 0 && product.availability === "sold_out") {
          product.availability = "available";
        }
      }
    }
    next.revision += 1;
    return storeSchema.parse(next);
  }
  const next = transition(previous, command);
  // Stamp buyer id on newly created demo orders so /demo/pedidos & /demo/perfil show them immediately.
  if (command.type === "reserve" || command.type === "reserve-many") {
    const stamped = next.orders.map((order) =>
      order.customerId ? order : { ...order, customerId: DEMO_BUYER_ID },
    );
    return { ...next, orders: stamped };
  }
  return next;
}

export function SandboxDemoProvider({ children }: { children: ReactNode }) {
  useLanguage();
  const [sandbox, setSandbox] = useState<DemoSandboxState>(readSandbox);
  const currentRef = useRef(sandbox);
  currentRef.current = sandbox;
  const [notice, setNotice] = useState("");

  const persist = useCallback((next: DemoSandboxState) => {
    currentRef.current = next;
    writeSandbox(next);
    setSandbox(next);
  }, []);

  const run = useCallback(
    async (command: Command) => {
      try {
        const nextStore = applyDemoCommand(currentRef.current.store, command);
        persist({ ...currentRef.current, store: nextStore });
        return true;
      } catch (error) {
        setNotice(
          error instanceof Error
            ? error.message
            : "No se pudo aplicar la acción en el entorno de demostración.",
        );
        return false;
      }
    },
    [persist],
  );

  const resetDemo = useCallback(() => {
    const fresh = seedDemoSandbox();
    persist(fresh);
    setNotice(t("Demostración reiniciada con los datos ficticios iniciales."));
  }, [persist]);

  const reviewsValue = useMemo<DemoReviewsContextValue>(() => {
    const getSummaries = (ids: string[]): ReviewSummary[] => {
      const requested = new Set(ids);
      const grouped = new Map<string, number[]>();
      for (const review of sandbox.reviews) {
        if (!requested.has(review.producerId)) continue;
        const list = grouped.get(review.producerId) ?? [];
        list.push(review.rating);
        grouped.set(review.producerId, list);
      }
      const rows: ReviewSummary[] = [];
      for (const [producer_id, ratings] of grouped.entries()) {
        if (!ratings.length) continue;
        const total = ratings.length;
        const average = ratings.reduce((sum, n) => sum + n, 0) / total;
        rows.push({
          producer_id,
          average: Math.round(average * 10) / 10,
          total,
        });
      }
      return rows;
    };

    const getComments = (producerId: string): ReviewComment[] =>
      sandbox.reviews
        .filter((review) => review.producerId === producerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((review) => ({
          id: review.id,
          rating: review.rating,
          comment: review.comment,
          created_at: review.createdAt,
        }));

    const getOwnReview = (orderId: string) => {
      const match = sandbox.reviews.find((r) => r.orderId === orderId);
      return match ? { rating: match.rating, comment: match.comment } : null;
    };

    const submitReview = (orderId: string, rating: number, comment: string) => {
      const order = currentRef.current.store.orders.find(
        (o) => o.id === orderId,
      );
      if (!order) throw new Error("Pedido no encontrado.");
      const existing = currentRef.current.reviews.find(
        (r) => r.orderId === orderId,
      );
      if (existing) return;
      const nextReview: DemoReview = {
        id: `demo-rev-user-${Date.now()}`,
        producerId: order.farmId,
        orderId,
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        comment: comment.trim().slice(0, 300),
        createdAt: new Date().toISOString(),
      };
      persist({
        ...currentRef.current,
        reviews: [nextReview, ...currentRef.current.reviews],
      });
    };

    return {
      reviews: sandbox.reviews,
      getSummaries,
      getComments,
      getOwnReview,
      submitReview,
    };
  }, [sandbox.reviews, persist]);

  const assetsValue = useMemo<DemoAssetsValue>(() => {
    const productIconById = buildDemoIconMap(sandbox.store.products);
    const photoByProductName = new Map<string, string>();
    for (const product of sandbox.store.products) {
      photoByProductName.set(
        product.name.trim().toLowerCase(),
        DEMO_PHOTO_BY_CATEGORY[product.category],
      );
    }
    const farmCoverCropById: Record<
      string,
      readonly [number, number, number, number]
    > = {};
    const farmAvatarCropById: Record<
      string,
      readonly [number, number, number, number]
    > = {};
    for (const farm of sandbox.store.farms) {
      farmCoverCropById[farm.id] = DEMO_REFERENCE_CROPS.cover;
      farmAvatarCropById[farm.id] = DEMO_REFERENCE_CROPS.avatar;
    }
    const photoForLabel = (label: string): string | undefined => {
      const normalized = label.trim().toLowerCase();
      if (!normalized) return undefined;
      const exact = photoByProductName.get(normalized);
      if (exact) return exact;
      if (/avatar|productor|explotaci[oó]n|tienda|caser[ií]o/.test(normalized)) {
        return undefined;
      }
      if (
        /mermelada|confiture|\bjam\b|compota|compote|caldo|bouillon|broth|salsa|sauce|crema de calabaza|velout[eé]|soup|encurtido|pickle/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Conservas;
      }
      if (
        /bizcocho|g[aâ]teau|\bcake\b|vela|bougie|candle|nuez|nueces|noix|walnut|avellana|noisette|hazelnut|infusi[oó]n|infusion|\bth[eé]\b|\btea\b/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Otros;
      }
      if (/aceite|huile|\boil\b/.test(normalized)) {
        return DEMO_PHOTO_BY_CATEGORY.Aceite;
      }
      if (/vino|\bvin\b|\bwine\b|sidra|cidre|cider/.test(normalized)) {
        return DEMO_PHOTO_BY_CATEGORY.Vino;
      }
      if (/miel|honey|polen|pollen/.test(normalized)) {
        return DEMO_PHOTO_BY_CATEGORY.Miel;
      }
      if (
        /huevo|[oœ]uf|\begg/.test(normalized)
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Huevos;
      }
      if (
        /queso|fromage|cheese|yogur|yaourt|yogurt|cuajada|mantequilla|beurre|butter/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Lácteos;
      }
      if (
        /\bpan\b|hogaza|pain|bread|bollo|brioche|espelta|centeno/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Pan;
      }
      if (
        /pollo|poulet|chicken|pato|canard|duck|pechuga|ave|volaille|poultry/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Aves;
      }
      if (
        /ternera|b[oœ]uf|beef|chuleta|c[oô]te|lomo|cerdo|porc|chorizo|carne|viande|meat/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Carne;
      }
      if (
        /plant[oó]n|maceta|romero|romarin|rosemary|albahaca|basilic|basil|perejil|persil|parsley|cebollino/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Plantas;
      }
      if (
        /flor|fleur|flower|ramo|bouquet|lavanda|lavande|lavender|girasol|tournesol|sunflower/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Flores;
      }
      if (
        /manzana|pomme|apple|pera|poire|pear|kiwi|zumo|\bjus\b|juice|fruta|fruit/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Frutas;
      }
      if (
        /tomate|zanahoria|carotte|carrot|lechuga|laitue|lettuce|patata|pomme de terre|potato|calabac[ií]n|courgette|zucchini|verdura|l[eé]gume|vegetable/.test(
          normalized,
        )
      ) {
        return DEMO_PHOTO_BY_CATEGORY.Verduras;
      }
      return undefined;
    };
    return {
      active: true,
      photoForLabel,
      productIconById,
      farmCoverCropById,
      farmAvatarCropById,
      iconForLabel: (label: string) => {
        const lower = label.toLowerCase();
        if (/tomate|zanahoria|lechuga|patata|calabac/.test(lower))
          return "/brand/icons/vegetables.png";
        if (/manzana|pera|kiwi|zumo/.test(lower)) return "/brand/icons/fruit.png";
        if (/huevo/.test(lower)) return "/brand/icons/eggs.png";
        if (/queso|yogur|cuajada|mantequilla/.test(lower))
          return "/brand/icons/dairy.png";
        if (/pan|hogaza|bollo/.test(lower)) return "/brand/icons/bread.png";
        if (/ternera|chuleta|lomo|chorizo/.test(lower))
          return "/brand/icons/meat.png";
        if (/pollo|pato|pechuga/.test(lower)) return "/brand/icons/poultry.png";
        if (/miel|polen/.test(lower)) return "/brand/icons/honey.png";
        if (/aceite/.test(lower)) return "/brand/icons/oil.png";
        if (/vino|sidra/.test(lower)) return "/brand/icons/wine.png";
        if (/mermelada|compota|caldo|salsa|crema|encurtido/.test(lower))
          return "/brand/icons/preserves.png";
        if (/plant|romero|albahaca|perejil/.test(lower))
          return "/brand/icons/plants.png";
        if (/flor|ramo|lavanda|girasol/.test(lower))
          return "/brand/icons/flowers.png";
        return "/brand/icons/other.png";
      },
    };
  }, [sandbox.store.products, sandbox.store.farms]);

  const controlsValue = useMemo<DemoControlsValue>(
    () => ({ resetDemo }),
    [resetDemo],
  );

  return (
    <DemoControlsContext.Provider value={controlsValue}>
      <DemoAssetsContext.Provider value={assetsValue}>
        <DemoReviewsContext.Provider value={reviewsValue}>
          <DemoOrderRepliesContext.Provider value={sandbox.orderReplies}>
            <AppContext.Provider
              value={{
                data: sandbox.store,
                run,
                show: setNotice,
                storageError: "",
                mode: "demo",
                busy: false,
                managedFarmId: DEMO_MANAGED_FARM_ID,
                userId: DEMO_BUYER_ID,
                switchMode: () => {},
                refresh: async () => currentRef.current.store,
                signIn: async () => {},
                signUp: async () => "",
                signOut: async () => {
                  await run({ type: "session", active: false });
                },
              }}
            >
              {children}
              {notice ? (
                <Modal
                  title={t("Entorno de demostración")}
                  close={() => setNotice("")}
                >
                  <p>{messageText(notice, notice)}</p>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => setNotice("")}
                  >
                    {t("Entendido")}
                  </button>
                </Modal>
              ) : null}
            </AppContext.Provider>
          </DemoOrderRepliesContext.Provider>
        </DemoReviewsContext.Provider>
      </DemoAssetsContext.Provider>
    </DemoControlsContext.Provider>
  );
}
