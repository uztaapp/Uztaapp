import { capitalizeProductName } from "./product-name";
import { z } from "zod";
import { categories } from "./local-model";
import { cloudClient } from "./cloud-client";
import { currentLanguage } from "./language";
export const suggestionSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  category: z.enum(categories),
  confidence: z.number().min(0.65).max(1),
});
export type ProductSuggestion = z.infer<typeof suggestionSchema>;
export async function identifyProduct(
  photo: string,
  farmId: string,
  signal: AbortSignal,
) {
  const { data, error } = await cloudClient().auth.getSession();
  if (error || !data.session)
    throw Error("Inicia sesión como productor para usar la IA.");
  const { data: result, error: invocationError } =
    await cloudClient().functions.invoke("identify-product", {
      signal,
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: { photo, farmId, language: currentLanguage() },
    });
  const status =
    invocationError?.context instanceof Response
      ? invocationError.context.status
      : undefined;
  if (status === 503)
    throw Error(
      "La IA de Google todavía no está configurada. Puedes completar el producto manualmente.",
    );
  if (status === 422)
    throw Error(
      "No se reconoce un único producto con suficiente claridad. Prueba otra foto o completa los datos manualmente.",
    );
  if (invocationError)
    throw Error(
      "No se pudo analizar la foto. Puedes reintentar o completar el producto manualmente.",
    );
  try {
    const suggestion = suggestionSchema.parse(result);
    return {
      ...suggestion,
      name: capitalizeProductName(suggestion.name, currentLanguage()),
    };
  } catch {
    throw Error(
      "No se pudo analizar la foto. Puedes reintentar o completar el producto manualmente.",
    );
  }
}
