import { PasswordReset } from "./password-recovery";
import { PrivacyLink } from "../pages/privacidad";
import { GoogleAccess } from "./google-access";
import { messageText, t, useLanguage } from "../lib/language";
import { useState, type FormEvent } from "react";
import { useUzta } from "../app-context";
import { Eye, EyeOff } from "lucide-react";
import { Link } from "@tanstack/react-router";
import "./access.css";
import { openWelcomeGuide } from "../lib/welcome";
export function Access({
  page = false,
  checkout = false,
}: {
  page?: boolean;
  checkout?: boolean;
}) {
  useLanguage();
  const { signIn, signUp, busy, requestPasswordReset } = useUzta();
  const [reset, setReset] = useState(false);
  const [register, setRegister] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setPending(true);
    setError("");
    setMessage("");
    try {
      if (register)
        setMessage(await signUp(String(form.get("name")), email, password));
      else await signIn(email, password);
      formElement.querySelector<HTMLInputElement>(
        'input[name="password"]',
      )!.value = "";
      setShowPassword(false);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo acceder a tu cuenta.",
      );
    } finally {
      setPending(false);
    }
  }
  if (reset)
    return (
      <div className={page ? "access-page" : undefined}>
        {page && <h1 className="sr-only">{t("Entrar")}</h1>}
        <PasswordReset close={() => setReset(false)} />
      </div>
    );
  return (
    <section
      className={`access-panel${page ? " access-page" : checkout ? " access-checkout" : ""}`}
    >
      {page ? (
        <h1>{t("Entrar")}</h1>
      ) : (
        <h2>
          {t(
            register
              ? "Crear cuenta en UZTA"
              : checkout
                ? "Entra para confirmar"
                : "Entrar en UZTA",
          )}
        </h2>
      )}
      <p>
        {t(
          checkout
            ? "Entra para gestionar tu reserva. Pagarás al recoger."
            : "Accede a tu perfil, guarda tus reservas y gestiona tu tienda.",
        )}
      </p>
      <div className={page || checkout ? "access-google" : undefined}>
        <GoogleAccess disabled={busy || pending} />
      </div>
      {(page || checkout) && (
        <p className="access-divider">{t("o con tu correo")}</p>
      )}
      <form className="uzta-form" onSubmit={submit}>
        {register ? (
          <label>
            {t("Nombre")}
            <input
              name="name"
              autoComplete="name"
              required
              minLength={1}
              maxLength={100}
            />
          </label>
        ) : null}
        <label>
          {t("Correo electrónico")}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={200}
          />
        </label>
        <div className="access-password">
          <label>
            {t("Contraseña")}
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"}
              autoCapitalize="none"
              spellCheck={false}
              required
              minLength={register ? 6 : undefined}
              maxLength={128}
            />
          </label>
          <button
            type="button"
            aria-label={t(
              showPassword ? "Ocultar contraseña" : "Mostrar contraseña",
            )}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" size={20} />
            ) : (
              <Eye aria-hidden="true" size={20} />
            )}
          </button>
        </div>
        {requestPasswordReset && !register && (
          <button
            className="text-button access-reset"
            type="button"
            disabled={busy || pending}
            onClick={() => setReset(true)}
          >
            {t("¿Has olvidado tu contraseña?")}
          </button>
        )}
        {error ? (
          <p role="alert">
            {messageText(error, "No se pudo acceder a tu cuenta.")}
          </p>
        ) : null}
        {message ? (
          <p role="status" className="success">
            {t(message)}
          </p>
        ) : null}
        <button className="primary" disabled={pending || busy}>
          {pending
            ? t("Espera…")
            : register
              ? t("Crear cuenta")
              : t("Iniciar sesión")}
        </button>
      </form>
      <button
        className="text-button"
        disabled={pending}
        onClick={() => {
          setRegister(!register);
          setShowPassword(false);
          setError("");
          setMessage("");
        }}
      >
        {register ? t("Ya tengo cuenta") : t("Crear una cuenta")}
      </button>
      {page && (
        <Link className="access-explore" to="/">
          {t("Seguir explorando sin cuenta")}
        </Link>
      )}
      <div className="access-privacy">
        <button
          type="button"
          className="text-button"
          onClick={openWelcomeGuide}
        >
          {t("Cómo funciona UZTA")}
        </button>
        <PrivacyLink />
      </div>
    </section>
  );
}
