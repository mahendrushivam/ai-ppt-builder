import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { MockAiBadge } from "../MockAiBadge";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("shows a badge only while AI_MODE=mock", () => {
  vi.stubEnv("AI_MODE", "mock");
  const { unmount } = render(<MockAiBadge />);
  expect(screen.getByText("Mock AI · canned responses")).toBeInTheDocument();
  unmount();

  vi.stubEnv("AI_MODE", "live");
  render(<MockAiBadge />);
  expect(screen.queryByText("Mock AI · canned responses")).not.toBeInTheDocument();
});
