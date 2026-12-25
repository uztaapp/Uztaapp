import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { OrderReply } from "./order-reply";
import { setLanguage, t, type Language } from "../lib/language";

const db = vi.hoisted(() => ({
  selectResult: { data: null as { body: string } | null, error: null as unknown },
  insertFn: vi.fn(),
}));

vi.mock("../lib/cloud-client", () => ({
  cloudClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => db.selectResult,
        }),
      }),
      insert: db.insertFn,
    }),
  }),
}));

beforeEach(() => {
  localStorage.clear();
  setLanguage("es");
  db.selectResult = { data: null, error: null };
  db.insertFn.mockReset();
});

afterEach(() => {
  cleanup();
  setLanguage("es");
});

test("seller reply prevents double submit, shows immutability note, and confirms send", async () => {
  let resolveInsert: (v: { error: unknown }) => void = () => {};
  db.insertFn.mockImplementation(
    () =>
      new Promise<{ error: unknown }>((resolve) => {
        resolveInsert = resolve;
      }),
  );
  render(<OrderReply orderId="order-1" canReply userId="seller-1" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Responder al comprador" }),
  );
  expect(
    screen.getByText("No se podrá editar después de enviar."),
  ).toBeInTheDocument();
  const textarea = screen.getByLabelText("Respuesta al comprador");
  fireEvent.change(textarea, { target: { value: "Estaremos a las 10:00" } });
  expect(screen.getByText("21 / 1000")).toBeInTheDocument();

  const submit = screen.getByRole("button", { name: "Enviar respuesta" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  await waitFor(() => expect(db.insertFn).toHaveBeenCalledTimes(1));
  expect(db.insertFn).toHaveBeenCalledWith({
    order_id: "order-1",
    body: "Estaremos a las 10:00",
  });
  await act(async () => resolveInsert({ error: null }));
  expect(await screen.findByText("Respuesta enviada.")).toBeInTheDocument();
  expect(screen.getByText("Estaremos a las 10:00")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Responder al comprador" })).toBeNull();
});

test("conflict 23505 reloads existing reply without overwriting", async () => {
  db.selectResult = { data: null, error: null };
  db.insertFn.mockImplementationOnce(async () => {
    db.selectResult = { data: { body: "Respuesta previa" }, error: null };
    return { error: { code: "23505" } };
  });
  render(<OrderReply orderId="order-2" canReply userId="seller-1" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Responder al comprador" }),
  );
  fireEvent.change(screen.getByLabelText("Respuesta al comprador"), {
    target: { value: "Intento duplicado" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));
  expect(await screen.findByText("Respuesta previa")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Ya existía una respuesta guardada. Se muestra la respuesta actual.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText("Intento duplicado")).toBeNull();
});

test("buyer sees Nueva respuesta badge once per device for an unseen reply", async () => {
  db.selectResult = { data: { body: "Te lo guardamos fresco" }, error: null };
  const first = render(
    <OrderReply orderId="order-3" canReply={false} userId="buyer-1" />,
  );
  expect(await screen.findByText("Nueva respuesta")).toBeInTheDocument();
  expect(screen.getByText("Te lo guardamos fresco")).toBeInTheDocument();
  first.unmount();

  render(<OrderReply orderId="order-3" canReply={false} userId="buyer-1" />);
  await waitFor(() =>
    expect(screen.getByText("Te lo guardamos fresco")).toBeInTheDocument(),
  );
  expect(screen.queryByText("Nueva respuesta")).toBeNull();
});

test.each(["es", "fr", "eu", "en"])(
  "order reply feedback labels are translated in %s",
  (language) => {
    setLanguage(language as Language);
    for (const key of [
      "Nueva respuesta",
      "Respuesta enviada.",
      "Ya existía una respuesta guardada. Se muestra la respuesta actual.",
      "No se podrá editar después de enviar.",
    ]) {
      const value = t(key);
      expect(value).toBeTruthy();
      if (language !== "es") expect(value).not.toBe(key);
    }
  },
);
