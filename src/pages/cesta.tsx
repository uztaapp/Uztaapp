import { useOffline } from "../lib/connection";
import { Access } from "../components/access";
import { OriginalText } from "../components/original-text";
import {
  CloudLoadFeedback,
  LoadFeedback,
  SkeletonLines,
} from "../components/route-loading";
import { usePageMeta } from "../lib/page-meta";
import { PickupProducer } from "../components/pickup-producer";
import { ProductName } from "../components/product-text";
import { ReservationQr } from "../components/reservation-qr";
import { PaymentChoice } from "../components/eusko";
import {
  acceptsEusko,
  paymentAllowed,
  type PaymentPreference,
} from "../lib/eusko";
import cloudConfig from "../../config/uzta-cloud.public.json";
import { AvailabilityLabel } from "../components/product-availability";
import {
  basketAvailabilityIssue,
  canReserve as productReservable,
} from "../lib/availability";
import "./cesta.css";
import { t, useLanguage } from "../lib/language";
import { useScopedPath } from "../components/demo-base-path";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Trash2,
  Minus,
  Plus,
  CalendarDays,
  Check,
  ShoppingBasket,
  ChevronLeft,
} from "lucide-react";
import { Photo, euro, useDemo } from "../design";
import { pickupDate } from "../lib/pickup-date";
import { PickupLocation } from "../components/pickup-location";
import {
  reservationCode,
  pendingCheckoutKey,
  pendingBatchKey,
  readPendingCheckout,
  readPendingBatch,
  checkoutFingerprint,
  pendingMatchesCheckout,
  pendingBatchSelectionsKey,
  receiptSnapshotOrder,
  type ReceiptSnapshot,
} from "../lib/checkout-receipt";
import {
  futureSlot,
  hasVerifiedPrice,
  isMarketPickupSlot,
  type ReservationSelection,
} from "../lib/local-model";
import { pickupCalendarUrl } from "../lib/pickup-calendar";

type SellerChoice = {
  date: string;
  slot: string;
  payment: PaymentPreference;
};

function multiChoiceStorageKey(mode: string, userId: string | null) {
  return `uzta.multiChoice.v1:${mode}:${userId ?? "guest"}`;
}

