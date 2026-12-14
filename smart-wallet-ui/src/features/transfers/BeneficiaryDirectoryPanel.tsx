import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import {
  Building2,
  Check,
  Copy,
  Mail,
  Phone,
  Plus,
  Search,
  Send,
  Star,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { getApiErrorMessage } from "../../api/axiosConfig";
import type { Beneficiary } from "../../api/types";
import {
  Alert,
  BottomSheet,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Skeleton,
  TextField,
} from "../../components/ui";
import { Avatar, Badge } from "../../components/ui/primitives";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { useToast } from "../../context/ToastContext";
import {
  useBeneficiariesQuery,
  useCreateBeneficiaryMutation,
  useDeleteBeneficiaryMutation,
  useToggleBeneficiaryFavoriteMutation,
} from "../../core/query";
import {
  createBeneficiarySchema,
  translateValidation,
  type CreateBeneficiaryValues,
} from "../../core/validation";
import { cn } from "../../lib/cn";

export interface BeneficiaryDirectoryPanelProps {
  onPayBeneficiary?: (beneficiary: Beneficiary) => void;
}

export default function BeneficiaryDirectoryPanel({
  onPayBeneficiary,
}: BeneficiaryDirectoryPanelProps) {
  const { t } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();

  const beneficiariesQuery = useBeneficiariesQuery();
  const createMutation = useCreateBeneficiaryMutation();
  const deleteMutation = useDeleteBeneficiaryMutation();
  const toggleFavoriteMutation = useToggleBeneficiaryFavoriteMutation();

  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingFavId, setPendingFavId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const beneficiaries = useMemo(
    () => (Array.isArray(beneficiariesQuery.data) ? beneficiariesQuery.data : []),
    [beneficiariesQuery.data]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...beneficiaries].sort(
      (a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) || a.name.localeCompare(b.name)
    );
    if (!q) return sorted;
    return sorted.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.accountNumber.toLowerCase().includes(q) ||
        (b.handle ?? "").toLowerCase().includes(q) ||
        (b.email ?? "").toLowerCase().includes(q) ||
        (b.phone ?? "").toLowerCase().includes(q)
    );
  }, [beneficiaries, search]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateBeneficiaryValues>({
    resolver: zodResolver(createBeneficiarySchema) as Resolver<CreateBeneficiaryValues>,
    defaultValues: {
      name: "",
      accountNumber: "",
      handle: "",
      email: "",
      phone: "",
      bankLabel: "Vaultis",
    },
  });

  const openAddSheet = () => {
    setSubmitError(null);
    reset({
      name: "",
      accountNumber: "",
      handle: "",
      email: "",
      phone: "",
      bankLabel: "Vaultis",
    });
    setAddOpen(true);
  };

  const handleCopy = async (b: Beneficiary) => {
    try {
      await navigator.clipboard.writeText(b.accountNumber.replace(/\s/g, ""));
      setCopiedId(b.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === b.id ? null : prev)), 1600);
      showToast({
        type: "success",
        message: tr("ben_copied", {
          fr: "Numéro de compte copié.",
          ar: "تم نسخ رقم الحساب.",
          en: "Account number copied.",
        }),
      });
    } catch {
      showToast({
        type: "error",
        message: tr("copy_failed", {
          fr: "Copie impossible.",
          ar: "تعذر النسخ.",
          en: "Could not copy.",
        }),
      });
    }
  };

  const handleToggleFavorite = async (b: Beneficiary) => {
    setPendingFavId(b.id);
    try {
      await toggleFavoriteMutation.mutateAsync(b.id);
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("ben_fav_error", {
            fr: "Impossible de mettre à jour le favori.",
            ar: "تعذر تحديث المفضلة.",
            en: "Could not update favorite status.",
          })
        ),
      });
    } finally {
      setPendingFavId(null);
    }
  };

  const handleDelete = async (b: Beneficiary) => {
    setPendingDeleteId(b.id);
    try {
      await deleteMutation.mutateAsync(b.id);
      showToast({
        type: "success",
        message: tr("ben_deleted", {
          fr: "Bénéficiaire supprimé.",
          ar: "تم حذف المستفيد.",
          en: "Beneficiary removed.",
        }),
      });
    } catch (err) {
      showToast({
        type: "error",
        message: getApiErrorMessage(
          err,
          tr("ben_delete_error", {
            fr: "Impossible de supprimer le bénéficiaire.",
            ar: "تعذر حذف المستفيد.",
            en: "Could not remove beneficiary.",
          })
        ),
      });
    } finally {
      setPendingDeleteId(null);
    }
  };

  const onSubmit = async (values: CreateBeneficiaryValues) => {
    setSubmitError(null);
    try {
      await createMutation.mutateAsync({
        name: values.name.trim(),
        accountNumber: values.accountNumber.trim(),
        handle: values.handle.trim() || undefined,
        email: values.email.trim() || undefined,
        phone: values.phone.trim() || undefined,
        bankLabel: values.bankLabel.trim() || undefined,
      });
      setAddOpen(false);
      showToast({
        type: "success",
        message: tr("ben_created", {
          fr: "Bénéficiaire enregistré.",
          ar: "تم حفظ المستفيد.",
          en: "Beneficiary saved.",
        }),
      });
    } catch (err) {
      setSubmitError(
        getApiErrorMessage(
          err,
          tr("ben_create_error", {
            fr: "Impossible d'ajouter ce bénéficiaire.",
            ar: "تعذر إضافة هذا المستفيد.",
            en: "Could not add beneficiary.",
          })
        )
      );
    }
  };

  return (
    <div className="min-w-0 space-y-5">
      <Card>
        <CardHeader
          icon={Users}
          title={tr("ben_directory_title", {
            fr: "Annuaire des bénéficiaires",
            ar: "دليل المستفيدين",
            en: "Beneficiary Directory",
          })}
          description={tr("ben_directory_desc", {
            fr: "Enregistrez vos destinataires fréquents pour payer en un clic.",
            ar: "احفظ جهات الاتصال المتكررة للدفع بنقرة واحدة.",
            en: "Save frequent recipients to pay them in one click.",
          })}
          action={
            <Button
              type="button"
              size="sm"
              data-testid="beneficiary-add-btn"
              onClick={openAddSheet}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {tr("ben_add_btn", {
                fr: "Ajouter un bénéficiaire",
                ar: "إضافة مستفيد",
                en: "Add Beneficiary",
              })}
            </Button>
          }
        />

        {beneficiaries.length > 0 && (
          <div className="mt-4">
            <TextField
              icon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr("ben_search_placeholder", {
                fr: "Filtrer par nom, @pseudo, e-mail ou compte SW-...",
                ar: "تصفية بالاسم أو المعرّف أو البريد أو الحساب...",
                en: "Filter by name, @handle, email, or SW- account...",
              })}
              aria-label={tr("ben_search_label", {
                fr: "Rechercher un bénéficiaire",
                ar: "البحث عن مستفيد",
                en: "Search beneficiaries",
              })}
            />
          </div>
        )}

        {beneficiariesQuery.isError && (
          <Alert
            variant="danger"
            className="mt-4"
            action={
              <Button variant="subtle" size="sm" onClick={() => void beneficiariesQuery.refetch()}>
                {t("retry")}
              </Button>
            }
          >
            {tr("ben_load_error", {
              fr: "Impossible de charger vos bénéficiaires.",
              ar: "تعذر تحميل قائمة المستفيدين.",
              en: "Unable to load your beneficiaries.",
            })}
          </Alert>
        )}

        {beneficiariesQuery.isPending && !beneficiariesQuery.data ? (
          <div className="mt-5 space-y-3">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={Users}
            title={
              beneficiaries.length === 0
                ? tr("ben_empty_title", {
                    fr: "Aucun bénéficiaire enregistré",
                    ar: "لا يوجد مستفيدون محفوظون",
                    en: "No saved beneficiaries yet",
                  })
                : tr("ben_no_match_title", {
                    fr: "Aucun résultat",
                    ar: "لا توجد نتائج مطابقة",
                    en: "No matching beneficiaries",
                  })
            }
            description={
              beneficiaries.length === 0
                ? tr("ben_empty_desc", {
                    fr: "Ajoutez vos proches ou partenaires pour lancer un virement plus rapidement.",
                    ar: "أضف عائلتك أو شركاءك لإجراء التحويلات بسرعة.",
                    en: "Add friends or contacts to send transfers faster.",
                  })
                : tr("ben_no_match_desc", {
                    fr: "Essayez un autre nom ou numéro de compte.",
                    ar: "جرب اسماً أو رقم حساب آخر.",
                    en: "Try another name or account number.",
                  })
            }
            action={
              beneficiaries.length === 0 ? (
                <Button type="button" size="sm" onClick={openAddSheet}>
                  <UserPlus className="h-4 w-4" aria-hidden />
                  {tr("ben_add_btn", {
                    fr: "Ajouter un bénéficiaire",
                    ar: "إضافة مستفيد",
                    en: "Add Beneficiary",
                  })}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ul className="mt-5 divide-y divide-[var(--line)]">
            {filtered.map((b) => {
              const isFav = Boolean(b.favorite);
              const isCopied = copiedId === b.id;
              return (
                <li
                  key={b.id}
                  data-testid={`beneficiary-item-${b.id}`}
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <Avatar name={b.name} size={40} />
                    <div className="min-w-0 flex-1 text-start">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--text)]" dir="auto">
                          {b.name}
                        </p>
                        {isFav && (
                          <Badge variant="accent">
                            {tr("ben_favorite_badge", {
                              fr: "Favori",
                              ar: "مفضل",
                              en: "Favorite",
                            })}
                          </Badge>
                        )}
                        {b.bankLabel && <Badge variant="outline">{b.bankLabel}</Badge>}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--muted)]">
                        <span className="tabular font-mono">
                          <bdi dir="ltr">{b.accountNumber}</bdi>
                        </span>
                        {b.handle && (
                          <span className="font-medium text-[var(--accent-text)]">
                            <bdi dir="ltr">{b.handle}</bdi>
                          </span>
                        )}
                      </div>

                      {(b.email || b.phone) && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
                          {b.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3 shrink-0" aria-hidden />
                              <bdi dir="ltr">{b.email}</bdi>
                            </span>
                          )}
                          {b.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3 shrink-0" aria-hidden />
                              <bdi dir="ltr">{b.phone}</bdi>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={pendingFavId === b.id}
                      onClick={() => void handleToggleFavorite(b)}
                      aria-pressed={isFav}
                      aria-label={
                        isFav
                          ? tr("ben_unfavorite", {
                              fr: `Retirer ${b.name} des favoris`,
                              ar: `إزالة ${b.name} من المفضلة`,
                              en: `Remove ${b.name} from favorites`,
                            })
                          : tr("ben_favorite", {
                              fr: `Ajouter ${b.name} aux favoris`,
                              ar: `إضافة ${b.name} إلى المفضلة`,
                              en: `Add ${b.name} to favorites`,
                            })
                      }
                      className={cn(isFav && "text-amber-500 dark:text-amber-400")}
                    >
                      <Star className={cn("h-4 w-4", isFav && "fill-current")} aria-hidden />
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleCopy(b)}
                      aria-label={`${t("copy")} ${b.name}`}
                    >
                      {isCopied ? (
                        <Check className="h-4 w-4 text-[var(--positive)]" aria-hidden />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden />
                      )}
                    </Button>

                    {onPayBeneficiary && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onPayBeneficiary(b)}
                      >
                        <Send className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden />
                        {tr("ben_pay_action", {
                          fr: "Payer",
                          ar: "دفع",
                          en: "Pay",
                        })}
                      </Button>
                    )}

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={pendingDeleteId === b.id}
                      onClick={() => void handleDelete(b)}
                      aria-label={`${t("delete")} ${b.name}`}
                      className="hover:text-[var(--negative)]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <BottomSheet
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title={tr("ben_sheet_title", {
          fr: "Nouveau bénéficiaire",
          ar: "مستفيد جديد",
          en: "New Beneficiary",
        })}
        subtitle={tr("ben_sheet_subtitle", {
          fr: "Ajoutez les coordonnées de votre destinataire.",
          ar: "أدخل بيانات المستلم لحفظه في دليلك.",
          en: "Enter your recipient's details to save them.",
        })}
        headerIcon={<UserPlus className="h-5 w-5" aria-hidden />}
      >
        <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
          {submitError && <Alert variant="danger">{submitError}</Alert>}

          <TextField
            label={tr("ben_field_name", {
              fr: "Nom complet *",
              ar: "الاسم الكامل *",
              en: "Full name *",
            })}
            placeholder={tr("ben_placeholder_name", {
              fr: "Ex. Yasmine Ben Ali",
              ar: "مثال: ياسمين بن علي",
              en: "e.g. Yasmine Ben Ali",
            })}
            error={translateValidation(tr, errors.name?.message)}
            {...register("name")}
          />

          <TextField
            label={tr("ben_field_account", {
              fr: "Numéro de compte *",
              ar: "رقم الحساب *",
              en: "Account number *",
            })}
            placeholder="SW-8821904412"
            dir="ltr"
            error={translateValidation(tr, errors.accountNumber?.message)}
            {...register("accountNumber")}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={tr("ben_field_handle", {
                fr: "Identifiant (@pseudo)",
                ar: "المعرّف (@handle)",
                en: "Handle (@username)",
              })}
              placeholder="@yasmine"
              dir="ltr"
              error={translateValidation(tr, errors.handle?.message)}
              {...register("handle")}
            />

            <TextField
              label={tr("ben_field_bank", {
                fr: "Banque / Réseau",
                ar: "البنك / الشبكة",
                en: "Bank / Network",
              })}
              icon={Building2}
              placeholder="Vaultis"
              error={translateValidation(tr, errors.bankLabel?.message)}
              {...register("bankLabel")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={tr("ben_field_email", {
                fr: "E-mail",
                ar: "البريد الإلكتروني",
                en: "Email",
              })}
              icon={Mail}
              type="email"
              placeholder="nom@exemple.com"
              dir="ltr"
              error={translateValidation(tr, errors.email?.message)}
              {...register("email")}
            />

            <TextField
              label={tr("ben_field_phone", {
                fr: "Téléphone",
                ar: "رقم الهاتف",
                en: "Phone",
              })}
              icon={Phone}
              type="tel"
              placeholder="+216 22 000 000"
              dir="ltr"
              error={translateValidation(tr, errors.phone?.message)}
              {...register("phone")}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="subtle" onClick={() => setAddOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              {t("save")}
            </Button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
