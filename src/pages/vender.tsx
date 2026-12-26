import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Leaf,
  Mail,
  MessageSquare,
  PackageCheck,
  ShieldAlert,
  Sprout,
  Store,
  Tractor,
} from "lucide-react";
import { AppContext } from "../app-context";
import cloudConfig from "../../config/uzta-cloud.public.json";
import legal from "../../config/uzta-legal.public.json";
import { usePageMeta } from "../lib/page-meta";
import { currentLanguage, useLanguage } from "../lib/language";
import {
  loadMySellerApplication,
  replySellerApplication,
  sendProducerRequest,
  submitSellerApplicationV2,
  type MySellerApplication,
} from "../lib/producer-approval";
import { sellerReviewCopy } from "../lib/seller-review-copy";
import { sellCopy } from "../lib/sell-copy";
import {
  PLANNED_COMMISSION_PERCENT,
  SELLER_TERMS_VERSION,
  acceptanceKeys,
  buildLegacyProducerPayload,
  emptyAcceptances,
  sellApplicationSchema,
  type AcceptanceKey,
  type SellAcceptanceState,
} from "../lib/sell-application";
import type { SellerType } from "../lib/sellers";
import "./vender.css";

const benefitIcons = [Store, ClipboardCheck, PackageCheck, MessageSquare];

