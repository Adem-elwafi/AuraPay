/**
 * Form validation schemas (Zod).
 *
 * Schemas never carry user-facing text: every issue message is a `ValidationCode`,
 * which components translate with `translateValidation(tr, code)`.
 */
import { z } from "zod";
import { addMoney, getCurrencyDecimals, hasValidPrecision, parseLocalizedAmount, toMinorUnits } from "../../lib/money";

/* ------------------------------------------------------------------ messages */

interface ValidationMessage {
  key: string;
  fr: string;
  en: string;
  ar: string;
}

export const VALIDATION_MESSAGES = {
  identifierRequired: {
    key: "auth_identifier_required",
    fr: "Saisissez votre nom d'utilisateur ou e-mail.",
    en: "Enter your username or email.",
    ar: "أدخل اسم المستخدم أو البريد الإلكتروني.",
  },
  loginPasswordRequired: {
    key: "auth_password_required",
    fr: "Saisissez votre mot de passe.",
    en: "Enter your password.",
    ar: "أدخل كلمة المرور.",
  },
  loginPasswordShort: {
    key: "auth_password_min4",
    fr: "Le mot de passe doit comporter au moins 4 caractères.",
    en: "Password must be at least 4 characters.",
    ar: "يجب أن تتكون كلمة المرور من 4 أحرف على الأقل.",
  },
  usernameRequired: {
    key: "auth_username_required",
    fr: "Nom d'utilisateur requis.",
    en: "Username is required.",
    ar: "اسم المستخدم مطلوب.",
  },
  usernameInvalid: {
    key: "auth_username_invalid",
    fr: "3 à 30 caractères (lettres, chiffres, tirets ou underscores).",
    en: "3 to 30 characters (letters, numbers, hyphens, or underscores).",
    ar: "3 إلى 30 حرفًا (أحرف أو أرقام أو شرطات).",
  },
  emailRequired: {
    key: "auth_email_required",
    fr: "Adresse e-mail requise.",
    en: "Email address is required.",
    ar: "البريد الإلكتروني مطلوب.",
  },
  emailInvalid: {
    key: "auth_email_invalid",
    fr: "Format d’e-mail invalide (ex. contact@exemple.com).",
    en: "Invalid email format (e.g. contact@example.com).",
    ar: "صيغة البريد الإلكتروني غير صالحة.",
  },
  fullNameShort: {
    key: "auth_fullname_min2",
    fr: "Le nom complet doit comporter au moins 2 caractères.",
    en: "Full name must be at least 2 characters.",
    ar: "يجب أن يحتوي الاسم الكامل على حرفين على الأقل.",
  },
  fullNameLong: {
    key: "profile_fullname_max80",
    fr: "Le nom complet ne doit pas dépasser 80 caractères.",
    en: "Full name must be 80 characters or fewer.",
    ar: "يجب ألا يتجاوز الاسم الكامل 80 حرفًا.",
  },
  passwordRequired: {
    key: "auth_password_required",
    fr: "Mot de passe requis.",
    en: "Password is required.",
    ar: "كلمة المرور مطلوبة.",
  },
  passwordMin6: {
    key: "auth_password_min6",
    fr: "6 caractères minimum.",
    en: "At least 6 characters.",
    ar: "6 أحرف على الأقل.",
  },
  passwordMin8: {
    key: "auth_password_min8",
    fr: "8 caractères minimum.",
    en: "At least 8 characters.",
    ar: "8 أحرف على الأقل.",
  },
  passwordMismatch: {
    key: "auth_password_mismatch",
    fr: "Les mots de passe ne correspondent pas.",
    en: "The passwords do not match.",
    ar: "كلمتا المرور غير متطابقتين.",
  },
  termsRequired: {
    key: "auth_terms_required",
    fr: "Veuillez accepter les conditions générales.",
    en: "Please accept the terms and conditions.",
    ar: "يرجى قبول الشروط والأحكام.",
  },
  currentPasswordRequired: {
    key: "profile_current_password_required",
    fr: "Saisissez votre mot de passe actuel.",
    en: "Enter your current password.",
    ar: "أدخل كلمة المرور الحالية.",
  },
  newPasswordShort: {
    key: "profile_password_short",
    fr: "Le mot de passe doit contenir au moins 8 caractères.",
    en: "The password needs at least 8 characters.",
    ar: "يجب أن تحتوي كلمة المرور على 8 أحرف على الأقل.",
  },
  newPasswordMismatch: {
    key: "profile_password_mismatch",
    fr: "Les nouveaux mots de passe ne correspondent pas.",
    en: "The new passwords do not match.",
    ar: "كلمتا المرور الجديدتان غير متطابقتين.",
  },
  amountRequired: {
    key: "amount_required_error",
    fr: "Saisissez un montant.",
    en: "Enter an amount.",
    ar: "أدخل المبلغ.",
  },
  amountInvalid: {
    key: "invalid_amount_error",
    fr: "Montant invalide.",
    en: "Invalid amount.",
    ar: "مبلغ غير صالح.",
  },
  amountExceedsBalance: {
    key: "overbalance_warning",
    fr: "Le montant dépasse votre solde disponible",
    en: "The amount exceeds your available balance",
    ar: "المبلغ يتجاوز رصيدك المتاح",
  },
  recipientShort: {
    key: "qt_recipient_short",
    fr: "L'identifiant du destinataire doit contenir au moins 4 caractères.",
    en: "The recipient identifier needs at least 4 characters.",
    ar: "يجب أن يحتوي معرّف المستلم على 4 أحرف على الأقل.",
  },
  cardFrozen: {
    key: "card_frozen_notice",
    fr: "Votre carte est bloquée.",
    en: "Your card is frozen.",
    ar: "بطاقتك مجمدة.",
  },
  categoryRequired: {
    key: "validation_category_required",
    fr: "Sélectionnez une catégorie.",
    en: "Select a category.",
    ar: "اختر فئة.",
  },
  cardLabelShort: {
    key: "validation_card_label_short",
    fr: "Le nom de la carte doit contenir au moins 2 caractères.",
    en: "Card label must be at least 2 characters.",
    ar: "يجب أن يحتوي اسم البطاقة على حرفين على الأقل.",
  },
  monthlyBelowDaily: {
    key: "validation_monthly_below_daily",
    fr: "Le plafond mensuel doit être supérieur ou égal au plafond journalier.",
    en: "Monthly limit must be greater than or equal to daily limit.",
    ar: "يجب أن يكون الحد الشهري أكبر من أو يساوي الحد اليومي.",
  },
  walletLabelShort: {
    key: "validation_wallet_label_short",
    fr: "Le nom du portefeuille doit contenir au moins 2 caractères.",
    en: "Wallet label must be at least 2 characters.",
    ar: "يجب أن يحتوي اسم المحفظة على حرفين على الأقل.",
  },
  currencyRequired: {
    key: "validation_currency_required",
    fr: "Sélectionnez une devise.",
    en: "Select a currency.",
    ar: "اختر عملة.",
  },
  splitsExceedTotal: {
    key: "validation_splits_exceed_total",
    fr: "La somme des ventilations dépasse le montant de la transaction.",
    en: "Split amounts cannot exceed the transaction total.",
    ar: "مجموع التقسيمات يتجاوز المبلغ الإجمالي للمعاملة.",
  },
  splitAmountInvalid: {
    key: "validation_split_amount_invalid",
    fr: "Chaque ventilation doit avoir un montant positif valide.",
    en: "Each split must have a valid positive amount.",
    ar: "يجب أن يكون لكل تقسيم مبلغ موجب صالح.",
  },
  beneficiaryNameShort: {
    key: "validation_beneficiary_name_short",
    fr: "Le nom du bénéficiaire doit contenir au moins 2 caractères.",
    en: "Beneficiary name must be at least 2 characters.",
    ar: "يجب أن يحتوي اسم المستفيد على حرفين على الأقل.",
  },
  goalNameShort: {
    key: "validation_goal_name_short",
    fr: "Le nom de l'objectif doit contenir au moins 2 caractères.",
    en: "Goal name must be at least 2 characters.",
    ar: "يجب أن يحتوي اسم الهدف على حرفين على الأقل.",
  },
  goalInitialExceedsTarget: {
    key: "validation_goal_initial_exceeds_target",
    fr: "Le montant initial ne peut pas dépasser l'objectif.",
    en: "Initial amount cannot exceed the target amount.",
    ar: "لا يمكن أن يتجاوز المبلغ الأولي المبلغ المستهدف.",
  },
  billTitleShort: {
    key: "validation_bill_title_short",
    fr: "Le libellé de la facture doit contenir au moins 2 caractères.",
    en: "Bill title must be at least 2 characters.",
    ar: "يجب أن يحتوي عنوان الفاتورة على حرفين على الأقل.",
  },
  dueDateRequired: {
    key: "validation_due_date_required",
    fr: "Sélectionnez une date d'échéance.",
    en: "Select a due date.",
    ar: "اختر تاريخ الاستحقاق.",
  },
  rulePatternShort: {
    key: "validation_rule_pattern_short",
    fr: "Le motif doit contenir au moins 2 caractères.",
    en: "Pattern must be at least 2 characters.",
    ar: "يجب أن يحتوي النمط على حرفين على الأقل.",
  },
  priorityInvalid: {
    key: "validation_priority_invalid",
    fr: "La priorité doit être un nombre entier entre 1 et 999.",
    en: "Priority must be an integer between 1 and 999.",
    ar: "يجب أن تكون الأولوية عددًا صحيحًا بين 1 و 999.",
  },
  noteTooLong: {
    key: "validation_note_too_long",
    fr: "La note ne doit pas dépasser 140 caractères.",
    en: "Note must be 140 characters or fewer.",
    ar: "يجب ألا تتجاوز الملاحظة 140 حرفًا.",
  },
} satisfies Record<string, ValidationMessage>;

