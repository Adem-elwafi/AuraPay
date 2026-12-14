import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  VALIDATION_MESSAGES,
  createBeneficiarySchema,
  createBudgetLimitSchema,
  createCardFormSchema,
  createCategorizationRuleSchema,
  createCategoryBudgetSchema,
  createGoalTransferSchema,
  createMoneyRequestSchema,
  createProfileIdentityFormSchema,
  createProfilePasswordFormSchema,
  createQuickTransferSchema,
  createRecurringBillSchema,
  createSavingsGoalSchema,
  createTransactionEditSchema,
  createWalletFormSchema,
  forgotPasswordSchema,
  isValidationCode,
  loginFormSchema,
  loginSchema,
  profileIdentitySchema,
  profilePasswordSchema,
  registerFormSchema,
  registerSchema,
  resetPasswordSchema,
  translateValidation,
  type QuickTransferSchemaContext,
} from "..";

/** `{ field: [codes] }`, empty when the input is valid. */
function issues(schema: z.ZodTypeAny, input: unknown): Record<string, string[]> {
  const result = schema.safeParse(input);
  const out: Record<string, string[]> = {};
  if (!result.success) {
    for (const issue of result.error.issues) (out[issue.path.join(".")] ??= []).push(issue.message);
  }
  return out;
}

describe("loginSchema", () => {
  it("trims the identifier and keeps the password untouched", () => {
    expect(loginSchema.parse({ identifier: "  adem  ", password: " p " })).toEqual({
      identifier: "adem",
      password: " p ",
    });
  });

  it("rejects a blank identifier and an empty password", () => {
    expect(issues(loginSchema, { identifier: "   ", password: "" })).toEqual({
      identifier: ["identifierRequired"],
      password: ["loginPasswordRequired"],
    });
  });

  it("form variant also requires 4 password characters and keeps `remember`", () => {
    const base = { identifier: "adem", remember: false };
    expect(issues(loginFormSchema, { ...base, password: "abc" })).toEqual({ password: ["loginPasswordShort"] });
    expect(issues(loginFormSchema, { ...base, password: "" }).password[0]).toBe("loginPasswordRequired");
    expect(loginFormSchema.parse({ ...base, password: "abcd" }).remember).toBe(false);
  });
});

describe("registerSchema", () => {
  const valid = { username: "adem", email: "adem@exemple.com", password: "secret", confirmPassword: "secret" };

  it("accepts valid data and trims username and email", () => {
    const parsed = registerSchema.parse({ ...valid, username: " adem ", email: " adem@exemple.com " });
    expect(parsed.username).toBe("adem");
    expect(parsed.email).toBe("adem@exemple.com");
  });

  it("enforces username, email and password lengths", () => {
    expect(
      issues(registerSchema, { username: " ab ", email: "nope", password: "12345", confirmPassword: "12345" })
    ).toEqual({
      username: ["usernameInvalid"],
      email: ["emailInvalid"],
      password: ["passwordMin6"],
    });
  });

  it("reports a password mismatch on confirmPassword", () => {
    expect(issues(registerSchema, { ...valid, confirmPassword: "other!" })).toEqual({
      confirmPassword: ["passwordMismatch"],
    });
  });
});

describe("registerFormSchema", () => {
  const valid = {
    username: "adem_dev",
    fullName: "",
    email: "adem@exemple.com",
    password: "12345678",
    acceptTerms: true,
  };

  it("accepts an empty full name", () => {
    expect(issues(registerFormSchema, valid)).toEqual({});
  });

  it("rejects forbidden username characters and names over 30 characters", () => {
    expect(issues(registerFormSchema, { ...valid, username: "a b!" }).username).toEqual(["usernameInvalid"]);
    expect(issues(registerFormSchema, { ...valid, username: "a".repeat(31) }).username).toEqual(["usernameInvalid"]);
  });

  it("requires 8 password characters, a 2-character name when given, and the terms", () => {
    expect(issues(registerFormSchema, { ...valid, password: "1234567", fullName: "  ", acceptTerms: false })).toEqual({
      password: ["passwordMin8"],
      fullName: ["fullNameShort"],
      acceptTerms: ["termsRequired"],
    });
  });

  it("reports 'required' first for empty fields", () => {
    const result = issues(registerFormSchema, { ...valid, username: "", email: "", password: "" });
    expect(result.username[0]).toBe("usernameRequired");
    expect(result.email[0]).toBe("emailRequired");
    expect(result.password[0]).toBe("passwordRequired");
  });
});

