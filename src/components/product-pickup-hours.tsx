import { useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { t, useLanguage } from "../lib/language";
import { weekdays, type OpeningHours } from "../lib/opening-hours";
import { WeeklyHoursFields } from "./opening-hours";

export function ProductPickupHours({
  value,
  onChange,
  disabled = false,
}: {
  value: OpeningHours;
  onChange: (hours: OpeningHours) => void;
  disabled?: boolean;
}) {
  useLanguage();
  const [expanded, setExpanded] = useState(!value.length);
  return (
    <section className="product-editor-section product-pickup-hours">
      <header className="product-editor-section-heading">
        <span>3</span>
        <h3>{t("Cuándo se puede recoger")}</h3>
      </header>
      <p className="product-pickup-shared-note">
        <CalendarDays size={17} aria-hidden="true" />
        <span>{t("Este horario es común para todos tus productos.")}</span>
      </p>
      {!expanded && (
        <dl className="product-pickup-summary">
          {value.map((row) => (
            <div key={row.day}>
              <dt>{t(weekdays[row.day - 1])}</dt>
              <dd>
                {row.start} – {row.end}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <button
        className="product-pickup-edit"
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {t(expanded ? "Cerrar edición del horario" : "Cambiar días y horas")}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {expanded && (
        <fieldset className="product-pickup-editor" disabled={disabled}>
          <WeeklyHoursFields value={value} onChange={onChange} />
        </fieldset>
      )}
      <p className="product-pickup-save-note">
        {t("Los cambios del horario se guardan al guardar el producto.")}
      </p>
      {disabled && (
        <p role="status">
          {t("El guardado del horario comercial está pendiente de activación.")}
        </p>
      )}
    </section>
  );
}