export type ValidationCode = keyof typeof VALIDATION_MESSAGES;

/** Matches the function returned by `useTr()`. */
export type Translate = (key: string, fallback: Record<"fr" | "en" | "ar", string>) => string;

export function isValidationCode(value: unknown): value is ValidationCode {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(VALIDATION_MESSAGES, value);
}

/** Localized text for a schema issue message; `undefined` when there is no (known) error. */
export function translateValidation(tr: Translate, code: string | undefined): string | undefined {
  if (!isValidationCode(code)) return undefined;
  const { key, fr, en, ar } = VALIDATION_MESSAGES[code];
  return tr(key, { fr, en, ar });
}

/** Keeps the schemas honest: a typo in a code is a type error. */
const code = (value: ValidationCode): ValidationCode => value;

/* --------------------------------------------------------------------- login */

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, code("identifierRequired")),
  password: z.string().min(1, code("loginPasswordRequired")),
});

/** Login form: adds the 4-character client check and the "remember me" box. */
export const loginFormSchema = loginSchema.extend({
  password: z.string().min(1, code("loginPasswordRequired")).min(4, code("loginPasswordShort")),
  remember: z.boolean(),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type LoginFormValues = z.infer<typeof loginFormSchema>;

/* ------------------------------------------------------------------ register */

export const registerSchema = z
  .object({
    username: z.string().trim().min(1, code("usernameRequired")).min(3, code("usernameInvalid")),
    email: z.string().trim().min(1, code("emailRequired")).email(code("emailInvalid")),
    password: z.string().min(1, code("passwordRequired")).min(6, code("passwordMin6")),
    confirmPassword: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.confirmPassword !== data.password) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: code("passwordMismatch") });
    }
  });

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Register form: the screen has no confirmation field, has an optional full name and a terms box,
 * and requires 8-character passwords (stricter than `registerSchema`).
 */
