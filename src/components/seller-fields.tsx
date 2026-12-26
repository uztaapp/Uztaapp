import { t } from "../lib/language";
import type { SellerType } from "../lib/sellers";
export function SellerFields({
  value,
  onChange,
  enabled,
  locked = false,
  lockedReason,
}: {
  value: SellerType | "";
  onChange: (value: SellerType | "") => void;
  enabled: boolean;
  locked?: boolean;
  lockedReason?: string;
}) {
  return (
    <>
      <label>
        {t("Tipo de vendedor")}
        <select
          name="sellerType"
          value={value}
          onChange={(e) => {
            if (!locked) onChange(e.target.value as SellerType);
          }}
          required={enabled && !locked}
          disabled={!enabled || locked}
        >
          <option value="">{t("Elige el tipo de vendedor")}</option>
          <option value="professional">{t("Agricultor profesional")}</option>
          <option value="private">{t("Particular")}</option>
        </select>
      </label>
      {locked && lockedReason && <p role="note">{lockedReason}</p>}
      {!enabled && (
        <p>{t("Tipos de vendedor pendientes de activar en Supabase.")}</p>
      )}
      {value === "private" && (
        <p>
          {t(
            "Usa un nombre público y una localidad. No escribas tu domicilio en la descripción. El mapa publicará solo una zona aproximada.",
          )}
        </p>
      )}
    </>
  );
}
