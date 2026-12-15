import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import api from "../api/axiosConfig";
import type { Profile } from "../api/types";
import { Badge, Pill } from "../components/ui/primitives";
import { isDemoSession } from "../components/appEvents";
import { useTr } from "../components/useTr";
import { useLanguage } from "../context/LanguageContext";
import { useToast } from "../context/ToastContext";
import { isLocalToken } from "../lib/localAuth";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import ProfileIdentityCard, { ProfileAlert, type SessionMode } from "../features/profile/ProfileIdentityCard";
import ProfileSecurityCard from "../features/profile/ProfileSecurityCard";
import ProfileSessionCard from "../features/profile/ProfileSessionCard";

const DEMO_PROFILE: Profile = {
  id: 1,
  username: "adem_dev",
  fullName: "Adem Elwafi",
  email: "adem@smartwallet.com",
  avatarUrl: "",
};

/** Reads the profile from whichever backend owns the current session. */
async function loadProfile(): Promise<{ mode: SessionMode; profile: Profile }> {
  if (isDemoSession()) return { mode: "demo", profile: DEMO_PROFILE };

  const local = isLocalToken(localStorage.getItem("token"));
  if (!local && isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      const { user } = session;
      const { data: row, error } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (error) throw new Error(error.message);
      return {
        mode: "cloud",
        profile: {
          id: user.id,
          username: row?.username || user.user_metadata?.username || user.email?.split("@")[0] || "",
          fullName: row?.full_name || user.user_metadata?.full_name || "",
          email: user.email || "",
          avatarUrl: row?.avatar_url || "",
        },
      };
    }
  }

  const { data } = await api.get<Profile>("/v1/profile/me");
  return { mode: local ? "local" : "api", profile: data };
}

export default function ProfilePage() {
  const { t } = useLanguage();
  const tr = useTr();
  const { showToast } = useToast();

  const [mode, setMode] = useState<SessionMode>(() => (isDemoSession() ? "demo" : "api"));
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadProfile()
      .then((result) => {
        if (cancelled) return;
        setMode(result.mode);
        setProfile(result.profile);
      })
      .catch((err: unknown) => {
        console.warn("Profile load failed:", err);
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const modeLabel: Record<SessionMode, string> = {
    cloud: "Supabase Cloud",
    api: "Spring Boot API",
    local: t("sync_local_only"),
    demo: t("sync_demo_mode"),
  };

  const explainDemo = () =>
    showToast({
      type: "info",
      message: tr("profile_demo_readonly", {
        fr: "Le profil Démo est en lecture seule : aucune modification n'est envoyée à un serveur.",
        ar: "الملف التجريبي للقراءة فقط: لا يتم إرسال أي تعديل إلى الخادم.",
        en: "The Demo profile is read-only: no change is sent to any server.",
      }),
    });

  if (loading) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-[var(--accent-20)] border-t-[var(--accent)]" />
          <span className="text-sm font-medium uppercase tracking-[0.2em] text-[var(--muted)]">{t("loading")}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-w-0 space-y-8 animate-in fade-in duration-300">
      {/* Page Title */}
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Pill icon={Shield} className="mb-3">
            Vaultis · SmartWallet
          </Pill>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text)] sm:text-4xl">{t("profile_title")}</h1>
          <p className="mt-1 text-sm text-[var(--muted)] sm:text-base">{t("profile_subtitle")}</p>
        </div>
        <Badge variant="accent">{modeLabel[mode]}</Badge>
      </div>

      {loadFailed && (
        <ProfileAlert
          tone="error"
          title={t("error")}
          message={tr("profile_load_failed", { fr: "Impossible de charger le profil.", ar: "تعذر تحميل الملف الشخصي.", en: "Could not load the profile." })}
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="min-w-0 lg:col-span-7">
          <ProfileIdentityCard mode={mode} profile={profile} onProfileSaved={setProfile} onDemoAttempt={explainDemo} />
        </div>
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <ProfileSecurityCard mode={mode} onDemoAttempt={explainDemo} />
          <ProfileSessionCard storageLabel={modeLabel[mode]} />
        </div>
      </div>
    </div>
  );
}
