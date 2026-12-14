import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../context/AuthContext";
import { LanguageProvider } from "../../context/LanguageContext";
import { DEFAULT_CATEGORIES, PreferencesProvider } from "../../context/PreferencesContext";
import TransactionsList from "../../components/TransactionsList";
import { Delta } from "../../components/ui/primitives";
import QuickTransfer from "../../features/dashboard/QuickTransfer";

describe("Stage 0 RED-phase regressions", () => {
  it("TransactionsList CSV export neutralizes spreadsheet formula prefixes", async () => {
    localStorage.setItem("smartwallet_lang", "en");

    let capturedBlob: Blob | null = null;
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockImplementation((obj: Blob | MediaSource) => {
      capturedBlob = obj as Blob;
      return "blob:mock-csv";
    });
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(
      <LanguageProvider>
        <PreferencesProvider>
          <TransactionsList
            currentAccountNumber="SW-111"
            showControls
            transactions={[
              {
                id: 10,
                amount: 15.5,
                timestamp: "2026-12-10T10:00:00Z",
                type: "DEBIT",
                category: "CAFE",
                description: "=CMD('calc')",
                senderAccountNumber: "SW-111",
                recipientAccountNumber: null,
              },
            ]}
          />
        </PreferencesProvider>
      </LanguageProvider>
    );

    const exportBtn = screen.getByRole("button", { name: /export/i });
    fireEvent.click(exportBtn);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(capturedBlob).not.toBeNull();
    const text = await capturedBlob!.text();
    expect(text).toContain("\"'=CMD('calc')\"");

    createObjectURL.mockRestore();
    revokeObjectURL.mockRestore();
    anchorClick.mockRestore();
  });

  it("Delta formats decimal separator according to active English language", () => {
    localStorage.setItem("smartwallet_lang", "en");

    render(
      <LanguageProvider>
        <Delta value={12.5} />
      </LanguageProvider>
    );

    expect(screen.getByText(/12\.5 %/)).toBeInTheDocument();
  });

  it("QuickTransfer blocks expenses above available balance consistently with backend", () => {
    localStorage.setItem("smartwallet_lang", "en");

    render(
      <MemoryRouter>
        <AuthProvider>
          <LanguageProvider>
            <PreferencesProvider>
              <QuickTransfer balance={10} initialMode="expense" />
            </PreferencesProvider>
          </LanguageProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    const amountInput = screen.getByPlaceholderText("0.000");
    fireEvent.change(amountInput, { target: { value: "50" } });

    const submitBtn = screen.getByRole("button", { name: /record expense|confirm/i });
    expect(submitBtn).toBeDisabled();
  });

  it("PreferencesContext default categories include extended categories beyond Spring's old 6-enum set", () => {
    const ids = DEFAULT_CATEGORIES.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["CAFE", "LOGEMENT", "FACTURES", "SANTE"]));
  });
});
