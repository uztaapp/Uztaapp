import {
  currentLanguage,
  languages,
  useLanguage,
  useLanguagePreference,
  setLanguage,
  t,
} from "../lib/language";
import { Globe2 } from "lucide-react";

export function LanguageSelector() {
  useLanguage();
  const preference = useLanguagePreference();
  return (
    <span className="language-control">
      <Globe2 size={15} aria-hidden="true" />
      <span aria-hidden="true">{currentLanguage().toUpperCase()}</span>
      <select
        className="header-language"
        aria-label={t("Idioma de la interfaz")}
        value={preference}
        onChange={(event) => setLanguage(event.target.value)}
      >
        <option value="auto">{t("Automático")}</option>
        {languages.map(({ code, name }) => (
          <option key={code} value={code} lang={code} translate="no">
            {name}
          </option>
        ))}
      </select>
    </span>
  );
}
