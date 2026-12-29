import { useEffect, useRef, useState, type FormEvent } from "react";
import { t, useLanguage } from "../lib/language";
import { useDemoOrderReplies } from "../demo/demo-reviews-context";

const SEEN_REPLY_PREFIX = "uzta.seenReply.v1:";

function seenReplyKey(userId: string, orderId: string) {
  return `${SEEN_REPLY_PREFIX}${userId}:${orderId}`;
}

function hasSeenReply(userId: string, orderId: string, body: string) {
  try {
    return localStorage.getItem(seenReplyKey(userId, orderId)) === body;
  } catch {
    return true;
  }
}

function markReplySeen(userId: string, orderId: string, body: string) {
  try {
    localStorage.setItem(seenReplyKey(userId, orderId), body);
  } catch {
    // Ignore storage quota or private-browsing errors.
  }
}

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
  userId,
}: {
  orderId: string;
  canReply: boolean;
  userId?: string | null;
}) {
  useLanguage();
  const demoReplies = useDemoOrderReplies();
  const [reply, setReply] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [isNewReply, setIsNewReply] = useState(false);
  const lockedRef = useRef(false);

  useEffect(() => {
    if (demoReplies !== null) {
      setReply(demoReplies[orderId] ?? "");
      setNotice("");
      setError("");
      setIsNewReply(false);
      return;
    }
    let active = true;
    setNotice("");
    setError("");
    setIsNewReply(false);
    void loadReply(orderId).then(
      (body) => {
        if (!active) return;
        setReply(body);
        if (!canReply && userId && body) {
          const unseen = !hasSeenReply(userId, orderId, body);
          setIsNewReply(unseen);
          if (unseen) markReplySeen(userId, orderId, body);
        }
      },
      () => {
        if (active) setError("No se pudo consultar la respuesta.");
      },
    );
    return () => {
      active = false;
    };
  }, [orderId, canReply, userId, demoReplies]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (demoReplies !== null) {
      setNotice(
        "Las respuestas del productor no se consultan ni envían a Supabase en el entorno de demostración.",
      );
      return;
    }
    const body = draft.trim();
    if (!canReply || lockedRef.current || saving || !body || reply !== "") return;
    lockedRef.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { cloudClient } = await import("../lib/cloud-client");
      const { error: insertError } = await cloudClient()
        .from("uzta_order_replies")
        .insert({ order_id: orderId, body });
      if (insertError && insertError.code !== "23505") throw insertError;
      if (insertError) {
        const existing = await loadReply(orderId);
        setReply(existing);
        setNotice(
          "Ya existía una respuesta guardada. Se muestra la respuesta actual.",
        );
      } else {
        setReply(body);
        setNotice("Respuesta enviada.");
      }
      setDraft("");
      setWriting(false);
    } catch {
      setError("No se pudo enviar la respuesta. Inténtalo de nuevo.");
    } finally {
      lockedRef.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      {reply && (
        <p className="order-message order-message--seller">
          <span className="order-reply-heading">
            <strong>{t("Respuesta del productor")}</strong>
            {isNewReply && (
              <span className="order-reply-badge" role="status">
                {t("Nueva respuesta")}
              </span>
            )}
          </span>
          <span lang="" translate="no">
            {reply}
          </span>
        </p>
      )}
      {notice && (
        <p className="order-reply-notice" role="status">
          {t(notice)}
        </p>
      )}
      {canReply &&
        reply === "" &&
        (writing ? (
          <form className="uzta-form order-reply-form" onSubmit={submit}>
            <label>
              {t("Respuesta al comprador")}
              <textarea
                required
                maxLength={1000}
                value={draft}
                disabled={saving}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
            <div className="order-reply-meta">
              <small>{draft.length} / 1000</small>
              <small>{t("No se podrá editar después de enviar.")}</small>
            </div>
            <div className="order-reply-actions">
              <button className="primary" disabled={saving || !draft.trim()}>
                {t("Enviar respuesta")}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={saving}
                onClick={() => {
                  setWriting(false);
                  setDraft("");
                }}
              >
                {t("Volver")}
              </button>
            </div>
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
