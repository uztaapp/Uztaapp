import { Minus, Plus } from "lucide-react";
import { t } from "../lib/language";
import type { Product } from "../lib/local-model";
import "./quantity-stepper.css";

export type QuantityStepperProps = {
  name: string;
  quantity: number;
  unit?: Product["unit"];
  canReduce: boolean;
  canIncrease: boolean;
  onReduce: () => void;
  onIncrease: () => void;
  collapseWhenZero?: boolean;
  increaseLabel?: string;
  labelOutput?: boolean;
  className?: string;
  reduceClassName?: string;
  increaseClassName?: string;
};

export function QuantityStepper({
  name,
  quantity,
  unit,
  canReduce,
  canIncrease,
  onReduce,
  onIncrease,
  collapseWhenZero = false,
  increaseLabel,
  labelOutput = false,
  className = "",
  reduceClassName = "",
  increaseClassName = "",
}: QuantityStepperProps) {
  const groupLabel = t("Cantidad de") + " " + name;
  const showQuantity = !collapseWhenZero || quantity > 0;
  const valueText = unit ? `${quantity} ${t(unit)}` : `${quantity}`;
  return (
    <div
      className={className ? `quantity-stepper ${className}` : "quantity-stepper"}
      role="group"
      aria-label={groupLabel}
    >
      {showQuantity && (
        <>
          <button
            type="button"
            className={
              reduceClassName
                ? `quantity-stepper-button quantity-stepper-reduce ${reduceClassName}`
                : "quantity-stepper-button quantity-stepper-reduce"
            }
            aria-label={t("Reducir") + " " + name}
            disabled={!canReduce}
            onClick={onReduce}
          >
            <Minus size={16} aria-hidden="true" />
          </button>
          <output
            aria-live={labelOutput ? "polite" : undefined}
            aria-label={labelOutput ? groupLabel : undefined}
          >
            {valueText}
          </output>
        </>
      )}
      <button
        type="button"
        className={
          increaseClassName
            ? `quantity-stepper-button quantity-stepper-increase ${increaseClassName}`
            : "quantity-stepper-button quantity-stepper-increase"
        }
        aria-label={increaseLabel ?? t("Aumentar") + " " + name}
        disabled={!canIncrease}
        onClick={onIncrease}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
