import { expect, test } from "vitest";
import { welcomeExampleDate } from "./welcome-date";

test.each([
  ["2026-11-13T10:00:00Z", "2026-11-14"],
  ["2026-11-20T10:00:00Z", "2026-11-21"],
  ["2026-11-12T23:30:00Z", "2026-11-14"],
  ["2026-12-31T10:00:00Z", "2027-01-01"],
  ["2026-03-28T23:30:00Z", "2026-03-30"],
  ["2026-10-24T22:30:00Z", "2026-10-26"],
])("demo date stays in the future at %s", (now, expected) => {
  expect(welcomeExampleDate(new Date(now))).toBe(expected);
});
