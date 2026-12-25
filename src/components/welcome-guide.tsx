import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { WelcomeDemo } from "./welcome-demo";
import { LanguageSelector } from "./language-selector";
import { t, useLanguage } from "../lib/language";
import { hasSeenWelcome, rememberWelcome, WELCOME_EVENT } from "../lib/welcome";
import "./welcome-guide.css";

const steps = [
  [
    "Lo local sabe mejor.",
    "Bienvenido a UZTA. Una forma de comprar más cerca de quienes producen.",
  ],
  [
    "Ponle cara a tu compra.",
    "Descubre una granja, sus productos y su forma de trabajar. Aquí eliges a quién compras.",
  ],
  [
    "Tu cesta, a tu manera.",
    "Elige lo que necesitas, ajusta la cantidad y conoce el total antes de reservar.",
  ],
  [
    "Recoge cuando te venga bien.",
    "Elige una franja con el productor y pasa a recoger tu compra. Así de cercano.",
  ],
] as const;

export function WelcomeGuide() {
  useLanguage();
  const [open, setOpen] = useState(() => !hasSeenWelcome());
  const [step, setStep] = useState(0);
  const [visit, setVisit] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const launcher = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const reopen = () => {
      launcher.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setStep(0);
      setVisit((value) => value + 1);
      setOpen(true);
    };
    window.addEventListener(WELCOME_EVENT, reopen);
    return () => window.removeEventListener(WELCOME_EVENT, reopen);
  }, []);
  useEffect(() => {
    if (!open) return;
    const element = dialog.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (element && !element.open) element.showModal();
    heading.current?.focus();
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
    };
  }, [open]);
  useEffect(() => {
    if (open) {
      heading.current?.focus();
      dialog.current?.querySelector(".welcome-content")?.scrollTo?.(0, 0);
    }
  }, [step, open]);
  const finish = () => {
    rememberWelcome();
    setOpen(false);
    // Wait for the modal to leave before restoring keyboard focus.
    requestAnimationFrame(() => {
      const target = launcher.current?.isConnected
        ? launcher.current
        : document.querySelector<HTMLElement>("main h1");
      if (target) {
        if (!target.hasAttribute("tabindex"))
          target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      }
    });
  };
  if (!open) return null;
  return (
    <dialog
      ref={dialog}
      className="welcome-guide"
      aria-labelledby="welcome-title"
      aria-describedby="welcome-description"
      onCancel={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      <div className="welcome-layout">
        <header className="welcome-header">
          <img
            className="welcome-wordmark"
            src="/brand/logo-wordmark.png"
            alt="UZTA"
            width="100"
            height="32"
          />
          <LanguageSelector />
        </header>
        <div className="welcome-content">
          <div className="welcome-copy">
            <p className="welcome-step" aria-live="polite">
              {t("Paso {n} de {total}")
                .replace("{n}", String(step + 1))
                .replace("{total}", String(steps.length))}
            </p>
            <h2 id="welcome-title" tabIndex={-1} ref={heading}>
              {t(steps[step][0])}
            </h2>
            <p id="welcome-description">{t(steps[step][1])}</p>
          </div>
          <WelcomeDemo key={visit} step={step} />
        </div>
        <footer className="welcome-footer">
          <div className="welcome-progress" aria-hidden="true">
            {steps.map((_, index) => (
              <span key={index} className={index === step ? "active" : ""} />
            ))}
          </div>
          <div className="welcome-buttons">
            {step > 0 && (
              <button
                type="button"
                className="welcome-back"
                onClick={() => setStep(step - 1)}
                aria-label={t("Anterior")}
              >
                <ArrowLeft size={20} />
              </button>
            )}
            <button
              type="button"
              className="welcome-next"
              onClick={() =>
                step === steps.length - 1 ? finish() : setStep(step + 1)
              }
            >
              {t(
                step === 0
                  ? "Vamos a probar"
                  : step === steps.length - 1
                    ? "Empezar a explorar"
                    : "Siguiente",
              )}
              <ArrowRight size={19} />
            </button>
          </div>
          <button type="button" className="welcome-skip" onClick={finish}>
            {t("Saltar la guía")}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