export const registerFormSchema = z.object({
  username: z.string().trim().min(1, code("usernameRequired")).regex(USERNAME_RE, code("usernameInvalid")),
  fullName: z.string().refine((v) => !v || v.trim().length >= 2, code("fullNameShort")),
  email: z.string().trim().min(1, code("emailRequired")).regex(EMAIL_RE, code("emailInvalid")),
  password: z.string().min(1, code("passwordRequired")).min(8, code("passwordMin8")),
  acceptTerms: z.boolean().refine((v) => v, code("termsRequired")),
});

export type RegisterValues = z.infer<typeof registerSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;

/* ------------------------------------------------------------------- profile */

export const profileIdentitySchema = z.object({
  fullName: z.string().trim().min(2, code("fullNameShort")).max(80, code("fullNameLong")),
  email: z.string().trim().min(1, code("emailRequired")).email(code("emailInvalid")),
});

/** Profile form: keeps the avatar, and skips the e-mail check when the field is read-only. */
export function createProfileIdentityFormSchema({ emailEditable }: { emailEditable: boolean }) {
  return profileIdentitySchema.extend({
    email: emailEditable ? profileIdentitySchema.shape.email : z.string(),
    avatarUrl: z.string(),
  });
}

export type ProfileIdentityValues = z.infer<typeof profileIdentitySchema>;
export type ProfileIdentityFormValues = z.infer<ReturnType<typeof createProfileIdentityFormSchema>>;