describe("profileIdentitySchema", () => {
  it("trims and accepts valid data", () => {
    expect(profileIdentitySchema.parse({ fullName: "  Jo ", email: " jo@ex.tn " })).toEqual({
      fullName: "Jo",
      email: "jo@ex.tn",
    });
  });

  it("enforces name bounds (2 to 80) and the e-mail format", () => {
    expect(issues(profileIdentitySchema, { fullName: " J ", email: "jo@" })).toEqual({
      fullName: ["fullNameShort"],
      email: ["emailInvalid"],
    });
    expect(issues(profileIdentitySchema, { fullName: "a".repeat(80), email: "jo@ex.tn" })).toEqual({});
    expect(issues(profileIdentitySchema, { fullName: "a".repeat(81), email: "jo@ex.tn" })).toEqual({
      fullName: ["fullNameLong"],
    });
  });

  it("form variant keeps the avatar and ignores a read-only e-mail", () => {
    const data = { fullName: "Jo", email: "", avatarUrl: "data:image/png;base64,AA" };
    expect(createProfileIdentityFormSchema({ emailEditable: false }).parse(data)).toEqual(data);
    expect(issues(createProfileIdentityFormSchema({ emailEditable: true }), data)).toHaveProperty("email");
  });
});

describe("profile password schemas", () => {
  const valid = { currentPassword: "x", newPassword: "123456", confirmPassword: "123456" };

  it("requires the current password, 6 characters and a matching confirmation", () => {
    expect(issues(profilePasswordSchema, valid)).toEqual({});
    expect(issues(profilePasswordSchema, { currentPassword: "", newPassword: "12345", confirmPassword: "1" })).toEqual({
      currentPassword: ["currentPasswordRequired"],
      newPassword: ["passwordMin6"],
      confirmPassword: ["newPasswordMismatch"],
    });
  });

  it("form variant requires 8 characters and reports mismatch alongside it", () => {
    const schema = createProfilePasswordFormSchema({ requireCurrent: true });
    expect(issues(schema, { ...valid, confirmPassword: "654321" })).toEqual({
      newPassword: ["newPasswordShort"],
      confirmPassword: ["newPasswordMismatch"],
    });
  });

  it("form variant does not require a current password for cloud sessions", () => {
    const data = { currentPassword: "", newPassword: "12345678", confirmPassword: "12345678" };
    expect(issues(createProfilePasswordFormSchema({ requireCurrent: false }), data)).toEqual({});
    expect(issues(createProfilePasswordFormSchema({ requireCurrent: true }), data)).toHaveProperty("currentPassword");
  });
});

describe("createQuickTransferSchema", () => {
  const values = {
    amount: "12.500",
    recipient: "SW-222",
    category: "CAFE",
    description: "",
    selectedDate: "2026-12-14",
  };
  const schema = (context: Partial<QuickTransferSchemaContext> = {}) =>
    createQuickTransferSchema({ mode: "p2p", currency: "TND", availableBalance: 100, cardFrozen: false, ...context });

  it("accepts a valid transfer and trims recipient and description", () => {
    const parsed = schema().parse({ ...values, recipient: "  SW-222 ", description: " lunch " });
    expect(parsed.recipient).toBe("SW-222");
    expect(parsed.description).toBe("lunch");
  });

  it.each(["12,500", "١٢٫٥٠٠", "1 2,5", "12.5 DT"])("parses the localized amount %s", (amount) => {
    expect(issues(schema(), { ...values, amount })).toEqual({});
  });

  it("parses grouped amounts before comparing them with the balance", () => {
    expect(issues(schema({ availableBalance: 2000 }), { ...values, amount: "1.234,500" })).toEqual({});
    expect(issues(schema({ availableBalance: 1000 }), { ...values, amount: "1.234,500" })).toEqual({
      amount: ["amountExceedsBalance"],
    });
  });

  it("applies the precision of the currency", () => {
    expect(issues(schema(), { ...values, amount: "1.125" })).toEqual({});
    expect(issues(schema(), { ...values, amount: "1.1234" })).toEqual({ amount: ["amountInvalid"] });
    expect(issues(schema({ currency: "EUR" }), { ...values, amount: "1.125" })).toEqual({ amount: ["amountInvalid"] });
    expect(issues(schema({ currency: "USD" }), { ...values, amount: "1.12" })).toEqual({});
  });

  it.each(["0", "-5", "abc", "."])("rejects the amount %s", (amount) => {
    expect(issues(schema(), { ...values, amount })).toEqual({ amount: ["amountInvalid"] });
  });

  it.each(["", "   "])("requires an amount (%j)", (amount) => {
    expect(issues(schema(), { ...values, amount })).toEqual({ amount: ["amountRequired"] });
  });

  it.each(["p2p", "expense"] as const)("blocks a %s above the available balance", (mode) => {
    expect(issues(schema({ mode }), { ...values, amount: "100.001" })).toEqual({ amount: ["amountExceedsBalance"] });
    expect(issues(schema({ mode }), { ...values, amount: "100" })).toEqual({});
  });

  it("allows a deposit above the balance", () => {
    expect(issues(schema({ mode: "deposit", availableBalance: 0 }), { ...values, amount: "500" })).toEqual({});
  });

  it("reports both precision and balance problems", () => {
    expect(issues(schema(), { ...values, amount: "500.12345" }).amount).toEqual([
      "amountInvalid",
      "amountExceedsBalance",
    ]);
  });

  it("requires a 4-character recipient for p2p only", () => {
    for (const recipient of ["", "abc", "  ab  "]) {
      expect(issues(schema(), { ...values, recipient })).toEqual({ recipient: ["recipientShort"] });
    }
    expect(issues(schema(), { ...values, recipient: "abcd" })).toEqual({});
    expect(issues(schema({ mode: "expense" }), { ...values, recipient: "" })).toEqual({});
    expect(issues(schema({ mode: "deposit" }), { ...values, recipient: "" })).toEqual({});
  });

  it("rejects a frozen card for expenses only", () => {
    expect(issues(schema({ mode: "expense", cardFrozen: true }), values)).toEqual({ cardFrozen: ["cardFrozen"] });
    expect(issues(schema({ mode: "p2p", cardFrozen: true }), values)).toEqual({});
    expect(issues(schema({ mode: "deposit", cardFrozen: true }), values)).toEqual({});
  });
});

