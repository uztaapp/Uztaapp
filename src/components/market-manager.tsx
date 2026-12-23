import { SkeletonLines } from "./route-loading";
import initialMarkets from "../data/markets-initial.json";
import { lazy, Suspense, useState, type FormEvent } from "react";
import { useMarkets } from "./market-data";
import { useUzta } from "../app-context";
import { Modal } from "./presentation";
import { marketRpc, saveMarketException } from "../lib/market-api";
import {
  marketTypes,
  marketTypeLabels,
  localDay,
  marketPresence,
  marketOccurrences,
  addDays,
  duplicateMarkets,
  type MarketRule,
  type MarketData,
  type Market,
} from "../lib/markets";
import { pickupDate } from "../lib/pickup-date";
import { categories } from "../lib/local-model";
import { messageText, t, useLanguage, currentLanguage } from "../lib/language";
import config from "../../config/uzta-cloud.public.json";
import "../pages/mercados.css";
const Location = lazy(() => import("./store-location-picker"));
type Draft = Pick<
  MarketRule,
  | "frequency"
  | "starts_on"
  | "ends_on"
  | "weekdays"
  | "ordinal"
  | "opens"
  | "closes"
>;
const draft = (): Draft => ({
  frequency: "weekly",
  starts_on: localDay(),
  ends_on: null,
  weekdays: [],
  ordinal: 1,
  opens: null,
  closes: null,
});
export function RuleEditor({
  value,
  onChange,
}: {
  value: Draft[];
  onChange: (r: Draft[]) => void;
}) {
  const change = (i: number, v: Partial<Draft>) =>
    onChange(value.map((r, n) => (i === n ? { ...r, ...v } : r)));
  return (
    <fieldset>
      <legend>{t("Fechas y horarios")}</legend>
      {value.map((r, i) => (
        <div className="market-rule" key={i}>
          <label>
            {t("Repetición")}
            <select
              value={r.frequency}
              onChange={(e) =>
                change(i, {
                  frequency: e.target.value as Draft["frequency"],
                  weekdays: [],
                })
              }
            >
              <option value="once">{t("Fecha concreta o varios días")}</option>
              <option value="weekly">{t("Semanal")}</option>
              <option value="monthly">{t("Mensual")}</option>
            </select>
          </label>
          <div className="market-inline">
            <label>
              {t("Desde")}
              <input
                type="date"
                required
                value={r.starts_on}
                onChange={(e) => change(i, { starts_on: e.target.value })}
              />
            </label>
            <label>
              {t("Hasta")}
              <input
                type="date"
                min={r.starts_on}
                value={r.ends_on ?? ""}
                onChange={(e) => change(i, { ends_on: e.target.value || null })}
              />
            </label>
          </div>
          {r.frequency !== "once" && (
            <div className="market-weekdays">
              {Array.from({ length: 7 }, (_, day) => {
                const date = new Date(Date.UTC(2026, 5, 7 + day));
                return (
                  <label key={day}>
                    <input
                      type="checkbox"
                      checked={r.weekdays.includes(day)}
                      onChange={(e) =>
                        change(i, {
                          weekdays: e.target.checked
                            ? r.frequency === "monthly"
                              ? [day]
                              : [...r.weekdays, day]
                            : r.weekdays.filter((d) => d !== day),
                        })
                      }
                    />
                    {new Intl.DateTimeFormat(currentLanguage(), {
                      weekday: "short",
                      timeZone: "UTC",
                    }).format(date)}
                  </label>
                );
              })}
            </div>
          )}
          {r.frequency === "monthly" && (
            <label>
              {t("Semana del mes")}
              <select
                value={r.ordinal ?? 1}
                onChange={(e) => change(i, { ordinal: Number(e.target.value) })}
              >
                {[1, 2, 3, 4, 5, -1].map((n) => (
                  <option key={n} value={n}>
                    {n === -1 ? t("Última") : n}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="market-inline">
            <label>
              {t("Apertura")}
              <input
                type="time"
                value={r.opens ?? ""}
                onChange={(e) => change(i, { opens: e.target.value || null })}
              />
            </label>
            <label>
              {t("Cierre")}
              <input
                type="time"
                value={r.closes ?? ""}
                onChange={(e) => change(i, { closes: e.target.value || null })}
              />
            </label>
          </div>
          <small>
            {t("Sin horario confirmado no se habilitan recogidas.")}
          </small>
          <button
            type="button"
            onClick={() => onChange(value.filter((_, n) => n !== i))}
          >
            {t("Quitar fecha")}
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...value, draft()])}
        disabled={value.length >= 30}
      >
        {t("Añadir fecha o recurrencia")}
      </button>
    </fieldset>
  );
}
function validRules(rules: Draft[]) {
  if (
    !rules.length ||
    rules.some(
      (r) =>
        !r.starts_on ||
        (r.frequency !== "once" && !r.weekdays.length) ||
        !!r.opens !== !!r.closes ||
        (r.opens && r.closes && r.opens >= r.closes),
    )
  )
    throw Error("Revisa las fechas y los horarios.");
}
function ExceptionEditor({
  market,
  part,
  data,
  reload,
}: {
  market: string;
  part: string | null;
  data: MarketData;
  reload: () => void;
}) {
  const [day, setDay] = useState(localDay()),
    [cancelled, setCancelled] = useState(true),
    [opens, setOpens] = useState(""),
    [closes, setCloses] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await saveMarketException(
        {
          market_id: market,
          participation_id: part,
          day,
          cancelled,
          opens: cancelled ? null : opens || null,
          closes: cancelled ? null : closes || null,
        },
        data.exceptions.find(
          (x) =>
            x.market_id === market &&
            x.participation_id === part &&
            x.day === day,
        )?.id,
      );
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>{t("Excepciones y días sin asistencia")}</summary>
      <form className="uzta-form" onSubmit={submit}>
        <label>
          {t("Fecha")}
          <input
            type="date"
            required
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={cancelled}
            onChange={(e) => setCancelled(e.target.checked)}
          />
          {t("No se celebra / no asistiré")}
        </label>
        {!cancelled && (
          <>
            <label>
              {t("Apertura")}
              <input
                type="time"
                value={opens}
                onChange={(e) => setOpens(e.target.value)}
              />
            </label>
            <label>
              {t("Cierre")}
              <input
                type="time"
                value={closes}
                onChange={(e) => setCloses(e.target.value)}
              />
            </label>
          </>
        )}
        {error && (
          <p role="alert">
            {messageText(
              error,
              "No se pudo guardar. Revisa los datos y tus permisos.",
            )}
          </p>
        )}
        <button className="primary" disabled={busy || !config.marketsReady}>
          {t("Guardar excepción")}
        </button>
      </form>
      {data.exceptions
        .filter((e) => e.market_id === market && e.participation_id === part)
        .map((e) => (
          <p key={e.id}>
            {e.day} ·{" "}
            {e.cancelled
              ? t("Cancelado")
              : `${e.opens ?? ""} – ${e.closes ?? ""}`}{" "}
            <button
              onClick={() => {
                setDay(e.day);
                setCancelled(e.cancelled);
                setOpens(e.opens ?? "");
                setCloses(e.closes ?? "");
              }}
            >
              {t("Editar")}
            </button>
          </p>
        ))}
    </details>
  );
}
function MarketForm({
  market,
  data,
  reload,
  admin,
}: {
  market?: Market;
  data: MarketData;
  reload: () => void;
  admin: boolean;
}) {
  const [rules, setRules] = useState<Draft[]>(
    market
      ? data.rules.filter(
          (r) => r.market_id === market.id && !r.participation_id,
        )
      : [draft()],
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setError("");
    setBusy(true);
    try {
      validRules(rules);
      const values = {
        name: String(f.get("name")),
        kind: String(f.get("kind")),
        description: String(f.get("description")),
        locality: String(f.get("locality")),
        address: String(f.get("address")),
        region: String(f.get("region")),
        timezone:
          f.get("region") === "Iparralde" ? "Europe/Paris" : "Europe/Madrid",
        latitude: f.get("publicLatitude")
          ? Number(f.get("publicLatitude"))
          : null,
        longitude: f.get("publicLongitude")
          ? Number(f.get("publicLongitude"))
          : null,
        source_url: String(f.get("source_url")),
        source_key: String(f.get("source_key")),
        source_license: String(f.get("source_license")),
        status: admin ? String(f.get("status")) : "pending",
        categories: f.getAll("category").map(String),
      };
      if (
        data.markets.some(
          (m) =>
            m.id !== market?.id &&
            duplicateMarkets(
              { ...values, source_key: values.source_key || null },
              m,
            ),
        )
      )
        throw Error("Posible mercado duplicado. Revisa los existentes.");
      await marketRpc("uzta_save_market", {
        p_id: market?.id ?? null,
        p_data: values,
        p_rules: rules,
      });
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="uzta-form" onSubmit={submit}>
      <label>
        {t("Nombre")}
        <input
          name="name"
          required
          maxLength={120}
          defaultValue={market?.name}
        />
      </label>
      <label>
        {t("Tipo")}
        <select name="kind" defaultValue={market?.kind ?? "producers"}>
          {marketTypes.map((k) => (
            <option value={k} key={k}>
              {t(marketTypeLabels[k])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Localidad")}
        <input
          name="locality"
          required
          maxLength={100}
          defaultValue={market?.locality}
        />
      </label>
      <label>
        {t("Dirección")}
        <input name="address" maxLength={250} defaultValue={market?.address} />
      </label>
      <label>
        {t("Territorio")}
        <select name="region" defaultValue={market?.region ?? "Iparralde"}>
          {["Iparralde", "Gipuzkoa", "Bizkaia", "Araba", "Navarra"].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label>
        {t("Descripción")}
        <textarea
          name="description"
          maxLength={2000}
          defaultValue={market?.description}
        />
      </label>
      <fieldset>
        <legend>{t("Categorías")}</legend>
        <div className="market-weekdays">
          {[...categories, "Artesanía"].map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                name="category"
                value={c}
                defaultChecked={market?.categories.includes(c)}
              />
              {t(c)}
            </label>
          ))}
        </div>
      </fieldset>
      <Suspense fallback={<p>{t("Cargando mapa…")}</p>}>
        <Location
          context="market"
          initialPosition={
            market?.latitude != null && market.longitude != null
              ? { lat: market.latitude, lng: market.longitude }
              : null
          }
        />
      </Suspense>
      <label>
        {t("Fuente de información")}
        <input
          name="source_url"
          type="url"
          pattern="https://.*"
          defaultValue={market?.source_url ?? ""}
          required={admin}
        />
      </label>
      <label>
        {t("Identificador de origen")}
        <input name="source_key" defaultValue={market?.source_key ?? ""} />
      </label>
      <label>
        {t("Licencia o permiso de reutilización")}
        <input
          name="source_license"
          defaultValue={market?.source_license ?? ""}
          required={admin}
        />
      </label>
      {admin && (
        <label>
          {t("Estado")}
          <select name="status" defaultValue={market?.status ?? "pending"}>
            <option value="pending">{t("Pendiente")}</option>
            <option value="published">{t("Publicado y verificado")}</option>
            <option value="inactive">{t("Inactivo")}</option>
          </select>
        </label>
      )}
      <RuleEditor value={rules} onChange={setRules} />
      {error && (
        <p role="alert">
          {messageText(
            error,
            "No se pudo guardar. Revisa los datos y tus permisos.",
          )}
        </p>
      )}
      <button className="primary" disabled={busy || !config.marketsReady}>
        {t(admin ? "Guardar mercado" : "Enviar propuesta")}
      </button>
    </form>
  );
}
function ParticipationEditor({
  market,
  data,
  reload,
  onSaved,
  onWithdrawn,
}: {
  market: Market;
  data: MarketData;
  reload: () => void;
  onSaved: () => void;
  onWithdrawn: () => void;
}) {
  const { managedFarmId } = useUzta();
  const existing = data.participants.find(
    (p) => p.market_id === market.id && p.producer_id === managedFarmId,
  );
  const [rules, setRules] = useState<Draft[]>(() =>
    existing
      ? data.rules.filter((rule) => rule.participation_id === existing.id)
      : [],
  );
  const [dates, setDates] = useState<string[]>([]);
  const [limit, setLimit] = useState(8);
  const [pickup, setPickup] = useState(existing?.pickup_enabled ?? false);
  const [withdraw, setWithdraw] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const today = localDay();
  const end = addDays(today, 90);
  const upcoming = [
    ...new Map(
      marketOccurrences(data, today, end)
        .filter((occurrence) => occurrence.market.id === market.id)
        .map((occurrence) => [occurrence.day, occurrence] as const),
    ).values(),
  ];
  const planned = new Set(
    existing
      ? marketPresence(data, { ...existing, active: true }, today, end).map(
          (occurrence) => occurrence.day,
        )
      : [],
  );
  const withdrawnDays = new Set(
    existing
      ? data.exceptions
          .filter((e) => e.participation_id === existing.id && e.cancelled)
          .map((e) => e.day)
      : [],
  );
  async function changeAttendance(day: string, cancelled: boolean) {
    if (!existing || busy) return;
    setBusy(true);
    setError("");
    try {
      if (day) {
        await saveMarketException({
          market_id: market.id,
          participation_id: existing.id,
          day,
          cancelled,
          opens: null,
          closes: null,
        });
      } else {
        await marketRpc("uzta_save_market_participation", {
          p_market: market.id,
          p_producer: managedFarmId,
          p_active: !cancelled,
          p_pickup: existing.pickup_enabled,
          p_cutoff: existing.cutoff_minutes,
          p_kind: existing.production_kind,
          p_rules: data.rules.filter(
            (rule) => rule.participation_id === existing.id,
          ),
        });
      }
      setWithdraw(null);
      if (cancelled) onWithdrawn();
      else onSaved();
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const nextRules: Draft[] = [
    ...rules,
    ...upcoming
      .filter(({ day }) => dates.includes(day))
      .map(({ day, opens, closes }) => ({
        frequency: "once" as const,
        starts_on: day,
        ends_on: null,
        weekdays: [],
        ordinal: null,
        opens: opens && closes ? opens : null,
        closes: opens && closes ? closes : null,
      })),
  ];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      validRules(nextRules);
      if (!existing && form.get("own") !== "on")
        throw Error("Solo se admite producción propia, sin reventa.");
      await marketRpc("uzta_save_market_participation", {
        p_market: market.id,
        p_producer: managedFarmId,
        p_active: form.get("active") === "on",
        p_pickup: pickup,
        p_cutoff: Number(form.get("cutoff") ?? existing?.cutoff_minutes ?? 60),
        p_kind: existing?.production_kind ?? "farm",
        p_rules: nextRules,
      });
      onSaved();
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="market-attendance">
      <h3>{market.name}</h3>
      <p className="subtle">
        {[market.address, market.locality].filter(Boolean).join(" · ")}
      </p>
      {existing && (
        <button
          className="text-button"
          type="button"
          disabled={busy}
          onClick={() =>
            existing.active ? setWithdraw("") : void changeAttendance("", false)
          }
        >
          {t(
            existing.active ? "Dejar este mercado" : "Reactivar participación",
          )}
        </button>
      )}
      <form className="uzta-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <legend>{t("¿Qué días estarás?")}</legend>
          {upcoming.length ? (
            <div className="market-attendance-dates">
              {upcoming.slice(0, limit).map(({ day, opens, closes }) => (
                <div className="market-attendance-row" key={day}>
                  <label className="market-attendance-date">
                    <input
                      type="checkbox"
                      checked={planned.has(day) || dates.includes(day)}
                      disabled={planned.has(day) || withdrawnDays.has(day)}
                      onChange={(event) =>
                        setDates(
                          event.target.checked
                            ? [...dates, day]
                            : dates.filter((date) => date !== day),
                        )
                      }
                    />
                    <span>
                      <strong>{pickupDate(day)}</strong>
                      {opens && closes && (
                        <small>
                          {opens} – {closes}
                        </small>
                      )}
                      {planned.has(day) && (
                        <small>
                          {t(
                            existing?.active ? "Ya apuntado" : "Fecha guardada",
                          )}
                        </small>
                      )}
                    </span>
                  </label>
                  {existing?.active && planned.has(day) && (
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setWithdraw(day)}
                    >
                      {t("Desapuntarme")}
                    </button>
                  )}
                  {existing && withdrawnDays.has(day) && (
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => void changeAttendance(day, false)}
                    >
                      {t("Recuperar fecha")}
                    </button>
                  )}
                </div>
              ))}
              {upcoming.length > limit && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setLimit(limit + 8)}
                >
                  {t("Ver más fechas")}
                </button>
              )}
            </div>
          ) : (
            <p>{t("Este mercado aún no tiene fechas próximas publicadas.")}</p>
          )}
        </fieldset>
        <label className="check-label">
          <input
            type="checkbox"
            checked={pickup}
            disabled={busy}
            onChange={(event) => setPickup(event.target.checked)}
          />
          {t("Permitir recogidas en mi puesto")}
        </label>
        {!existing && (
          <label className="check-label">
            <input type="checkbox" name="own" required disabled={busy} />
            {t("Solo se admite producción propia, sin reventa.")}
          </label>
        )}
        <details>
          <summary>{t("Horarios y opciones avanzadas")}</summary>
          <label className="check-label">
            <input
              type="checkbox"
              name="active"
              defaultChecked={existing?.active ?? true}
              disabled={busy}
            />
            {t("Participación activa")}
          </label>
          {pickup && (
            <label>
              {t("Cierre de reservas: minutos antes")}
              <input
                type="number"
                name="cutoff"
                min={0}
                max={10080}
                required
                defaultValue={existing?.cutoff_minutes ?? 60}
                disabled={busy}
              />
            </label>
          )}
          <RuleEditor value={rules} onChange={setRules} />
        </details>
        {error && (
          <p role="alert">
            {messageText(
              error,
              "No se pudo guardar. Revisa los datos y tus permisos.",
            )}
          </p>
        )}
        <button
          className="primary"
          disabled={
            busy ||
            !config.marketsReady ||
            !nextRules.length ||
            nextRules.length > 30
          }
        >
          {t("Guardar participación")}
        </button>
      </form>
      {withdraw !== null && (
        <Modal
          title={t(withdraw ? "Desapuntarme" : "Dejar este mercado")}
          close={() => {
            if (!busy) setWithdraw(null);
          }}
        >
          <p>
            {market.name}
            {withdraw && ` · ${pickupDate(withdraw)}`}
          </p>
          <p>
            {t(
              "Se dejarán de ofrecer nuevas recogidas. Las reservas ya hechas se mantienen.",
            )}
          </p>
          {error && (
            <p role="alert">
              {messageText(
                error,
                "No se pudo guardar. Revisa los datos y tus permisos.",
              )}
            </p>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void changeAttendance(withdraw, true)}
          >
            {t("Confirmar")}
          </button>
        </Modal>
      )}
      {existing && (
        <ExceptionEditor
          market={market.id}
          part={existing.id}
          data={data}
          reload={reload}
        />
      )}
    </section>
  );
}
export function MarketManager({ admin = false }: { admin?: boolean }) {
  useLanguage();
  const state = useMarkets();
  const { data, managedFarmId } = useUzta();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [notice, setNotice] = useState("");
  const allowed = admin ? data.producerAccess?.admin : !!managedFarmId;
  if (!data.sessionActive || !allowed)
    return <p>{t("No tienes permiso para gestionar mercados.")}</p>;
  const market = state.data.markets.find((m) => m.id === selected);
  const matches = state.data.markets.filter(
    (m) =>
      (admin || m.status === "published") &&
      (m.name + " " + m.locality).toLowerCase().includes(query.toLowerCase()),
  );
  if (!admin) {
    const upcoming = state.data.participants
      .filter((p) => p.producer_id === managedFarmId)
      .flatMap((p) =>
        marketPresence(state.data, p, localDay(), addDays(localDay(), 60)),
      )
      .sort((a, b) => a.day.localeCompare(b.day));
    return (
      <div className="markets-page market-manager market-attendance-page">
        <h2>{t("Mis mercados y ferias")}</h2>
        {!config.marketsReady && (
          <p role="status">
            {t("Mercados pendiente de activación. No se han guardado cambios.")}
          </p>
        )}
        {state.error && (
          <p role="alert">
            {messageText(
              state.error,
              "No se pudieron cargar los mercados. Inténtalo de nuevo.",
            )}{" "}
            <button onClick={state.reload}>{t("Reintentar")}</button>
          </p>
        )}
        {state.loading && <SkeletonLines />}
        {notice && <p role="status">{t(notice)}</p>}
        {market ? (
          <>
            <button
              type="button"
              className="text-button"
              onClick={() => setSelected("")}
            >
              {t("Cambiar mercado")}
            </button>
            <ParticipationEditor
              key={market.id}
              market={market}
              data={state.data}
              reload={state.reload}
              onSaved={() => {
                setNotice("Participación guardada");
                setSelected("");
                setQuery("");
              }}
              onWithdrawn={() => {
                setNotice("Participación retirada");
                setSelected("");
                setQuery("");
              }}
            />
          </>
        ) : (
          <>
            <label className="market-search">
              {t("Buscar mercado por nombre o localidad")}
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            {query.trim() &&
              (matches.length ? (
                matches.slice(0, 12).map((m) => (
                  <button
                    type="button"
                    className="market-card"
                    key={m.id}
                    onClick={() => {
                      setSelected(m.id);
                      setNotice("");
                    }}
                  >
                    <span>
                      <strong>{m.name}</strong>
                      <small>{m.locality}</small>
                    </span>
                  </button>
                ))
              ) : (
                <p>{t("No hay mercados para esta selección")}</p>
              ))}
            {!query.trim() && !state.loading && (
              <section>
                <h3>{t("Mis próximos mercados")}</h3>
                {upcoming.length ? (
                  upcoming.slice(0, 12).map((o) => (
                    <button
                      type="button"
                      className="market-card"
                      key={o.key}
                      onClick={() => {
                        setSelected(o.market.id);
                        setNotice("");
                      }}
                    >
                      <span>
                        <strong>{o.market.name}</strong>
                        <small>
                          {pickupDate(o.day)}
                          {o.opens && o.closes
                            ? ` · ${o.opens} – ${o.closes}`
                            : ""}
                        </small>
                      </span>
                    </button>
                  ))
                ) : (
                  <p>{t("Busca un mercado para indicar cuándo estarás.")}</p>
                )}
              </section>
            )}
            <details>
              <summary>{t("Proponer un mercado nuevo")}</summary>
              <MarketForm
                key={"new" + state.data.markets.length}
                data={state.data}
                reload={state.reload}
                admin={false}
              />
            </details>
          </>
        )}
      </div>
    );
  }
  return (
    <div className="markets-page market-manager">
      <h2>{t(admin ? "Administrar mercados" : "Mis mercados")}</h2>
      {!config.marketsReady && (
        <p className="market-notice">
          {t("Mercados pendiente de activación. No se han guardado cambios.")}
        </p>
      )}
      {state.error && (
        <p role="alert">
          {messageText(
            state.error,
            "No se pudieron cargar los mercados. Inténtalo de nuevo.",
          )}{" "}
          <button onClick={state.reload}>{t("Reintentar")}</button>
        </p>
      )}
      {state.loading && <SkeletonLines />}
      <label>
        {t("Buscar mercado por nombre o localidad")}
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <label>
        {t("Selecciona un mercado")}
        <select value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">{t("Selecciona un mercado")}</option>
          {matches.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {m.locality}{" "}
              {m.status !== "published" ? t("Pendiente") : ""}
            </option>
          ))}
        </select>
      </label>
      {market && (
        <>
          <MarketForm
            key={market.id}
            market={market}
            data={state.data}
            reload={state.reload}
            admin
          />
          <ExceptionEditor
            market={market.id}
            part={null}
            data={state.data}
            reload={state.reload}
          />
          <h3>{t("Participaciones")}</h3>
          {state.data.participants
            .filter((p) => p.market_id === market.id)
            .map((p) => (
              <div className="market-card" key={p.id}>
                <span>
                  {data.farms.find((f) => f.id === p.producer_id)?.name ??
                    t("Vendedor")}{" "}
                  · {t(p.active ? "Activo" : "Inactivo")}
                </span>
                <button
                  disabled={!config.marketsReady}
                  onClick={async () => {
                    setNotice("");
                    try {
                      const { cloudClient } =
                        await import("../lib/cloud-client");
                      const r = await cloudClient()
                        .from("uzta_market_participations")
                        .update({ active: !p.active })
                        .eq("id", p.id);
                      if (r.error) throw r.error;
                      state.reload();
                    } catch {
                      setNotice(
                        "No se pudo guardar. Revisa los datos y tus permisos.",
                      );
                    }
                  }}
                >
                  {t(p.active ? "Desactivar" : "Activar")}
                </button>
              </div>
            ))}
        </>
      )}
      {admin && (
        <details>
          <summary>{t("Importación del catálogo verificado")}</summary>
          <p>
            {t(
              "Se importan como propuestas. No se sobrescriben mercados existentes ni se publican automáticamente.",
            )}
          </p>
          {initialMarkets
            .filter((m) => m.review_status === "verified")
            .map((m) => (
              <p key={m.data.source_key}>
                <a href={m.data.source_url} target="_blank" rel="noreferrer">
                  {m.data.name} · {m.data.locality}
                </a>
              </p>
            ))}
          <small>
            {t("Coordenadas OSM: © OpenStreetMap contributors · ODbL 1.0")}
          </small>
          <button
            disabled={!config.marketsReady}
            onClick={async () => {
              try {
                for (const m of initialMarkets) {
                  if (m.review_status !== "verified") continue;
                  if (
                    state.data.markets.some(
                      (x) => x.source_key === m.data.source_key,
                    )
                  )
                    continue;
                  await marketRpc("uzta_save_market", {
                    p_id: null,
                    p_data: m.data,
                    p_rules: m.rules,
                  });
                }
                state.reload();
              } catch (e) {
                setNotice((e as Error).message);
              }
            }}
          >
            {t("Importar catálogo como propuestas")}
          </button>
        </details>
      )}
      {notice && (
        <p role="alert">
          {messageText(
            notice,
            "No se pudo guardar. Revisa los datos y tus permisos.",
          )}
        </p>
      )}
      <details>
        <summary>
          {t(admin ? "Crear mercado" : "Proponer un mercado nuevo")}
        </summary>
        <MarketForm
          key={"new" + state.data.markets.length}
          data={state.data}
          reload={state.reload}
          admin={admin}
        />
      </details>
    </div>
  );
}
