import { useEffect, useRef, useState } from "react";
import {
  Bell,
  ChevronRight,
  Check,
  CheckCircle2,
  ClipboardList,
  PackageCheck,
  RefreshCw,
  Store,
  XCircle,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useUzta } from "../app-context";
import { Modal } from "./presentation";
import { OriginalText } from "./original-text";
import { pickupDate } from "../lib/pickup-date";
import { t, useLanguage } from "../lib/language";
import {
  loadNotifications,
  readNotification,
  notificationTitle,
  type Notification,
} from "../lib/notifications";
import config from "../../config/uzta-cloud.public.json";
import { countPendingProducerRequests } from "../lib/producer-approval";
import "./notification-bell.css";

export function NotificationBell({
  enabled = config.notificationsReady,
  row = false,
}: {
  enabled?: boolean;
  row?: boolean;
}) {
  const language = useLanguage();
  const { userId, mode, data } = useUzta();
  const [open, setOpen] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const [snapshot, setSnapshot] = useState<{
    user: string;
    rows: Notification[];
    count: number;
  } | null>(null);
  const [reading, setReading] = useState<string[]>([]);
  const [applications, setApplications] = useState<{
    user: string;
    count: number;
  } | null>(null);
  const admin = data.producerAccess?.admin === true;
  const current = useRef(userId),
    generation = useRef(0),
    inFlight = useRef(new Set<string>()),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  current.current = userId;
  const version = data.orders.map((o) => o.id + o.status).join(";");
  async function load() {
    if (!enabled || mode !== "cloud" || !userId) return;
    const owner = userId,
      request = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const result = await loadNotifications(owner);
      if (
        alive.current &&
        current.current === owner &&
        generation.current === request
      )
        setSnapshot({ user: owner, ...result });
    } catch {
      if (
        alive.current &&
        current.current === owner &&
        generation.current === request
      )
        setError("No se pudieron cargar las notificaciones.");
    } finally {
      if (
        alive.current &&
        current.current === owner &&
        generation.current === request
      )
        setLoading(false);
    }
  }
  useEffect(() => {
    setOpen(false);
    setError("");
    setReading([]);
    inFlight.current.clear();
    void load();
    return () => {
      generation.current++;
    };
  }, [userId, mode, enabled, version]);
  useEffect(() => {
    if (!enabled || mode !== "cloud" || !userId) return;
    const onReconnect = () => {
      if (!document.hidden && navigator.onLine !== false) void load();
    };
    window.addEventListener("online", onReconnect);
    document.addEventListener("visibilitychange", onReconnect);
    return () => {
      window.removeEventListener("online", onReconnect);
      document.removeEventListener("visibilitychange", onReconnect);
    };
  }, [enabled, mode, userId]);
  useEffect(() => {
    if (
      !enabled ||
      mode !== "cloud" ||
      !userId ||
      !admin ||
      !config.producerApprovalsReady
    )
      return;
    let cancelled = false;
    let checking = false;
    async function checkApplications() {
      if (checking || document.hidden || !userId) return;
      checking = true;
      try {
        const count = await countPendingProducerRequests();
        if (!cancelled) setApplications({ user: userId, count });
      } catch {
        // Reservation notifications can still load independently.
      } finally {
        checking = false;
      }
    }
    void checkApplications();
    const timer = window.setInterval(checkApplications, 60_000);
    document.addEventListener("visibilitychange", checkApplications);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkApplications);
    };
  }, [enabled, mode, userId, admin]);
  async function read(id: string) {
    if (!userId || inFlight.current.has(id)) return;
    const owner = userId;
    setError("");
    inFlight.current.add(id);
    setReading([...inFlight.current]);
    try {
      await readNotification(id);
      if (!alive.current || current.current !== owner) return;
      generation.current++;
      setLoading(false);
      setSnapshot((s) =>
        s?.user === owner && s.rows.some((n) => n.id === id)
          ? {
              ...s,
              rows: s.rows.filter((n) => n.id !== id),
              count: Math.max(0, s.count - 1),
            }
          : s,
      );
    } catch {
      if (alive.current && current.current === owner)
        setError("No se pudo marcar la notificación como leída.");
    } finally {
      if (alive.current && current.current === owner) {
        inFlight.current.delete(id);
        setReading([...inFlight.current]);
      }
    }
  }
  if (!enabled || mode !== "cloud" || !userId) return null;
  const own = snapshot?.user === userId ? snapshot : null;
  const applicationCount =
    admin && applications?.user === userId ? applications.count : 0;
  const pendingCount = (own?.count ?? 0) + applicationCount;
  const orders = new Map(data.orders.map((order) => [order.id, order]));
  const dateFormat = new Intl.DateTimeFormat(
    language === "en" ? "en-GB" : language,
    {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Madrid",
    },
  );
  return (
    <>
      <div className={row ? "profile-notification" : "notification-toolbar"}>
        <button
          className={row ? "profile-row" : "notification-bell"}
          aria-label={t("Notificaciones")}
          onClick={() => {
            setOpen(true);
            if (!loading) void load();
          }}
        >
          <Bell size={21} aria-hidden="true" />
          {row && <span>{t("Notificaciones")}</span>}
          {pendingCount > 0 && (
            <span
              className={row ? "profile-count" : undefined}
              aria-label={t("Pendientes")}
            >
              {pendingCount}
            </span>
          )}
          {error && (
            <span
              className={row ? "profile-count" : undefined}
              aria-label={t("Error de notificaciones")}
            >
              !
            </span>
          )}
          {row && <ChevronRight size={16} aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <Modal title={t("Notificaciones")} close={() => setOpen(false)}>
          <div className="notification-panel">
            <div className="notification-overview">
              <div>
                <p>{t("Novedades de tus reservas y tu tienda.")}</p>
                {own && (
                  <span className="notification-unread">
                    {t("Sin leer")} · {own.count}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="notification-refresh"
                disabled={loading}
                onClick={() => void load()}
                aria-label={t("Actualizar notificaciones")}
              >
                <RefreshCw size={17} aria-hidden="true" />
              </button>
            </div>
            {loading && (
              <div className="notification-loading" role="status">
                <span className="notification-loading-dot" aria-hidden="true" />
                {t("Cargando notificaciones…")}
              </div>
            )}
            {error && (
              <div className="notification-error" role="alert">
                <p>{t(error)}</p>
                <button type="button" onClick={() => void load()}>
                  {t("Reintentar")}
                </button>
              </div>
            )}
            {!error && !loading && !pendingCount && (
              <div className="notification-empty">
                <span>
                  <CheckCircle2 size={30} aria-hidden="true" />
                </span>
                <h3>{t("Ya has visto todos tus avisos")}</h3>
                <p>{t("No tienes notificaciones pendientes.")}</p>
                <button type="button" onClick={() => setOpen(false)}>
                  {t("Seguir con UZTA")}
                </button>
              </div>
            )}
            <ul className="notification-list" aria-label={t("Notificaciones")}>
              {applicationCount > 0 && (
                <li className="notification-card notification-card--applications">
                  <Link
                    className="notification-open"
                    to="/perfil"
                    search={{ apartado: "solicitudes" }}
                    onClick={() => setOpen(false)}
                  >
                    <span className="notification-kind-icon">
                      <Store size={21} aria-hidden="true" />
                    </span>
                    <div className="notification-copy">
                      <span className="notification-audience">
                        {t("Por revisar")} · {applicationCount}
                      </span>
                      <h3>{t("Solicitudes de productores pendientes")}</h3>
                      <p className="notification-description">
                        {t("Revisa quién quiere vender en UZTA.")}
                      </p>
                      <span className="notification-link-label">
                        {t("Revisar solicitudes")}
                        <ChevronRight size={16} aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                </li>
              )}
              {own?.rows.map((n) => {
                const order = orders.get(n.order_id);
                const farm =
                  order && data.farms.find((farm) => farm.id === order.farmId);
                const date = new Date(n.created_at);
                const Icon =
                  n.kind === "cancelled"
                    ? XCircle
                    : n.kind === "completed" || n.kind === "confirmed"
                      ? CheckCircle2
                      : n.kind === "prepared"
                        ? PackageCheck
                        : ClipboardList;
                const eventExplanation = {
                  new_reservation: "Abre la reserva para preparar la recogida.",
                  registered:
                    "Los productos y la recogida están en tu reserva.",
                  confirmed: "Consulta los detalles de la recogida.",
                  prepared: "Consulta los detalles de la recogida.",
                  cancelled:
                    "Esta reserva se ha cancelado. Consulta el detalle.",
                  completed: "La recogida ha quedado registrada.",
                }[n.kind];
                const explanation =
                  order?.status === "Completado"
                    ? "La recogida ha quedado registrada."
                    : order?.status === "Cancelado"
                      ? "Esta reserva se ha cancelado. Consulta el detalle."
                      : eventExplanation;
                return (
                  <li
                    className={`notification-card notification-card--${n.kind}`}
                    key={n.id}
                  >
                    <Link
                      className="notification-open"
                      to="/pedidos"
                      search={{
                        pedido: n.order_id,
                        vista:
                          n.audience === "seller" ? "productor" : undefined,
                      }}
                      onClick={() => {
                        void read(n.id);
                        setOpen(false);
                      }}
                    >
                      <span className="notification-kind-icon">
                        <Icon size={21} aria-hidden="true" />
                      </span>
                      <div className="notification-copy">
                        <div className="notification-meta">
                          <span className="notification-audience">
                            {t(
                              n.audience === "seller"
                                ? "Tu tienda"
                                : "Tus compras",
                            )}
                          </span>
                          {Number.isFinite(date.getTime()) && (
                            <time dateTime={n.created_at}>
                              {dateFormat.format(date)}
                            </time>
                          )}
                        </div>
                        <h3>{notificationTitle(n.kind)}</h3>
                        {order && (
                          <div className="notification-order-context">
                            <strong>
                              <OriginalText
                                text={order.farmName}
                                language={farm?.nameLanguage}
                              />
                            </strong>
                            <p>
                              {order.lines.map((line, index) => (
                                <span key={line.productId}>
                                  {index > 0 && " · "}
                                  <OriginalText text={line.name} />
                                </span>
                              ))}
                            </p>
                            <span>
                              {pickupDate(order.pickup.date)} ·{" "}
                              {order.pickup.start}–{order.pickup.end}
                            </span>
                            <span className="notification-current-state">
                              {t("Estado actual")}: {t(order.status)}
                            </span>
                          </div>
                        )}
                        <p className="notification-description">
                          {t(explanation)}
                        </p>
                        <small className="notification-reference">
                          {t("Reserva")} #{n.order_id.slice(0, 8).toUpperCase()}
                        </small>
                        <span className="notification-link-label">
                          {t("Ver reserva")}
                          <ChevronRight size={16} aria-hidden="true" />
                        </span>
                      </div>
                    </Link>
                    <div className="notification-card-footer">
                      <button
                        type="button"
                        className="notification-read"
                        disabled={reading.includes(n.id)}
                        onClick={() => void read(n.id)}
                      >
                        <Check size={15} aria-hidden="true" />
                        {t("Marcar como leída")}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {!!own && own.count > own.rows.length && (
              <p className="notification-more">
                {t(
                  "Hay más avisos pendientes. Marca los anteriores y actualiza para verlos.",
                )}
              </p>
            )}
            {pendingCount > 0 && (
              <p className="notification-help">
                {t("Marcar como leído no cambia tu reserva.")}
              </p>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