function readSavedChoices(
  mode: string,
  userId: string | null,
): Record<string, SellerChoice> {
  try {
    const raw = sessionStorage.getItem(multiChoiceStorageKey(mode, userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    const clean: Record<string, SellerChoice> = {};
    for (const [farmId, entry] of Object.entries(parsed)) {
      if (!entry || typeof entry !== "object") continue;
      const candidate = entry as Record<string, unknown>;
      const date = typeof candidate.date === "string" ? candidate.date : "";
      const slot = typeof candidate.slot === "string" ? candidate.slot : "";
      const payment: PaymentPreference =
        candidate.payment === "EUSKO" ? "EUSKO" : "EUR";
      if (date || slot || payment !== "EUR") clean[farmId] = { date, slot, payment };
    }
    return clean;
  } catch {
    return {};
  }
}

function writeSavedChoices(
  mode: string,
  userId: string | null,
  choices: Record<string, SellerChoice>,
) {
  try {
    const key = multiChoiceStorageKey(mode, userId);
    if (!Object.keys(choices).length) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(choices));
  } catch {
    // Ignore storage unavailability or quota failures for UI draft state.
  }
}

type ReviewSnapshot = {
  items: {
    id: string;
    farmId: string;
    quantity: number;
    priceCents: number;
    priceUnavailable: boolean;
    active: boolean;
    stock: number;
    availability: string | null;
    expectedAvailableOn: string | null;
  }[];
  single: {
    preference: PaymentPreference;
    paymentMethods: [boolean, boolean];
    pickup: { id: string; date: string; start: string; end: string } | null;
  } | null;
  multi:
    | {
        farmId: string;
        pickup: { id: string; date: string; start: string; end: string } | null;
        payment: PaymentPreference;
        paymentMethods: [boolean, boolean];
      }[]
    | null;
  message: string;
};

function detectReviewChanges(
  previous: ReviewSnapshot | null,
  current: ReviewSnapshot,
): string[] {
  if (!previous) return [];
  const changes: string[] = [];
  const prevById = new Map(previous.items.map((item) => [item.id, item]));
  const itemsChanged =
    previous.items.length !== current.items.length ||
    current.items.some((item) => {
      const prev = prevById.get(item.id);
      return (
        !prev || prev.farmId !== item.farmId || prev.quantity !== item.quantity
      );
    });
  if (itemsChanged) changes.push("Productos o cantidades");
  const priceChanged = current.items.some((item) => {
    const prev = prevById.get(item.id);
    return (
      prev &&
      (prev.priceCents !== item.priceCents ||
        prev.priceUnavailable !== item.priceUnavailable)
    );
  });
  if (priceChanged) changes.push("Precios");
  const availabilityChanged = current.items.some((item) => {
    const prev = prevById.get(item.id);
    return (
      prev &&
      (prev.stock !== item.stock ||
        prev.active !== item.active ||
        prev.availability !== item.availability ||
        prev.expectedAvailableOn !== item.expectedAvailableOn)
    );
  });
  if (availabilityChanged) changes.push("Existencias o disponibilidad");
  if (previous.single && current.single) {
    if (
      JSON.stringify(previous.single.pickup) !==
      JSON.stringify(current.single.pickup)
    )
      changes.push("Franja de recogida");
    if (
      previous.single.preference !== current.single.preference ||
      JSON.stringify(previous.single.paymentMethods) !==
        JSON.stringify(current.single.paymentMethods)
    )
      changes.push("Forma de pago");
  } else if (previous.multi && current.multi) {
    const prevSellers = new Map(
      previous.multi.map((entry) => [entry.farmId, entry]),
    );
    const pickupChanged =
      previous.multi.length !== current.multi.length ||
      current.multi.some(
        (entry) =>
          JSON.stringify(prevSellers.get(entry.farmId)?.pickup) !==
          JSON.stringify(entry.pickup),
      );
    if (pickupChanged) changes.push("Franja de recogida");
    const paymentChanged = current.multi.some((entry) => {
      const prev = prevSellers.get(entry.farmId);
      return (
        !prev ||
        prev.payment !== entry.payment ||
        JSON.stringify(prev.paymentMethods) !==
          JSON.stringify(entry.paymentMethods)
      );
    });
    if (paymentChanged) changes.push("Forma de pago");
  } else if (
    Boolean(previous.single) !== Boolean(current.single) ||
    Boolean(previous.multi) !== Boolean(current.multi)
  ) {
    if (!changes.includes("Productos o cantidades"))
      changes.push("Productos o cantidades");
  }
  if (previous.message !== current.message) changes.push("Mensaje al vendedor");
  return changes;
}

export function Cesta() {
  useLanguage();
  usePageMeta({ title: t("Cesta") });
  const {
    data,
    run,
    refresh,
    mode,
    busy,
    userId,
    storageError,
    loadingData,
    retryLoad,
  } = useDemo();
  const offline = useOffline();
  const scoped = useScopedPath();
  const guest = mode === "cloud" && !data.sessionActive;
  const [access, setAccess] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [payment, setPayment] = useState<{
    farm: string;
    value: PaymentPreference;
  }>({ farm: "", value: "EUR" });
  const [date, setDate] = useState("");
  const [reviewed, setReviewed] = useState("");
  const [reviewedSnapshot, setReviewedSnapshot] =
    useState<ReviewSnapshot | null>(null);
  const [receipt, setReceipt] = useState("");
  const [batchReceipt, setBatchReceipt] = useState<ReservationSelection[]>([]);
  const [receiptSnapshots, setReceiptSnapshots] = useState<
    Record<string, ReceiptSnapshot>
  >({});
  const [refreshingReceipt, setRefreshingReceipt] = useState(false);
  const [receiptRefreshError, setReceiptRefreshError] = useState(false);
  const [choices, setChoices] = useState<Record<string, SellerChoice>>(() =>
    readSavedChoices(mode, userId),
  );
  const choicesScope = useRef(multiChoiceStorageKey(mode, userId));
  useEffect(() => {
    const nextScope = multiChoiceStorageKey(mode, userId);
    if (choicesScope.current !== nextScope) {
      choicesScope.current = nextScope;
      setChoices(readSavedChoices(mode, userId));
      return;
    }
    if (finished.current) return;
    writeSavedChoices(mode, userId, choices);
  }, [mode, userId, choices]);
  const [error, setError] = useState("");
  const [markerVersion, setMarkerVersion] = useState(0);
  const [checkingPending, setCheckingPending] = useState(false);
  const [verifiedAbsent, setVerifiedAbsent] = useState<string | null>(null);
  const [recoveredNotice, setRecoveredNotice] = useState<{
    ids: string[];
    batch: boolean;
  } | null>(null);
  const finished = useRef(false);
  const [slot, setSlot] = useState("");
  const submitting = useRef(false);
  const requestId = useRef<string>(crypto.randomUUID());

  const items = data.products.filter((p) => (data.quantities[p.id] ?? 0) > 0);
  const farm = data.farms.find((f) => f.id === items[0]?.farmId);
  const preference = payment.farm === farm?.id ? payment.value : "EUR";
  const paymentEnabled = mode === "demo" || cloudConfig.euskoReady;
  const slots = farm?.slots.filter((s) => futureSlot(s)) ?? [];
  const directSlots = slots.filter((s) => !isMarketPickupSlot(s));
  const hasUnpricedItems = items.some((p) => !hasVerifiedPrice(p));
  const total = hasUnpricedItems
    ? null
    : items.reduce((sum, p) => sum + p.priceCents * data.quantities[p.id], 0);
  const totalLabel = total === null ? t("Precio no disponible") : euro(total);
  const unavailable = items.some(
    (p) =>
      !hasVerifiedPrice(p) ||
      !productReservable(p) ||
      data.quantities[p.id] > p.stock,
  );
  const dates = [...new Set(directSlots.map((s) => s.date))].sort();
  const chosenSlot = directSlots.find((s) => s.id === slot && s.date === date);
  const validSlot = !!chosenSlot;
  const multipleSellers = new Set(items.map((p) => p.farmId)).size > 1;
  const groups = [...new Set(items.map((item) => item.farmId))].map((id) => ({
    id,
    seller: data.farms.find((producer) => producer.id === id),
    products: items.filter((item) => item.farmId === id),
  }));
  const sellers = data.farms.filter((seller) =>
    items.some((item) => item.farmId === seller.id),
  );
  const itemCount = items.reduce(
    (sum, product) => sum + data.quantities[product.id],
    0,
  );

  // Read pending markers safely (never throw on corrupt JSON).
  void markerVersion;
  const pendingSingle =
    mode === "cloud" && userId
      ? readPendingCheckout(userId)
      : ({ status: "none" } as const);
  const pendingBatch =
    mode === "cloud" && userId
      ? readPendingBatch(userId)
      : ({ status: "none" } as const);
  const hasAnyPending =
    pendingSingle.status !== "none" || pendingBatch.status !== "none";
  const corruptPending =
    pendingSingle.status === "corrupt" || pendingBatch.status === "corrupt";
  const markerToken = JSON.stringify([
    pendingSingle.status === "none" ? null : pendingSingle.raw,
    pendingBatch.status === "none" ? null : pendingBatch.raw,
  ]);
  const canDiscardPending = hasAnyPending && verifiedAbsent === markerToken;

  const sellerChoicesSnapshot = sellers.map((seller) => {
    const choice = choices[seller.id];
    const chosen = seller.slots.find(
      (s) =>
        s.id === choice?.slot &&
        s.date === choice?.date &&
        futureSlot(s) &&
        !isMarketPickupSlot(s),
    );
    return {
      farmId: seller.id,
      pickup: chosen
        ? {
            id: chosen.id,
            date: chosen.date,
            start: chosen.start,
            end: chosen.end,
          }
        : null,
      payment: (paymentEnabled
        ? (choice?.payment ?? "EUR")
        : "EUR") as PaymentPreference,
      paymentMethods: [!!seller.euskoNotes, !!seller.euskoDigital] as [
        boolean,
        boolean,
      ],
    };
  });

  const currentBatchOrders = sellerChoicesSnapshot.flatMap((entry) =>
    entry.pickup
      ? [
          {
            farmId: entry.farmId,
            slotId: entry.pickup.id,
            paymentPreference: entry.payment,
          },
        ]
      : [],
  );
  const currentSingleFingerprint = checkoutFingerprint(
    data.quantities,
    data.message,
    chosenSlot,
  );
  const currentBatchFingerprint = checkoutFingerprint(
    data.quantities,
    data.message,
    undefined,
  );
  const pendingSingleMatches =
    pendingSingle.status === "valid" &&
    !multipleSellers &&
    validSlot &&
    pendingMatchesCheckout(
      pendingSingle.value,
      currentSingleFingerprint,
      paymentEnabled ? preference : undefined,
    );
  const pendingBatchMatches =
    pendingBatch.status === "valid" &&
    multipleSellers &&
    currentBatchOrders.length === sellers.length &&
    pendingBatch.value.fingerprint === currentBatchFingerprint &&
    pendingBatchSelectionsKey(pendingBatch.value.orders) ===
      pendingBatchSelectionsKey(currentBatchOrders);
  const pendingBlocksConfirm =
    corruptPending ||
    (multipleSellers
      ? pendingSingle.status === "valid" ||
        (pendingBatch.status === "valid" && !pendingBatchMatches)
      : pendingBatch.status === "valid" ||
        (pendingSingle.status === "valid" && !pendingSingleMatches));

  const reviewSnapshot: ReviewSnapshot = {
    items: items.map((p) => ({
      id: p.id,
      farmId: p.farmId,
      quantity: data.quantities[p.id],
      priceCents: p.priceCents,
      priceUnavailable: !hasVerifiedPrice(p),
      active: p.active,
      stock: p.stock,
      availability: p.availability ?? null,
      expectedAvailableOn: p.expectedAvailableOn ?? null,
    })),
    single: multipleSellers
      ? null
      : {
          preference,
          paymentMethods: [!!farm?.euskoNotes, !!farm?.euskoDigital],
          pickup: chosenSlot
            ? {
                id: chosenSlot.id,
                date: chosenSlot.date,
                start: chosenSlot.start,
                end: chosenSlot.end,
              }
            : null,
        },
    multi: multipleSellers ? sellerChoicesSnapshot : null,
    message: data.message,
  };
  const reviewKey = JSON.stringify(reviewSnapshot);
  const changed = step === 3 && reviewed !== reviewKey;
  const detectedChanges = changed
    ? detectReviewChanges(reviewedSnapshot, reviewSnapshot)
    : [];

  const checkout = items.length > 0 && (!!access || step > 1);
  const checkoutStage = step === 3 ? 2 : 1;
  const checkoutHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (checkout) {
      checkoutHeading.current
        ?.closest(".app")
        ?.scrollIntoView?.({ block: "start" });
      checkoutHeading.current?.focus({ preventScroll: true });
    }
  }, [checkout, step]);

  const suggestions =
    !items.length && !loadingData && !storageError
      ? data.products
          .filter(
            (product) =>
              productReservable(product) &&
              product.catalogVisible !== false &&
              data.farms.some(
                (seller) =>
                  seller.id === product.farmId &&
                  seller.catalogVisible !== false,
              ),
          )
          .slice(0, 2)
      : [];

  const canReviewBatch =
    multipleSellers &&
    !busy &&
    !checkingPending &&
    !unavailable &&
    !storageError &&
    !offline &&
    data.sessionActive &&
    sellers.length >= 2 &&
    sellers.length <= 20 &&
    sellers.length === groups.length &&
    sellers.every((seller) => {
      const choice = choices[seller.id];
      return (
        seller.slots.some(
          (s) =>
            s.id === choice?.slot &&
            s.date === choice?.date &&
            futureSlot(s) &&
            !isMarketPickupSlot(s),
        ) &&
        (!paymentEnabled || paymentAllowed(seller, choice?.payment ?? "EUR"))
      );
    });
  const canReserveBatch =
    canReviewBatch && step === 3 && !changed && !pendingBlocksConfirm;

  async function checkPendingOrders() {
    if (
      checkingPending ||
      busy ||
      offline ||
      !refresh ||
      mode !== "cloud" ||
      !userId
    )
      return;
    const singleBefore = readPendingCheckout(userId);
    const batchBefore = readPendingBatch(userId);
    const tokenBefore = JSON.stringify([
      singleBefore.status === "none" ? null : singleBefore.raw,
      batchBefore.status === "none" ? null : batchBefore.raw,
    ]);
    setCheckingPending(true);
    setError("");
    setRecoveredNotice(null);
    try {
      const updated = await refresh();
      if (!updated) {
        setVerifiedAbsent(null);
        setError(
          "No se pudieron comprobar tus pedidos. Inténtalo de nuevo antes de descartar el intento pendiente.",
        );
        return;
      }
      if (singleBefore.status === "valid") {
        const found = updated.orders.find(
          (entry) => entry.id === singleBefore.value.id,
        );
        if (found) {
          setVerifiedAbsent(null);
          setMarkerVersion((v) => v + 1);
          const cartCleared = Object.values(updated.quantities).every(
            (q) => q === 0,
          );
          if (cartCleared) {
            finished.current = true;
            setReceipt(found.id);
          } else {
            setRecoveredNotice({ ids: [found.id], batch: false });
          }
          return;
        }
      }
      if (batchBefore.status === "valid") {
        const foundIds = batchBefore.value.orders
          .map((order) => order.id)
          .filter((id) => updated.orders.some((entry) => entry.id === id));
        if (foundIds.length === batchBefore.value.orders.length) {
          setVerifiedAbsent(null);
          setMarkerVersion((v) => v + 1);
          const cartCleared = Object.values(updated.quantities).every(
            (q) => q === 0,
          );
          if (cartCleared) {
            finished.current = true;
            setBatchReceipt(batchBefore.value.orders);
          } else {
            setRecoveredNotice({ ids: foundIds, batch: true });
          }
          return;
        }
        if (foundIds.length > 0) {
          setVerifiedAbsent(null);
          setRecoveredNotice({ ids: foundIds, batch: true });
          return;
        }
      }
      setVerifiedAbsent(tokenBefore);
    } catch {
      setVerifiedAbsent(null);
      setError(
        "No se pudieron comprobar tus pedidos. Inténtalo de nuevo antes de descartar el intento pendiente.",
      );
    } finally {
      setCheckingPending(false);
      setMarkerVersion((v) => v + 1);
    }
  }

  function discardPendingMarker() {
    if (mode !== "cloud" || !userId || !canDiscardPending) return;
    localStorage.removeItem(pendingCheckoutKey(userId));
    localStorage.removeItem(pendingBatchKey(userId));
    requestId.current = crypto.randomUUID();
    setVerifiedAbsent(null);
    setError("");
    setMarkerVersion((v) => v + 1);
  }

  async function reserveBatch() {
    if (!canReserveBatch || submitting.current || finished.current) return;
    submitting.current = true;
    setError("");
    try {
      let orders: ReservationSelection[];
      if (mode === "cloud" && userId) {
        const singleState = readPendingCheckout(userId);
        if (singleState.status !== "none") {
          setError(
            singleState.status === "corrupt"
              ? "No se pudo leer el marcador de reserva pendiente. Comprueba tus pedidos antes de descartarlo."
              : "Hay un intento de reserva pendiente de una compra anterior. Comprueba tus pedidos antes de continuar.",
          );
          return;
        }
        const batchState = readPendingBatch(userId);
        if (batchState.status === "corrupt") {
          setError(
            "No se pudo leer el marcador de reserva pendiente. Comprueba tus pedidos antes de descartarlo.",
          );
          return;
        }
        const candidate = sellers.map((seller) => ({
          id: crypto.randomUUID(),
          farmId: seller.id,
          slotId: choices[seller.id].slot,
          paymentPreference: paymentEnabled
            ? (choices[seller.id]?.payment ?? "EUR")
            : "EUR",
        }));
        if (batchState.status === "valid") {
          const sameCart =
            batchState.value.fingerprint === currentBatchFingerprint &&
            pendingBatchSelectionsKey(batchState.value.orders) ===
              pendingBatchSelectionsKey(candidate);
          if (!sameCart) {
            setError(
              "Hay un intento de reserva pendiente que no coincide con tu cesta actual. Comprueba tus pedidos antes de continuar.",
            );
            return;
          }
          orders = batchState.value.orders;
        } else {
          orders = candidate;
        }
      } else {
        orders = sellers.map((seller) => ({
          id: crypto.randomUUID(),
          farmId: seller.id,
          slotId: choices[seller.id].slot,
          paymentPreference: paymentEnabled
            ? (choices[seller.id]?.payment ?? "EUR")
            : "EUR",
        }));
      }
      const now = new Date().toISOString();
      const snapshots: Record<string, ReceiptSnapshot> = {};
      for (const order of orders) {
        const seller = sellers.find((entry) => entry.id === order.farmId);
        const pickup = seller?.slots.find((s) => s.id === order.slotId);
        if (!seller || !pickup) continue;
        snapshots[order.id] = {
          id: order.id,
          farmId: seller.id,
          farmName: seller.name,
          farmNameLanguage: seller.nameLanguage,
          location: seller.location,
          createdAt: now,
          pickup: {
            id: pickup.id,
            date: pickup.date,
            start: pickup.start,
            end: pickup.end,
            ...(pickup.marketLabel ? { marketLabel: pickup.marketLabel } : {}),
            ...(pickup.marketParticipationId
              ? { marketParticipationId: pickup.marketParticipationId }
              : {}),
            ...(pickup.marketPickup
              ? { marketPickup: pickup.marketPickup }
              : {}),
          },
          lines: items
            .filter((p) => p.farmId === seller.id)
            .map((p) => ({
              productId: p.id,
              name: p.name,
              unit: p.unit,
              quantity: data.quantities[p.id],
              priceCents: p.priceCents,
              crop: p.crop,
            })),
          message: data.message,
          paymentPreference: order.paymentPreference,
        };
      }
      if (
        await run({
          type: "reserve-many",
          orders,
          now,
        })
      ) {
        finished.current = true;
        writeSavedChoices(mode, userId, {});
        setReceiptSnapshots(snapshots);
        setReceiptRefreshError(false);
        setBatchReceipt(orders);
      } else {
        setMarkerVersion((v) => v + 1);
      }
    } catch {
      setError(
        "No se pudo comprobar la reserva pendiente. Actualiza tus pedidos antes de repetir.",
      );
    } finally {
      submitting.current = false;
    }
  }

  useEffect(() => {
    if (!access || guest) return;
    setAccess(null);
    if (access !== reviewKey) {
      setError(
        "La cesta ha cambiado al iniciar sesión. Revisa los productos antes de continuar.",
      );
      return;
    }
    if (items.length && !multipleSellers) setStep(2);
  }, [access, guest, items.length, multipleSellers, reviewKey]);

  const canReserve =
    !busy &&
    !checkingPending &&
    !offline &&
    !storageError &&
    !unavailable &&
    (!paymentEnabled || paymentAllowed(farm, preference)) &&
    !multipleSellers &&
    !!farm &&
    validSlot &&
    items.length > 0 &&
    data.sessionActive &&
    !changed &&
    !pendingBlocksConfirm;

  async function reserve() {
    if (submitting.current || finished.current || !canReserve) return;
    submitting.current = true;
    setError("");
    try {
      let reservationId = requestId.current;
      if (mode === "cloud" && userId) {
        const batchState = readPendingBatch(userId);
        if (batchState.status !== "none") {
          setError(
            batchState.status === "corrupt"
              ? "No se pudo leer el marcador de reserva pendiente. Comprueba tus pedidos antes de descartarlo."
              : "Hay un intento de reserva pendiente de una compra anterior. Comprueba tus pedidos antes de continuar.",
          );
          return;
        }
        const singleState = readPendingCheckout(userId);
        if (singleState.status === "corrupt") {
          setError(
            "No se pudo leer el marcador de reserva pendiente. Comprueba tus pedidos antes de descartarlo.",
          );
          return;
        }
        if (singleState.status === "valid") {
          if (
            !pendingMatchesCheckout(
              singleState.value,
              currentSingleFingerprint,
              paymentEnabled ? preference : undefined,
            )
          ) {
            setError(
              "Hay un intento de reserva pendiente que no coincide con tu cesta actual. Comprueba tus pedidos antes de continuar.",
            );
            return;
          }
          reservationId = singleState.value.id;
        }
      }
      const now = new Date().toISOString();
      const snapshot: ReceiptSnapshot | null =
        farm && chosenSlot
          ? {
              id: reservationId,
              farmId: farm.id,
              farmName: farm.name,
              farmNameLanguage: farm.nameLanguage,
              location: farm.location,
              createdAt: now,
              pickup: {
                id: chosenSlot.id,
                date: chosenSlot.date,
                start: chosenSlot.start,
                end: chosenSlot.end,
                ...(chosenSlot.marketLabel
                  ? { marketLabel: chosenSlot.marketLabel }
                  : {}),
                ...(chosenSlot.marketParticipationId
                  ? { marketParticipationId: chosenSlot.marketParticipationId }
                  : {}),
                ...(chosenSlot.marketPickup
                  ? { marketPickup: chosenSlot.marketPickup }
                  : {}),
              },
              lines: items.map((p) => ({
                productId: p.id,
                name: p.name,
                unit: p.unit,
                quantity: data.quantities[p.id],
                priceCents: p.priceCents,
                crop: p.crop,
              })),
              message: data.message,
              ...(paymentEnabled ? { paymentPreference: preference } : {}),
            }
          : null;
      const ok = await run({
        type: "reserve",
        id: reservationId,
        slotId: slot,
        now,
        ...(paymentEnabled ? { paymentPreference: preference } : {}),
      });
      if (ok) {
        finished.current = true;
        if (snapshot) setReceiptSnapshots({ [reservationId]: snapshot });
        setReceiptRefreshError(false);
        setReceipt(reservationId);
      } else {
        setMarkerVersion((v) => v + 1);
      }
    } catch {
      setError(
        "No se pudo comprobar la reserva pendiente. Actualiza tus pedidos antes de repetir.",
      );
    } finally {
      submitting.current = false;
    }
  }

  function startReview() {
    if (
      offline ||
      !!storageError ||
      unavailable ||
      busy ||
      checkingPending ||
      !data.sessionActive ||
      !items.length
    )
      return;
    setError("");
    setReviewed(reviewKey);
    setReviewedSnapshot(reviewSnapshot);
    setStep(3);
  }

  async function refreshReceiptDetails() {
    if (refreshingReceipt || busy || offline) return;
    setRefreshingReceipt(true);
    setReceiptRefreshError(false);
    try {
      const updated = await refresh();
      const ids = receipt ? [receipt] : batchReceipt.map((order) => order.id);
      if (!updated || !ids.every((id) => updated.orders.some((o) => o.id === id))) {
        setReceiptRefreshError(true);
      }
    } catch {
      setReceiptRefreshError(true);
    } finally {
      setRefreshingReceipt(false);
    }
  }

  const paymentSummaryLabel = multipleSellers
    ? sellers.every((seller) => (choices[seller.id]?.payment ?? "EUR") === "EUSKO")
      ? "Eusko"
      : sellers.some(
            (seller) => (choices[seller.id]?.payment ?? "EUR") === "EUSKO",
          )
        ? t("Por productor")
        : t("Al recoger")
    : preference === "EUSKO"
      ? "Eusko"
      : t("Al recoger");

  const pendingMessageKey = corruptPending
    ? "No se pudo leer el marcador de reserva pendiente. Comprueba tus pedidos antes de descartarlo."
    : pendingBlocksConfirm
      ? multipleSellers && pendingSingle.status === "valid"
        ? "Hay un intento de reserva pendiente de una compra anterior. Comprueba tus pedidos antes de continuar."
        : !multipleSellers && pendingBatch.status === "valid"
          ? "Hay un intento de reserva pendiente de una compra anterior. Comprueba tus pedidos antes de continuar."
          : "Hay un intento de reserva pendiente que no coincide con tu cesta actual. Comprueba tus pedidos antes de continuar."
      : "Hay un intento de reserva pendiente. Puedes comprobar tus pedidos antes de repetir.";

  const pendingBanner =
    mode === "cloud" && userId && !guest && (hasAnyPending || recoveredNotice) ? (
      <div className="pending-recovery" role="status">
        {recoveredNotice ? (
          <>
            <p>
              {t(
                recoveredNotice.batch
                  ? "Tus reservas anteriores ya están registradas. Tu cesta actual no se ha enviado."
                  : "Se encontró una reserva anterior ya registrada. Tu cesta actual no se ha enviado.",
              )}
            </p>
            <div className="pending-recovery-actions">
              {recoveredNotice.ids.map((id) => (
                <Link
                  key={id}
                  className="text-button"
                  to={scoped("/pedidos") as "/pedidos"}
                  search={{ pedido: id }}
                >
                  {t("Ver reserva anterior")} (#{reservationCode(id)})
                </Link>
              ))}
            </div>
          </>
        ) : (
          <>
            <p>{t(pendingMessageKey)}</p>
            {canDiscardPending && (
              <p>
                {t(
                  corruptPending
                    ? "No se encontraron reservas de este intento en tus pedidos. Revisa tus pedidos antes de descartar el marcador dañado."
                    : "No se encontró ninguna reserva para este intento en tus pedidos. Puedes descartar el intento pendiente para continuar.",
                )}
              </p>
            )}
            <div className="pending-recovery-actions">
              <button
                type="button"
                className="text-button"
                disabled={checkingPending || busy || offline}
                onClick={() => void checkPendingOrders()}
              >
                {t(
                  checkingPending
                    ? "Comprobando pedidos…"
                    : "Comprobar mis pedidos",
                )}
              </button>
              {canDiscardPending && (
                <button
                  type="button"
                  className="text-button"
                  disabled={checkingPending || busy}
                  onClick={discardPendingMarker}
                >
                  {t("Descartar intento pendiente")}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    ) : null;

  if (receipt || batchReceipt.length) {
    const receiptIds = receipt
      ? [receipt]
      : batchReceipt.map((order) => order.id);
    const needsRefresh = receiptIds.some(
      (id) => !data.orders.some((entry) => entry.id === id),
    );
    return (
      <div className="uzta-basket checkout-receipt">
        <h1 className="sr-only">{t("Tu cesta")}</h1>
        <div className="receipt-check" aria-hidden="true">
          <Check size={37} />
        </div>
        <h2>{t(receipt ? "Reserva registrada" : "Reservas registradas")}</h2>
        <p role="status">
          {t(
            receipt
              ? "Tu reserva se ha guardado. No vuelvas a confirmarla."
              : "Tus reservas se han guardado.",
          )}
        </p>
        {needsRefresh && (
          <div className="receipt-refresh-notice" role="status">
            <p>
              {t(
                "Algunos detalles de esta reserva podrían necesitar actualización.",
              )}
            </p>
            {receiptRefreshError && (
              <p>
                {t(
                  "No se pudo actualizar el detalle todavía. Tu reserva sigue guardada.",
                )}
              </p>
            )}
            <button
              type="button"
              className="text-button"
              disabled={refreshingReceipt || busy || offline}
              onClick={() => void refreshReceiptDetails()}
            >
              {t(
                refreshingReceipt
                  ? "Actualizando detalle…"
                  : "Actualizar detalle",
              )}
            </button>
          </div>
        )}
        <p className="payment-note">
          {t(
            "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
          )}
        </p>
        {receiptIds.map((id) => {
          const serverOrder = data.orders.find((entry) => entry.id === id);
          const snapshot = receiptSnapshots[id];
          const detail = serverOrder ?? (snapshot ? receiptSnapshotOrder(snapshot) : null);
          const seller = data.farms.find((entry) => entry.id === detail?.farmId);
          const calendar = detail ? pickupCalendarUrl(detail, seller) : undefined;
          const orderTotal = detail
            ? detail.lines.reduce(
                (sum, line) => sum + line.priceCents * line.quantity,
                0,
              )
            : null;
          return (
            <section className="receipt-details" key={id}>
              {detail && (
                <>
                  <h3>
                    <OriginalText
                      text={detail.farmName}
                      language={seller?.nameLanguage ?? snapshot?.farmNameLanguage}
                    />
                  </h3>
                  <p>
                    {pickupDate(detail.pickup.date)} · {detail.pickup.start}–
                    {detail.pickup.end}
                  </p>
                  {seller || detail.pickup.marketPickup || detail.pickup.marketLabel ? (
                    <PickupLocation
                      compact
                      farm={seller}
                      market={detail.pickup.marketPickup}
                      marketLabel={detail.pickup.marketLabel}
                    />
                  ) : snapshot?.location ? (
                    <p>{snapshot.location}</p>
                  ) : null}
                  {detail.lines.length > 0 && (
                    <ul className="receipt-lines" aria-label={t("Productos")}>
                      {detail.lines.map((line) => {
                        const catalogProduct = data.products.find(
                          (product) => product.id === line.productId,
                        );
                        return (
                          <li
                            className="receipt-line"
                            key={`${id}-${line.productId}`}
                          >
                            <div>
                              {catalogProduct ? (
                                <ProductName
                                  {...catalogProduct}
                                  enabled={mode !== "demo"}
                                >
                                  {(name, lang) => (
                                    <span lang={lang}>{name}</span>
                                  )}
                                </ProductName>
                              ) : (
                                <OriginalText text={line.name} />
                              )}
                              <small>
                                {line.quantity} {t(line.unit)} ×{" "}
                                {euro(line.priceCents)}
                              </small>
                            </div>
                            <strong>
                              {euro(line.priceCents * line.quantity)}
                            </strong>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {orderTotal !== null && (
                    <div className="receipt-total">
                      <strong>{t("Total")}</strong>
                      <strong>{euro(orderTotal)}</strong>
                    </div>
                  )}
                  {detail.paymentPreference === "EUSKO" && (
                    <p className="receipt-payment">
                      {t("Preferencia de pago")} · Eusko
                    </p>
                  )}
                </>
              )}
              <p>
                {t("Número de reserva")}{" "}
                <strong className="reservation-number">
                  {reservationCode(id)}
                </strong>
              </p>
              <ReservationQr id={id} />
              {calendar && (
                <a
                  className="receipt-secondary"
                  href={calendar}
                  download="recogida-uzta.ics"
                >
                  {t("Añadir al calendario")}
                </a>
              )}
              <Link
                className="primary"
                to={scoped("/pedidos") as "/pedidos"}
                search={{ pedido: id }}
              >
                {t("Ver mi reserva")}
              </Link>
            </section>
          );
        })}
        <Link className="text-button" to={scoped("/") as "/"}>
          {t("Seguir comprando")}
        </Link>
      </div>
    );
  }

  const basketItems = (
    <div className="basket-items" aria-busy={!!loadingData && !items.length}>
      {groups.map(({ id, seller, products }, index) => {
        const choice = choices[id];
        const pickup = multipleSellers
          ? seller?.slots.find(
              (s) =>
                s.id === choice?.slot &&
                s.date === choice?.date &&
                futureSlot(s) &&
                !isMarketPickupSlot(s),
            )
          : chosenSlot;
        return (
          <section
            key={id}
            className="basket-group"
            aria-labelledby={`basket-seller-${index}`}
          >
            <header className="basket-group-heading">
              <span className="basket-seller-initials" aria-hidden="true">
                {seller?.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((word) => word[0])
                  .join("")
                  .toUpperCase() || "?"}
              </span>
              <div>
                <h2 id={`basket-seller-${index}`}>
                  {seller ? (
                    <OriginalText
                      text={seller.name}
                      language={seller.nameLanguage}
                    />
                  ) : (
                    t("Productor no disponible.")
                  )}
                </h2>
                {seller && (
                  <div>
                    {pickup ? (
                      <>
                        <PickupLocation
                          compact
                          farm={seller}
                          market={pickup.marketPickup}
                          marketLabel={pickup.marketLabel}
                        />
                        <p>
                          {pickupDate(pickup.date)} · {pickup.start} –{" "}
                          {pickup.end}
                        </p>
                      </>
                    ) : (
                      <p>
                        {t("Recogida")} · {t("Por elegir")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </header>
            {products.map((p) => {
              const priceKnown = hasVerifiedPrice(p);
              const qty = data.quantities[p.id];
              const issue = basketAvailabilityIssue(p, qty);
              return (
                <ProductName
                  key={p.id}
                  {...p}
                  enabled={
                    mode !== "demo" && p.active && p.catalogVisible !== false
                  }
                >
                  {(displayName, lang) => (
                    <article className="basket-item">
                      <Photo
                        src={p.photo === undefined ? p.photoUrl : p.photo}
                        crop={p.photo === null ? [0, 0, 0, 0] : p.crop}
                        label={displayName}
                      />
                      <div>
                        <h3 lang={lang}>{displayName}</h3>
                        <p>
                          {qty} {t(p.unit)} ×{" "}
                          {priceKnown
                            ? euro(p.priceCents)
                            : t("Precio no disponible")}
                        </p>
                        <div className="quantity">
                          <button
                            disabled={
                              offline || busy || checkout || !!storageError
                            }
                            aria-label={`${t("Reducir")} ${displayName}`}
                            onClick={() =>
                              run({ type: "quantity", id: p.id, delta: -1 })
                            }
                          >
                            <Minus size={15} />
                          </button>
                          <output
                            aria-label={`${t("Cantidad de")} ${displayName}`}
                          >
                            {qty}
                          </output>
                          <button
                            disabled={
                              offline ||
                              busy ||
                              checkout ||
                              !!storageError ||
                              !priceKnown ||
                              !productReservable(p) ||
                              qty >= p.stock
                            }
                            aria-label={`${t("Aumentar")} ${displayName}`}
                            onClick={() =>
                              run({ type: "quantity", id: p.id, delta: 1 })
                            }
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                        {issue === "available" ? (
                          <AvailabilityLabel product={p} />
                        ) : issue === "upcoming" ? (
                          <>
                            <AvailabilityLabel product={p} />
                            <small role="alert">
                              {t(
                                "Producto próximamente disponible. Todavía no se puede reservar.",
                              )}
                            </small>
                          </>
                        ) : issue === "insufficient_stock" ? (
                          <small className="availability-label" role="alert">
                            <strong>
                              {p.stock > 0
                                ? t("Sin stock suficiente.")
                                : t("Agotado")}
                            </strong>{" "}
                            ·{" "}
                            {p.stock > 0
                              ? t("Quedan {stock} {unit}", {
                                  stock: p.stock,
                                  unit: t(p.unit),
                                })
                              : t("No queda stock disponible.")}
                          </small>
                        ) : (
                          <small className="availability-label" role="alert">
                            <strong>
                              {t("Producto retirado o no disponible.")}
                            </strong>
                          </small>
                        )}
                      </div>
                      <div className="item-end">
                        <button
                          disabled={
                            offline || busy || checkout || !!storageError
                          }
                          aria-label={`${t("Eliminar")} ${displayName}`}
                          onClick={() => run({ type: "remove", id: p.id })}
                        >
                          <Trash2 size={18} />
                        </button>
                        <strong>
                          {priceKnown
                            ? euro(p.priceCents * qty)
                            : t("Precio no disponible")}
                        </strong>
                      </div>
                    </article>
                  )}
                </ProductName>
              );
            })}
          </section>
        );
      })}
      {!items.length &&
        (loadingData ? (
          <div className="basket-item" aria-hidden="true">
            <div className="photo photo-skeleton" />
            <SkeletonLines />
          </div>
        ) : !storageError ? (
          <div className="basket-empty">
            <div className="empty-illustration" aria-hidden="true">
              <ShoppingBasket size={43} strokeWidth={1.35} />
            </div>
            <h2>{t("La cesta está vacía")}</h2>
            <p>{t("Descubre qué tienen los productores esta semana.")}</p>
            <Link className="primary" to={scoped("/") as "/"}>
              {t("Ver productos")}
            </Link>
          </div>
        ) : null)}
      {suggestions.length > 0 && (
        <section className="basket-suggestions">
          <h2>{t("Lo que tienen esta semana")}</h2>
          {suggestions.map((product) => {
            const seller = data.farms.find(
              (farm) => farm.id === product.farmId,
            );
            return (
              <ProductName
                key={product.id}
                {...product}
                enabled={mode === "cloud"}
              >
                {(name, lang) => (
                  <article className="basket-item">
                    <Photo
                      src={
                        product.photo === undefined
                          ? product.photoUrl
                          : product.photo
                      }
                      crop={
                        product.photo === null ? [0, 0, 0, 0] : product.crop
                      }
                      label={name}
                    />
                    <div>
                      <h3 lang={lang}>
                        <Link
                          to={scoped("/productor") as "/productor"}
                          search={{
                            tienda: product.farmId,
                            producto: product.id,
                          }}
                        >
                          {name}
                        </Link>
                      </h3>
                      <p>
                        {seller && (
                          <>
                            <OriginalText
                              text={seller.name}
                              language={seller.nameLanguage}
                            />{" "}
                            ·{" "}
                          </>
                        )}
                        {euro(product.priceCents)} / {t(product.unit)}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="basket-suggestion-add"
                      aria-label={t("Añadir {name} a la cesta", { name })}
                      disabled={busy || offline}
                      onClick={() =>
                        void run({
                          type: "quantity",
                          id: product.id,
                          delta: 1,
                        })
                      }
                    >
                      <Plus size={21} aria-hidden="true" />
                    </button>
                  </article>
                )}
              </ProductName>
            );
          })}
        </section>
      )}
    </div>
  );

  const changeAlert = changed ? (
    <div className="review-change-alert" role="alert">
      <p>
        {t(
          "La cesta o la recogida han cambiado. Revisa la reserva de nuevo.",
        )}
      </p>
      {detectedChanges.length > 0 && (
        <>
          <small>{t("Cambios detectados:")}</small>
          <ul className="review-change-list">
            {detectedChanges.map((label) => (
              <li key={label}>{t(label)}</li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className="text-button" onClick={startReview}>
        {t("Confirmar cambios y revisar")}
      </button>
    </div>
  ) : null;

  return (
    <div className={`uzta-basket${checkout ? " basket-confirmation" : ""}`}>
      <header className="basket-heading">
        {checkout && (
          <button
            type="button"
            className="basket-stage-back"
            disabled={busy}
            aria-label={t(
              step === 3 ? "Cambiar recogida" : "Volver a la cesta",
            )}
            onClick={() =>
              access
                ? setAccess(null)
                : setStep(step === 3 && !multipleSellers ? 2 : 1)
            }
          >
            <ChevronLeft aria-hidden="true" size={23} />
          </button>
        )}
        <h1
          className="basket-title"
          tabIndex={checkout ? -1 : undefined}
          ref={checkoutHeading}
        >
          <span className={checkout ? "sr-only" : undefined}>
            {t("Tu cesta")}
          </span>
          {checkout && (
            <span aria-hidden="true">
              {t(
                access || step === 3
                  ? multipleSellers
                    ? "Confirmar reservas"
                    : "Confirmar reserva"
                  : "Elegir recogida",
              )}
            </span>
          )}
        </h1>
        <span>
          {checkout
            ? t("{step} de {total}", {
                step: checkoutStage,
                total: 2,
              })
            : groups.length > 1
              ? t("{count} productores", { count: groups.length })
              : t(itemCount === 1 ? "1 artículo" : "{count} artículos", {
                  count: itemCount,
                })}
        </span>
      </header>
      {checkout && (
        <ol className="checkout-steps" aria-label={t("Pasos de la reserva")}>
          {[
            access ? "Entra para confirmar" : "Elegir recogida",
            multipleSellers ? "Confirmar reservas" : "Confirmar reserva",
          ].map((label, i) => (
            <li
              key={label}
              aria-current={checkoutStage === i + 1 ? "step" : undefined}
              className={
                checkoutStage >= i + 1 ? "checkout-step-reached" : undefined
              }
            >
              <span className="sr-only">{t(label)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="basket-layout">
        {!checkout && basketItems}
        <aside className="basket-summary">
          <div className="basket-load-feedback">
            <CloudLoadFeedback />
          </div>
          {pendingBanner}
          {offline && items.length > 0 && (
            <p className="basket-offline-note" role="status">
              {t("Vuelve a conectarte para actualizar los precios y reservar.")}
            </p>
          )}
          <div className="basket-breakdown" hidden={!items.length}>
            {items.length > 0 && (
              <dl className="basket-totals">
                <div>
                  <dt>{t("Subtotal")}</dt>
                  <dd>{totalLabel}</dd>
                </div>
                <div>
                  <dt>{t("Recogida")}</dt>
                  <dd>
                    {chosenSlot && !multipleSellers
                      ? `${pickupDate(chosenSlot.date)} · ${chosenSlot.start} – ${chosenSlot.end}`
                      : multipleSellers
                        ? t("Por productor")
                        : t("Por elegir")}
                  </dd>
                </div>
                <div>
                  <dt>{t("Forma de pago")}</dt>
                  <dd>{paymentSummaryLabel}</dd>
                </div>
              </dl>
            )}
            <div className="total">
              <strong>{t("Total")}</strong>
              <strong aria-label={t("Total de productos")}>{totalLabel}</strong>
            </div>
            {hasUnpricedItems && (
              <small className="basket-price-unavailable" role="alert">
                {t(
                  "No se pudo calcular el total porque hay productos sin precio verificado.",
                )}
              </small>
            )}
          </div>
          {error && (
            <div role="alert">
              <LoadFeedback
                loading={false}
                error={error}
                retry={
                  retryLoad &&
                  (() => {
                    setError("");
                    retryLoad();
                  })
                }
              />
            </div>
          )}
          {!items.length ? null : guest ? (
            items.length > 0 &&
            (access ? (
              <section
                className="checkout"
                aria-label={t("Entra para confirmar")}
              >
                <Access checkout />
              </section>
            ) : (
              <button
                type="button"
                className="primary basket-action"
                disabled={offline || busy || unavailable || !!storageError}
                onClick={() => {
                  setError("");
                  setAccess(reviewKey);
                }}
              >
                {t("Reservar")}
                {total !== null && (
                  <>
                    {" "}
                    <span aria-hidden="true">· {euro(total)}</span>
                  </>
                )}
              </button>
            ))
          ) : multipleSellers ? (
            step === 3 ? (
              <section className="checkout">
                <h2>{t("Confirmar reservas")}</h2>
                {sellers.map((seller) => {
                  const choice = choices[seller.id];
                  const chosen = seller.slots.find(
                    (s) =>
                      s.id === choice?.slot &&
                      s.date === choice?.date &&
                      futureSlot(s) &&
                      !isMarketPickupSlot(s),
                  );
                  const sellerPayment = paymentEnabled
                    ? (choice?.payment ?? "EUR")
                    : "EUR";
                  const sellerItems = items.filter(
                    (p) => p.farmId === seller.id,
                  );
                  const sellerUnpriced = sellerItems.some(
                    (p) => !hasVerifiedPrice(p),
                  );
                  const subtotal = sellerUnpriced
                    ? null
                    : sellerItems.reduce(
                        (sum, p) => sum + p.priceCents * data.quantities[p.id],
                        0,
                      );
                  return (
                    <article className="review-seller-card" key={seller.id}>
                      <PickupProducer
                        farm={seller}
                        name={seller.name}
                        demo={mode === "demo"}
                      />
                      <p>
                        {t("Subtotal")} ·{" "}
                        <strong>
                          {subtotal === null
                            ? t("Precio no disponible")
                            : euro(subtotal)}
                        </strong>
                      </p>
                      {chosen && (
                        <p>
                          {pickupDate(chosen.date)} · {chosen.start} –{" "}
                          {chosen.end}
                        </p>
                      )}
                      <PickupLocation
                        compact
                        farm={seller}
                        market={chosen?.marketPickup}
                        marketLabel={chosen?.marketLabel}
                      />
                      <p>
                        {t("Preferencia de pago")} ·{" "}
                        {sellerPayment === "EUSKO" ? "Eusko" : t("Euros")}
                      </p>
                    </article>
                  );
                })}
                {data.message && (
                  <p>
                    <strong>{t("Mensaje:")}</strong>{" "}
                    <OriginalText text={data.message} />
                  </p>
                )}
                {changeAlert}
                <p className="payment-note">
                  {t(
                    "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
                  )}
                </p>
                <button
                  type="button"
                  className="primary basket-action"
                  disabled={!canReserveBatch}
                  onClick={() => void reserveBatch()}
                >
                  {t("Confirmar reservas")}
                  {total !== null && (
                    <>
                      {" "}
                      <span aria-hidden="true">· {euro(total)}</span>
                    </>
                  )}
                </button>
              </section>
            ) : (
              <section className="checkout">
                <h2>{t("Recogida por productor")}</h2>
                {sellers.map((seller) => {
                  const direct = seller.slots.filter(
                    (s) => futureSlot(s) && !isMarketPickupSlot(s),
                  );
                  const sellerDates = [
                    ...new Set(direct.map((s) => s.date)),
                  ].sort();
                  const choice = choices[seller.id];
                  const selectedDate = sellerDates.includes(choice?.date ?? "")
                    ? (choice?.date ?? "")
                    : "";
                  const daySlots = direct.filter(
                    (s) => s.date === selectedDate,
                  );
                  const selectedSlot = daySlots.some(
                    (s) => s.id === choice?.slot,
                  )
                    ? (choice?.slot ?? "")
                    : "";
                  const sellerPayment = choice?.payment ?? "EUR";
                  const updateSeller = (patch: Partial<SellerChoice>) =>
                    setChoices((previous) => ({
                      ...previous,
                      [seller.id]: {
                        date: previous[seller.id]?.date ?? "",
                        slot: previous[seller.id]?.slot ?? "",
                        payment: previous[seller.id]?.payment ?? "EUR",
                        ...patch,
                      },
                    }));
                  return (
                    <fieldset key={seller.id} disabled={busy}>
                      <legend>
                        <PickupProducer
                          farm={seller}
                          name={seller.name}
                          demo={mode === "demo"}
                        />
                      </legend>
                      <p>
                        {t("Subtotal")} ·{" "}
                        {(() => {
                          const sellerItems = items.filter(
                            (p) => p.farmId === seller.id,
                          );
                          return sellerItems.some((p) => !hasVerifiedPrice(p))
                            ? t("Precio no disponible")
                            : euro(
                                sellerItems.reduce(
                                  (sum, p) =>
                                    sum + p.priceCents * data.quantities[p.id],
                                  0,
                                ),
                              );
                        })()}
                      </p>
                      <p>
                        <strong>{t("Recogida con el productor")}</strong>
                      </p>
                      {direct.length ? (
                        <div className="pickup-time-fields">
                          <label>
                            {t("Fecha de recogida")}
                            <select
                              value={selectedDate}
                              onChange={(event) =>
                                updateSeller({
                                  date: event.target.value,
                                  slot: "",
                                })
                              }
                            >
                              <option value="">
                                {t("Selecciona una fecha")}
                              </option>
                              {sellerDates.map((d) => (
                                <option key={d} value={d}>
                                  {pickupDate(d)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            {t("Franja horaria")}
                            <select
                              value={selectedSlot}
                              disabled={!selectedDate}
                              onChange={(event) =>
                                updateSeller({ slot: event.target.value })
                              }
                            >
                              <option value="">
                                {t("Selecciona una franja")}
                              </option>
                              {daySlots.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.start} – {s.end}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      ) : (
                        <p>
                          {t(
                            "El productor aún no ha publicado horarios de recogida directa.",
                          )}
                        </p>
                      )}
                      {paymentEnabled &&
                        (acceptsEusko(seller) || sellerPayment === "EUSKO") && (
                          <PaymentChoice
                            compact
                            farm={seller}
                            value={sellerPayment}
                            onChange={(nextPayment) =>
                              updateSeller({ payment: nextPayment })
                            }
                          />
                        )}
                    </fieldset>
                  );
                })}
                <details className="pickup-message">
                  <summary>
                    {t("Añadir un mensaje al vendedor (opcional)")}
                  </summary>
                  <label className="message">
                    <textarea
                      aria-label={t("Añadir un mensaje al vendedor (opcional)")}
                      disabled={busy}
                      maxLength={1000}
                      value={data.message}
                      onChange={(e) =>
                        run({ type: "message", value: e.target.value })
                      }
                      placeholder={t(
                        "Por ejemplo, una indicación para tu recogida.",
                      )}
                    />
                  </label>
                </details>
                <button
                  type="button"
                  className="primary basket-action"
                  disabled={!canReviewBatch}
                  onClick={startReview}
                >
                  {t("Revisar reservas")}
                  {total !== null && (
                    <>
                      {" "}
                      <span aria-hidden="true">· {euro(total)}</span>
                    </>
                  )}
                </button>
              </section>
            )
          ) : step === 1 ? (
            <>
              <button
                className="primary basket-action"
                disabled={
                  offline ||
                  busy ||
                  unavailable ||
                  multipleSellers ||
                  !items.length ||
                  !!storageError
                }
                onClick={() => setStep(2)}
              >
                {t("Elegir recogida")}
                {total !== null && (
                  <>
                    {" "}
                    <span aria-hidden="true">· {euro(total)}</span>
                  </>
                )}
              </button>
              <p className="pickup-note">
                <CalendarDays size={23} />
                {t(
                  "Seleccionar fecha y hora de recogida en el siguiente paso.",
                )}
              </p>
            </>
          ) : (
            <section className="checkout">
              <h2>{t(step === 2 ? "Elegir recogida" : "Tu recogida")}</h2>
              {farm && (
                <PickupProducer
                  farm={farm}
                  name={farm.name}
                  demo={mode === "demo"}
                />
              )}
              {step === 2 ? (
                <>
                  <h3>{t("Recogida con el productor")}</h3>
                  {directSlots.length ? (
                    <div className="pickup-time-fields">
                      <label>
                        {t("Fecha de recogida")}
                        <select
                          value={date}
                          onChange={(e) => {
                            setDate(e.target.value);
                            setSlot("");
                          }}
                          disabled={busy}
                        >
                          <option value="">{t("Selecciona una fecha")}</option>
                          {dates.map((d) => (
                            <option key={d} value={d}>
                              {pickupDate(d)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t("Franja horaria")}
                        <select
                          value={slot}
                          onChange={(e) => setSlot(e.target.value)}
                          disabled={busy || !date}
                        >
                          <option value="">{t("Selecciona una franja")}</option>
                          {directSlots
                            .filter((s) => s.date === date)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.start} – {s.end}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                  ) : (
                    <p>
                      {t(
                        "El productor aún no ha publicado horarios de recogida directa.",
                      )}
                    </p>
                  )}
                  <details className="pickup-message">
                    <summary>
                      {t("Añadir un mensaje al vendedor (opcional)")}
                    </summary>
                    <label className="message">
                      <textarea
                        aria-label={t(
                          "Añadir un mensaje al vendedor (opcional)",
                        )}
                        disabled={busy}
                        maxLength={1000}
                        value={data.message}
                        onChange={(e) =>
                          run({ type: "message", value: e.target.value })
                        }
                        placeholder={t(
                          "Por ejemplo, una indicación para tu recogida.",
                        )}
                      />
                    </label>
                  </details>
                </>
              ) : (
                <>
                  {chosenSlot && (
                    <div className="basket-pickup-card">
                      <p>
                        {pickupDate(chosenSlot.date)} · {chosenSlot.start} –{" "}
                        {chosenSlot.end}
                      </p>
                      <PickupLocation
                        compact
                        farm={farm}
                        market={chosenSlot.marketPickup}
                        marketLabel={chosenSlot.marketLabel}
                      />
                    </div>
                  )}
                  {data.message && (
                    <p>
                      <strong>{t("Mensaje:")}</strong>{" "}
                      <OriginalText text={data.message} />
                    </p>
                  )}
                  {changeAlert}
                </>
              )}
              {step === 2 &&
                paymentEnabled &&
                (acceptsEusko(farm) || preference === "EUSKO") && (
                  <PaymentChoice
                    compact
                    farm={farm}
                    value={preference}
                    onChange={(value) =>
                      setPayment({ farm: farm?.id ?? "", value })
                    }
                    disabled={step !== 2 || busy}
                  />
                )}
              {step === 3 && preference === "EUSKO" && (
                <p>{t("Preferencia de pago")} · Eusko</p>
              )}
              {step === 3 && (
                <p className="payment-note">
                  {t(
                    "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
                  )}
                </p>
              )}
              {!data.sessionActive && (
                <p>
                  {t("Inicia sesión para reservar:")}{" "}
                  <Link to={scoped("/perfil") as "/perfil"}>
                    {t("Mi perfil")}
                  </Link>
                </p>
              )}
              {step === 2 ? (
                <button
                  className="primary basket-action"
                  disabled={
                    busy ||
                    checkingPending ||
                    offline ||
                    !!storageError ||
                    unavailable ||
                    multipleSellers ||
                    !farm ||
                    !validSlot ||
                    !items.length ||
                    !data.sessionActive ||
                    (paymentEnabled && !paymentAllowed(farm, preference))
                  }
                  onClick={startReview}
                >
                  {t("Revisar reserva")}
                  {total !== null && (
                    <>
                      {" "}
                      <span aria-hidden="true">· {euro(total)}</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  className="primary basket-action"
                  disabled={!canReserve}
                  onClick={reserve}
                >
                  {t("Confirmar reserva")}
                  {total !== null && (
                    <>
                      {" "}
                      <span aria-hidden="true">· {euro(total)}</span>
                    </>
                  )}
                </button>
              )}
            </section>
          )}
          {items.length > 0 && (
            <p className="subtle">
              {mode === "cloud"
                ? t(
                    "La reserva se confirmará con el stock y la franja disponibles del productor.",
                  )
                : t(
                    "Solo en este navegador · Sin reservas ni mensajes enviados al exterior",
                  )}
            </p>
          )}
        </aside>
        {checkout && basketItems}
      </div>
    </div>
  );
}
