import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "../../context/LanguageContext";
import BottomSheet from "../ui/BottomSheet";

const renderSheet = (onClose = vi.fn(), children = <p>Sheet content</p>) =>
  render(
    <LanguageProvider>
      <BottomSheet isOpen onClose={onClose} title="Saisir Dépense">
        {children}
      </BottomSheet>
    </LanguageProvider>
  );

function dispatchTouch(el: Element, type: "touchstart" | "touchmove" | "touchend", clientY: number) {
  const evt = new Event(type, { bubbles: true, cancelable: true }) as Event & {
    touches: Array<{ clientX: number; clientY: number }>;
  };
  Object.defineProperty(evt, "touches", {
    value: type === "touchend" ? [] : [{ clientX: 180, clientY }],
  });
  fireEvent(el, evt);
}

describe("BottomSheet swipe-down dismissal", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dismisses when swiped down past the threshold on the header", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    renderSheet(onClose);

    const headerTitle = screen.getByText("Saisir Dépense");
    act(() => {
      dispatchTouch(headerTitle, "touchstart", 100);
      dispatchTouch(headerTitle, "touchmove", 160);
      dispatchTouch(headerTitle, "touchmove", 240);
      dispatchTouch(headerTitle, "touchend", 240);
    });

    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("dismisses when pulled down from the body at scrollTop = 0", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    renderSheet(onClose, <div data-testid="body-item">Body item</div>);

    const bodyItem = screen.getByTestId("body-item");
    act(() => {
      dispatchTouch(bodyItem, "touchstart", 120);
      dispatchTouch(bodyItem, "touchmove", 250);
      dispatchTouch(bodyItem, "touchend", 250);
    });

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not dismiss when the sheet body is scrolled down", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    renderSheet(onClose, <div data-testid="body-item">Scrolled item</div>);

    const bodyItem = screen.getByTestId("body-item");
    const scrollContainer = bodyItem.parentElement!;
    Object.defineProperty(scrollContainer, "scrollTop", { value: 120, configurable: true });

    act(() => {
      dispatchTouch(bodyItem, "touchstart", 120);
      dispatchTouch(bodyItem, "touchmove", 260);
      dispatchTouch(bodyItem, "touchend", 260);
      vi.advanceTimersByTime(250);
    });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not dismiss on a slow short pull below threshold", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    renderSheet(onClose);

    const headerTitle = screen.getByText("Saisir Dépense");
    act(() => {
      dispatchTouch(headerTitle, "touchstart", 100);
      vi.advanceTimersByTime(250);
      dispatchTouch(headerTitle, "touchmove", 140);
      vi.advanceTimersByTime(250);
      dispatchTouch(headerTitle, "touchend", 140);
      vi.advanceTimersByTime(250);
    });

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes immediately via close button", () => {
    const onClose = vi.fn();
    renderSheet(onClose);

    fireEvent.click(screen.getByRole("button", { name: /fermer/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
