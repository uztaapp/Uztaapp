import { Link, Outlet, useLinkProps } from "@tanstack/react-router";
import {
  ArrowLeft,
  House,
  Lock,
  RotateCcw,
  Search,
  ShieldAlert,
  ShoppingBag,
  UserRound,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AppRecovery } from "../components/app-recovery";
import { HeaderLayout } from "../components/app-header";
import { BasePathContext } from "../components/demo-base-path";
import {
  NavigationOrigin,
  useNavigationOrigin,
  type NavigationSection,
} from "../components/navigation-origin";
import { SkeletonLines } from "../components/route-loading";
import { useDemo } from "../design";
import { verifyAdminAccess } from "../lib/admin";
import { t, useLanguage } from "../lib/language";
import { usePageMeta } from "../lib/page-meta";
import { useDemoEnabled } from "./demo-access";
import { SandboxDemoProvider, useDemoControls } from "./demo-provider";
import "./demo-shell.css";

const demoDestinations = [
  ["/", "/demo", "Inicio", House],
  ["/explorar", "/demo/explorar", "Productores", Search],
  ["/cesta", "/demo/cesta", "Cesta", ShoppingBag],
  ["/perfil", "/demo/perfil", "Perfil", UserRound],
] as const;

function DemoBanner() {
  useLanguage();
  const controls = useDemoControls();
  return (
    <div className="demo-sandbox-bar" role="region" aria-label={t("DEMO · DATOS FICTICIOS")}>
      <div className="demo-sandbox-bar-badge">
        <span className="demo-sandbox-dot" aria-hidden="true" />
        <strong>{t("DEMO · DATOS FICTICIOS")}</strong>
      </div>
      <div className="demo-sandbox-bar-actions">
        <button
          type="button"
          className="demo-sandbox-btn"
          onClick={() => controls?.resetDemo()}
        >
          <RotateCcw size={14} aria-hidden="true" />
          <span>{t("Reiniciar demo")}</span>
        </button>
        <Link
          to="/admin"
          search={{ seccion: "inicio" }}
          className="demo-sandbox-btn demo-sandbox-btn-primary"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>{t("Volver a administración")}</span>
        </Link>
      </div>
    </div>
  );
}

function DemoNavItem({
  canonical,
  to,
  label,
  children,
}: {
  canonical: NavigationSection;
  to: string;
  label: string;
  children: React.ReactNode;
}) {
  const section = useNavigationOrigin();
  const props = useLinkProps({ to: to as "/" });
  const active = section === canonical;
  return (
    <a
      {...props}
      aria-label={t(label)}
      className={active ? "active" : undefined}
      aria-current={active ? "page" : undefined}
      data-status={active ? "active" : undefined}
    >
      {children}
    </a>
  );
}

function DemoBottomNavigation() {
  useLanguage();
  const { data } = useDemo();
  const count = Object.values(data.quantities).filter((q) => q > 0).length;
  return (
    <nav className="bottom-navigation" aria-label={t("Navegación principal")}>
      {demoDestinations.map(([canonical, to, name, Icon]) => (
        <DemoNavItem key={to} canonical={canonical} to={to} label={name}>
          <span className="nav-icon">
            <Icon size={22} aria-hidden="true" />
            {canonical === "/cesta" && count > 0 ? (
              <span className="nav-count">{count}</span>
            ) : null}
          </span>
          <span>{t(name)}</span>
        </DemoNavItem>
      ))}
    </nav>
  );
}

type AccessStatus = "checking" | "allowed" | "denied";

export function DemoShell() {
  useLanguage();
  usePageMeta({ title: t("DEMO · DATOS FICTICIOS"), noindex: true });
  const demoEnabled = useDemoEnabled();
  const [access, setAccess] = useState<AccessStatus>("checking");

  useEffect(() => {
    if (!demoEnabled) {
      setAccess("denied");
      return;
    }
    let active = true;
    setAccess("checking");
    // One-time admin verification using existing PostgreSQL RPC; never mounts CloudProvider.
    void verifyAdminAccess()
      .then((allowed) => {
        if (active) setAccess(allowed ? "allowed" : "denied");
      })
      .catch(() => {
        if (active) setAccess("denied");
      });
    return () => {
      active = false;
    };
  }, [demoEnabled]);

  if (!demoEnabled) {
    return (
      <div className="admin-workspace admin-guard-screen">
        <section className="admin-guard-panel" role="alert">
          <div className="adm-guard-brand">
            <img
              src="/brand/logo-wordmark.png"
              alt="UZTA"
              width={88}
              height={28}
              className="adm-brand-logo"
            />
            <span className="adm-private-badge">
              <Lock size={11} aria-hidden="true" />
              <span>{t("Entorno de demostración")}</span>
            </span>
          </div>
          <div className="admin-guard-title">
            <ShieldAlert size={22} aria-hidden="true" />
            <h1>{t("Demostración desactivada")}</h1>
          </div>
          <p>
            {t(
              "El acceso al entorno de demostración está desactivado en este navegador. Actívalo desde Configuración en el panel de administración.",
            )}
          </p>
          <div className="admin-filter-actions">
            <Link
              className="primary"
              to="/admin"
              search={{ seccion: "configuracion" }}
            >
              {t("Ir a Configuración")}
            </Link>
            <Link className="admin-page-btn" to="/">
              {t("Volver al inicio")}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (access === "checking") {
    return (
      <div className="admin-workspace admin-guard-screen">
        <div className="admin-guard-panel" role="status">
          <div className="adm-guard-brand">
            <img
              src="/brand/logo-wordmark.png"
              alt="UZTA"
              width={88}
              height={28}
              className="adm-brand-logo"
            />
            <span className="adm-private-badge">
              <Lock size={11} aria-hidden="true" />
              <span>{t("Entorno de demostración")}</span>
            </span>
          </div>
          <h1>{t("Comprobando acceso al entorno de demostración…")}</h1>
          <SkeletonLines />
        </div>
      </div>
    );
  }

  if (access !== "allowed") {
    return (
      <div className="admin-workspace admin-guard-screen">
        <section className="admin-guard-panel" role="alert">
          <div className="adm-guard-brand">
            <img
              src="/brand/logo-wordmark.png"
              alt="UZTA"
              width={88}
              height={28}
              className="adm-brand-logo"
            />
            <span className="adm-private-badge">
              <Lock size={11} aria-hidden="true" />
              <span>{t("Entorno privado")}</span>
            </span>
          </div>
          <div className="admin-guard-title">
            <ShieldAlert size={22} aria-hidden="true" />
            <h1>{t("Acceso restringido")}</h1>
          </div>
          <p>
            {t(
              "La vista de demostración requiere una sesión de administrador verificada.",
            )}
          </p>
          <div className="admin-filter-actions">
            <Link className="primary" to="/admin">
              {t("Volver a administración")}
            </Link>
            <Link className="admin-page-btn" to="/">
              {t("Volver al inicio")}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <BasePathContext.Provider value="/demo">
      <SandboxDemoProvider>
        <div className="demo-sandbox-root">
          <DemoBanner />
          <div className="app">
            <a className="skip" href="#contenido-demo">
              {t("Saltar al contenido")}
            </a>
            <NavigationOrigin>
              <HeaderLayout>
                <main id="contenido-demo">
                  <AppRecovery>
                    <Outlet />
                  </AppRecovery>
                </main>
                <DemoBottomNavigation />
              </HeaderLayout>
            </NavigationOrigin>
          </div>
        </div>
      </SandboxDemoProvider>
    </BasePathContext.Provider>
  );
}
