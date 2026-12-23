import { useEffect, useState, type FormEvent } from "react";
import { t } from "../lib/language";

async function loadReply(orderId: string) {
  const { cloudClient } = await import("../lib/cloud-client");
  const { data, error } = await cloudClient()
    .from("uzta_order_replies")
    .select("body")
    .eq("order_id", orderId)
    .maybeSingle();
  if (error) throw error;
  return typeof data?.body === "string" ? data.body : "";
}

export function OrderReply({
  orderId,
  canReply,
}: {
  orderId: string;
  canReply: boolean;
}) {
  const [reply, setReply] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void loadReply(orderId).then(
      (body) => {
        if (active) setReply(body);
      },
      () => {
        if (active) setError("No se pudo consultar la respuesta.");
      },
    );
    return () => {
      active = false;
    };
  }, [orderId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!canReply || saving || !body || reply !== "") return;
    setSaving(true);
    setError("");
    try {
      const { cloudClient } = await import("../lib/cloud-client");
      const { error } = await cloudClient()
        .from("uzta_order_replies")
        .insert({ order_id: orderId, body });
      if (error && error.code !== "23505") throw error;
      setReply(error ? await loadReply(orderId) : body);
      setDraft("");
      setWriting(false);
    } catch {
      setError("No se pudo enviar la respuesta. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {reply && (
        <p className="order-message">
          <strong>{t("Respuesta del productor")}</strong>
          <span lang="" translate="no">
            {reply}
          </span>
        </p>
      )}
      {canReply &&
        reply === "" &&
        (writing ? (
          <form className="uzta-form" onSubmit={submit}>
            <label>
              {t("Respuesta al comprador")}
              <textarea
                required
                maxLength={1000}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
            <button className="primary" disabled={saving || !draft.trim()}>
              {t("Enviar respuesta")}
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="text-button"
            onClick={() => setWriting(true)}
          >
            {t("Responder al comprador")}
          </button>
        ))}
      {error && <p role="alert">{t(error)}</p>}
    </>
  );
}
