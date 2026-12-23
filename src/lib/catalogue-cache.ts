import { z } from "zod";
import { farmSchema, productSchema } from "./local-model";

const key = "uzta.public-catalogue.v1";
const catalogueSchema = z.object({
  farms: z.array(
    farmSchema.pick({
      id: true,
      name: true,
      nameLanguage: true,
      location: true,
      description: true,
      descriptionLanguage: true,
      ecological: true,
      sellerType: true,
      position: true,
      distance: true,
      euskoNotes: true,
      euskoDigital: true,
    }),
  ),
  products: z.array(
    productSchema.pick({
      id: true,
      farmId: true,
      name: true,
      description: true,
      priceCents: true,
      unit: true,
      stock: true,
      availability: true,
      expectedAvailableOn: true,
      category: true,
      crop: true,
      featured: true,
      active: true,
    }),
  ),
});
type Catalogue = z.input<typeof catalogueSchema>;

export function cacheCatalogue(catalogue: Catalogue) {
  try {
    localStorage.setItem(key, JSON.stringify(catalogueSchema.parse(catalogue)));
  } catch {
    // Storage may be disabled or full. The live catalogue remains available.
  }
}

export function readCachedCatalogue() {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const cached = catalogueSchema.parse(JSON.parse(raw));
    return {
      farms: cached.farms.map((farm) => ({ ...farm, slots: [] })),
      products: cached.products,
    };
  } catch {
    return null;
  }
}