export function Vender() {
  useLanguage();
  const lang = currentLanguage();
  const copy = sellCopy[lang];
  usePageMeta({ title: copy.pageTitle });
  const [selectedMode, setSelectedMode] = useState<SellerType>("professional");

  function chooseMode(mode: SellerType) {
    setSelectedMode(mode);
    const el = document.getElementById("solicitud-vendedor");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="uzta-sell">
      <header className="sell-hero">
        <p className="sell-eyebrow">{copy.eyebrow}</p>
        <h1>{copy.heroTitle}</h1>
        <p className="sell-hero-lead">{copy.heroLead}</p>
        <div className="sell-hero-actions">
          <a className="sell-btn-light" href="#solicitud-vendedor">
            {copy.heroApplyCta}
          </a>
          <a className="sell-btn-outline" href="#modalidades-vendedor">
            {copy.heroCompareCta}
          </a>
        </div>
      </header>

      <div className="sell-draft-note" role="note">
        <AlertTriangle size={18} aria-hidden="true" />
        <p>{copy.draftBanner}</p>
      </div>

      <section className="sell-what-is" aria-labelledby="sell-what-title">
        <div className="sell-section-head">
          <h2 id="sell-what-title">{copy.whatIsTitle}</h2>
          <p className="sell-lead">{copy.whatIsBody}</p>
        </div>
        <h3>{copy.benefitsTitle}</h3>
        <div className="sell-benefits-grid">
          {copy.benefits.map(([heading, body], index) => {
            const Icon = benefitIcons[index] ?? Leaf;
            return (
              <article className="sell-benefit-card" key={heading}>
                <Icon className="sell-benefit-icon" aria-hidden="true" />
                <h3>{heading}</h3>
                <p>{body}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="sell-section" aria-labelledby="sell-how-title">
        <h2 id="sell-how-title">{copy.howTitle}</h2>
        <ol className="sell-steps-grid">
          {copy.howSteps.map(([title, body]) => (
            <li className="sell-step-card" key={title}>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        className="sell-section"
        id="modalidades-vendedor"
        aria-labelledby="sell-modalities-title"
      >
        <div className="sell-section-head">
          <h2 id="sell-modalities-title">{copy.modalitiesTitle}</h2>
          <p className="sell-lead">{copy.modalitiesLead}</p>
        </div>
        <div className="sell-modalities-grid">
          <article className="sell-modality-card is-pro">
            <div className="sell-modality-top">
              <span className="sell-modality-badge">{copy.pro.badge}</span>
              <span className="sell-rate">{copy.pro.rateLabel}</span>
            </div>
            <h3>{copy.pro.title}</h3>
            <p className="sell-modality-summary">{copy.pro.summary}</p>
            <div className="sell-list-block">
              <h4>{copy.pro.examplesTitle}</h4>
              <ul>
                {copy.pro.examples.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="sell-list-block">
              <h4>{copy.pro.legalReqsTitle}</h4>
              <ul>
                {copy.pro.legalReqs.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="sell-list-block">
              <h4>{copy.pro.uztaReqsTitle}</h4>
              <ul>
                {copy.pro.uztaReqs.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              className="sell-modality-cta"
              onClick={() => chooseMode("professional")}
            >
              {copy.pro.cta}
            </button>
          </article>

          <article className="sell-modality-card is-private">
            <div className="sell-modality-top">
              <span className="sell-modality-badge">{copy.priv.badge}</span>
              <span className="sell-rate">{copy.priv.rateLabel}</span>
            </div>
            <h3>{copy.priv.title}</h3>
            <p className="sell-modality-summary">{copy.priv.summary}</p>
            <div className="sell-list-block">
              <h4>{copy.priv.examplesTitle}</h4>
              <ul>
                {copy.priv.examples.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="sell-excluded-box">
              <strong>
                <AlertTriangle size={15} aria-hidden="true" />
                {copy.priv.excludedTitle}
              </strong>
              <p>{copy.priv.excludedText}</p>
            </div>
            <div className="sell-list-block">
              <h4>{copy.priv.legalReqsTitle}</h4>
              <ul>
                {copy.priv.legalReqs.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="sell-list-block">
              <h4>{copy.priv.uztaReqsTitle}</h4>
              <ul>
                {copy.priv.uztaReqs.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              className="sell-modality-cta"
              onClick={() => chooseMode("private")}
            >
              {copy.priv.cta}
            </button>
          </article>
        </div>
        <p className="sell-legal-admission">{copy.legalAdmissionNote}</p>
      </section>

      <section
        className="sell-commissions"
        aria-labelledby="sell-commissions-title"
      >
        <div className="sell-section-head">
          <h2 id="sell-commissions-title">{copy.commissionsTitle}</h2>
          <p className="sell-lead">{copy.commissionsLead}</p>
        </div>
        <div className="sell-commission-row">
          <div className="sell-commission-stat">
            <strong>{copy.pro.rateLabel}</strong>
            <span>{copy.pro.title}</span>
          </div>
          <div className="sell-commission-stat is-private">
            <strong>{copy.priv.rateLabel}</strong>
            <span>{copy.priv.title}</span>
          </div>
        </div>
        <p className="sell-lead">{copy.commissionsNote}</p>
      </section>

      <section
        className="sell-approval-box"
        aria-labelledby="sell-approval-title"
      >
        <div className="sell-section-head">
          <h2 id="sell-approval-title">{copy.approvalTitle}</h2>
          <p className="sell-lead">{copy.approvalLead}</p>
        </div>
        <ul className="sell-status-list">
          {copy.approvalStates.map((state) => (
            <li className="sell-status-item" key={state.key}>
              <div className="sell-status-item-head">
                <strong>{state.label}</strong>
                <span
                  className={`sell-status-tag ${state.availability === "active" ? "is-active" : "is-planned"}`}
                >
                  {state.availability === "active"
                    ? copy.approvalActiveTag
                    : copy.approvalPlannedTag}
                </span>
              </div>
              <p>{state.description}</p>
            </li>
          ))}
        </ul>
        <p className="sell-lead">{copy.approvalPrivateNote}</p>
      </section>

      <section
        className="sell-responsibility"
        aria-labelledby="sell-responsibility-title"
      >
        <div className="sell-responsibility-head">
          <ShieldAlert size={22} aria-hidden="true" />
          <h2 id="sell-responsibility-title">{copy.responsibilityTitle}</h2>
          <span className="sell-responsibility-tag">
            {copy.responsibilityDraftTag}
          </span>
        </div>
        <p>{copy.responsibilityIntro}</p>
        <ul>
          {copy.responsibilityItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="sell-responsibility-alert">
          {copy.responsibilityIncident}
        </p>
        <p>{copy.responsibilityModeration}</p>
        <p className="sell-field-hint">{copy.responsibilityLegalNote}</p>
      </section>

      <SellApplicationForm
        selectedMode={selectedMode}
        onModeChange={setSelectedMode}
        copy={copy}
      />

      <section className="sell-section" aria-labelledby="sell-faq-title">
        <h2 id="sell-faq-title">{copy.faqTitle}</h2>
        <div className="sell-faq-list">
          {copy.faq.map(([question, answer]) => (
            <details className="sell-faq-item" key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="sell-contact" aria-labelledby="sell-contact-title">
        <h2 id="sell-contact-title">{copy.contactTitle}</h2>
        <p className="sell-lead">
          {copy.contactText}{" "}
          <a
            className="sell-inline-link"
            href={"mailto:" + legal.contactEmail}
          >
            <Mail size={14} aria-hidden="true" /> {legal.contactEmail}
          </a>
        </p>
        <div className="sell-contact-links">
          <Link to="/condiciones">{copy.termsLink}</Link>
          <Link to="/privacidad">{copy.privacyLink}</Link>
        </div>
      </section>
    </div>
  );
}

function SellApplicationForm({
  selectedMode,
  onModeChange,
  copy,
}: {
  selectedMode: SellerType;
  onModeChange: (mode: SellerType) => void;
  copy: (typeof sellCopy)["es"];
}) {
  const ctx = useContext(AppContext);
  const mode = ctx?.mode ?? "demo";
  const userId = ctx?.userId ?? null;
  const data = ctx?.data;
  const busy = ctx?.busy ?? false;
  const refresh = ctx?.refresh;
  const remoteStatus =
    mode === "cloud" && userId ? (data?.producerAccess?.status ?? null) : null;
  const remoteReason =
    mode === "cloud" && userId ? (data?.producerAccess?.reason?.trim() ?? "") : "";
  const reviewCopy = sellerReviewCopy[currentLanguage()];
  const fields = copy.formFields;
  const rate = PLANNED_COMMISSION_PERCENT[selectedMode];

  const [fullName, setFullName] = useState(
    () => (mode === "cloud" && userId ? data?.profile.name : "") || "",
  );
  const [farmName, setFarmName] = useState("");
  const [email, setEmail] = useState(
    () => (mode === "cloud" && userId ? data?.profile.email : "") || "",
  );
  const [phone, setPhone] = useState("");
  const [municipality, setMunicipality] = useState(
    () => (mode === "cloud" && userId ? data?.profile.location : "") || "",
  );
  const [activity, setActivity] = useState("");
  const [products, setProducts] = useState("");
  const [description, setDescription] = useState("");
  const [surplusJustification, setSurplusJustification] = useState("");
  const [website, setWebsite] = useState("");
  const [documentation, setDocumentation] = useState("");
  const [acceptances, setAcceptances] =
    useState<SellAcceptanceState>(emptyAcceptances);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [outcome, setOutcome] = useState<"" | "demo" | "server">("");
  const [sending, setSending] = useState(false);
  const submitLock = useRef(false);

  const canSendToServer =
    mode === "cloud" &&
    !!userId &&
    cloudConfig.producerApprovalsReady &&
    (remoteStatus === null || remoteStatus === "rejected");

  function toggleAcceptance(key: AcceptanceKey, checked: boolean) {
    setAcceptances((prev) => ({ ...prev, [key]: checked }));
    if (fieldErrors.acceptances) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next.acceptances;
        return next;
      });
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current || sending || busy) return;
    setOutcome("");
    setFormError("");

    const parsed = sellApplicationSchema.safeParse({
      fullName,
      farmName,
      email,
      phone,
      municipality,
      mode: selectedMode,
      activity,
      products,
      description,
      surplusJustification,
      website,
      documentation,
      acceptances,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const root = String(issue.path[0] ?? "");
        const key = root === "acceptances" ? "acceptances" : root;
        if (key && fields.fieldErrors[key]) {
          nextErrors[key] = fields.fieldErrors[key];
        }
      }
      setFieldErrors(nextErrors);
      setFormError(fields.validationError);
      return;
    }

    setFieldErrors({});
    if (mode === "demo") {
      setOutcome("demo");
      return;
    }
    if (!canSendToServer) {
      setFormError(
        !userId ? fields.signedOutNote : fields.approvalsDisabledNote,
      );
      return;
    }

    submitLock.current = true;
    setSending(true);
    try {
      if (cloudConfig.sellerApplicationsV2Ready) {
        await submitSellerApplicationV2(parsed.data, SELLER_TERMS_VERSION);
      } else {
        const payload = buildLegacyProducerPayload(
          parsed.data,
          new Date().toISOString(),
          SELLER_TERMS_VERSION,
        );
        await sendProducerRequest(payload);
      }
      setOutcome("server");
      if (refresh) await refresh();
    } catch {
      setFormError(fields.serverError);
    } finally {
      submitLock.current = false;
      setSending(false);
    }
  }

  const showExistingBlockingStatus =
    mode === "cloud" &&
    !!userId &&
    (remoteStatus === "pending" ||
      remoteStatus === "needs_info" ||
      remoteStatus === "approved" ||
      remoteStatus === "suspended" ||
      remoteStatus === "revoked");

  return (
    <section
      className="sell-form-card"
      id="solicitud-vendedor"
      aria-labelledby="sell-form-title"
    >
      <div className="sell-section-head">
        <h2 id="sell-form-title">{copy.formTitle}</h2>
        <p className="sell-lead">{copy.formLead}</p>
      </div>

      {showExistingBlockingStatus ? (
        remoteStatus === "needs_info" ? (
          <SellerInfoReplyPanel
            applicationId={data?.producerAccess?.application_id ?? null}
            fallbackReason={remoteReason}
            onReplied={async () => {
              if (refresh) await refresh();
            }}
          />
        ) : (
          <div
            className={`sell-status-banner${remoteStatus === "revoked" || remoteStatus === "suspended" ? " is-revoked" : ""}`}
            role="status"
          >
            <strong>
              {remoteStatus === "pending"
                ? fields.existingStatus.pendingTitle
                : remoteStatus === "approved"
                  ? fields.existingStatus.approvedTitle
                  : remoteStatus === "suspended"
                    ? reviewCopy.entry.suspendedTitle
                    : fields.existingStatus.revokedTitle}
            </strong>
            <p>
              {remoteStatus === "pending"
                ? fields.existingStatus.pendingBody
                : remoteStatus === "approved"
                  ? fields.existingStatus.approvedBody
                  : remoteStatus === "suspended"
                    ? reviewCopy.entry.suspendedBody
                    : fields.existingStatus.revokedBody}
            </p>
            {remoteReason && (
              <p>
                <strong>{reviewCopy.entry.reasonPrefix}:</strong>{" "}
                {remoteReason}
              </p>
            )}
            {remoteStatus === "approved" && (
              <Link
                className="sell-inline-link"
                to="/perfil"
                search={{ apartado: "panel" }}
              >
                {fields.existingStatus.approvedLink}
              </Link>
            )}
            {remoteStatus === "suspended" && (
              <Link className="sell-inline-link" to="/pedidos">
                {reviewCopy.entry.ctaOrders}
              </Link>
            )}
          </div>
        )
      ) : (
        <>
          {mode === "demo" && (
            <p className="sell-form-notice is-warning" role="note">
              {fields.demoNote}
            </p>
          )}
          {mode === "cloud" && !userId && (
            <p className="sell-form-notice is-warning" role="note">
              {fields.signedOutNote}{" "}
              <Link className="sell-inline-link" to="/perfil">
                {fields.signedOutLink}
              </Link>
            </p>
          )}
          {mode === "cloud" && userId && !cloudConfig.producerApprovalsReady && (
            <p className="sell-form-notice is-warning" role="note">
              {fields.approvalsDisabledNote}
            </p>
          )}
          {mode === "cloud" && userId && remoteStatus === "rejected" && (
            <p className="sell-form-notice is-warning" role="status">
              {fields.existingStatus.rejectedNotice}
            </p>
          )}

          {outcome === "server" && (
            <p className="sell-form-notice is-success" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />{" "}
              {fields.serverSuccess}
            </p>
          )}
          {outcome === "demo" && (
            <p className="sell-form-notice is-warning" role="status">
              {fields.demoSuccess}
            </p>
          )}

          <form className="sell-form" noValidate onSubmit={onSubmit}>
            <fieldset disabled={sending || busy}>
              <div
                className="sell-mode-toggle"
                role="group"
                aria-label={fields.modeLabel}
              >
                <button
                  type="button"
                  aria-pressed={selectedMode === "professional"}
                  onClick={() => onModeChange("professional")}
                >
                  <Tractor size={18} aria-hidden="true" />
                  <span>{fields.modePro}</span>
                </button>
                <button
                  type="button"
                  className="is-private"
                  aria-pressed={selectedMode === "private"}
                  onClick={() => onModeChange("private")}
                >
                  <Sprout size={18} aria-hidden="true" />
                  <span>{fields.modePrivate}</span>
                </button>
              </div>

              <div className="sell-form-grid">
                <div className="sell-field">
                  <label htmlFor="sell-fullname">{fields.fullName}</label>
                  <input
                    id="sell-fullname"
                    name="fullName"
                    required
                    maxLength={120}
                    aria-invalid={!!fieldErrors.fullName}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                  {fieldErrors.fullName && (
                    <span className="sell-field-error">
                      {fieldErrors.fullName}
                    </span>
                  )}
                </div>

                <div className="sell-field">
                  <label htmlFor="sell-farmname">
                    {selectedMode === "professional"
                      ? fields.farmNamePro
                      : fields.farmNamePrivate}
                  </label>
                  <input
                    id="sell-farmname"
                    name="farmName"
                    required={selectedMode === "professional"}
                    maxLength={100}
                    aria-invalid={!!fieldErrors.farmName}
                    value={farmName}
                    onChange={(e) => setFarmName(e.target.value)}
                  />
                  {fieldErrors.farmName && (
                    <span className="sell-field-error">
                      {fieldErrors.farmName}
                    </span>
                  )}
                </div>

                <div className="sell-field">
                  <label htmlFor="sell-email">{fields.email}</label>
                  <input
                    id="sell-email"
                    type="email"
                    name="email"
                    required
                    maxLength={200}
                    aria-invalid={!!fieldErrors.email}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  {fieldErrors.email && (
                    <span className="sell-field-error">
                      {fieldErrors.email}
                    </span>
                  )}
                </div>

                <div className="sell-field">
                  <label htmlFor="sell-phone">{fields.phone}</label>
                  <input
                    id="sell-phone"
                    type="tel"
                    name="phone"
                    required
                    maxLength={30}
                    aria-invalid={!!fieldErrors.phone}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                  {fieldErrors.phone && (
                    <span className="sell-field-error">
                      {fieldErrors.phone}
                    </span>
                  )}
                </div>
              </div>

              <div className="sell-field">
                <label htmlFor="sell-municipality">{fields.municipality}</label>
                <input
                  id="sell-municipality"
                  name="municipality"
                  required
                  maxLength={200}
                  aria-invalid={!!fieldErrors.municipality}
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                />
                {fieldErrors.municipality && (
                  <span className="sell-field-error">
                    {fieldErrors.municipality}
                  </span>
                )}
              </div>

              <div className="sell-form-grid">
                <div className="sell-field">
                  <label htmlFor="sell-activity">{fields.activity}</label>
                  <input
                    id="sell-activity"
                    name="activity"
                    required
                    maxLength={100}
                    aria-invalid={!!fieldErrors.activity}
                    placeholder={
                      selectedMode === "professional"
                        ? fields.activityProPlaceholder
                        : fields.activityPrivatePlaceholder
                    }
                    value={activity}
                    onChange={(e) => setActivity(e.target.value)}
                  />
                  {fieldErrors.activity && (
                    <span className="sell-field-error">
                      {fieldErrors.activity}
                    </span>
                  )}
                </div>

                <div className="sell-field">
                  <label htmlFor="sell-website">{fields.website}</label>
                  <input
                    id="sell-website"
                    type="url"
                    name="website"
                    maxLength={250}
                    aria-invalid={!!fieldErrors.website}
                    placeholder="https://"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                  />
                  {fieldErrors.website && (
                    <span className="sell-field-error">
                      {fieldErrors.website}
                    </span>
                  )}
                </div>
              </div>

              <div className="sell-field">
                <label htmlFor="sell-products">{fields.products}</label>
                <input
                  id="sell-products"
                  name="products"
                  required
                  maxLength={400}
                  aria-describedby={
                    selectedMode === "private"
                      ? "sell-products-hint"
                      : undefined
                  }
                  placeholder={
                    selectedMode === "professional"
                      ? fields.productsProPlaceholder
                      : fields.productsPrivatePlaceholder
                  }
                  value={products}
                  onChange={(e) => setProducts(e.target.value)}
                />
                {selectedMode === "private" && (
                  <span id="sell-products-hint" className="sell-field-hint">
                    {copy.priv.excludedText}
                  </span>
                )}
                {fieldErrors.products && (
                  <span className="sell-field-error">
                    {fieldErrors.products}
                  </span>
                )}
              </div>

              <div className="sell-field">
                <label htmlFor="sell-description">{fields.description}</label>
                <textarea
                  id="sell-description"
                  name="description"
                  required
                  maxLength={1200}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                {fieldErrors.description && (
                  <span className="sell-field-error">
                    {fieldErrors.description}
                  </span>
                )}
              </div>

              {selectedMode === "private" && (
                <div className="sell-field">
                  <label htmlFor="sell-surplus">
                    {fields.surplusJustification}
                  </label>
                  <textarea
                    id="sell-surplus"
                    name="surplusJustification"
                    required
                    maxLength={600}
                    aria-describedby="sell-surplus-hint"
                    value={surplusJustification}
                    onChange={(e) => setSurplusJustification(e.target.value)}
                  />
                  <span id="sell-surplus-hint" className="sell-field-hint">
                    {fields.surplusHint}
                  </span>
                  {fieldErrors.surplusJustification && (
                    <span className="sell-field-error">
                      {fieldErrors.surplusJustification}
                    </span>
                  )}
                </div>
              )}

              <div className="sell-field">
                <label htmlFor="sell-documentation">
                  {selectedMode === "professional"
                    ? fields.documentationPro
                    : fields.documentationPrivate}
                </label>
                <textarea
                  id="sell-documentation"
                  name="documentation"
                  required
                  maxLength={500}
                  aria-describedby="sell-documentation-hint"
                  value={documentation}
                  onChange={(e) => setDocumentation(e.target.value)}
                />
                <span id="sell-documentation-hint" className="sell-field-hint">
                  {fields.documentationHint}
                </span>
                {fieldErrors.documentation && (
                  <span className="sell-field-error">
                    {fieldErrors.documentation}
                  </span>
                )}
              </div>

              <p className="sell-docs-warning">{fields.docsPrivacyWarning}</p>

              <div
                className="sell-acceptance"
                role="group"
                aria-labelledby="sell-acceptance-title"
              >
                <div className="sell-acceptance-head">
                  <h3 id="sell-acceptance-title">{fields.acceptanceTitle}</h3>
                  <small>
                    {fields.acceptanceVersionLabel}: {SELLER_TERMS_VERSION}
                  </small>
                </div>
                {acceptanceKeys.map((key) => (
                  <label className="sell-check" key={key}>
                    <input
                      type="checkbox"
                      name={`accept-${key}`}
                      checked={acceptances[key]}
                      onChange={(e) => toggleAcceptance(key, e.target.checked)}
                    />
                    <span>
                      {fields.acceptances[key].replace("{rate}", String(rate))}
                    </span>
                  </label>
                ))}
                {fieldErrors.acceptances && (
                  <p className="sell-field-error" role="alert">
                    {fieldErrors.acceptances}
                  </p>
                )}
              </div>

              {formError && (
                <p className="sell-form-notice is-error" role="alert">
                  {formError}
                </p>
              )}

              <p className="sell-field-hint">{fields.persistenceNote}</p>

              <button
                type="submit"
                className="sell-form-submit"
                disabled={
                  sending ||
                  busy ||
                  (mode === "cloud" && (!userId || !cloudConfig.producerApprovalsReady))
                }
              >
                {sending ? fields.submittingButton : fields.submitButton}
              </button>
            </fieldset>
          </form>
        </>
      )}
    </section>
  );
}

function SellerInfoReplyPanel({
  applicationId,
  fallbackReason,
  onReplied,
}: {
  applicationId: string | null;
  fallbackReason: string;
  onReplied: () => Promise<void>;
}) {
  const lang = currentLanguage();
  const copy = sellerReviewCopy[lang];
  const [app, setApp] = useState<MySellerApplication | null>(null);
  const [reply, setReply] = useState("");
  const [docs, setDocs] = useState("");
  const [surplus, setSurplus] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    if (!cloudConfig.sellerApplicationsV2Ready) return;
    void loadMySellerApplication()
      .then((loaded) => {
        if (!active || !loaded) return;
        setApp(loaded);
        setDocs(loaded.documentation_notes ?? "");
        setSurplus(loaded.surplus_justification ?? "");
      })
      .catch(() => {
        // Fallback banner still shows server reason from producerAccess.
      });
    return () => {
      active = false;
    };
  }, []);

  const targetId = app?.id ?? applicationId;
  const adminReason = app?.reason?.trim() || fallbackReason;

  async function submitReply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!targetId || sending) return;
    if (!reply.trim()) {
      setError(copy.reply.validationError);
      return;
    }
    setSending(true);
    setError("");
    try {
      const updates: Record<string, string> = {};
      if (docs.trim() && docs.trim() !== (app?.documentation_notes ?? "")) {
        updates.documentation_notes = docs.trim();
      }
      if (
        surplus.trim() &&
        surplus.trim() !== (app?.surplus_justification ?? "")
      ) {
        updates.surplus_justification = surplus.trim();
      }
      await replySellerApplication(targetId, reply, updates);
      setDone(true);
      await onReplied();
    } catch {
      setError(copy.reply.error);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="sell-status-banner" role="status">
      <strong>{copy.entry.needsInfoTitle}</strong>
      <p>{copy.entry.needsInfoBody}</p>
      {adminReason && (
        <p>
          <strong>{copy.reply.adminMessageLabel}:</strong> {adminReason}
        </p>
      )}
      {done ? (
        <p className="sell-form-notice is-success">{copy.reply.success}</p>
      ) : (
        <form className="sell-form" onSubmit={submitReply} noValidate>
          <fieldset disabled={sending || !targetId}>
            <div className="sell-field">
              <label htmlFor="sell-reply-text">{copy.reply.replyLabel}</label>
              <textarea
                id="sell-reply-text"
                required
                maxLength={1000}
                placeholder={copy.reply.replyPlaceholder}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </div>
            {app?.seller_mode === "private" && (
              <div className="sell-field">
                <label htmlFor="sell-reply-surplus">
                  {copy.reply.surplusLabel}
                </label>
                <textarea
                  id="sell-reply-surplus"
                  maxLength={600}
                  value={surplus}
                  onChange={(e) => setSurplus(e.target.value)}
                />
              </div>
            )}
            <div className="sell-field">
              <label htmlFor="sell-reply-docs">{copy.reply.docsLabel}</label>
              <textarea
                id="sell-reply-docs"
                maxLength={500}
                value={docs}
                onChange={(e) => setDocs(e.target.value)}
              />
            </div>
            {error && (
              <p className="sell-field-error" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="sell-form-submit"
              disabled={sending || !targetId}
            >
              {sending ? copy.reply.sending : copy.reply.submit}
            </button>
          </fieldset>
        </form>
      )}
    </div>
  );
}

