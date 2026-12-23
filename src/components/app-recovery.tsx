import { Component, type ReactNode } from "react";
import { HeaderFrame } from "./app-header";
import { usePageMeta } from "../lib/page-meta";
import { t, useLanguage } from "../lib/language";

export function RootRecovery() {
  useLanguage();
  const title = t("No se pudo abrir UZTA");
  usePageMeta({ title });
  return (
    <div className="app">
      <HeaderFrame recovery />
      <main>
        <section className="empty" role="alert">
          <h1>{title}</h1>
          <p>
            {t(
              "Comprueba tu conexión y recarga la aplicación. Tus datos guardados no se borran al recargar.",
            )}
          </p>
          <button className="primary" onClick={() => window.location.reload()}>
            {t("Recargar aplicación")}
          </button>
          <a className="text-button" href="/">
            {t("Volver al inicio")}
          </a>
        </section>
      </main>
    </div>
  );
}

function ScreenRecovery({ retry }: { retry: () => void }) {
  useLanguage();
  const title = t("No se pudo mostrar esta pantalla");
  usePageMeta({ title });
  return (
    <section className="empty" role="alert">
      <h1>{title}</h1>
      <p>
        {t(
          "Puedes reintentar o usar la navegación inferior. Tus datos guardados no se han borrado.",
        )}
      </p>
      <button className="primary" onClick={retry}>
        {t("Reintentar pantalla")}
      </button>
    </section>
  );
}

export class AppRecovery extends Component<
  { children: ReactNode; header?: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        {this.props.header}
        <ScreenRecovery retry={() => this.setState({ failed: false })} />
      </>
    );
  }
}
