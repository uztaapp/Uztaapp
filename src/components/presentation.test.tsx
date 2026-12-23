import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Photo, LoadingPhoto } from "./presentation";

const createSignedUrls = vi.hoisted(() => vi.fn());
vi.mock("../lib/cloud-client", () => ({
  cloudClient: () => ({ storage: { from: () => ({ createSignedUrls }) } }),
}));

afterEach(() => {
  cleanup();
  createSignedUrls.mockReset();
  vi.restoreAllMocks();
});

test("the skeleton covers the image until load and resets when the source changes", () => {
  const onLoad = vi.fn();
  const { rerender } = render(
    <LoadingPhoto src="/first.webp" alt="Manzanas" onLoad={onLoad} />,
  );
  const image = screen.getByAltText("Manzanas");
  expect(image.parentElement?.tagName).toBe("SPAN");
  expect(image.parentElement).toHaveClass("photo-skeleton");
  expect(image).toHaveStyle({ opacity: "0" });
  fireEvent.load(image);
  expect(onLoad).toHaveBeenCalledOnce();
  expect(image).toHaveStyle({ opacity: "1" });
  expect(image.parentElement).not.toHaveClass("photo-skeleton");
  rerender(<LoadingPhoto src="/second.webp" alt="Manzanas" />);
  expect(image).toHaveStyle({ opacity: "0" });
  expect(image.parentElement).toHaveClass("photo-skeleton");
});

test("a completed browser-cached image is visible without waiting for another load event", () => {
  vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(
    320,
  );
  render(<LoadingPhoto src="/cached.webp" alt="Kiwi" />);
  const image = screen.getByAltText("Kiwi");
  expect(image).toHaveStyle({ opacity: "1" });
  expect(image.parentElement).not.toHaveClass("photo-skeleton");
});

test("a failed signed photo is signed once before showing the named placeholder", async () => {
  const path = [
    "00000000-0000-4000-8000-000000000001",
    "00000000-0000-4000-8000-000000000010",
    "00000000-0000-4000-8000-000000000020",
    "00000000-0000-4000-8000-000000000030.webp",
  ].join("/");
  const source = `https://abgysktjctrxfkcejjwu.supabase.co/storage/v1/object/sign/uzta-product-photos/${path}`;
  const expired = `${source}?token=expired`;
  const renewed = `${source}?token=renewed`;
  createSignedUrls.mockResolvedValue({ data: [{ path, signedUrl: renewed }] });
  render(<Photo crop={[0, 0, 0, 0]} label="Manzanas" src={expired} />);
  const first = screen.getByAltText("Manzanas");
  fireEvent.error(first);
  fireEvent.error(first);
  await waitFor(() =>
    expect(screen.getByAltText("Manzanas")).toHaveAttribute("src", renewed),
  );
  fireEvent.error(screen.getByAltText("Manzanas"));
  expect(screen.getByRole("img", { name: /Manzanas/ })).toHaveTextContent(
    "Manzanas",
  );
  expect(createSignedUrls).toHaveBeenCalledExactlyOnceWith([path], 900);
});
