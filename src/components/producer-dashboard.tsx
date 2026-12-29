import { canManageProducer } from "../lib/producer-approval";
import { Link } from "@tanstack/react-router";
import {
  Home,
  Package,
  ShoppingCart,
  MessageCircle,
  CalendarDays,
  Store,
  ChartNoAxesColumn,
  Settings,
  Plus,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  Truck,
  UserRound,
  ShieldCheck,
} from "lucide-react";
import { useUzta } from "../app-context";
import { useScopedPath } from "./demo-base-path";
import { useVerifiedAdminAccess } from "../lib/use-admin-access";
import { useState } from "react";
import { producerActivity } from "../lib/producer-activity";
import { reservationCode } from "../lib/checkout-receipt";
import { pickupDate } from "../lib/pickup-date";
import type { Farm } from "../lib/local-model";
import { Photo } from "./presentation";
import { Gestion } from "../pages/gestion";
import { t, useLanguage } from "../lib/language";
import "./producer-dashboard.css";
const items = [
  ["Mi actividad", "panel", Home],
  ["Mis productos", "productos", Package],
  ["Reservas y entregas", "pedidos", ShoppingCart],
  ["Mensajes", "mensajes", MessageCircle],
  ["Calendario", "horarios", CalendarDays],
  ["Mi perfil de productor", "tienda", Store],
  ["Estadísticas", "estadisticas", ChartNoAxesColumn],
  ["Ajustes", "cuenta", Settings],
] as const;
export function ProducerDashboard({ section = "panel" }: { section?: string }) {
  useLanguage();
  const { data, managedFarmId, mode, userId } = useUzta();
  const scoped = useScopedPath();
  const isVerifiedAdmin = useVerifiedAdminAccess(
    mode,
    data.sessionActive,
    userId,
  );
  const farm = data.farms.find((f) => f.id === managedFarmId);
  if (
    !farm ||
    !data.sessionActive ||
    (mode !== "demo" && !canManageProducer(data, managedFarmId))
  )
    return null;
  const activity = producerActivity(data, farm.id);
  const pending = activity.pending.length;
  const add = (
    <Link
      className="primary dashboard-add"
      to={scoped("/perfil") as "/perfil"}
      search={{ apartado: "nuevo" }}
    >
      <Plus size={18} />
      {t("Añadir producto")}
    </Link>
  );
  function destination(label: string, key: string, Icon: typeof Home) {
    if (key === "mensajes")
      return (
        <span className="dashboard-unavailable" aria-disabled="true">
          <Icon size={20} />
          <span>
            {t(label)}
            <small>{t("No disponible todavía")}</small>
          </span>
        </span>
      );
    return (
      <Link
        to={
          scoped(key === "pedidos" ? "/pedidos" : "/perfil") as
            | "/pedidos"
            | "/perfil"
        }
        search={key === "pedidos" ? { vista: "productor" } : { apartado: key }}
        className={section === key ? "selected" : ""}
      >
        <Icon size={20} />
        <span>{t(label)}</span>
        {key === "pedidos" && pending > 0 ? (
          <b>{pending}</b>
        ) : (
          <ChevronRight size={16} />
        )}
      </Link>
    );
  }
  return (
    <div className="producer-dashboard">
      <aside className="dashboard-sidebar">
        {items.map(([label, key, Icon]) => (
          <div key={key}>{destination(label, key, Icon)}</div>
        ))}
        {isVerifiedAdmin && (
          <Link className="dashboard-public" to="/admin">
            <ShieldCheck size={16} aria-hidden="true" />
            {t("Administración")}
          </Link>
        )}
        <Link
          className="dashboard-public"
          to={scoped("/productor") as "/productor"}
          search={{ tienda: farm.id }}
        >
          <ExternalLink size={16} />
          {t("Ver mi perfil público")}
        </Link>
      </aside>
      <div className="dashboard-content">
        {section !== "panel" && (
          <header className="dashboard-header">
            <div>
              <h1>
                {t(
                  section === "nuevo"
                    ? "Añadir producto"
                    : (items.find((i) => i[1] === section)?.[0] ?? "Mi tienda"),
                )}
              </h1>
            </div>
            {section !== "nuevo" && add}
          </header>
        )}
        {section !== "panel" ? (
          <Gestion
            key={section}
            section={section === "nuevo" ? "productos" : section}
            create={section === "nuevo"}
          />
        ) : (
          <ProducerActivity farm={farm} activity={activity} />
        )}
      </div>
    </div>
  );
}

