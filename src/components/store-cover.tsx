import type { Farm } from "../lib/local-model";
import { Photo } from "./presentation";

export function StoreCover({
  farm,
  crop,
  label,
  priority = false,
}: {
  farm: Farm;
  crop: number[];
  label: string;
  priority?: boolean;
}) {
  const src = farm.cover === null ? undefined : (farm.cover ?? farm.coverUrl);
  return (
    <Photo
      src={src}
      crop={farm.coverPath && !src ? [0, 0, 0, 0] : crop}
      label={label}
      priority={priority}
    />
  );
}
