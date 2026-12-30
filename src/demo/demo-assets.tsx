import { createContext, useContext } from "react";
import type { Product } from "../lib/local-model";
import aceitePhoto from "../assets/images/demo_aceite_1798638607969.jpg";
import avesPhoto from "../assets/images/demo_aves_1798638574445.jpg";
import carnePhoto from "../assets/images/demo_carne_1798638575096.jpg";
import conservasPhoto from "../assets/images/demo_conservas_1798638609781.jpg";
import floresPhoto from "../assets/images/demo_flores_1798638610372.jpg";
import frutasPhoto from "../assets/images/demo_frutas_1798638573745.jpg";
import huevosPhoto from "../assets/images/demo_huevos_1798638609047.jpg";
import lacteosPhoto from "../assets/images/demo_lacteos_1798638574237.jpg";
import mielPhoto from "../assets/images/demo_miel_1798638573753.jpg";
import otrosPhoto from "../assets/images/demo_otros_1798638610084.jpg";
import panPhoto from "../assets/images/demo_pan_1798638574467.jpg";
import plantasPhoto from "../assets/images/demo_plantas_1798638609096.jpg";
import verdurasPhoto from "../assets/images/demo_verduras_1798638608344.jpg";
import vinoPhoto from "../assets/images/demo_vino_1798638610552.jpg";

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

/** Self-hosted generic editorial farm photographs bundled by Vite for /demo only. */
export const DEMO_PHOTO_BY_CATEGORY: Record<Product["category"], string> = {
  Verduras: verdurasPhoto,
  Frutas: frutasPhoto,
  Huevos: huevosPhoto,
  Lácteos: lacteosPhoto,
  Pan: panPhoto,
  Carne: carnePhoto,
  Aves: avesPhoto,
  Miel: mielPhoto,
  Aceite: aceitePhoto,
  Vino: vinoPhoto,
  Conservas: conservasPhoto,
  Plantas: plantasPhoto,
  Flores: floresPhoto,
  Otros: otrosPhoto,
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
  photoForLabel?: (label: string) => string | undefined;
  iconForLabel: (label: string) => string | undefined;
  productIconById: Record<string, string>;
  farmCoverCropById: Record<string, readonly [number, number, number, number]>;
  farmAvatarCropById: Record<string, readonly [number, number, number, number]>;
};

export const DemoAssetsContext = createContext<DemoAssetsValue | null>(null);

export function useDemoAssets(): DemoAssetsValue | null {
  return useContext(DemoAssetsContext);
}
