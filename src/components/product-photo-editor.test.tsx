import React, { useState } from "react";
import { test, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
  act,
} from "@testing-library/react";
import { ProductPhotoEditor } from "./product-photo-editor";
import { seedStore, transition, storeSchema } from "../lib/local-model";
import { productPhotoSchema } from "../lib/product-photo";
const optimizer = vi.hoisted(() => vi.fn());
vi.mock("../lib/image-optimize", () => ({ optimizeImage: optimizer }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const PHOTO = "data:image/webp;base64,cGl4ZWxz";

test("new publication waits for the producer to choose camera or gallery", () => {
  const openPicker = vi
    .spyOn(HTMLInputElement.prototype, "click")
    .mockImplementation(() => {});
  try {
    render(
      <ProductPhotoEditor
        publication
        product={{ name: "", crop: [0, 0, 0, 0] }}
        onChange={vi.fn()}
        onPending={vi.fn()}
      />,
    );
    const camera = screen.getByLabelText("Hacer foto", { selector: "input" });
    const gallery = screen.getByLabelText("Elegir fotografía", {
      selector: "input",
    });
    expect(openPicker).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Hacer una foto" }));
    expect(openPicker.mock.instances).toEqual([camera]);
    openPicker.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Elegir una imagen" }));
    expect(openPicker.mock.instances).toEqual([gallery]);
    expect(gallery).not.toHaveAttribute("capture");
  } finally {
    openPicker.mockRestore();
  }
});
test.each([
  { label: "Foto del productor", galleryLabel: "Foto del productor" },
  { label: undefined, galleryLabel: "Elegir portada" },
])(
  "shop photos use camera and gallery buttons without a visible file field",
  ({ label, galleryLabel }) => {
    render(
      <ProductPhotoEditor
        cover
        label={label}
        product={seedStore().products[0]}
        onChange={vi.fn()}
        onPending={vi.fn()}
      />,
    );
    const camera = screen.getByLabelText("Hacer foto", { selector: "input" });
    const gallery = screen.getByLabelText(galleryLabel, { selector: "input" });
    expect(camera).not.toBeVisible();
    expect(gallery).not.toBeVisible();
    const openCamera = vi.spyOn(camera, "click");
    const openGallery = vi.spyOn(gallery, "click");
    fireEvent.click(screen.getByRole("button", { name: "Hacer foto" }));
    fireEvent.click(screen.getByRole("button", { name: "Galería" }));
    expect(openCamera).toHaveBeenCalledOnce();
    expect(openGallery).toHaveBeenCalledOnce();
  },
);
function Editor() {
  const [product, setProduct] = useState(seedStore().products[0]);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <ProductPhotoEditor
        product={product}
        onChange={(photo) => setProduct((p) => ({ ...p, photo }))}
        onPending={setBusy}
      />
      <output>
        {product.photo === null ? "Sin imagen" : (product.photo ?? "Original")}
      </output>
      <button disabled={busy}>Guardar prueba</button>
    </>
  );
}
test("processed selection is previewed and can be removed before saving", async () => {
  optimizer.mockResolvedValue({
    full: new Blob(["pixels"], { type: "image/webp" }),
  });
  render(<Editor />);
  fireEvent.change(screen.getByLabelText("Elegir fotografía"), {
    target: { files: [new File(["raw"], "foto.jpg", { type: "image/jpeg" })] },
  });
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Guardar prueba" }),
    ).not.toBeDisabled(),
  );
  expect(screen.getByRole("img")).toHaveAttribute("src", PHOTO);
  fireEvent.click(screen.getByRole("button", { name: "Retirar fotografía" }));
  expect(screen.getByRole("status")).toHaveTextContent("Sin imagen");
});

test("camera uses the shared optimizer, permits retakes and keeps gallery independent", async () => {
  optimizer.mockResolvedValue({
    full: new Blob(["pixels"], { type: "image/webp" }),
  });
  render(<Editor />);
  const camera = screen.getByLabelText("Hacer foto", { selector: "input" });
  expect(camera).toHaveAttribute("capture", "environment");
  expect(screen.getByLabelText("Elegir fotografía")).not.toHaveAttribute(
    "capture",
  );
  const file = new File(["camera"], "camera.jpg", { type: "image/jpeg" });
  for (let i = 0; i < 2; i++) {
    fireEvent.change(camera, { target: { files: [file] } });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Guardar prueba" }),
      ).not.toBeDisabled(),
    );
  }
  expect(optimizer).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("img")).toHaveAttribute("src", PHOTO);
  fireEvent.change(camera, { target: { files: [] } });
  expect(optimizer).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("img")).toHaveAttribute("src", PHOTO);
});
test("processing failure preserves the original and allows saving other fields", async () => {
  optimizer.mockRejectedValueOnce(Error("La foto no es válida."));
  render(<Editor />);
  fireEvent.change(screen.getByLabelText("Elegir fotografía"), {
    target: { files: [new File(["bad"], "bad.jpg", { type: "image/jpeg" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("no es válida");
  expect(screen.getByRole("status")).toHaveTextContent("Original");
  expect(
    screen.getByRole("button", { name: "Guardar prueba" }),
  ).not.toBeDisabled();
});
test("closing while processing ignores its late result and releases the form lock", async () => {
  let finish: (v: any) => void = () => {};
  optimizer.mockImplementationOnce(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const changed = vi.fn(),
    pending = vi.fn();
  const view = render(
    <ProductPhotoEditor
      product={seedStore().products[0]}
      onChange={changed}
      onPending={pending}
    />,
  );
  fireEvent.change(screen.getByLabelText("Elegir fotografía"), {
    target: { files: [new File(["raw"], "foto.jpg", { type: "image/jpeg" })] },
  });
  view.unmount();
  await act(async () => {
    finish({ full: new Blob(["pixels"], { type: "image/webp" }) });
  });
  expect(changed).not.toHaveBeenCalled();
  expect(pending).toHaveBeenLastCalledWith(false);
});
test("photo persists with product edits and old saves remain compatible", () => {
  const data = seedStore();
  expect(storeSchema.safeParse(data).success).toBe(true);
  const next = transition(data, {
    type: "product",
    value: { ...data.products[0], photo: PHOTO },
  });
  expect(
    storeSchema.parse(JSON.parse(JSON.stringify(next))).products[0].photo,
  ).toBe(PHOTO);
  expect(
    productPhotoSchema.safeParse("https://foreign.example/photo.jpg").success,
  ).toBe(false);
  expect(
    productPhotoSchema.safeParse("data:image/svg+xml;base64,AAAA").success,
  ).toBe(false);
});
