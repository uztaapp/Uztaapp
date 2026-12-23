import { useId, useState, type FormEvent } from "react";
import { useUzta } from "../app-context";
import type { Farm } from "../lib/local-model";
import { t, useLanguage } from "../lib/language";
import {
  openingHoursSchema,
  weekdays,
  type OpeningHours,
} from "../lib/opening-hours";
import { useOffline } from "../lib/connection";
import { CalendarDays, Check, ChevronDown, Clock3 } from "lucide-react";

export function WeeklyHoursFields({
  value,
  onChange,
}: {
  value: OpeningHours;
  onChange: (value: OpeningHours) => void;
}) {
  const id = useId();
  const [start, setStart] = useState(value[0]?.start ?? "10:00");
  const [end, setEnd] = useState(value[0]?.end ?? "15:00");
  const [expanded, setExpanded] = useState<number | null>(null);
  const chooseDays = (days: number[]) =>
    onChange(
      days.map(
        (day) => value.find((row) => row.day === day) ?? { day, start, end },
      ),
    );
  const updateDay = (
    day: number,
    times: Partial<{ start: string; end: string }>,
  ) =>
    onChange(
      value.map((row) => (row.day === day ? { ...row, ...times } : row)),
    );
  return (
    <div className="weekly-hours-fields">
      <div className="opening-hours-time-heading">
        <Clock3 size={16} aria-hidden="true" />
        <span>{t("Horario para varios días")}</span>
      </div>
      <div className="form-columns opening-hours-clock">
        <label>
          {t("Apertura")}
          <input
            type="time"
            value={start}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label>
          {t("Cierre")}
          <input
            type="time"
            value={end}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
      </div>
      <button
        type="button"
        className="opening-hours-apply"
        disabled={!value.length}
        onClick={() => onChange(value.map((row) => ({ ...row, start, end })))}
      >
        {t("Aplicar a los días abiertos")}
      </button>
      <div className="opening-hours-presets" aria-label={t("Días de apertura")}>
        <button type="button" onClick={() => chooseDays([1, 2, 3, 4, 5])}>
          {t("Lunes a viernes")}
        </button>
        <button type="button" onClick={() => chooseDays([1, 2, 3, 4, 5, 6, 7])}>
          {t("Todos los días")}
        </button>
      </div>
      <div className="opening-hours-days">
        {weekdays.map((label, index) => {
          const day = index + 1,
            hours = value.find((row) => row.day === day),
            open = !!hours;
          return (
            <div
              key={day}
              className={`opening-hours-day${open ? " is-open" : " is-closed"}`}
            >
              <div className="opening-hours-day-row">
                <label className="opening-hours-toggle">
                  <span className="opening-hours-day-name">{t(label)}</span>
                  <input
                    type="checkbox"
                    aria-label={t(label)}
                    checked={open}
                    onChange={(event) => {
                      onChange(
                        event.target.checked
                          ? [...value, { day, start, end }].sort(
                              (a, b) => a.day - b.day,
                            )
                          : value.filter((row) => row.day !== day),
                      );
                      if (!event.target.checked && expanded === day)
                        setExpanded(null);
                    }}
                  />
                  <span className="opening-hours-switch" aria-hidden="true">
                    <span />
                  </span>
                </label>
                {hours ? (
                  <button
                    type="button"
                    className="opening-hours-edit-day"
                    aria-label={t("Editar horario de {day}", { day: t(label) })}
                    aria-expanded={expanded === day}
                    aria-controls={`${id}-${day}`}
                    onClick={() => setExpanded(expanded === day ? null : day)}
                  >
                    {hours.start || "—"} – {hours.end || "—"}
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                ) : (
                  <span className="opening-hours-day-status">
                    {t("Cerrado")}
                  </span>
                )}
              </div>
              {hours && expanded === day && (
                <div
                  className="form-columns opening-hours-clock opening-hours-day-inputs"
                  id={`${id}-${day}`}
                >
                  <label>
                    {t("Apertura de {day}", { day: t(label) })}
                    <input
                      type="time"
                      value={hours.start}
                      required
                      onChange={(event) =>
                        updateDay(day, { start: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    {t("Cierre de {day}", { day: t(label) })}
                    <input
                      type="time"
                      value={hours.end}
                      required
                      onChange={(event) =>
                        updateDay(day, { end: event.target.value })
                      }
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="opening-hours-per-day-hint">
        {t("Toca las horas de un día para cambiarlas solo ese día.")}
      </p>
    </div>
  );
}

export function OpeningHoursEditor({ farm }: { farm: Farm }) {
  useLanguage();
  const { mode, busy, run } = useUzta();
  const offline = useOffline();
  const saved = farm.openingHours ?? [];
  const [hours, setHours] = useState(saved);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const ready = mode === "demo" || farm.openingHours !== undefined;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const next = openingHoursSchema.safeParse(
      [...hours].sort((a, b) => a.day - b.day),
    );
    if (!next.success) {
      setError("La hora de cierre debe ser posterior a la de apertura.");
      return;
    }
    setError("");
    if (
      await run({ type: "farm", value: { ...farm, openingHours: next.data } })
    ) {
      setMessage("Horario comercial guardado.");
    }
  }

  return (
    <form className="uzta-form opening-hours-form" onSubmit={save}>
      <fieldset disabled={busy || offline}>
        <legend>
          <span className="opening-hours-heading-icon">
            <Clock3 size={21} aria-hidden="true" />
          </span>
          {t("Horario comercial")}
        </legend>
        <p className="opening-hours-intro">
          {t("Selecciona los días de apertura y su horario habitual.")}
        </p>
        <WeeklyHoursFields
          value={hours}
          onChange={(next) => {
            setHours(next);
            setMessage("");
            setError("");
          }}
        />
        <div className="opening-hours-pickup-note">
          <CalendarDays size={18} aria-hidden="true" />
          <p>{t("El comprador elige una franja de una hora.")}</p>
        </div>
        <details className="opening-hours-explanation">
          <summary>{t("Cómo funciona la recogida")}</summary>
          <p>
            {t(
              "Este horario permite reservar recogidas de las próximas cuatro semanas y se renueva automáticamente.",
            )}
          </p>
        </details>
        <p className="subtle">
          {t(
            "Los días sin marcar quedan cerrados. Desmarca todos para retirar el horario.",
          )}
        </p>
        {error && <p role="alert">{t(error)}</p>}
        <button type="submit" className="primary" disabled={!ready}>
          <Check size={18} aria-hidden="true" />
          {t("Guardar horario comercial")}
        </button>
      </fieldset>
      {!ready && (
        <p role="status">
          {t("El guardado del horario comercial está pendiente de activación.")}
        </p>
      )}
      {message && <p role="status">{t(message)}</p>}
    </form>
  );
}

export function OpeningHoursSummary({ farm }: { farm: Farm }) {
  useLanguage();
  if (!farm.openingHours?.length) return null;
  return (
    <div className="opening-hours-summary">
      <h2>{t("Horario comercial")}</h2>
      <dl>
        {weekdays.map((day, index) => {
          const hours = farm.openingHours?.find((row) => row.day === index + 1);
          return (
            <div key={day}>
              <dt>{t(day)}</dt>
              <dd>{hours ? `${hours.start} – ${hours.end}` : t("Cerrado")}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