const passwordFields = z.object({
  currentPassword: z.string().min(1, code("currentPasswordRequired")),
  newPassword: z.string().min(6, code("passwordMin6")),
  confirmPassword: z.string(),
});

const matchNewPassword = (data: { newPassword: string; confirmPassword: string }, ctx: z.RefinementCtx) => {
  if (data.confirmPassword !== data.newPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: code("newPasswordMismatch") });
  }
};

export const profilePasswordSchema = passwordFields.superRefine(matchNewPassword);

/**
 * Security form: requires 8 characters (stricter than `profilePasswordSchema`).
 * Cloud sessions have no current-password field, so it is only required when asked for.
 */
export function createProfilePasswordFormSchema({ requireCurrent }: { requireCurrent: boolean }) {
  return passwordFields
    .extend({
      currentPassword: requireCurrent ? passwordFields.shape.currentPassword : z.string(),
      newPassword: z.string().min(8, code("newPasswordShort")),
    })
    .superRefine(matchNewPassword);
}

export type ProfilePasswordValues = z.infer<typeof profilePasswordSchema>;

/* ------------------------------------------------------------ quick transfer */

export type QuickTransferMode = "p2p" | "expense" | "deposit";

export interface QuickTransferSchemaContext {
  mode: QuickTransferMode;
  currency: string;
  availableBalance: number;
  cardFrozen: boolean;
}

const RECIPIENT_MIN_LENGTH = 4;

export function createQuickTransferSchema({ mode, currency, availableBalance, cardFrozen }: QuickTransferSchemaContext) {
  return z
    .object({
      amount: z.string(),
      recipient: z.string().trim(),
      category: z.string(),
      description: z.string().trim(),
      selectedDate: z.string(),
    })
    .superRefine((data, ctx) => {
      const fail = (path: string, message: ValidationCode) =>
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

      if (cardFrozen && mode === "expense") fail("cardFrozen", "cardFrozen");

      if (data.amount.trim() === "") {
        fail("amount", "amountRequired");
      } else {
        const value = parseLocalizedAmount(data.amount);
        if (!hasValidPrecision(value, currency)) fail("amount", "amountInvalid");
        // Reported independently of precision: a debit must always be covered by the balance
        if (mode !== "deposit" && value > availableBalance) fail("amount", "amountExceedsBalance");
      }

      if (mode === "p2p" && data.recipient.length < RECIPIENT_MIN_LENGTH) fail("recipient", "recipientShort");
    });
}

export type QuickTransferValues = z.infer<ReturnType<typeof createQuickTransferSchema>>;

/* -------------------------------------------------------------------- budget */

export function createBudgetLimitSchema(currency: string) {
  return z.object({
    monthlyBudget: z.union([z.string(), z.number()]).superRefine((raw, ctx) => {
      const fail = (message: ValidationCode) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });

      if (typeof raw === "string" && raw.trim() === "") {
        fail("amountRequired");
      } else if (!hasValidPrecision(parseLocalizedAmount(raw), currency)) {
        // hasValidPrecision also rejects zero and negative values
        fail("amountInvalid");
      }
    }),
  });
}

export type BudgetLimitValues = z.infer<ReturnType<typeof createBudgetLimitSchema>>;

function parsePositiveAmountField(
  raw: string | number,
  currency: string,
  ctx: z.RefinementCtx,
  path: (string | number)[]
): number | null {
  if (typeof raw === "string" && raw.trim() === "") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: code("amountRequired") });
    return null;
  }
  const parsed = parseLocalizedAmount(raw);
  if (!hasValidPrecision(parsed, currency)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: code("amountInvalid") });
    return null;
  }
  return parsed;
}

/* ----------------------------------------------------------- category budget */

export function createCategoryBudgetSchema(currency: string) {
  return z
    .object({
      category: z.string().trim().min(1, code("categoryRequired")),
      monthlyLimit: z.union([z.string(), z.number()]),
      rollover: z.boolean().default(false),
    })
    .superRefine((data, ctx) => {
      parsePositiveAmountField(data.monthlyLimit, currency, ctx, ["monthlyLimit"]);
    });
}

export type CategoryBudgetValues = z.infer<ReturnType<typeof createCategoryBudgetSchema>>;

/* ---------------------------------------------------------- transaction edit */