function ProducerActivity({
  farm,
  activity,
}: {
  farm: Farm;
  activity: ReturnType<typeof producerActivity>;
}) {
  const { data, mode } = useUzta();
  const scoped = useScopedPath();
  const [expanded, setExpanded] = useState(false);
  const tasks = [
    ...activity.pending
      .slice()
      .sort(
        (a, b) =>
          Number(activity.collectionDue.has(b.id)) -
            Number(activity.collectionDue.has(a.id)) ||
          a.createdAt.localeCompare(b.createdAt),
      )
      .map((order) => ({
        id: "order-" + order.id,
        label: activity.collectionDue.has(order.id)
          ? "Confirmar entrega"
          : "Gestionar reserva",
        title: order.lines
          .map((l) => `${l.quantity} ${t(l.unit)} ${l.name}`)
          .join(", "),
        detail: `#${reservationCode(order.id)} · ${pickupDate(order.pickup.date)} · ${order.pickup.start}–${order.pickup.end}`,
        photo: activity.products.find(
          (p) => p.id === order.lines[0]?.productId,
        ),
        Icon: activity.collectionDue.has(order.id) ? Truck : ShoppingCart,
        to: "/pedidos" as const,
        search: { vista: "productor", pedido: order.id },
      })),
    ...activity.depleted.map((p) => ({
      id: "stock-" + p.id,
      label: "Producto agotado",
      title: p.name,
      detail: t("Revisar existencias"),
      photo: p,
      Icon: RefreshCw,
      to: "/perfil" as const,
      search: { apartado: "productos" },
    })),
  ];
  const metrics = [
    {
      value: activity.active,
      label: "Productos activos",
      Icon: Package,
      color: "green",
      to: "/perfil",
      search: { apartado: "productos" },
    },
    {
      value: activity.pending.length,
      label: "Reservas pendientes",
      Icon: ShoppingCart,
      color: "orange",
      to: "/pedidos",
      search: { vista: "productor" },
    },
    {
      value: activity.completed,
      label: "Entregas realizadas",
      Icon: CheckCircle2,
      color: "purple",
      to: "/pedidos",
      search: { vista: "productor" },
    },
  ] as const;
  const upcomingPickupCount = activity.upcomingPickups.reduce(
    (sum, group) => sum + group.orders.length,
    0,
  );
  return (
    <section
      className="producer-activity"
      aria-labelledby="producer-activity-title"
    >
      <header className="activity-intro">
        <h1 id="producer-activity-title">{t("Mi perfil")}</h1>
        <h2>
          {t("Hola")},{" "}
          <span
            lang={data.profile.name.trim() ? "" : (farm.nameLanguage ?? "")}
            translate="no"
          >
            {data.profile.name.trim().split(/\s+/)[0] || farm.name}
          </span>
        </h2>
        <p>{t("Aquí tienes un resumen de tu actividad")}</p>
      </header>
      <div className="dashboard-metrics" aria-label={t("Resumen de actividad")}>
        {metrics.map(({ value, label, Icon, color, to, search }) => (
          <Link
            key={label}
            to={scoped(to) as "/perfil" | "/pedidos"}
            search={search}
            className={`metric ${color}`}
          >
            <span className="metric-icon">
              <Icon size={18} aria-hidden="true" />
            </span>
            <span className="metric-body">
              <strong>{value}</strong>
              <span className="metric-label">{t(label)}</span>
            </span>
          </Link>
        ))}
      </div>
      <div
        className="dashboard-status-strip"
        aria-label={t("Resumen de actividad")}
      >
        <Link
          to={scoped("/perfil") as "/perfil"}
          search={{ apartado: "productos" }}
        >
          <strong>{activity.available.length}</strong>
          <span>{t("Disponibles")}</span>
        </Link>
        <Link
          to={scoped("/perfil") as "/perfil"}
          search={{ apartado: "productos" }}
          className={activity.depleted.length > 0 ? "needs-attention" : undefined}
        >
          <strong>{activity.depleted.length}</strong>
          <span>{t("Agotados")}</span>
        </Link>
        <Link
          to={scoped("/pedidos") as "/pedidos"}
          search={{ vista: "productor" }}
          className={
            activity.collectionDue.size > 0 ? "needs-attention" : undefined
          }
        >
          <strong>{upcomingPickupCount}</strong>
          <span>{t("Próximas recogidas")}</span>
        </Link>
      </div>
      <div className="activity-quick" aria-label={t("Gestión rápida")}>
        <Link
          className="activity-add"
          to={scoped("/perfil") as "/perfil"}
          search={{ apartado: "nuevo" }}
        >
          <Plus size={25} aria-hidden="true" />
          <span>
            <strong>{t("Añadir producto")}</strong>
            <small>{t("Publica con el formulario habitual")}</small>
          </span>
          <ChevronRight size={19} aria-hidden="true" />
        </Link>
        <Link
          to={scoped("/perfil") as "/perfil"}
          search={{ apartado: "productos" }}
        >
          <RefreshCw size={22} aria-hidden="true" />
          {t("Reponer producto")}
        </Link>
      </div>
      {activity.upcomingPickups.length > 0 && (
        <section
          className="activity-pickups"
          aria-labelledby="activity-pickups-title"
        >
          <div className="dashboard-section-title">
            <h2 id="activity-pickups-title">{t("Preparación de recogidas")}</h2>
            <Link
              className="text-button"
              to={scoped("/pedidos") as "/pedidos"}
              search={{ vista: "productor" }}
            >
              {t("Ver todas")}
            </Link>
          </div>
          {activity.upcomingPickups.slice(0, 3).map((group) => (
            <div
              key={group.key}
              className={`pickup-group-card${group.isDue ? " is-due" : ""}`}
            >
              <div className="pickup-group-header">
                <strong>
                  {pickupDate(group.date)} · {group.start}–{group.end}
                </strong>
                <span className="pickup-group-badge">
                  {group.isDue
                    ? t("Recogida en curso")
                    : t(
                        group.orders.length === 1
                          ? "{count} reserva"
                          : "{count} reservas",
                        { count: group.orders.length },
                      )}
                </span>
              </div>
              <ul className="pickup-group-orders">
                {group.orders.map((order) => (
                  <li key={order.id}>
                    <Link
                      to={scoped("/pedidos") as "/pedidos"}
                      search={{ vista: "productor", pedido: order.id }}
                    >
                      <span>
                        <strong>#{reservationCode(order.id)}</strong>
                        <span>
                          {order.lines
                            .map((l) => `${l.quantity} ${t(l.unit)} ${l.name}`)
                            .join(", ")}
                        </span>
                        {order.message.trim() && (
                          <small lang="" translate="no">
                            {order.message.trim()}
                          </small>
                        )}
                      </span>
                      <ChevronRight size={17} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      <section
        className="activity-tasks"
        aria-labelledby="activity-tasks-title"
      >
        <div className="dashboard-section-title">
          <h2 id="activity-tasks-title">{t("Tareas pendientes")}</h2>
          {tasks.length > 5 && (
            <button
              type="button"
              className="text-button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {t(expanded ? "Ver menos" : "Ver todas")}
            </button>
          )}
        </div>
        {!tasks.length && (
          <p className="activity-empty">
            <CheckCircle2 size={21} aria-hidden="true" />
            {t("Todo al día. No tienes tareas pendientes.")}
          </p>
        )}
        {(expanded ? tasks : tasks.slice(0, 5)).map(
          ({ id, label, title, detail, photo, Icon, to, search }) => (
            <Link
              className="activity-task"
              key={id}
              to={scoped(to) as "/pedidos" | "/perfil"}
              search={search}
              aria-label={`${t(label)} · ${title}`}
            >
              {photo ? (
                <Photo
                  src={
                    photo.photo === null
                      ? undefined
                      : (photo.photo ?? photo.photoUrl)
                  }
                  crop={photo.crop}
                  label={photo.name}
                />
              ) : (
                <span className="activity-task-icon">
                  <Icon size={23} aria-hidden="true" />
                </span>
              )}
              <span>
                <strong>{t(label)}</strong>
                <span>{title}</span>
                <small>{detail}</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ),
        )}
      </section>
      <nav
        className="activity-sections"
        aria-label={t("Herramientas del productor")}
      >
        {[
          {
            label: "Mis productos",
            Icon: Package,
            to: "/perfil",
            search: { apartado: "productos" },
          },
          {
            label: "Reservas y entregas",
            Icon: ShoppingCart,
            to: "/pedidos",
            search: { vista: "productor" },
          },
          {
            label: "Mi perfil de productor",
            Icon: UserRound,
            to: "/perfil",
            search: { apartado: "tienda" },
          },
          {
            label: "Horarios y entregas",
            Icon: CalendarDays,
            to: "/perfil",
            search: { apartado: "horarios" },
          },
          {
            label: "Estadísticas",
            Icon: ChartNoAxesColumn,
            to: "/perfil",
            search: { apartado: "estadisticas" },
          },
          {
            label: "Mis ventas",
            Icon: Store,
            to: "/perfil",
            search: { apartado: "ventas" },
          },
          {
            label: "Ajustes",
            Icon: Settings,
            to: "/perfil",
            search: { apartado: "cuenta" },
          },
        ].filter((entry) => mode !== "demo" || entry.label !== "Mis ventas").map(({ label, Icon, to, search }) => (
          <Link
            key={label}
            to={scoped(to) as "/perfil" | "/pedidos"}
            search={search}
          >
            <Icon size={21} aria-hidden="true" />
            <span>{t(label)}</span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        ))}
        <Link
          to={scoped("/productor") as "/productor"}
          search={{ tienda: farm.id }}
        >
          <ExternalLink size={21} aria-hidden="true" />
          <span>{t("Ver mi perfil público")}</span>
          <ChevronRight size={17} aria-hidden="true" />
        </Link>
        <span className="dashboard-unavailable" aria-disabled="true">
          <MessageCircle size={20} />
          <span>
            {t("Mensajes")}
            <small>{t("No disponible todavía")}</small>
          </span>
        </span>
      </nav>
    </section>
  );
}
