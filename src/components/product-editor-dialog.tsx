import { useEffect, useId, useRef, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { HeaderFrame } from "./app-header";
import { t, useLanguage } from "../lib/language";
import type { Farm } from "../lib/local-model";
import "./product-editor.css";

export function ProductEditorDialog({
  title,
  farm,
  close,
  children,
}: {
  title: string;
  farm: Farm;
  close: () => void;
  children: ReactNode;
}) {
  useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element?.showModal();
    heading.current?.focus();
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="product-editor-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <div className="product-editor-layout">
        <HeaderFrame
          className="product-editor-brand"
          commonActions
          end={
            <button
              className="product-editor-close"
              type="button"
              aria-label={t("Cerrar diálogo")}
              onClick={close}
            >
              <X size={20} />
            </button>
          }
        />
        <div className="product-editor-intro">
          <Link
            className="product-editor-back"
            to="/perfil"
            search={{ apartado: "productos" }}
            onClick={close}
          >
            <ArrowLeft size={16} />
            {t("Mis productos")}
          </Link>
          <p className="product-editor-eyebrow">
            {t("Tu tienda")} ·{" "}
            <span lang={farm.nameLanguage ?? ""} translate="no">
              {farm.name}
            </span>
          </p>
          <h2 id={titleId} tabIndex={-1} ref={heading}>
            {t(title)}
          </h2>
          <p className="product-editor-description">
            {t("De tu granja a su cesta. Enséñales lo que tienes.")}
          </p>
        </div>
        {children}
      </div>
    </dialog>
  );
}