export function createTransactionEditSchema(maxAmount: number, currency: string) {
  return z
    .object({
      category: z.string().trim().min(1, code("categoryRequired")),
      description: z.string().trim(),
      timestamp: z.string().trim(),
      notes: z.string().trim().optional().default(""),
      tagsText: z.string().optional().default(""),
      splits: z
        .array(
          z.object({
            category: z.string().trim().min(1, code("categoryRequired")),
            amount: z.union([z.string(), z.number()]),
          })
        )
        .optional()
        .default([]),
    })
    .superRefine((data, ctx) => {
      if (!data.splits.length) return;
      const decimals = getCurrencyDecimals(currency);
      let total = 0;
      data.splits.forEach((split, idx) => {
        const isEmpty = typeof split.amount === "string" && split.amount.trim() === "";
        const parsed = parseLocalizedAmount(split.amount);
        if (isEmpty || !hasValidPrecision(parsed, currency)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["splits", idx, "amount"],
            message: code("splitAmountInvalid"),
          });
          return;
        }
        total = addMoney(total, parsed, decimals);
      });

      if (toMinorUnits(total, decimals) > toMinorUnits(maxAmount, decimals)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["splits"],
          message: code("splitsExceedTotal"),
        });
      }
    });
}

export type TransactionEditValues = z.infer<ReturnType<typeof createTransactionEditSchema>>;

/* ---------------------------------------------------------------------- card */

export function createCardFormSchema(currency: string) {
  return z
    .object({
      label: z.string().trim().min(2, code("cardLabelShort")),
      dailyLimit: z.union([z.string(), z.number()]),
      monthlyLimit: z.union([z.string(), z.number()]),
      onlineEnabled: z.boolean().default(true),
      contactlessEnabled: z.boolean().default(true),
    })
    .superRefine((data, ctx) => {
      const daily = parsePositiveAmountField(data.dailyLimit, currency, ctx, ["dailyLimit"]);
      const monthly = parsePositiveAmountField(data.monthlyLimit, currency, ctx, ["monthlyLimit"]);
      if (daily !== null && monthly !== null && monthly < daily) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["monthlyLimit"],
          message: code("monthlyBelowDaily"),
        });
      }
    });
}

export type CardFormValues = z.infer<ReturnType<typeof createCardFormSchema>>;

/* -------------------------------------------------------------------- wallet */

export function createWalletFormSchema() {
  return z
    .object({
      label: z.string().trim().min(2, code("walletLabelShort")),
      currency: z.string().trim().min(1, code("currencyRequired")),
      walletType: z.enum(["MAIN", "CASH", "SAVINGS", "FX"]),
      initialBalance: z.union([z.string(), z.number()]),
    })
    .superRefine((data, ctx) => {
      const raw = data.initialBalance;
      const targetCurrency = data.currency || "TND";
      if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed === "") return;
        const parsed = parseLocalizedAmount(trimmed);
        const isZeroString = /^[\s+0.,٠۰]*$/.test(trimmed.replace(/TND|DT|EUR|USD|€|\$/gi, ""));
        if (!/\d/.test(trimmed) || parsed < 0 || (parsed === 0 ? !isZeroString : !hasValidPrecision(parsed, targetCurrency))) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["initialBalance"], message: code("amountInvalid") });
        }
        return;
      }
      if (!Number.isFinite(raw) || raw < 0 || (raw > 0 && !hasValidPrecision(raw, targetCurrency))) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["initialBalance"], message: code("amountInvalid") });
      }
    });
}

export type WalletFormValues = z.infer<ReturnType<typeof createWalletFormSchema>>;

/* ------------------------------------------------------------ password reset */

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, code("emailRequired")).email(code("emailInvalid")),
});

export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z.string().min(1, code("passwordRequired")).min(8, code("passwordMin8")),
    confirmPassword: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.confirmPassword !== data.password) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: code("passwordMismatch") });
    }
  });

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

/* ------------------------------------------------------------------ Stage 3B */

export const createBeneficiarySchema = z.object({
  name: z.string().trim().min(2, code("beneficiaryNameShort")),
  accountNumber: z.string().trim().min(4, code("recipientShort")),
  handle: z.string().trim().optional().default(""),
  email: z
    .string()
    .trim()
    .refine((v) => !v || EMAIL_RE.test(v), code("emailInvalid"))
    .optional()
    .default(""),
  phone: z.string().trim().optional().default(""),
  bankLabel: z.string().trim().optional().default(""),
});

export type CreateBeneficiaryValues = z.infer<typeof createBeneficiarySchema>;

