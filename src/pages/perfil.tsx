import { SkeletonLines } from "../components/route-loading";
import { usePageMeta } from "../lib/page-meta";
import { useOffline } from "../lib/connection";
import { HeaderActions } from "../components/app-header";
import { NotificationBell } from "../components/notification-bell";
import {
  ProducerApplication,
  ProducerRequestsAdmin,
} from "../components/producer-application";
import { CreateStore } from "../components/create-store";
import { canManageProducer } from "../lib/producer-approval";
import { ProducerDashboard } from "../components/producer-dashboard";
import { privacyCopy } from "../lib/privacy-copy";
import { sellCopy } from "../lib/sell-copy";
import {
  useBuyerLocation,
  locateBuyer,
  selectBuyerLocality,
  nearbyLocality,
  localityMatches,
} from "../lib/buyer-location";
import { SalesLinks, SalesPanel } from "../components/sales-panel";
import { MyFavorites } from "../components/favorites";
import "./perfil.css";
import { t, useLanguage } from "../lib/language";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { verifyAdminAccess } from "../lib/admin";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ShieldCheck,
  Settings,
  Languages,
  Type,
  Heart,
  Package,
  CalendarDays,
  Store,
  FileText,
  ClipboardList,
  ChartNoAxesColumn,
  HelpCircle,
  LogOut,
  ChevronRight,
} from "lucide-react";
import { setTextSize, textSizes, useTextSize } from "../lib/text-size";
import { Modal, useDemo } from "../design";
import { euro, futureSlot, lineTotal, profileSchema } from "../lib/local-model";
import { pickupDate } from "../lib/pickup-date";
import { Gestion } from "./gestion";
import { Access } from "../components/access";
import { UsageGuide } from "../components/usage-guide";
import { currentLanguage } from "../lib/language";
export function Perfil() {
  useLanguage();
  const textSize = useTextSize();
  const {
    data,
    run,
    mode,
    busy,
    signOut,
    managedFarmId,
    storageError,
    userId,
  } = useDemo();
  const offline = useOffline();
  const title = t(
    mode === "cloud" && !data.sessionActive ? "Entrar" : "Mi perfil",
  );
  usePageMeta({ title });
  const buyerLocation = useBuyerLocation(
    data.sessionActive && !busy && !data.profile.location,
  );
  const detectedTown = nearbyLocality(buyerLocation.point, data.farms);
  const profileLocationInput = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { apartado?: string };
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [verifiedAdminFor, setVerifiedAdminFor] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    if (mode !== "cloud" || !data.sessionActive || !userId) {
      setVerifiedAdminFor(null);
      return;
    }
    void verifyAdminAccess()
      .then((allowed) => {
        if (active) setVerifiedAdminFor(allowed ? userId : null);
      })
      .catch(() => {
        if (active) setVerifiedAdminFor(null);
      });
    return () => {
      active = false;
    };
  }, [mode, data.sessionActive, userId]);
  const labels: Record<string, string> = {
    tienda: "Mi tienda",
    productos: "Productos",
    horarios: "Horarios y entregas",
    estadisticas: "Estadísticas",
  };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const result = profileSchema.safeParse({
      ...data.profile,
      name: form.get("name"),
      email: form.get("email"),
      location: form.get("location"),
    });
    if (!result.success) {
      setError("Revisa los datos del perfil.");
      return;
    }
    if (await run({ type: "profile", value: result.data })) {
      const place = data.farms.find(
        (f) =>
          f.catalogVisible !== false &&
          localityMatches(f.location, result.data.location) &&
          localityMatches(result.data.location, f.location),
      );
      selectBuyerLocality(result.data.location, place?.position);
      setEditing(false);
      setError("");
    }
  }
  if (
    search.apartado === "favoritos" &&
    (data.sessionActive || (mode === "cloud" && (offline || storageError)))
  )
    return (
      <div className="uzta-profile">
        <div className="page-title">
          <h1>{t("Mis favoritos")}</h1>
        </div>
        <MyFavorites />
      </div>
    );
  if (mode === "cloud" && !data.sessionActive)
    return busy ? (
      <div className="uzta-profile">
        <div className="page-title">
          <h1>{title}</h1>
        </div>
        <div className="info-panel">
          <SkeletonLines />
        </div>
      </div>
    ) : (
      <Access page />
    );
  if (!data.sessionActive)
    return (
      <div className="info-panel">
        <h1>{title}</h1>
        <p>
          {t(
            "El perfil local está cerrado. Los datos siguen guardados en este navegador.",
          )}
        </p>
        <p>
          {t(
            "No hay autenticación ni cuentas compartidas con otros servicios.",
          )}
        </p>
        <button
          className="primary"
          onClick={() => run({ type: "session", active: true })}
        >
          {t("Abrir perfil local")}
        </button>
      </div>
    );
  const producerAllowed =
    mode === "demo" ? !!managedFarmId : canManageProducer(data, managedFarmId);
  if (search.apartado === "solicitudes") return <ProducerRequestsAdmin />;
  if (
    [
      "panel",
      "nuevo",
      "productos",
      "tienda",
      "horarios",
      "estadisticas",
      "ventas",
    ].includes(search.apartado ?? "") &&
    !producerAllowed
  )
    return (
      <>
        <h1 className="sr-only">{title}</h1>
        <ProducerApplication />
      </>
    );
  if (producerAllowed && !managedFarmId && search.apartado !== "cuenta")
    return (
      <>
        <h1 className="sr-only">{title}</h1>
        <CreateStore />
      </>
    );
  if (
    producerAllowed &&
    managedFarmId &&
    (!search.apartado ||
      [
        "panel",
        "nuevo",
        "productos",
        "tienda",
        "horarios",
        "estadisticas",
      ].includes(search.apartado))
  )
    return <ProducerDashboard section={search.apartado ?? "panel"} />;
  if (search.apartado === "ventas" || search.apartado === "comisiones")
    return (
      <div className="uzta-profile">
        <div className="page-title">
          <h1>
            {t(search.apartado === "ventas" ? "Mis ventas" : "Comisiones")}
          </h1>
        </div>
        <SalesPanel adminMode={search.apartado === "comisiones"} />
      </div>
    );
  if (search.apartado && labels[search.apartado])
    return (
      <>
        <div className="page-title">
          <h1>{t(labels[search.apartado])}</h1>
        </div>
        <Gestion key={search.apartado} section={search.apartado} />
      </>
    );
  const ownOrders = data.orders.filter(
    (order) => mode === "demo" || (!!userId && order.customerId === userId),
  );
  const nextOrder = ownOrders
    .filter(
      (order) =>
        order.status === "Pendiente" &&
        (order.pickup.startsAt
          ? Date.parse(order.pickup.startsAt) > Date.now()
          : futureSlot(order.pickup)),
    )
    .sort((a, b) =>
      (a.pickup.date + a.pickup.start).localeCompare(
        b.pickup.date + b.pickup.start,
      ),
    )[0];
  const initials = data.profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
  const locality =
    buyerLocation.locality || data.profile.location || detectedTown;
  const favoritesCount =
    new Set(data.favorites).size + new Set(data.sellerFavorites ?? []).size;
  return (
    <div className="uzta-profile profile-account">
      <div className="page-title">
        <h1>{title}</h1>
        <HeaderActions>
          <button
            className="profile-settings"
            aria-label={t("Editar perfil")}
            onClick={() => setEditing(true)}
          >
            <Settings />
          </button>
        </HeaderActions>
      </div>
      <div className="profile-person">
        <span className="profile-initials" aria-hidden="true">
          {initials}
        </span>
        <div>
          <h2 lang="" translate="no">
            {data.profile.name}
          </h2>
          {locality && (
            <p lang="" translate="no">
              {locality}
            </p>
          )}
        </div>
      </div>
      {nextOrder && (
        <section
          className="profile-next-order"
          aria-labelledby="profile-next-order-title"
        >
          <div className="profile-next-order-header">
            <h2 id="profile-next-order-title">{t("Próxima reserva")}</h2>
            <span className="profile-next-order-status">
              {t(nextOrder.status)}
            </span>
          </div>
          <p className="profile-next-order-date">
            {pickupDate(nextOrder.pickup.date)} · {nextOrder.pickup.start}–
            {nextOrder.pickup.end}
            {nextOrder.pickup.marketPickup && (
              <>
                {" "}
                ·{" "}
                <span lang="" translate="no">
                  {nextOrder.pickup.marketPickup.name}
                </span>
              </>
            )}
          </p>
          <p className="profile-next-order-meta">
            <span lang="" translate="no">
              {nextOrder.farmName}
            </span>{" "}
            · {euro(lineTotal(nextOrder.lines))}
          </p>
          <Link
            className="profile-next-order-link"
            to="/pedidos"
            search={{ pedido: nextOrder.id }}
          >
            {t("Ver mi reserva")}
          </Link>
        </section>
      )}
      <div className="profile-shortcuts">
        <Link className="profile-row" to="/pedidos">
          <CalendarDays aria-hidden="true" />
          <span>{t("Mis pedidos")}</span>
          {ownOrders.length > 0 && (
            <span className="profile-count">{ownOrders.length}</span>
          )}
          <ChevronRight aria-hidden="true" />
        </Link>
        <Link
          className="profile-row"
          to="/perfil"
          search={{ apartado: "favoritos" }}
        >
          <Heart aria-hidden="true" />
          <span>{t("Mis favoritos")}</span>
          {favoritesCount > 0 && (
            <span className="profile-count">{favoritesCount}</span>
          )}
          <ChevronRight aria-hidden="true" />
        </Link>
        <div className="profile-row">
          <Languages aria-hidden="true" />
          <span>{t("Idioma")}</span>
          <span className="profile-count">
            {currentLanguage().toUpperCase()}
          </span>
        </div>
        <NotificationBell row />
      </div>
      <section
        className="profile-text-size"
        aria-labelledby="profile-text-size-title"
      >
        <div className="profile-text-size-header">
          <Type aria-hidden="true" />
          <h2 id="profile-text-size-title">{t("Tamaño del texto")}</h2>
          <span className="profile-count">
            {textSizes.find((option) => option.code === textSize)?.percent ??
              100}{" "}
            %
          </span>
        </div>
        <div
          className="profile-text-size-options"
          role="group"
          aria-label={t("Tamaño del texto")}
        >
          {textSizes.map((option) => {
            const selected = textSize === option.code;
            return (
              <button
                key={option.code}
                type="button"
                aria-pressed={selected}
                aria-label={t("Tamaño de texto {size} ({percent} %)", {
                  size: option.label,
                  percent: option.percent,
                })}
                onClick={() => setTextSize(option.code)}
              >
                <strong>{option.label}</strong>
                <span>{option.percent} %</span>
              </button>
            );
          })}
        </div>
      </section>
      {mode === "cloud" && userId && verifiedAdminFor === userId && (
        <Link className="profile-row" to="/admin">
          <ShieldCheck aria-hidden="true" />
          <span>{t("Administración")}</span>
          <ChevronRight aria-hidden="true" />
        </Link>
      )}
      <SalesLinks />
      <Link
        className="profile-row"
        to="/vender"
        state={{ sellReturnTo: "/perfil" }}
      >
        <Store aria-hidden="true" />
        <span>{sellCopy[currentLanguage()].navLabel}</span>
        <ChevronRight aria-hidden="true" />
      </Link>
      {!producerAllowed && <ProducerApplication />}
      {data.producerAccess?.admin && (
        <Link
          className="profile-row"
          to="/perfil"
          search={{ apartado: "solicitudes" }}
        >
          <ClipboardList aria-hidden="true" />
          <span>{t("Solicitudes de productores")}</span>
          <ChevronRight aria-hidden="true" />
        </Link>
      )}
      <div className="profile-bottom">
        <Link className="profile-row" to="/privacidad">
          <ShieldCheck aria-hidden="true" />
          <span>{privacyCopy[currentLanguage()].title}</span>
          <ChevronRight aria-hidden="true" />
        </Link>
        <button className="profile-row" onClick={() => setGuideOpen(true)}>
          <HelpCircle />
          <span>{t("Ayuda y soporte")}</span>
          <ChevronRight />
        </button>
        <Link className="profile-row" to="/condiciones">
          <FileText aria-hidden="true" />
          <span>{t("Condiciones de uso")}</span>
          <ChevronRight aria-hidden="true" />
        </Link>
      </div>
      <button
        type="button"
        className="text-button profile-logout"
        onClick={() => void signOut()}
      >
        <LogOut size={16} aria-hidden="true" />
        {mode === "cloud" ? t("Cerrar sesión") : t("Cerrar sesión local")}
      </button>
      {guideOpen ? (
        <Modal title={t("Cómo usar UZTA")} close={() => setGuideOpen(false)}>
          <UsageGuide
            demo={mode === "demo"}
            close={() => setGuideOpen(false)}
          />
        </Modal>
      ) : null}
      {editing ? (
        <Modal
          title={
            mode === "cloud" ? t("Editar perfil") : t("Editar perfil local")
          }
          close={() => setEditing(false)}
        >
          <form className="uzta-form" onSubmit={save}>
            <fieldset disabled={busy}>
              <label>
                {t("Nombre")}
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={data.profile.name}
                />
              </label>
              <label>
                {t("Correo electrónico")}
                <input
                  readOnly={mode === "cloud"}
                  type="email"
                  name="email"
                  required
                  maxLength={200}
                  defaultValue={data.profile.email}
                />
              </label>
              <label>
                {t("Ubicación")}
                <input
                  name="location"
                  ref={profileLocationInput}
                  required
                  maxLength={200}
                  defaultValue={buyerLocation.locality || data.profile.location}
                />
              </label>
              <button
                type="button"
                className="text-button"
                disabled={buyerLocation.status === "pending"}
                onClick={() => void locateBuyer()}
              >
                {t("Usar mi ubicación")}
              </button>
              {detectedTown && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    if (profileLocationInput.current)
                      profileLocationInput.current.value = detectedTown;
                  }}
                >
                  {t("Usar localidad detectada")}: {detectedTown}
                </button>
              )}
              <p className="subtle">
                {t(
                  "La localidad del comprador no modifica la ubicación pública de tu tienda.",
                )}
              </p>
              <p className="subtle">
                {mode === "cloud"
                  ? t(
                      "Tu nombre y ubicación se guardan en tu cuenta de UZTA. El correo se gestiona desde el acceso a tu cuenta.",
                    )
                  : t("Se guarda solo en este navegador. Usa datos de prueba.")}
              </p>
              {error ? <p role="alert">{t(error)}</p> : null}
              <button className="primary">{t("Guardar perfil")}</button>
            </fieldset>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
