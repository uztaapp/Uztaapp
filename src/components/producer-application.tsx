import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useUzta } from "../app-context";
import config from "../../config/uzta-cloud.public.json";
import {
  checklistKeysForMode,
  emptyChecklist,
  isChecklistComplete,
  loadApplicationEvents,
  loadProducerRequests,
  reviewProducerRequest,
  type ApplicationEvent,
  type ProducerRequest,
  type ReviewAction,
} from "../lib/producer-approval";
import { isSafeHttpUrl } from "../lib/sell-application";
import { sellerReviewCopy } from "../lib/seller-review-copy";
import { currentLanguage, t, useLanguage } from "../lib/language";
import { Modal } from "./presentation";

/**
 * Unified entry card shown outside /vender (e.g. Perfil, direct management URLs).
 * Intentionally contains NO alternate submission form: all applicants go through
 * /vender so modality selection and the 7 express declarations cannot be bypassed.
 */
export function ProducerApplication() {
  useLanguage();
  const lang = currentLanguage();
  const copy = sellerReviewCopy[lang].entry;
  const { data, refresh, busy } = useUzta();
  const access = data.producerAccess;
  const status = access?.status ?? null;
  const reason = access?.reason?.trim() ?? "";

  useEffect(() => {
    if (!config.producerApprovalsReady) return;
    let last = 0;
    const check = () => {
      if (Date.now() - last < 15000) return;
      last = Date.now();
      void refresh();
    };
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [refresh]);

  return (
    <section className="info-panel">
      <h2>{copy.title}</h2>
      {!config.producerApprovalsReady && <p>{copy.disabledNote}</p>}

      {status === "pending" ? (
        <p role="status">
          <strong>{copy.pendingTitle}</strong>
          <br />
          {copy.pendingBody}
        </p>
      ) : status === "needs_info" ? (
        <>
          <p role="status">
            <strong>{copy.needsInfoTitle}</strong>
            <br />
            {copy.needsInfoBody}
          </p>
          {reason && (
            <p>
              <strong>{copy.reasonPrefix}:</strong> {reason}
            </p>
          )}
          <Link
            className="primary"
            to="/vender"
            hash="solicitud-vendedor"
            state={{ sellReturnTo: "/perfil" }}
          >
            {copy.ctaReply}
          </Link>
        </>
      ) : status === "approved" ? (
        <>
          <p role="status">
            <strong>{copy.approvedTitle}</strong>
            <br />
            {copy.approvedBody}
          </p>
          <Link className="primary" to="/perfil" search={{ apartado: "panel" }}>
            {copy.ctaManage}
          </Link>
        </>
      ) : status === "suspended" ? (
        <>
          <p role="status">
            <strong>{copy.suspendedTitle}</strong>
            <br />
            {copy.suspendedBody}
          </p>
          {reason && (
            <p>
              <strong>{copy.reasonPrefix}:</strong> {reason}
            </p>
          )}
          <Link className="text-button" to="/pedidos">
            {copy.ctaOrders}
          </Link>
        </>
      ) : status === "revoked" ? (
        <>
          <p role="status">
            <strong>{copy.revokedTitle}</strong>
            <br />
            {copy.revokedBody}
          </p>
          {reason && (
            <p>
              <strong>{copy.reasonPrefix}:</strong> {reason}
            </p>
          )}
        </>
      ) : (
        <>
          {status === "rejected" && (
            <p role="status">
              <strong>{copy.rejectedTitle}</strong>
              <br />
              {copy.rejectedBody}
              {reason ? ` (${copy.reasonPrefix}: ${reason})` : ""}
            </p>
          )}
          <p>{copy.intro}</p>
          <Link
            className="primary"
            to="/vender"
            hash="solicitud-vendedor"
            state={{ sellReturnTo: "/perfil" }}
          >
            {status === "rejected" ? copy.ctaRetry : copy.ctaNew}
          </Link>
        </>
      )}

      {(status === "pending" || status === "needs_info") && (
        <button
          type="button"
          className="text-button"
          disabled={busy || !config.producerApprovalsReady}
          onClick={() => void refresh()}
        >
          {copy.checkStatus}
        </button>
      )}
    </section>
  );
}

function modalityBadge(
  row: ProducerRequest,
  labels: { professional: string; private: string; legacy: string },
) {
  if (row.seller_mode === "professional") return labels.professional;
  if (row.seller_mode === "private") return labels.private;
  return labels.legacy;
}

export function ProducerRequestsAdmin({
  verifiedAdmin,
  embedded = false,
}: {
  verifiedAdmin?: boolean;
  embedded?: boolean;
} = {}) {
  useLanguage();
  const lang = currentLanguage();
  const copy = sellerReviewCopy[lang];
  const admin = copy.admin;
  const { data } = useUzta();
  const [rows, setRows] = useState<ProducerRequest[]>([]);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<ProducerRequest | null>(null);
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [reason, setReason] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [events, setEvents] = useState<ApplicationEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const lock = useRef(false);
  const allowed =
    verifiedAdmin !== undefined
      ? verifiedAdmin
      : data.producerAccess?.admin === true;

  useEffect(() => {
    let active = true;
    if (allowed && config.producerApprovalsReady) {
      setError("");
      void loadProducerRequests()
        .then((r) => {
          if (active) setRows(r);
        })
        .catch(() => {
          if (active) setError(admin.loadError);
        })
        .finally(() => {
          if (active) setLoaded(true);
        });
    }
    return () => {
      active = false;
    };
  }, [allowed, revision, admin.loadError]);

  useEffect(() => {
    if (!selected || !allowed || !config.sellerApplicationsV2Ready) {
      setEvents([]);
      return;
    }
    let active = true;
    setEventsLoading(true);
    void loadApplicationEvents(selected.id)
      .then((list) => {
        if (active) setEvents(list);
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setEventsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selected, allowed]);

  if (!allowed) return <p role="alert">{admin.reserved}</p>;

  const waiting = rows.filter((r) => r.status === "pending");
  const awaitingReply = rows.filter((r) => r.status === "needs_info");
  const reviewed = rows.filter(
    (r) => r.status !== "pending" && r.status !== "needs_info",
  );

  const openDetails = (row: ProducerRequest) => {
    setSelected(row);
    setAction(null);
    setReason("");
    setInternalNote("");
    setChecks(emptyChecklist(row.seller_mode ?? null));
    setError("");
  };

  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(lang, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));

  const applicationCard = (r: ProducerRequest) => (
    <article className="info-panel" key={r.id}>
      <h2 lang="" translate="no">
        {r.activity_name}
      </h2>
      <p>
        <strong>{modalityBadge(r, copy.modeLabels)}</strong>
      </p>
      <p>
        {r.applicant_name} · {r.locality} · {r.production_type}
      </p>
      <p>
        {new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(
          new Date(r.created_at),
        )}{" "}
        · {copy.statusLabels[r.status]}
      </p>
      {(r.status === "pending" || r.status === "needs_info") && (
        <p lang="" translate="no">
          {r.description}
        </p>
      )}
      <button
        type="button"
        className={r.status === "pending" ? "primary" : "text-button"}
        onClick={() => openDetails(r)}
      >
        {r.status === "pending" ? admin.reviewButton : admin.detailsButton}
      </button>
    </article>
  );

  const reasonRequired =
    action !== null &&
    ["needs_info", "rejected", "suspended", "revoked"].includes(action);
  const checklistOk =
    action !== "approved" ||
    !selected ||
    isChecklistComplete(selected.seller_mode ?? null, checks);

  const checklistTitle =
    selected?.seller_mode === "private"
      ? admin.checklistTitlePrivate
      : selected?.seller_mode === "professional"
        ? admin.checklistTitlePro
        : admin.checklistTitleLegacy;

  const canConfirm =
    !pending &&
    action !== null &&
    (!reasonRequired || reason.trim().length > 0) &&
    checklistOk;

  const confirmAction = async () => {
    if (!selected || !action || lock.current) return;
    if (reasonRequired && !reason.trim()) {
      setError(admin.reasonRequiredError);
      return;
    }
    if (
      action === "approved" &&
      !isChecklistComplete(selected.seller_mode ?? null, checks)
    ) {
      setError(admin.checklistRequiredError);
      return;
    }
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await reviewProducerRequest(
        selected.id,
        action,
        reason,
        action === "approved" ? checks : null,
        internalNote,
      );
      setRows((current) =>
        current.map((row) =>
          row.id === selected.id
            ? { ...row, status: action, reason: reason.trim() }
            : row,
        ),
      );
      setSaved(true);
      setSelected(null);
      setAction(null);
      setReason("");
      setInternalNote("");
      setRevision((v) => v + 1);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo actualizar la solicitud.",
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  };

  const safeWebsite =
    selected?.website_url && isSafeHttpUrl(selected.website_url)
      ? selected.website_url
      : null;

  return (
    <section className={embedded ? "admin-panel" : "management"}>
      {!embedded && <h1>{admin.title}</h1>}
      <div className="section-heading">
        <h2>
          {admin.waitingHeading}
          {loaded && ` (${waiting.length})`}
        </h2>
        <button
          type="button"
          className="text-button"
          onClick={() => setRevision((v) => v + 1)}
        >
          {admin.refresh}
        </button>
      </div>
      {error && !selected && <p role="alert">{t(error)}</p>}
      {saved && <p role="status">{admin.updated}</p>}
      {!loaded && !error && <p role="status">{admin.loading}</p>}
      {loaded && !waiting.length && !error && <p>{admin.emptyWaiting}</p>}
      {waiting.map(applicationCard)}

      {!!awaitingReply.length && (
        <details className="info-panel" open>
          <summary>
            {admin.needsInfoHeading} ({awaitingReply.length})
          </summary>
          {awaitingReply.map(applicationCard)}
        </details>
      )}

      {!!reviewed.length && (
        <details className="info-panel">
          <summary>
            {admin.reviewedHeading} ({reviewed.length})
          </summary>
          {reviewed.map(applicationCard)}
        </details>
      )}

      {selected && (
        <Modal
          title={selected.activity_name}
          close={() => {
            if (!pending) {
              setSelected(null);
              setAction(null);
              setError("");
            }
          }}
        >
          <p>
            <strong>{modalityBadge(selected, copy.modeLabels)}</strong> ·{" "}
            {copy.statusLabels[selected.status]}
          </p>
          <p>
            {selected.applicant_name} · {selected.locality} ·{" "}
            {selected.production_type}
          </p>

          {(selected.contact_email || selected.contact_phone) && (
            <div>
              <h3>{admin.contactHeading}</h3>
              <p>
                {[selected.contact_email, selected.contact_phone]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          )}

          <div>
            <h3>{admin.detailsHeading}</h3>
            {selected.products_summary && (
              <p>
                <strong>{admin.productsLabel}:</strong>{" "}
                <span lang="" translate="no">
                  {selected.products_summary}
                </span>
              </p>
            )}
            <p lang="" translate="no">
              {selected.description}
            </p>
            {selected.surplus_justification && (
              <p>
                <strong>{admin.surplusLabel}:</strong>{" "}
                <span lang="" translate="no">
                  {selected.surplus_justification}
                </span>
              </p>
            )}
            {selected.documentation_notes && (
              <p>
                <strong>{admin.docsLabel}:</strong>{" "}
                <span lang="" translate="no">
                  {selected.documentation_notes}
                </span>
              </p>
            )}
            {safeWebsite && (
              <p>
                <strong>{admin.websiteLabel}:</strong>{" "}
                <a href={safeWebsite} target="_blank" rel="noopener noreferrer">
                  {safeWebsite}
                </a>
              </p>
            )}
            {selected.applicant_reply && (
              <p>
                <strong>{admin.applicantReplyLabel}:</strong>{" "}
                <span lang="" translate="no">
                  {selected.applicant_reply}
                </span>
                {selected.applicant_replied_at && (
                  <>
                    {" "}
                    <small>({formatDate(selected.applicant_replied_at)})</small>
                  </>
                )}
              </p>
            )}
          </div>

          <div>
            <h3>{admin.consentHeading}</h3>
            {selected.terms_version || selected.accepted_at ? (
              <p>
                {admin.versionLabel}: {selected.terms_version ?? "—"} ·{" "}
                {admin.acceptedAtLabel}:{" "}
                {selected.accepted_at ? formatDate(selected.accepted_at) : "—"} ·{" "}
                {admin.commissionLabel}:{" "}
                {selected.shown_commission_bps != null
                  ? `${selected.shown_commission_bps / 100} %`
                  : "—"}{" "}
                ·{" "}
                {selected.accepted_declarations &&
                Object.values(selected.accepted_declarations).every(Boolean)
                  ? admin.declarationsAccepted
                  : admin.declarationsPending}
              </p>
            ) : (
              <p>{admin.declarationsPending}</p>
            )}
          </div>

          {selected.reason && (
            <p>
              <strong>{copy.entry.reasonPrefix}:</strong> {selected.reason}
            </p>
          )}

          {config.sellerApplicationsV2Ready && (
            <div>
              <h3>{admin.historyHeading}</h3>
              {eventsLoading ? (
                <p role="status">{admin.historyLoading}</p>
              ) : events.length === 0 ? (
                <p>{admin.historyEmpty}</p>
              ) : (
                <ul>
                  {events.map((ev) => (
                    <li key={ev.id}>
                      <strong>{copy.eventLabels[ev.event_type] ?? ev.event_type}</strong>{" "}
                      · {formatDate(ev.created_at)}
                      {ev.reason ? ` — ${ev.reason}` : ""}
                      {ev.internal_note && (
                        <div>
                          <em>{admin.internalNoteBadge}:</em> {ev.internal_note}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {error && <p role="alert">{t(error)}</p>}

          {!action ? (
            <div className="form-actions">
              {(selected.status === "pending" ||
                selected.status === "suspended" ||
                selected.status === "revoked") && (
                <button
                  type="button"
                  onClick={() => {
                    setChecks(emptyChecklist(selected.seller_mode ?? null));
                    setAction("approved");
                  }}
                >
                  {copy.actions.approved}
                </button>
              )}
              {config.sellerApplicationsV2Ready &&
                selected.status === "pending" && (
                  <button type="button" onClick={() => setAction("needs_info")}>
                    {copy.actions.needs_info}
                  </button>
                )}
              {(selected.status === "pending" ||
                selected.status === "needs_info") && (
                <button type="button" onClick={() => setAction("rejected")}>
                  {copy.actions.rejected}
                </button>
              )}
              {config.sellerApplicationsV2Ready &&
                selected.status === "approved" && (
                  <button type="button" onClick={() => setAction("suspended")}>
                    {copy.actions.suspended}
                  </button>
                )}
              {(selected.status === "approved" ||
                selected.status === "suspended") && (
                <button type="button" onClick={() => setAction("revoked")}>
                  {copy.actions.revoked}
                </button>
              )}
            </div>
          ) : (
            <div className="uzta-form">
              <p>
                <strong>{admin.confirmChange}:</strong> {copy.actions[action]}
              </p>

              {action === "approved" && (
                <fieldset>
                  <legend>{checklistTitle}</legend>
                  <p>{admin.checklistRequiredHint}</p>
                  {checklistKeysForMode(selected.seller_mode ?? null).map(
                    (key) => (
                      <label className="check-label" key={key}>
                        <input
                          type="checkbox"
                          checked={checks[key] === true}
                          onChange={(e) =>
                            setChecks((prev) => ({
                              ...prev,
                              [key]: e.target.checked,
                            }))
                          }
                        />
                        <span>{copy.checklistLabels[key] ?? key}</span>
                      </label>
                    ),
                  )}
                </fieldset>
              )}

              <div>
                <label htmlFor="admin-review-reason">
                  {reasonRequired
                    ? admin.reasonLabelRequired
                    : admin.reasonLabelOptional}
                </label>
                <textarea
                  id="admin-review-reason"
                  value={reason}
                  required={reasonRequired}
                  maxLength={500}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>

              {config.sellerApplicationsV2Ready && (
                <div>
                  <label htmlFor="admin-internal-note">
                    {admin.internalNoteLabel}
                  </label>
                  <textarea
                    id="admin-internal-note"
                    value={internalNote}
                    maxLength={2000}
                    aria-describedby="admin-internal-note-hint"
                    onChange={(e) => setInternalNote(e.target.value)}
                  />
                  <small id="admin-internal-note-hint">
                    {admin.internalNoteHint}
                  </small>
                </div>
              )}

              <div className="form-actions">
                <button
                  type="button"
                  className="primary"
                  disabled={!canConfirm}
                  onClick={() => void confirmAction()}
                >
                  {admin.confirmButton}
                </button>
                <button
                  type="button"
                  className="text-button"
                  disabled={pending}
                  onClick={() => {
                    setAction(null);
                    setError("");
                  }}
                >
                  {admin.cancelButton}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}