export function createMoneyRequestSchema(currency: string) {
  return z
    .object({
      counterpartyAccountNumber: z.string().trim().min(4, code("recipientShort")),
      counterpartyName: z.string().trim().optional().default(""),
      amount: z.union([z.string(), z.number()]),
      note: z.string().trim().max(140, code("noteTooLong")).optional().default(""),
    })
    .superRefine((data, ctx) => {
      parsePositiveAmountField(data.amount, currency, ctx, ["amount"]);
    });
}

export type CreateMoneyRequestValues = z.infer<ReturnType<typeof createMoneyRequestSchema>>;

export function createSavingsGoalSchema(currency: string) {
  return z
    .object({
      name: z.string().trim().min(2, code("goalNameShort")),
      targetAmount: z.union([z.string(), z.number()]),
      initialAmount: z.union([z.string(), z.number()]).optional().default(""),
      targetDate: z.string().trim().optional().default(""),
      roundUpEnabled: z.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
      const target = parsePositiveAmountField(data.targetAmount, currency, ctx, ["targetAmount"]);
      const rawInit = data.initialAmount;
      let initParsed = 0;

      if (typeof rawInit === "string") {
        const trimmed = rawInit.trim();
        if (trimmed !== "") {
          initParsed = parseLocalizedAmount(trimmed);
          const isZeroString = /^[\s+0.,٠۰]*$/.test(trimmed.replace(/TND|DT|EUR|USD|€|\$/gi, ""));
          if (
            !/\d/.test(trimmed) ||
            initParsed < 0 ||
            (initParsed === 0 ? !isZeroString : !hasValidPrecision(initParsed, currency))
          ) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["initialAmount"], message: code("amountInvalid") });
            return;
          }
        }
      } else if (rawInit !== undefined) {
        if (!Number.isFinite(rawInit) || rawInit < 0 || (rawInit > 0 && !hasValidPrecision(rawInit, currency))) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["initialAmount"], message: code("amountInvalid") });
          return;
        }
        initParsed = rawInit;
      }

      if (target !== null) {
        const decimals = getCurrencyDecimals(currency);
        if (toMinorUnits(initParsed, decimals) > toMinorUnits(target, decimals)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["initialAmount"],
            message: code("goalInitialExceedsTarget"),
          });
        }
      }
    });
}

export type CreateSavingsGoalValues = z.infer<ReturnType<typeof createSavingsGoalSchema>>;

export function createGoalTransferSchema(currency: string, maxAmount: number) {
  return z
    .object({
      amount: z.union([z.string(), z.number()]),
    })
    .superRefine((data, ctx) => {
      const parsed = parsePositiveAmountField(data.amount, currency, ctx, ["amount"]);
      if (parsed === null) return;
      const decimals = getCurrencyDecimals(currency);
      if (toMinorUnits(parsed, decimals) > toMinorUnits(maxAmount, decimals)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["amount"], message: code("amountExceedsBalance") });
      }
    });
}

export type CreateGoalTransferValues = z.infer<ReturnType<typeof createGoalTransferSchema>>;

export function createRecurringBillSchema(currency: string) {
  return z
    .object({
      title: z.string().trim().min(2, code("billTitleShort")),
      provider: z.string().trim().optional().default(""),
      amount: z.union([z.string(), z.number()]),
      category: z.string().trim().min(1, code("categoryRequired")),
      type: z.enum(["DEBIT", "CREDIT"]).default("DEBIT"),
      cadence: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]).default("MONTHLY"),
      nextDueDate: z.string().trim().min(1, code("dueDateRequired")),
      autoPay: z.boolean().optional().default(false),
    })
    .superRefine((data, ctx) => {
      parsePositiveAmountField(data.amount, currency, ctx, ["amount"]);
    });
}

export type CreateRecurringBillValues = z.infer<ReturnType<typeof createRecurringBillSchema>>;

export const createCategorizationRuleSchema = z
  .object({
    pattern: z.string().trim().min(2, code("rulePatternShort")),
    category: z.string().trim().min(1, code("categoryRequired")),
    priority: z.union([z.string(), z.number()]).optional().default(10),
  })
  .superRefine((data, ctx) => {
    const num = typeof data.priority === "number" ? data.priority : Number(String(data.priority).trim());
    if (!Number.isInteger(num) || num < 1 || num > 999) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["priority"], message: code("priorityInvalid") });
    }
  });

export type CreateCategorizationRuleValues = z.infer<typeof createCategorizationRuleSchema>;
