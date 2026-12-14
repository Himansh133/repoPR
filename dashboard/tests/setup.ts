import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  history.replaceState(null, "", "/ui/");
  vi.unstubAllGlobals();
});
