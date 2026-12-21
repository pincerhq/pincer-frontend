/**
 * The user settings panel is a chunk of its own, loaded on first open. When it
 * cannot be loaded (a tab older than the last deploy, no network) the page it
 * was opened from stays up, says so, and tries again on the next open.
 */
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LazySettingsPanel } from "@/components/account/LazySettingsPanel";
import { Toaster } from "@/components/ui/toaster";
import { useSession } from "@/stores/session";

const chunk = vi.hoisted(() => ({ missing: true, requests: 0 }));

vi.mock("@/components/account/SettingsPanel", () => {
  chunk.requests += 1;
  if (chunk.missing) throw new Error("Failed to fetch dynamically imported module");
  return { SettingsPanel: ({ open }: { open: boolean }) => (open ? <div role="dialog">the panel</div> : null) };
});

function Host() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(true)}>
        open panel
      </button>
      <LazySettingsPanel open={open} onOpenChange={setOpen} />
      <Toaster />
    </>
  );
}

beforeEach(() => {
  useSession.setState({ locale: "en" });
});

it("keeps the page up when the panel cannot be loaded, and tries again on the next open", async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  render(<Host />);
  const button = screen.getByRole("button", { name: "open panel" });

  await user.click(button);
  expect(await screen.findByText("My settings could not be loaded. Please reload the page and try again.")).toBeInTheDocument();
  expect(button).toBeInTheDocument();
  await waitFor(() => expect(button).toHaveAttribute("aria-expanded", "false"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(chunk.requests).toBe(1);

  chunk.missing = false;
  await user.click(button);
  expect(await screen.findByRole("dialog")).toHaveTextContent("the panel");
  expect(chunk.requests).toBe(2);
});