describe("createBudgetLimitSchema", () => {
  it.each(["250", "1 234,500", "١٬٢٣٤٫٥٠٠", 99.999])("accepts %s in TND", (monthlyBudget) => {
    expect(issues(createBudgetLimitSchema("TND"), { monthlyBudget })).toEqual({});
  });

  it.each(["0", "-10", "abc", "1.2345", 0, Number.POSITIVE_INFINITY])("rejects %s", (monthlyBudget) => {
    expect(createBudgetLimitSchema("TND").safeParse({ monthlyBudget }).success).toBe(false);
  });

  it("requires a value and honours two-decimal currencies", () => {
    expect(issues(createBudgetLimitSchema("TND"), { monthlyBudget: " " })).toEqual({
      monthlyBudget: ["amountRequired"],
    });
    expect(issues(createBudgetLimitSchema("EUR"), { monthlyBudget: "10.125" })).toEqual({
      monthlyBudget: ["amountInvalid"],
    });
  });
});

describe("translateValidation", () => {
  it("passes the key and all three languages to the translator", () => {
    const text = translateValidation((key, fallback) => `${key}|${fallback.ar}`, "identifierRequired");
    expect(text).toBe(`auth_identifier_required|${VALIDATION_MESSAGES.identifierRequired.ar}`);
  });

  it("returns undefined for no error or an unknown code", () => {
    const tr = () => "x";
    expect(translateValidation(tr, undefined)).toBeUndefined();
    expect(translateValidation(tr, "Required")).toBeUndefined();
    expect(isValidationCode("toString")).toBe(false);
  });
});

