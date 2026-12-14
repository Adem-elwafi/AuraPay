import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Inbox } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DisplayTransaction } from "../../../api/types";
import { LanguageProvider } from "../../../context/LanguageContext";
import { extractQuickContacts, resolveCategoryLabel } from "../../../core/categories";
import { Alert, EmptyState, ErrorBoundary, ErrorState, PageHeader, Select, Skeleton, Switch, Tabs } from "..";

describe("Switch", () => {
  it("exposes its state and reports the opposite value on click", async () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch checked={false} onChange={onChange} label="Offline" />);
    const control = screen.getByRole("switch", { name: "Offline" });
    expect(control).toHaveAttribute("aria-checked", "false");
    expect(control).toHaveAttribute("type", "button");

    await userEvent.click(control);
    expect(onChange).toHaveBeenLastCalledWith(true);

    rerender(<Switch checked onChange={onChange} label="Offline" />);
    expect(control).toHaveAttribute("aria-checked", "true");
    await userEvent.click(control);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it("does not fire when disabled", async () => {
    const onChange = vi.fn();
    render(<Switch checked={false} onChange={onChange} label="Offline" disabled />);
    await userEvent.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("colours the track by tone and mirrors the thumb in RTL", () => {
    const { rerender } = render(<Switch checked={false} onChange={() => {}} label="Offline" />);
    const track = () => screen.getByRole("switch").lastElementChild as HTMLElement;
    const thumb = () => track().firstElementChild as HTMLElement;
    expect(track()).toHaveClass("bg-neutral-500", "dark:bg-neutral-600");
    expect(thumb()).toHaveClass("translate-x-0");

    rerender(<Switch checked onChange={() => {}} label="Offline" />);
    expect(track()).toHaveClass("bg-[var(--accent)]");
    expect(thumb()).toHaveClass("ltr:translate-x-5", "rtl:-translate-x-5");

    rerender(<Switch checked tone="warning" onChange={() => {}} label="Offline" />);
    expect(track()).toHaveClass("bg-amber-600");
  });

  it("shows title and description and links the description", () => {
    render(<Switch checked={false} onChange={() => {}} label="Offline" title="Offline" description="Queued" />);
    expect(screen.getByRole("switch", { name: "Offline" })).toHaveAccessibleDescription("Queued");
  });
});

describe("Select", () => {
  const options = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta" },
  ];

  it("renders its options and reports the chosen value", async () => {
    const onChange = vi.fn();
    render(<Select label="Letter" ariaLabel="Pick a letter" options={options} value="a" onChange={onChange} />);
    const select = screen.getByRole("combobox", { name: "Pick a letter" });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Alpha", "Beta"]);
    expect(select).toHaveValue("a");
    expect(screen.getByText("Letter")).toHaveAttribute("for", select.id);

    await userEvent.selectOptions(select, "b");
    expect(onChange).toHaveBeenCalledWith("b");
  });
});

describe("Alert", () => {
  it.each([
    ["info", "status"],
    ["success", "status"],
    ["warning", "alert"],
    ["danger", "alert"],
  ] as const)("gives the %s variant the %s role", (variant, role) => {
    render(<Alert variant={variant}>Body</Alert>);
    expect(screen.getByRole(role)).toHaveTextContent("Body");
  });

  it("renders title and action, honours a role override and can be dismissed", async () => {
    const onDismiss = vi.fn();
    render(
      <Alert variant="danger" role="status" title="Heads up" action={<button>Fix</button>} onDismiss={onDismiss}>
        Body
      </Alert>
    );
    expect(screen.getByRole("status")).toHaveTextContent("Heads up");
    expect(screen.getByRole("button", { name: "Fix" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("Tabs", () => {
  function Harness() {
    const [active, setActive] = useState("one");
    return (
      <Tabs
        ariaLabel="Sections"
        activeTab={active}
        onChange={setActive}
        tabs={[
          { id: "one", label: "One", icon: Inbox },
          { id: "two", label: "Two", badge: 4 },
          { id: "three", label: "Three" },
        ]}
      />
    );
  }

  const expectActive = (name: RegExp) => {
    const tab = screen.getByRole("tab", { name });
    expect(tab).toHaveAttribute("aria-selected", "true");
    expect(tab).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("tab", { selected: false })).toHaveLength(2);
  };

  afterEach(() => document.documentElement.removeAttribute("dir"));

  it("selects on click", async () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Sections" })).toBeInTheDocument();
    expectActive(/One/);
    await userEvent.click(screen.getByRole("tab", { name: /Two/ }));
    expectActive(/Two/);
  });

  it("moves selection and focus with arrows, Home and End", async () => {
    render(<Harness />);
    await userEvent.tab();
    for (const [key, name] of [
      ["{ArrowRight}", /Two/],
      ["{ArrowLeft}", /One/],
      ["{ArrowLeft}", /Three/],
      ["{ArrowRight}", /One/],
      ["{End}", /Three/],
      ["{Home}", /One/],
    ] as const) {
      await userEvent.keyboard(key);
      expectActive(name);
      expect(screen.getByRole("tab", { name })).toHaveFocus();
    }
  });

  it("mirrors the arrows in RTL", async () => {
    document.documentElement.dir = "rtl";
    render(<Harness />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowLeft}");
    expectActive(/Two/);
  });
});

describe("state views", () => {
  it("renders an empty state from an icon component or a node", () => {
    const { container, rerender } = render(
      <EmptyState icon={Inbox} title="Nothing" description="Yet" action={<button>Add</button>} />
    );
    expect(container.querySelector("svg")).toBeInTheDocument();
    expect(screen.getByText("Yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();

    rerender(<EmptyState icon={<i data-testid="custom" />} title="Nothing" />);
    expect(screen.getByTestId("custom")).toBeInTheDocument();
  });

  it("renders skeleton, error state and page header", async () => {
    const onRetry = vi.fn();
    const { container } = render(
      <>
        <PageHeader title="Home" subtitle="Overview" />
        <Skeleton className="h-4" />
        <ErrorState title="Failed" message="Try later" onRetry={onRetry} />
      </>
    );
    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Try later");
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("ErrorBoundary", () => {
  let broken = true;
  function Child() {
    if (broken) throw new Error("boom");
    return <p>Recovered</p>;
  }

  it("shows the fallback without a LanguageProvider, then recovers on retry", async () => {
    broken = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onReset = vi.fn(() => {
      broken = false;
    });
    render(
      <ErrorBoundary onReset={onReset}>
        <Child />
      </ErrorBoundary>
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Une erreur est survenue");
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(onReset).toHaveBeenCalledOnce();
    expect(screen.getByText("Recovered")).toBeInTheDocument();
  });

  it("localises its defaults and accepts a custom fallback", () => {
    broken = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem("smartwallet_lang", "en");
    render(
      <LanguageProvider>
        <ErrorBoundary>
          <Child />
        </ErrorBoundary>
        <ErrorBoundary fallback={<p>Custom</p>}>
          <Child />
        </ErrorBoundary>
      </LanguageProvider>
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.getByText("Custom")).toBeInTheDocument();
  });
});

describe("resolveCategoryLabel", () => {
  const t = (key: string) => `t:${key}`;
  const custom = [{ id: "PETS", nameFr: "Animaux", nameEn: "Pets", nameAr: "حيوانات" }];

  it.each([
    ["fr", "Animaux"],
    ["en", "Pets"],
    ["ar", "حيوانات"],
  ] as const)("uses the custom %s name", (language, expected) => {
    expect(resolveCategoryLabel("PETS", custom, t, language)).toBe(expected);
  });

  it("falls back to French when the localized name is empty", () => {
    expect(resolveCategoryLabel("PETS", [{ ...custom[0], nameEn: "" }], t, "en")).toBe("Animaux");
  });

  it("uses built-in keys, then cat_other", () => {
    expect(resolveCategoryLabel("CAFE", [], t, "fr")).toBe("t:cat_cafe");
    for (const id of ["UNKNOWN", "toString", "", null, undefined]) {
      expect(resolveCategoryLabel(id, custom, t, "fr")).toBe("t:cat_other");
    }
  });
});

describe("extractQuickContacts", () => {
  const me = "SW-1 1111 1111 1";
  const tx = (id: number, over: Partial<DisplayTransaction>): DisplayTransaction => ({
    id,
    amount: 10,
    timestamp: "2026-01-01T00:00:00Z",
    type: "DEBIT",
    category: null,
    description: null,
    senderAccountNumber: me,
    recipientAccountNumber: null,
    ...over,
  });

  it("picks the counterparty, skips the own account and deduplicates", () => {
    const contacts = extractQuickContacts(
      [
        tx(1, { recipientAccountNumber: "sw-1111111111" }),
        tx(2, { recipientAccountNumber: "SW-4 8201 3349 2", description: "ignored" }),
        tx(3, { recipientAccountNumber: "sw-4820133492" }),
        // Incoming P2P stored as DEBIT: the counterparty is the sender
        tx(4, {
          senderAccountNumber: "SW-2222",
          recipientAccountNumber: me,
          description: "Virement reçu de Ali Ben — loyer",
        }),
        tx(5, { type: "CREDIT", senderAccountNumber: "SW-3333", recipientAccountNumber: me }),
      ],
      me
    );
    expect(contacts).toEqual([
      { id: "c-2", name: "Yasmine Ben Ali", walletId: "SW-4 8201 3349 2" },
      { id: "c-4", name: "Ali Ben", walletId: "SW-2222" },
      { id: "c-5", name: "SW-…3333", walletId: "SW-3333" },
    ]);
  });

  it("keeps the first three in input order", () => {
    const rows = [1, 2, 3, 4].map((n) => tx(n, { recipientAccountNumber: `SW-000${n}` }));
    expect(extractQuickContacts(rows, me).map((c) => c.id)).toEqual(["c-1", "c-2", "c-3"]);
    expect(extractQuickContacts([], me)).toEqual([]);
  });
});
