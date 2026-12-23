import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { LoadFeedback } from "./route-loading";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("a slow request offers an inline retry after five seconds", () => {
  vi.useFakeTimers();
  const retry = vi.fn();
  const { rerender } = render(<LoadFeedback loading retry={retry} />);
  act(() => vi.advanceTimersByTime(4999));
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  act(() => vi.advanceTimersByTime(1));
  expect(
    screen.getByText("Esto está tardando más de lo normal"),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.queryByText("Esto está tardando más de lo normal")).toBeNull();
  rerender(<LoadFeedback loading={false} error="Sin conexión" retry={retry} />);
  expect(screen.getByText("Sin conexión")).toBeInTheDocument();
  expect(screen.queryByRole("alert")).toBeNull();
});
