import {
  createContext,
  useContext,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { Bell, Heart, X } from "lucide-react";
import { AppContext } from "../app-context";
import { Link, useRouterState } from "@tanstack/react-router";
import { useNavigationOrigin } from "./navigation-origin";
import { LanguageSelector } from "./language-selector";
import { BackLink } from "./back-link";
import { NotificationBell } from "./notification-bell";
import { stripBasePath, useScopedPath } from "./demo-base-path";
import { t, useLanguage } from "../lib/language";
import "./app-header.css";

const Actions = createContext<{ target: HTMLDivElement | null } | null>(null);
export function HeaderActions({ children }: { children: ReactNode }) {
  const context = useContext(Actions);
  if (!context) return <>{children}</>;
  return context.target ? createPortal(children, context.target) : null;
}
export function HeaderFrame({
  home = false,
  left,
  right,
  actionsRef,
  commonActions = true,
  end,
  className = "",
  recovery = false,
}: {
  home?: boolean;
  left?: ReactNode;
  right?: ReactNode;
  actionsRef?: Ref<HTMLDivElement>;
  commonActions?: boolean;
  end?: ReactNode;
  className?: string;
  recovery?: boolean;
}) {
  useLanguage();
  const scoped = useScopedPath();
  return (
    <header
      className={`app-header${home ? " app-header--home" : " app-header--compact"} ${className}`}
      aria-label={t("Cabecera de UZTA")}
    >
      <div className="app-header-navigation">
        {recovery ? (
          <a href={scoped("/")} className="app-header-brand" aria-label={t("Inicio")}>
            <img
              src="/brand/logo-wordmark.png"
              width="100"
              height="32"
              alt="UZTA"
            />
          </a>
        ) : (
          <Link to={scoped("/") as "/"} className="app-header-brand" aria-label={t("Inicio")}>
            <img
              src="/brand/logo-wordmark.png"
              width="100"
              height="32"
              alt="UZTA"
            />
          </Link>
        )}
        <div className="app-header-right">
          {right}
          {commonActions &&
            (recovery ? (
              <>
                <a
                  href="/perfil?apartado=favoritos"
                  className="header-favorites"
                  aria-label={t("Mis favoritos")}
                >
                  <Heart size={18} aria-hidden="true" />
                </a>
                <a
                  href="/perfil"
                  className="header-notification-login"
                  aria-label={t("Notificaciones")}
                >
                  <Bell size={21} aria-hidden="true" />
                </a>
              </>
            ) : (
              <CommonHeaderActions home={home} />
            ))}
          <LanguageSelector />
          {end}
        </div>
      </div>
      {(left || right || actionsRef) && (
        <div className="app-header-secondary">
          {left && <div className="app-header-back">{left}</div>}
          <div ref={actionsRef} className="app-header-actions" />
        </div>
      )}
    </header>
  );
}
function CommonHeaderActions({ home }: { home: boolean }) {
  const context = useContext(AppContext);
  const scoped = useScopedPath();
  const userId = context?.userId;
  const mode = context?.mode;
  return (
    <>
      <Link
        to={scoped("/perfil") as "/perfil"}
        search={{ apartado: "favoritos" }}
        state={{ favoriteReturnTo: home ? "/" : undefined }}
        className="header-favorites"
        aria-label={t("Mis favoritos")}
        title={t("Mis favoritos")}
      >
        <Heart size={18} aria-hidden="true" />
      </Link>
      <div className="header-notifications">
        {mode === "cloud" && userId ? (
          <NotificationBell />
        ) : (
          <Link
            to={scoped("/perfil") as "/perfil"}
            className="header-notification-login"
            aria-label={t("Notificaciones")}
          >
            <Bell size={21} aria-hidden="true" />
          </Link>
        )}
      </div>
    </>
  );
}
export function HomeHeader({ location }: { location: ReactNode }) {
  useLanguage();
  return <HeaderFrame home commonActions left={location} />;
}
export function HeaderLayout({ children }: { children: ReactNode }) {
  useLanguage();
  const scoped = useScopedPath();
  const location = useRouterState({ select: (state) => state.location });
  const pathname = stripBasePath(location.pathname);
  const origin = useNavigationOrigin();
  const section = (location.search as { apartado?: string }).apartado;
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const personal = ["solicitudes", "favoritos", "comisiones"].includes(
    section ?? "",
  );
  const internalProfile =
    pathname === "/perfil" &&
    !!section &&
    !["panel", "cuenta"].includes(section);
  return (
    <Actions.Provider value={{ target }}>
      {pathname !== "/" && pathname !== "/explorar" && (
        <HeaderFrame
          commonActions
          actionsRef={setTarget}
          left={
            pathname === "/perfil" && !section ? (
              <Link
                className="header-close"
                to={scoped("/") as "/"}
                aria-label={t("Volver al inicio")}
              >
                <X size={23} aria-hidden="true" />
              </Link>
            ) : pathname === "/perfil" &&
              section === "favoritos" &&
              location.state.favoriteReturnTo === "/" ? (
              <BackLink compact />
            ) : pathname === "/vender" && location.state.sellReturnTo === "/" ? (
              <BackLink compact to="/" />
            ) : internalProfile ||
              pathname === "/privacidad" ||
              pathname === "/condiciones" ||
              pathname === "/vender" ? (
              <BackLink
                compact
                to="/perfil"
                section={
                  personal ||
                  pathname === "/privacidad" ||
                  pathname === "/condiciones" ||
                  pathname === "/vender"
                    ? "cuenta"
                    : "panel"
                }
                label={
                  personal ||
                  pathname === "/privacidad" ||
                  pathname === "/condiciones" ||
                  pathname === "/vender"
                    ? "Volver al perfil"
                    : "Volver al panel"
                }
              />
            ) : (
              <BackLink
                compact
                to={pathname === "/productor" && origin ? origin : "/"}
              />
            )
          }
        />
      )}
      {children}
    </Actions.Provider>
  );
}
