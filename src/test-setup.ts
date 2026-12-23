import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";
window.scrollTo = vi.fn();
// jsdom does not implement native modal-dialog lifecycle.
HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute("open", "");
};
HTMLDialogElement.prototype.close = function () {
  this.removeAttribute("open");
};
