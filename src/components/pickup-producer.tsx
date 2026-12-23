import type { Farm } from "../lib/local-model";
import { Photo } from "./presentation";
import "./pickup-producer.css";
export function PickupProducer({
  farm,
  name,
  demo,
}: {
  farm?: Farm;
  name: string;
  demo: boolean;
}) {
  return (
    <div className="pickup-producer">
      <Photo
        label=""
        src={farm?.cover ?? farm?.coverUrl ?? farm?.avatar ?? farm?.avatarUrl}
        crop={demo ? [480, 105, 170, 110] : [0, 0, 0, 0]}
      />
      <strong
        lang={(farm?.name === name ? farm.nameLanguage : undefined) ?? ""}
        translate="no"
      >
        {name}
      </strong>
    </div>
  );
}
