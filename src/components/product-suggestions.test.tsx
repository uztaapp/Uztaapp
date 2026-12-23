import { act, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ProductSuggestions } from "./product-suggestions";
const identify = vi.hoisted(() => vi.fn());
vi.mock("../lib/product-identification", () => ({ identifyProduct: identify }));
vi.mock("../lib/recognition-photo", () => ({
  recognitionPhoto: async (file: File) => file.name,
}));
test("automatically analyzes, ignores stale responses, and falls back on failure", async () => {
  let stale: (value: unknown) => void = () => {};
  identify.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        stale = resolve;
      }),
  );
  identify.mockResolvedValueOnce({
    name: "Poires",
    category: "Frutas",
    confidence: 0.95,
  });
  identify.mockRejectedValueOnce(Error("provider unavailable"));
  const apply = vi.fn();
  const view = (name: string) => (
    <ProductSuggestions
      photo={new File(["pixels"], name)}
      farmId="farm"
      onApply={apply}
    />
  );
  const { rerender } = render(view("old"));
  await waitFor(() => expect(identify).toHaveBeenCalledTimes(1));
  rerender(view("new"));
  await waitFor(() => expect(apply).toHaveBeenCalledOnce());
  await act(async () =>
    stale({ name: "Old", category: "Otros", confidence: 1 }),
  );
  expect(apply).toHaveBeenCalledTimes(1);
  rerender(view("unavailable"));
  await screen.findByText(/Puedes completar el producto manualmente/);
  expect(apply).toHaveBeenCalledWith({
    name: "Poires",
    category: "Frutas",
    confidence: 0.95,
  });
});
