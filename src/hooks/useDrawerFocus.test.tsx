import { act, renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useDrawerFocus } from "./useDrawerFocus";

function renderDrawer(initialOpen = false) {
  const onClose = vi.fn();
  const { result, rerender } = renderHook(
    ({ open }) => useDrawerFocus(open, onClose),
    { initialProps: { open: initialOpen } },
  );
  return { result, rerender, onClose };
}

describe("useDrawerFocus", () => {
  it("moves focus to the first focusable element in the drawer when opened", () => {
    const drawer = document.createElement("aside");
    drawer.innerHTML = `
      <button class="close">Close</button>
      <a href="/">Home</a>
    `;
    document.body.appendChild(drawer);
    const { result, rerender } = renderDrawer(false);
    result.current.current = drawer;

    const trigger = document.createElement("button");
    trigger.id = "trigger";
    document.body.appendChild(trigger);
    trigger.focus();

    act(() => rerender({ open: true }));
    const closeButton = drawer.querySelector<HTMLButtonElement>(".close")!;
    expect(document.activeElement).toBe(closeButton);

    document.body.removeChild(drawer);
    document.body.removeChild(trigger);
  });

  it("returns focus to the previously focused element when closed", () => {
    const drawer = document.createElement("aside");
    drawer.innerHTML = `<button class="close">Close</button>`;
    document.body.appendChild(drawer);
    const trigger = document.createElement("button");
    trigger.id = "trigger";
    document.body.appendChild(trigger);

    const { result, rerender } = renderDrawer(false);
    result.current.current = drawer;
    trigger.focus();
    act(() => rerender({ open: true }));

    act(() => rerender({ open: false }));
    expect(document.activeElement).toBe(trigger);

    document.body.removeChild(drawer);
    document.body.removeChild(trigger);
  });

  it("closes the drawer on Escape and calls onClose", async () => {
    const drawer = document.createElement("aside");
    drawer.innerHTML = `<button class="close">Close</button>`;
    document.body.appendChild(drawer);
    const user = userEvent.setup();
    const { result, rerender, onClose } = renderDrawer(false);
    result.current.current = drawer;
    act(() => rerender({ open: true }));

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);

    document.body.removeChild(drawer);
  });

  it("traps Tab within the drawer", async () => {
    const drawer = document.createElement("aside");
    drawer.innerHTML = `
      <button class="a">A</button>
      <button class="b">B</button>
    `;
    document.body.appendChild(drawer);
    const user = userEvent.setup();
    const { result, rerender } = renderDrawer(false);
    result.current.current = drawer;
    act(() => rerender({ open: true }));

    const a = drawer.querySelector<HTMLButtonElement>(".a")!;
    const b = drawer.querySelector<HTMLButtonElement>(".b")!;
    a.focus();
    // Tab from the last element wraps back to the first (trap).
    b.focus();
    await user.tab();
    expect(document.activeElement).toBe(a);
    // Shift+Tab from the first wraps to the last.
    a.focus();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(b);

    document.body.removeChild(drawer);
  });
});
