import { createContext, useContext } from "react";
import type { Product } from "../lib/local-model";

export const DEMO_ICON_BY_CATEGORY: Record<Product["category"], string> = {
  Verduras: "/brand/icons/vegetables.png",
  Frutas: "/brand/icons/fruit.png",
  Huevos: "/brand/icons/eggs.png",
  Lácteos: "/brand/icons/dairy.png",
  Pan: "/brand/icons/bread.png",
  Carne: "/brand/icons/meat.png",
  Aves: "/brand/icons/poultry.png",
  Miel: "/brand/icons/honey.png",
  Aceite: "/brand/icons/oil.png",
  Vino: "/brand/icons/wine.png",
  Conservas: "/brand/icons/preserves.png",
  Plantas: "/brand/icons/plants.png",
  Flores: "/brand/icons/flowers.png",
  Otros: "/brand/icons/other.png",
};

/** Exact verified crops from /public/images/uzta-reference.png (1536x1024). */
export const DEMO_REFERENCE_CROPS = {
  tomates: [25, 328, 111, 75],
  zanahorias: [186, 327, 113, 100],
  huevos: [25, 513, 110, 100],
  lechuga: [186, 513, 111, 100],
  patatas: [382, 849, 62, 38],
  queso: [1057, 703, 35, 36],
  cover: [469, 103, 176, 103],
  avatar: [383, 184, 78, 82],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type DemoAssetsValue = {
  active: boolean;
  iconForLabel: (label: string) => string | undefined;
  productIconById: Record<string, string>;
  farmCoverCropById: Record<string, readonly [number, number, number, number]>;
  farmAvatarCropById: Record<string, readonly [number, number, number, number]>;
};

export const DemoAssetsContext = createContext<DemoAssetsValue | null>(null);

export function useDemoAssets(): DemoAssetsValue | null {
  return useContext(DemoAssetsContext);
}
