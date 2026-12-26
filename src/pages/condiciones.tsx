import { Link } from "@tanstack/react-router";
import { usePageMeta } from "../lib/page-meta";
import { currentLanguage, useLanguage } from "../lib/language";
import { termsCopy } from "../lib/terms-copy";
import legal from "../../config/uzta-legal.public.json";
import "./privacidad.css";

export function Condiciones() {
  useLanguage();
  const lang = currentLanguage();
  const copy = termsCopy[lang];
  usePageMeta({ title: copy.title });
  return (
    <article className="uzta-privacy">
      <h1>{copy.title}</h1>
      {!legal.termsApproved && (
        <p className="legal-draft-banner" role="status">
          {copy.draftBanner}
        </p>
      )}
      <p>
        {copy.updated}{" "}
        <time dateTime={legal.updatedAt}>
          {new Intl.DateTimeFormat(lang, {
            dateStyle: "long",
            timeZone: "UTC",
          }).format(new Date(legal.updatedAt + "T12:00:00Z"))}
        </time>
      </p>
      {copy.sections.map(([heading, body]) => (
        <section key={heading}>
          <h2>{heading}</h2>
          <p>{body}</p>
        </section>
      ))}
      <section>
        <h2>{copy.pendingTitle}</h2>
        <ul>
          {copy.pendingItems.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <p>
        <Link to="/privacidad">{copy.privacyLinkLabel}</Link>
      </p>
      <p>
        <a href={"mailto:" + legal.contactEmail}>{legal.contactEmail}</a>
      </p>
    </article>
  );
}