describe("Stage 3A validation schemas", () => {
  it("validates category budgets", () => {
    const schema = createCategoryBudgetSchema("TND");
    expect(issues(schema, { category: "ALIMENTATION", monthlyLimit: "550.500", rollover: true })).toEqual({});
    expect(issues(schema, { category: "", monthlyLimit: "", rollover: false })).toEqual({
      category: ["categoryRequired"],
      monthlyLimit: ["amountRequired"],
    });
    expect(issues(schema, { category: "CAFE", monthlyLimit: "0", rollover: false })).toEqual({
      monthlyLimit: ["amountInvalid"],
    });
  });

  it("validates transaction edits and split totals", () => {
    const schema = createTransactionEditSchema(100, "TND");
    expect(
      issues(schema, {
        category: "ALIMENTATION",
        description: "Courses",
        timestamp: "2026-12-14T10:00:00Z",
        notes: "note",
        tagsText: "food,home",
        splits: [
          { category: "ALIMENTATION", amount: "60.500" },
          { category: "CAFE", amount: "39.500" },
        ],
      })
    ).toEqual({});

    expect(
      issues(schema, {
        category: "ALIMENTATION",
        description: "Courses",
        timestamp: "2026-12-14T10:00:00Z",
        splits: [
          { category: "ALIMENTATION", amount: "60" },
          { category: "CAFE", amount: "40.001" },
        ],
      })
    ).toEqual({ splits: ["splitsExceedTotal"] });

    expect(
      issues(schema, {
        category: "ALIMENTATION",
        description: "Courses",
        timestamp: "2026-12-14T10:00:00Z",
        splits: [{ category: "CAFE", amount: "0" }],
      })
    ).toEqual({ "splits.0.amount": ["splitAmountInvalid"] });
  });

  it("validates card form limits and labels", () => {
    const schema = createCardFormSchema("TND");
    expect(
      issues(schema, {
        label: "Voyage",
        dailyLimit: "500",
        monthlyLimit: "2000",
        onlineEnabled: true,
        contactlessEnabled: true,
      })
    ).toEqual({});

    expect(
      issues(schema, {
        label: "A",
        dailyLimit: "1000",
        monthlyLimit: "500",
        onlineEnabled: true,
        contactlessEnabled: false,
      })
    ).toEqual({
      label: ["cardLabelShort"],
      monthlyLimit: ["monthlyBelowDaily"],
    });
  });

  it("validates wallet creation form", () => {
    const schema = createWalletFormSchema();
    expect(issues(schema, { label: "Voyage EUR", currency: "EUR", walletType: "FX", initialBalance: "0" })).toEqual({});
    expect(issues(schema, { label: "Épargne", currency: "TND", walletType: "SAVINGS", initialBalance: "1250.500" })).toEqual({});
    expect(issues(schema, { label: "X", currency: "", walletType: "CASH", initialBalance: "-5" })).toEqual({
      label: ["walletLabelShort"],
      currency: ["currencyRequired"],
      initialBalance: ["amountInvalid"],
    });
    expect(issues(schema, { label: "EUR", currency: "EUR", walletType: "FX", initialBalance: "10.123" })).toEqual({
      initialBalance: ["amountInvalid"],
    });
  });

  it("validates forgot and reset password schemas", () => {
    expect(issues(forgotPasswordSchema, { email: "adem@example.tn" })).toEqual({});
    expect(issues(forgotPasswordSchema, { email: "bad" })).toEqual({ email: ["emailInvalid"] });
    expect(issues(resetPasswordSchema, { password: "secret12", confirmPassword: "secret12" })).toEqual({});
    expect(issues(resetPasswordSchema, { password: "short", confirmPassword: "diff" })).toEqual({
      password: ["passwordMin8"],
      confirmPassword: ["passwordMismatch"],
    });
  });
});

describe("Stage 3B validation schemas", () => {
  it("validates beneficiaries", () => {
    expect(issues(createBeneficiarySchema, { name: "Yasmine", accountNumber: "SW-8821904412" })).toEqual({});
    expect(issues(createBeneficiarySchema, { name: "Y", accountNumber: "SW", email: "bad" })).toEqual({
      name: ["beneficiaryNameShort"],
      accountNumber: ["recipientShort"],
      email: ["emailInvalid"],
    });
  });

  it("validates money requests", () => {
    const schema = createMoneyRequestSchema("TND");
    expect(issues(schema, { counterpartyAccountNumber: "SW-8821904412", amount: "45.500", note: "Lunch" })).toEqual({});
    expect(issues(schema, { counterpartyAccountNumber: "SW", amount: "10.1234", note: "x".repeat(141) })).toEqual({
      counterpartyAccountNumber: ["recipientShort"],
      amount: ["amountInvalid"],
      note: ["noteTooLong"],
    });
  });

  it("validates savings goals and goal transfer bounds", () => {
    const goalSchema = createSavingsGoalSchema("TND");
    expect(issues(goalSchema, { name: "Voyage", targetAmount: "3000", initialAmount: "500" })).toEqual({});
    expect(issues(goalSchema, { name: "V", targetAmount: "100", initialAmount: "150" })).toEqual({
      name: ["goalNameShort"],
      initialAmount: ["goalInitialExceedsTarget"],
    });

    const transferSchema = createGoalTransferSchema("TND", 200);
    expect(issues(transferSchema, { amount: "199.999" })).toEqual({});
    expect(issues(transferSchema, { amount: "200.001" })).toEqual({ amount: ["amountExceedsBalance"] });
  });

  it("validates recurring bills and categorization rules", () => {
    const billSchema = createRecurringBillSchema("TND");
    expect(
      issues(billSchema, {
        title: "STEG",
        amount: "145.000",
        category: "FACTURES",
        type: "DEBIT",
        cadence: "MONTHLY",
        nextDueDate: "2026-12-25",
      })
    ).toEqual({});
    expect(
      issues(billSchema, {
        title: "S",
        amount: "",
        category: "",
        nextDueDate: "",
      })
    ).toEqual({
      title: ["billTitleShort"],
      amount: ["amountRequired"],
      category: ["categoryRequired"],
      nextDueDate: ["dueDateRequired"],
    });

    expect(issues(createCategorizationRuleSchema, { pattern: "STEG", category: "FACTURES", priority: 10 })).toEqual({});
    expect(issues(createCategorizationRuleSchema, { pattern: "S", category: "", priority: 0 })).toEqual({
      pattern: ["rulePatternShort"],
      category: ["categoryRequired"],
      priority: ["priorityInvalid"],
    });
  });
});
