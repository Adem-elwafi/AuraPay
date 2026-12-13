export type Language = 'fr' | 'ar' | 'en';

export interface Translations {
  // Navigation & Common
  app_name: string;
  loading: string;
  refreshing: string;
  save: string;
  cancel: string;
  close: string;
  confirm: string;
  delete: string;
  add: string;
  edit: string;
  retry: string;
  discard: string;
  reset: string;
  error: string;
  success: string;
  warning: string;
  info: string;
  copy: string;
  copied: string;
  nav_dashboard: string;
  nav_cards: string;
  nav_transactions: string;
  nav_analytics: string;
  nav_profile: string;
  nav_settings: string;
  nav_logout: string;
  nav_notifications: string;
  nav_section_main: string;
  nav_section_manage: string;
  nav_collapse: string;
  nav_expand: string;
  nav_open_menu: string;
  nav_theme_toggle: string;
  nav_language: string;
  nav_discreet_mode: string;
  nav_show_balances: string;
  nav_hide_balances: string;
  nav_command_palette: string;
  greeting_morning: string;
  greeting_evening: string;
  back_home: string;

  // Balance & Elite Card
  balance_title: string;
  balance_label: string;
  balance_main: string;
  monthly_limit: string;
  monthly_limit_used: string;
  limit_spent_of: string;
  deposit: string;
  withdraw: string;
  freeze_card: string;
  unfreeze_card: string;
  card_frozen: string;
  card_frozen_notice: string;
  card_active: string;
  card_holder: string;
  card_expires: string;
  manage: string;
  account_number: string;

  // Quick Transfer
  quick_transfer_title: string;
  mode_p2p: string;
  mode_expense: string;
  mode_deposit: string;
  p2p_subtitle: string;
  expense_subtitle: string;
  deposit_subtitle: string;
  recent_contacts: string;
  recipient_placeholder: string;
  expense_category: string;
  amount_label: string;
  description_placeholder: string;
  confirm_transfer: string;
  confirm_expense: string;
  confirm_deposit: string;
  processing: string;
  op_success: string;
  overbalance_warning: string;
  estimated_balance: string;
  invalid_amount_error: string;
  card_frozen_error: string;

  // Stats, Analytics & Trends
  revenues_month: string;
  spending: string;
  savings: string;
  vs_last_month: string;
  flow_analytics_title: string;
  flow_analytics_subtitle: string;
  period_7d: string;
  period_30d: string;
  net_balance: string;
  daily_inflow: string;
  daily_outflow: string;
  daily_net: string;
  no_chart_data: string;
  day_details_title: string;
  day_operations_count: string;

  // Transactions & History
  recent_activity: string;
  view_all: string;
  no_transactions_yet: string;
  no_transactions_recent: string;
  history_title: string;
  search_tx: string;
  export_csv: string;
  filter: string;
  all_types: string;
  all_categories: string;
  credit_type: string;
  debit_type: string;
  date_filter: string;
  all_dates: string;
  today: string;
  last_7_days: string;
  last_30_days: string;
  this_month: string;
  custom_range: string;
  from_date: string;
  to_date: string;
  reset_filter: string;
  no_matching_tx: string;
  no_matching_tx_hint: string;
  undo_tx: string;
  undo_tx_confirm_title: string;
  undo_tx_confirm_msg: string;
  undo_tx_success: string;
  pending_sync_badge: string;
  failed_sync_badge: string;

  // Categories
  cat_food: string;
  cat_cafe: string;
  cat_housing: string;
  cat_bills: string;
  cat_transport: string;
  cat_health: string;
  cat_leisure: string;
  cat_shopping: string;
  cat_revenues: string;
  cat_other: string;

  // Budget Health
  budget_health_title: string;
  budget_spent: string;
  budget_remaining: string;
  budget_exceeded: string;
  budget_warning_state: string;
  budget_healthy_state: string;
  budget_monthly_target: string;

  // Sync Center & Offline
  sync_title: string;
  sync_online: string;
  sync_offline: string;
  sync_simulated_offline: string;
  sync_now: string;
  sync_syncing: string;
  sync_pending_count: string;
  sync_failed_count: string;
  sync_all_clear: string;
  sync_retry_all: string;
  sync_last_synced: string;
  sync_local_only: string;
  sync_demo_mode: string;

  // Command Palette
  cmd_placeholder: string;
  cmd_no_results: string;
  cmd_quick_actions: string;
  cmd_navigation: string;
  cmd_new_expense: string;
  cmd_new_transfer: string;
  cmd_new_deposit: string;
  cmd_toggle_discreet: string;
  cmd_toggle_theme: string;

  // Settings Page
  settings_title: string;
  settings_subtitle: string;
  settings_appearance: string;
  settings_theme_label: string;
  settings_theme_light: string;
  settings_theme_dark: string;
  settings_currency_label: string;
  settings_budget_section: string;
  settings_monthly_budget: string;
  settings_alert_threshold: string;
  settings_categories_section: string;
  settings_add_category: string;
  settings_category_name: string;
  settings_offline_section: string;
  settings_simulate_offline: string;
  settings_simulate_offline_hint: string;
  settings_demo_section: string;
  settings_reset_demo: string;
  settings_reset_demo_confirm: string;
  settings_reset_prefs: string;
  settings_reset_prefs_confirm: string;
  settings_saved: string;

  // Profile & Auth
  profile_title: string;
  profile_subtitle: string;
  full_name: string;
  email: string;
  username: string;
  password: string;
  current_password: string;
  new_password: string;
  confirm_password: string;
  change_password: string;
  security: string;
  personal_info: string;
  login_title: string;
  login_subtitle: string;
  login_button: string;
  login_no_account: string;
  register_title: string;
  register_subtitle: string;
  register_button: string;
  register_has_account: string;
  demo_mode_cta: string;
  demo_banner_title: string;
  demo_banner_subtitle: string;

  // Home / Landing Page
  home_hero_eyebrow: string;
  home_hero_title: string;
  home_hero_subtitle: string;
  home_cta_start: string;
  home_cta_demo: string;
  home_cta_login: string;
  home_features_title: string;
  home_feature_offline_title: string;
  home_feature_offline_desc: string;
  home_feature_millimes_title: string;
  home_feature_millimes_desc: string;
  home_feature_realtime_title: string;
  home_feature_realtime_desc: string;
}

export const translations: Record<Language, Translations> = {
  fr: {
    app_name: 'SmartWallet',
    loading: 'Chargement en cours…',
    refreshing: 'Actualisation…',
    save: 'Enregistrer',
    cancel: 'Annuler',
    close: 'Fermer',
    confirm: 'Confirmer',
    delete: 'Supprimer',
    add: 'Ajouter',
    edit: 'Modifier',
    retry: 'Réessayer',
    discard: 'Ignorer',
    reset: 'Réinitialiser',
    error: 'Erreur',
    success: 'Succès',
    warning: 'Avertissement',
    info: 'Information',
    copy: 'Copier',
    copied: 'Copié !',
    nav_dashboard: 'Tableau de bord',
    nav_cards: 'Cartes',
    nav_transactions: 'Transactions',
    nav_analytics: 'Analyses',
    nav_profile: 'Profil',
    nav_settings: 'Paramètres',
    nav_logout: 'Déconnexion',
    nav_notifications: 'Notifications',
    nav_section_main: 'Menu principal',
    nav_section_manage: 'Gestion',
    nav_collapse: 'Réduire la barre latérale',
    nav_expand: 'Agrandir la barre latérale',
    nav_open_menu: 'Ouvrir le menu',
    nav_theme_toggle: 'Changer de thème',
    nav_language: 'Langue',
    nav_discreet_mode: 'Mode discret',
    nav_show_balances: 'Afficher les montants',
    nav_hide_balances: 'Masquer les montants',
    nav_command_palette: 'Palette de commandes',
    greeting_morning: 'Bonjour',
    greeting_evening: 'Bonsoir',
    back_home: "Retour à l'accueil",

    balance_title: 'Votre carte Elite',
    balance_label: 'Solde disponible',
    balance_main: 'Solde principal',
    monthly_limit: 'Plafond mensuel',
    monthly_limit_used: 'Plafond mensuel utilisé',
    limit_spent_of: 'sur',
    deposit: 'Déposer',
    withdraw: 'Retirer',
    freeze_card: 'Geler',
    unfreeze_card: 'Débloquer',
    card_frozen: 'Carte verrouillée',
    card_frozen_notice: 'Votre carte est actuellement gelée. Débloquez-la pour effectuer un paiement.',
    card_active: 'Carte active · paiements sans contact activés',
    card_holder: 'Titulaire',
    card_expires: 'Expire',
    manage: 'Gérer',
    account_number: 'Numéro de compte',

    quick_transfer_title: 'Transfert rapide',
    mode_p2p: 'Transfert P2P',
    mode_expense: 'Dépense',
    mode_deposit: 'Dépôt',
    p2p_subtitle: 'Envoyez des fonds en temps réel à un autre compte SmartWallet.',
    expense_subtitle: 'Enregistrez une dépense catégorisée en quelques secondes.',
    deposit_subtitle: 'Alimentez instantanément votre portefeuille SmartWallet.',
    recent_contacts: 'Contacts récents',
    recipient_placeholder: 'Identifiant destinataire (SW-…)',
    expense_category: 'Catégorie de dépense',
    amount_label: 'Montant',
    description_placeholder: 'Motif / description (optionnel)',
    confirm_transfer: 'Confirmer le virement',
    confirm_expense: 'Enregistrer la dépense',
    confirm_deposit: 'Confirmer le dépôt',
    processing: 'Traitement en cours…',
    op_success: 'Opération confirmée avec succès',
    overbalance_warning: 'Montant supérieur au solde disponible',
    estimated_balance: 'Solde estimé après opération :',
    invalid_amount_error: 'Veuillez saisir un montant valide et conforme à la devise.',
    card_frozen_error: 'Opération bloquée : la carte est gelée.',

    revenues_month: 'Revenus ce mois',
    spending: 'Dépenses',
    savings: 'Économies',
    vs_last_month: 'vs mois dernier',
    flow_analytics_title: 'Évolution du solde',
    flow_analytics_subtitle: 'Flux cumulés et variation nette quotidienne',
    period_7d: '7 jours',
    period_30d: '30 jours',
    net_balance: 'Solde net',
    daily_inflow: 'Entrées',
    daily_outflow: 'Sorties',
    daily_net: 'Net du jour',
    no_chart_data: 'Aucune donnée analytique disponible pour le moment.',
    day_details_title: 'Détails du jour',
    day_operations_count: 'opération(s)',

    recent_activity: 'Flux récents',
    view_all: 'Tout voir',
    no_transactions_yet: 'Aucune transaction pour le moment. Appuyez sur + pour ajouter votre première dépense',
    no_transactions_recent: 'Vos opérations récentes apparaîtront ici',
    history_title: 'Historique Complet des Opérations',
    search_tx: 'Rechercher une transaction...',
    export_csv: 'Exporter CSV',
    filter: 'Filtrer :',
    all_types: 'Tous les types',
    all_categories: 'Toutes les catégories',
    credit_type: 'Recettes (+)',
    debit_type: 'Dépenses (−)',
    date_filter: 'Période',
    all_dates: 'Toutes les dates',
    today: "Aujourd'hui",
    last_7_days: '7 derniers jours',
    last_30_days: '30 derniers jours',
    this_month: 'Ce mois',
    custom_range: 'Personnalisé',
    from_date: 'Du',
    to_date: 'Au',
    reset_filter: 'Réinitialiser',
    no_matching_tx: 'Aucune transaction ne correspond à vos filtres',
    no_matching_tx_hint: 'Modifiez la recherche ou la période sélectionnée',
    undo_tx: 'Annuler',
    undo_tx_confirm_title: 'Annuler la transaction ?',
    undo_tx_confirm_msg: 'Cette action supprimera la transaction et restaurera le solde associé.',
    undo_tx_success: 'Transaction annulée et solde restauré.',
    pending_sync_badge: 'En attente de sync',
    failed_sync_badge: 'Échec de sync',

    cat_food: 'Alimentation & Courses',
    cat_cafe: 'Café & Salon de thé',
    cat_housing: 'Logement & Loyer',
    cat_bills: 'Factures (STEG / SONEDE)',
    cat_transport: 'Transport & Mobilité',
    cat_health: 'Santé & Pharmacie',
    cat_leisure: 'Loisirs & Style de vie',
    cat_shopping: 'Shopping',
    cat_revenues: 'Revenus',
    cat_other: 'Autre',

    budget_health_title: 'Santé du budget mensuel',
    budget_spent: 'Dépensé',
    budget_remaining: 'Restant',
    budget_exceeded: 'Budget dépassé',
    budget_warning_state: 'Seuil d’alerte atteint',
    budget_healthy_state: 'Budget maîtrisé',
    budget_monthly_target: 'Objectif mensuel',

    sync_title: 'Centre de synchronisation',
    sync_online: 'En ligne',
    sync_offline: 'Hors ligne',
    sync_simulated_offline: 'Hors-ligne simulé',
    sync_now: 'Synchroniser',
    sync_syncing: 'Synchronisation…',
    sync_pending_count: 'en attente',
    sync_failed_count: 'en échec',
    sync_all_clear: 'Toutes vos opérations sont synchronisées.',
    sync_retry_all: 'Tout réessayer',
    sync_last_synced: 'Dernière sync',
    sync_local_only: 'Mode local autonome (IndexedDB)',
    sync_demo_mode: 'Bac à sable Démo (données locales)',

    cmd_placeholder: 'Rechercher une page, action ou transaction…',
    cmd_no_results: 'Aucun résultat trouvé.',
    cmd_quick_actions: 'Actions rapides',
    cmd_navigation: 'Navigation',
    cmd_new_expense: 'Nouvelle dépense',
    cmd_new_transfer: 'Nouveau virement P2P',
    cmd_new_deposit: 'Nouveau dépôt',
    cmd_toggle_discreet: 'Basculer le mode discret',
    cmd_toggle_theme: 'Basculer le thème clair/sombre',

    settings_title: 'Paramètres & Préférences',
    settings_subtitle: 'Personnalisez votre devise, budget mensuel, catégories tunisiennes et mode hors-ligne.',
    settings_appearance: 'Apparence & Devise',
    settings_theme_label: 'Thème visuel',
    settings_theme_light: 'Émeraude Clair',
    settings_theme_dark: 'Obsidienne Sombre',
    settings_currency_label: 'Devise principale',
    settings_budget_section: 'Budget & Alertes',
    settings_monthly_budget: 'Budget mensuel',
    settings_alert_threshold: "Seuil d'alerte (%)",
    settings_categories_section: 'Catégories de dépenses',
    settings_add_category: 'Ajouter une catégorie',
    settings_category_name: 'Nom de la catégorie',
    settings_offline_section: 'Réseau & Synchronisation',
    settings_simulate_offline: 'Simuler le mode hors-ligne',
    settings_simulate_offline_hint: "Les opérations sont enregistrées dans IndexedDB puis synchronisées au retour du réseau.",
    settings_demo_section: 'Données & Réinitialisation',
    settings_reset_demo: 'Réinitialiser le bac à sable Démo',
    settings_reset_demo_confirm: 'Voulez-vous restaurer les 19 transactions démo initiales et le solde de 2 450,750 DT ?',
    settings_reset_prefs: 'Réinitialiser les préférences',
    settings_reset_prefs_confirm: 'Rétablir la devise TND, le budget par défaut et les catégories d’origine ?',
    settings_saved: 'Préférences enregistrées.',

    profile_title: 'Mon Profil Elite',
    profile_subtitle: 'Gérez vos informations de compte et vos préférences de sécurité.',
    full_name: 'Nom complet',
    email: 'Adresse e-mail',
    username: "Nom d'utilisateur",
    password: 'Mot de passe',
    current_password: 'Mot de passe actuel',
    new_password: 'Nouveau mot de passe',
    confirm_password: 'Confirmer le mot de passe',
    change_password: 'Changer le mot de passe',
    security: 'Sécurité du compte',
    personal_info: 'Informations personnelles',
    login_title: 'Connexion à SmartWallet',
    login_subtitle: 'Accédez à votre portefeuille numérique en toute sécurité.',
    login_button: 'Se connecter',
    login_no_account: "Pas encore de compte ? Créer un compte",
    register_title: 'Créer un compte SmartWallet',
    register_subtitle: 'Démarrez avec un portefeuille en Dinars Tunisiens prêt en quelques secondes.',
    register_button: "S'inscrire",
    register_has_account: 'Déjà inscrit ? Se connecter',
    demo_mode_cta: 'Explorer en Mode Démo',
    demo_banner_title: 'Mode Démo Actif',
    demo_banner_subtitle: 'Données locales réalistes en TND · Aucune écriture serveur',

    home_hero_eyebrow: 'FINTECH TUNISIENNE · PRÉCISION MILLIMES',
    home_hero_title: 'Votre portefeuille intelligent, fluide même hors-ligne.',
    home_hero_subtitle:
      'Suivez vos dépenses en Dinars Tunisiens au millime près, envoyez des virements P2P instantanés et gardez le contrôle sur votre budget mensuel.',
    home_cta_start: 'Commencer maintenant',
    home_cta_demo: 'Essayer la Démo',
    home_cta_login: 'Se connecter',
    home_features_title: 'Conçu pour la fiabilité financière',
    home_feature_offline_title: 'Offline-First avec IndexedDB',
    home_feature_offline_desc: 'Enregistrez vos opérations sans connexion et synchronisez automatiquement au retour du réseau.',
    home_feature_millimes_title: 'Arithmétique exacte en millimes',
    home_feature_millimes_desc: 'Calculs entiers sans aucune dérive de virgule flottante sur TND, EUR et USD.',
    home_feature_realtime_title: 'Analytique & Alertes Budget',
    home_feature_realtime_desc: 'Courbe cumulée sur 30 jours, tendances mensuelles et suivi des catégories tunisiennes.',
  },
  ar: {
    app_name: 'سمارت واليت',
    loading: 'جاري التحميل…',
    refreshing: 'جاري التحديث…',
    save: 'حفظ',
    cancel: 'إلغاء',
    close: 'إغلاق',
    confirm: 'تأكيد',
    delete: 'حذف',
    add: 'إضافة',
    edit: 'تعديل',
    retry: 'إعادة المحاولة',
    discard: 'تجاهل',
    reset: 'إعادة تعيين',
    error: 'خطأ',
    success: 'نجاح',
    warning: 'تنبيه',
    info: 'معلومة',
    copy: 'نسخ',
    copied: 'تم النسخ!',
    nav_dashboard: 'لوحة القيادة',
    nav_cards: 'البطاقات',
    nav_transactions: 'المعاملات',
    nav_analytics: 'التحليلات',
    nav_profile: 'الملف الشخصي',
    nav_settings: 'الإعدادات',
    nav_logout: 'تسجيل الخروج',
    nav_notifications: 'الإشعارات',
    nav_section_main: 'القائمة الرئيسية',
    nav_section_manage: 'الإدارة',
    nav_collapse: 'طي الشريط الجانبي',
    nav_expand: 'توسيع الشريط الجانبي',
    nav_open_menu: 'فتح القائمة',
    nav_theme_toggle: 'تغيير المظهر',
    nav_language: 'اللغة',
    nav_discreet_mode: 'الوضع الخفي',
    nav_show_balances: 'إظهار الأرصدة',
    nav_hide_balances: 'إخفاء الأرصدة',
    nav_command_palette: 'لوحة الأوامر',
    greeting_morning: 'صباح الخير',
    greeting_evening: 'مساء الخير',
    back_home: 'العودة إلى الرئيسية',

    balance_title: 'بطاقتك النخبة',
    balance_label: 'الرصيد المتوفر',
    balance_main: 'الرصيد الرئيسي',
    monthly_limit: 'السقف الشهري',
    monthly_limit_used: 'السقف الشهري المستهلك',
    limit_spent_of: 'من',
    deposit: 'إيداع',
    withdraw: 'سحب',
    freeze_card: 'تجميد',
    unfreeze_card: 'إلغاء التجميد',
    card_frozen: 'البطاقة مقفلة',
    card_frozen_notice: 'بطاقتك مجمدة حالياً. قم بإلغاء التجميد لإجراء العمليات.',
    card_active: 'البطاقة نشطة · الدفع بدون تلامس مفعل',
    card_holder: 'صاحب الحساب',
    card_expires: 'صالحة حتى',
    manage: 'إدارة',
    account_number: 'رقم الحساب',

    quick_transfer_title: 'تحويل سريع',
    mode_p2p: 'تحويل P2P',
    mode_expense: 'مصاريف',
    mode_deposit: 'إيداع',
    p2p_subtitle: 'أرسل أموالاً فورية إلى حساب سمارت واليت آخر.',
    expense_subtitle: 'سجّل مصاريفك اليومية مع تصنيفها بدقة.',
    deposit_subtitle: 'اشحن رصيد محفظتك الرقمية في ثوانٍ.',
    recent_contacts: 'جهات الاتصال الأخيرة',
    recipient_placeholder: 'معرف المستلم (SW-…)',
    expense_category: 'تصنيف المصاريف',
    amount_label: 'المبلغ',
    description_placeholder: 'السبب / الوصف (اختياري)',
    confirm_transfer: 'تأكيد التحويل',
    confirm_expense: 'تسجيل المصاريف',
    confirm_deposit: 'تأكيد الإيداع',
    processing: 'جاري المعالجة…',
    op_success: 'تمت العملية بنجاح',
    overbalance_warning: 'المبلغ أكبر من الرصيد المتوفر',
    estimated_balance: 'الرصيد التقديري بعد العملية:',
    invalid_amount_error: 'يرجى إدخال مبلغ صحيح ومطابق للعملة.',
    card_frozen_error: 'العملية مرفوضة: البطاقة مجمدة.',

    revenues_month: 'مداخيل الشهر',
    spending: 'المصاريف',
    savings: 'المدخرات',
    vs_last_month: 'مقارنة بالشهر الماضي',
    flow_analytics_title: 'تطور الرصيد',
    flow_analytics_subtitle: 'التدفقات التراكمية وصافي التغير اليومي',
    period_7d: '7 أيام',
    period_30d: '30 يوماً',
    net_balance: 'الرصيد الصافي',
    daily_inflow: 'المداخيل',
    daily_outflow: 'المصاريف',
    daily_net: 'الصافي اليومي',
    no_chart_data: 'لا توجد بيانات تحليلية متاحة حالياً.',
    day_details_title: 'تفاصيل اليوم',
    day_operations_count: 'عملية/عمليات',

    recent_activity: 'النشاط الأخير',
    view_all: 'عرض الكل',
    no_transactions_yet: 'لا توجد معاملات حالياً. اضغط على + لإضافة أول مصاريفك',
    no_transactions_recent: 'ستظهر عملياتك الأخيرة هنا',
    history_title: 'سجل المعاملات الكامل',
    search_tx: 'بحث في المعاملات...',
    export_csv: 'تصدير CSV',
    filter: 'تصفية :',
    all_types: 'كل الأنواع',
    all_categories: 'كل الأصناف',
    credit_type: 'مداخيل (+)',
    debit_type: 'مصاريف (−)',
    date_filter: 'الفترة',
    all_dates: 'كل التواريخ',
    today: 'اليوم',
    last_7_days: 'آخر 7 أيام',
    last_30_days: 'آخر 30 يومًا',
    this_month: 'هذا الشهر',
    custom_range: 'مخصص',
    from_date: 'من',
    to_date: 'إلى',
    reset_filter: 'إعادة تعيين',
    no_matching_tx: 'لا توجد معاملات مطابقة للفلاتر',
    no_matching_tx_hint: 'عدّل البحث أو الفترة المحددة',
    undo_tx: 'تراجع',
    undo_tx_confirm_title: 'إلغاء المعاملة؟',
    undo_tx_confirm_msg: 'سيتم حذف هذه المعاملة واسترجاع الرصيد المرتبط بها.',
    undo_tx_success: 'تم إلغاء المعاملة واسترجاع الرصيد.',
    pending_sync_badge: 'في انتظار المزامنة',
    failed_sync_badge: 'فشل المزامنة',

    cat_food: 'التغذية والمشتريات',
    cat_cafe: 'المقهى والاستراحة',
    cat_housing: 'السكن والكراء',
    cat_bills: 'الفواتير (STEG / SONEDE)',
    cat_transport: 'النقل والمواصلات',
    cat_health: 'الصحة والصيدلية',
    cat_leisure: 'الترفيه ونمط الحياة',
    cat_shopping: 'التسوق',
    cat_revenues: 'المداخيل',
    cat_other: 'أخرى',

    budget_health_title: 'صحة الميزانية الشهرية',
    budget_spent: 'المصروف',
    budget_remaining: 'المتبقي',
    budget_exceeded: 'تم تجاوز الميزانية',
    budget_warning_state: 'تم بلوغ عتبة التنبيه',
    budget_healthy_state: 'الميزانية متوازنة',
    budget_monthly_target: 'الهدف الشهري',

    sync_title: 'مركز المزامنة',
    sync_online: 'متصل',
    sync_offline: 'غير متصل',
    sync_simulated_offline: 'وضع عدم الاتصال المحاكى',
    sync_now: 'مزامنة الآن',
    sync_syncing: 'جاري المزامنة…',
    sync_pending_count: 'في الانتظار',
    sync_failed_count: 'فشلت',
    sync_all_clear: 'جميع عملياتك متزامنة بنجاح.',
    sync_retry_all: 'إعادة محاولة الكل',
    sync_last_synced: 'آخر مزامنة',
    sync_local_only: 'الوضع المحلي المستقل (IndexedDB)',
    sync_demo_mode: 'الوضع التجريبي (بيانات محلية)',

    cmd_placeholder: 'ابحث عن صفحة أو إجراء أو معاملة…',
    cmd_no_results: 'لم يتم العثور على نتائج.',
    cmd_quick_actions: 'إجراءات سريعة',
    cmd_navigation: 'التنقل',
    cmd_new_expense: 'مصروف جديد',
    cmd_new_transfer: 'تحويل P2P جديد',
    cmd_new_deposit: 'إيداع جديد',
    cmd_toggle_discreet: 'تبديل الوضع الخفي',
    cmd_toggle_theme: 'تبديل المظهر الفاتح/الداكن',

    settings_title: 'الإعدادات والتفضيلات',
    settings_subtitle: 'خصص عملتك، الميزانية الشهرية، التصنيفات التونسية ووضع عدم الاتصال.',
    settings_appearance: 'المظهر والعملة',
    settings_theme_label: 'السمة المرئية',
    settings_theme_light: 'زمردي فاتح',
    settings_theme_dark: 'أوبسيديان داكن',
    settings_currency_label: 'العملة الرئيسية',
    settings_budget_section: 'الميزانية والتنبيهات',
    settings_monthly_budget: 'الميزانية الشهرية',
    settings_alert_threshold: 'عتبة التنبيه (%)',
    settings_categories_section: 'تصنيفات المصاريف',
    settings_add_category: 'إضافة تصنيف',
    settings_category_name: 'اسم التصنيف',
    settings_offline_section: 'الشبكة والمزامنة',
    settings_simulate_offline: 'محاكاة وضع عدم الاتصال',
    settings_simulate_offline_hint: 'تُحفظ العمليات في IndexedDB وتُزامن تلقائياً عند عودة الشبكة.',
    settings_demo_section: 'البيانات وإعادة التعيين',
    settings_reset_demo: 'إعادة تعيين الوضع التجريبي',
    settings_reset_demo_confirm: 'هل تريد استعادة المعاملات التجريبية الـ19 ورصيد 2,450.750 د.ت؟',
    settings_reset_prefs: 'إعادة تعيين التفضيلات',
    settings_reset_prefs_confirm: 'استعادة الدينار التونسي والميزانية الافتراضية والتصنيفات الأصلية؟',
    settings_saved: 'تم حفظ التفضيلات.',

    profile_title: 'الملف الشخصي النخبة',
    profile_subtitle: 'إدارة بيانات حسابك وتفضيلات الأمان والحماية.',
    full_name: 'الاسم الكامل',
    email: 'البريد الإلكتروني',
    username: 'اسم المستخدم',
    password: 'كلمة المرور',
    current_password: 'كلمة المرور الحالية',
    new_password: 'كلمة المرور الجديدة',
    confirm_password: 'تأكيد كلمة المرور',
    change_password: 'تغيير كلمة المرور',
    security: 'أمان الحساب',
    personal_info: 'المعلومات الشخصية',
    login_title: 'تسجيل الدخول إلى سمارت واليت',
    login_subtitle: 'ادخل إلى محفظتك الرقمية بأمان تام.',
    login_button: 'تسجيل الدخول',
    login_no_account: 'ليس لديك حساب؟ أنشئ حساباً',
    register_title: 'إنشاء حساب سمارت واليت',
    register_subtitle: 'ابدأ بمحفظة بالدينار التونسي جاهزة في ثوانٍ.',
    register_button: 'إنشاء حساب',
    register_has_account: 'لديك حساب بالفعل؟ سجّل الدخول',
    demo_mode_cta: 'استكشاف الوضع التجريبي',
    demo_banner_title: 'الوضع التجريبي مفعل',
    demo_banner_subtitle: 'بيانات محلية واقعية بالدينار التونسي · بدون خادم',

    home_hero_eyebrow: 'تكنولوجيا مالية تونسية · دقة المليم',
    home_hero_title: 'محفظتك الذكية، تعمل بسلاسة حتى بدون إنترنت.',
    home_hero_subtitle:
      'تتبّع مصاريفك بالدينار التونسي بدقة المليم، أرسل تحويلات فورية، وتحكم في ميزانيتك الشهرية بوضوح.',
    home_cta_start: 'ابدأ الآن',
    home_cta_demo: 'جرّب الوضع التجريبي',
    home_cta_login: 'تسجيل الدخول',
    home_features_title: 'مصمم للموثوقية المالية',
    home_feature_offline_title: 'يعمل دون اتصال عبر IndexedDB',
    home_feature_offline_desc: 'سجّل عملياتك بدون إنترنت وزامنها تلقائياً فور عودة الاتصال.',
    home_feature_millimes_title: 'حسابات دقيقة بالمليم',
    home_feature_millimes_desc: 'حسابات صحيحة دون أي أخطاء عشرية على TND وEUR وUSD.',
    home_feature_realtime_title: 'تحليلات وتنبيهات الميزانية',
    home_feature_realtime_desc: 'منحنى تراكمي لـ 30 يوماً واتجاهات شهرية ومتابعة للتصنيفات التونسية.',
  },
  en: {
    app_name: 'SmartWallet',
    loading: 'Loading…',
    refreshing: 'Refreshing…',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    confirm: 'Confirm',
    delete: 'Delete',
    add: 'Add',
    edit: 'Edit',
    retry: 'Retry',
    discard: 'Discard',
    reset: 'Reset',
    error: 'Error',
    success: 'Success',
    warning: 'Warning',
    info: 'Info',
    copy: 'Copy',
    copied: 'Copied!',
    nav_dashboard: 'Dashboard',
    nav_cards: 'Cards',
    nav_transactions: 'Transactions',
    nav_analytics: 'Analytics',
    nav_profile: 'Profile',
    nav_settings: 'Settings',
    nav_logout: 'Logout',
    nav_notifications: 'Notifications',
    nav_section_main: 'Main menu',
    nav_section_manage: 'Manage',
    nav_collapse: 'Collapse sidebar',
    nav_expand: 'Expand sidebar',
    nav_open_menu: 'Open menu',
    nav_theme_toggle: 'Toggle theme',
    nav_language: 'Language',
    nav_discreet_mode: 'Discreet mode',
    nav_show_balances: 'Show balances',
    nav_hide_balances: 'Hide balances',
    nav_command_palette: 'Command palette',
    greeting_morning: 'Good morning',
    greeting_evening: 'Good evening',
    back_home: 'Back to home',

    balance_title: 'Your Elite Card',
    balance_label: 'Available Balance',
    balance_main: 'Main Balance',
    monthly_limit: 'Monthly Limit',
    monthly_limit_used: 'Monthly limit used',
    limit_spent_of: 'of',
    deposit: 'Deposit',
    withdraw: 'Withdraw',
    freeze_card: 'Freeze',
    unfreeze_card: 'Unfreeze',
    card_frozen: 'Card Locked',
    card_frozen_notice: 'Your card is currently frozen. Unfreeze it to make payments.',
    card_active: 'Active Card · Contactless enabled',
    card_holder: 'Cardholder',
    card_expires: 'Expires',
    manage: 'Manage',
    account_number: 'Account Number',

    quick_transfer_title: 'Quick Transfer',
    mode_p2p: 'P2P Transfer',
    mode_expense: 'Expense',
    mode_deposit: 'Deposit',
    p2p_subtitle: 'Send real-time funds to another SmartWallet account.',
    expense_subtitle: 'Log a categorized personal expense in seconds.',
    deposit_subtitle: 'Instantly top up your SmartWallet account.',
    recent_contacts: 'Recent Contacts',
    recipient_placeholder: 'Recipient identifier (SW-…)',
    expense_category: 'Expense Category',
    amount_label: 'Amount',
    description_placeholder: 'Reason / description (optional)',
    confirm_transfer: 'Confirm Transfer',
    confirm_expense: 'Record Expense',
    confirm_deposit: 'Confirm Deposit',
    processing: 'Processing…',
    op_success: 'Operation completed successfully',
    overbalance_warning: 'Amount exceeds available balance',
    estimated_balance: 'Estimated balance after:',
    invalid_amount_error: 'Please enter a valid amount matching the active currency precision.',
    card_frozen_error: 'Operation blocked: card is frozen.',

    revenues_month: 'Income this month',
    spending: 'Expenses',
    savings: 'Savings',
    vs_last_month: 'vs last month',
    flow_analytics_title: 'Balance Evolution',
    flow_analytics_subtitle: 'Cumulative balance and daily net cash flow',
    period_7d: '7 days',
    period_30d: '30 days',
    net_balance: 'Net balance',
    daily_inflow: 'Inflows',
    daily_outflow: 'Outflows',
    daily_net: 'Daily net',
    no_chart_data: 'No analytics data available yet.',
    day_details_title: 'Day Details',
    day_operations_count: 'operation(s)',

    recent_activity: 'Recent Activity',
    view_all: 'View All',
    no_transactions_yet: 'No transactions yet. Click + to add your first expense',
    no_transactions_recent: 'Your recent transactions will appear here',
    history_title: 'Complete Transaction History',
    search_tx: 'Search transactions...',
    export_csv: 'Export CSV',
    filter: 'Filter:',
    all_types: 'All types',
    all_categories: 'All categories',
    credit_type: 'Income (+)',
    debit_type: 'Expense (−)',
    date_filter: 'Period',
    all_dates: 'All dates',
    today: 'Today',
    last_7_days: 'Last 7 days',
    last_30_days: 'Last 30 days',
    this_month: 'This month',
    custom_range: 'Custom range',
    from_date: 'From',
    to_date: 'To',
    reset_filter: 'Reset',
    no_matching_tx: 'No transactions match your filters',
    no_matching_tx_hint: 'Adjust the search or the selected period',
    undo_tx: 'Undo',
    undo_tx_confirm_title: 'Undo transaction?',
    undo_tx_confirm_msg: 'This will delete the transaction and restore your wallet balance.',
    undo_tx_success: 'Transaction undone and balance restored.',
    pending_sync_badge: 'Pending sync',
    failed_sync_badge: 'Sync failed',

    cat_food: 'Groceries & Dining',
    cat_cafe: 'Café & Lounge',
    cat_housing: 'Housing & Rent',
    cat_bills: 'Utilities & Bills',
    cat_transport: 'Transport & Mobility',
    cat_health: 'Health & Pharmacy',
    cat_leisure: 'Leisure & Lifestyle',
    cat_shopping: 'Shopping',
    cat_revenues: 'Income',
    cat_other: 'Other',

    budget_health_title: 'Monthly Budget Health',
    budget_spent: 'Spent',
    budget_remaining: 'Remaining',
    budget_exceeded: 'Budget exceeded',
    budget_warning_state: 'Alert threshold reached',
    budget_healthy_state: 'On track',
    budget_monthly_target: 'Monthly target',

    sync_title: 'Sync Center',
    sync_online: 'Online',
    sync_offline: 'Offline',
    sync_simulated_offline: 'Simulated offline',
    sync_now: 'Sync now',
    sync_syncing: 'Syncing…',
    sync_pending_count: 'pending',
    sync_failed_count: 'failed',
    sync_all_clear: 'All operations are synchronized.',
    sync_retry_all: 'Retry all',
    sync_last_synced: 'Last sync',
    sync_local_only: 'Autonomous Local Mode (IndexedDB)',
    sync_demo_mode: 'Demo Sandbox (local data)',

    cmd_placeholder: 'Search pages, actions, or transactions…',
    cmd_no_results: 'No matching results.',
    cmd_quick_actions: 'Quick actions',
    cmd_navigation: 'Navigation',
    cmd_new_expense: 'New expense',
    cmd_new_transfer: 'New P2P transfer',
    cmd_new_deposit: 'New deposit',
    cmd_toggle_discreet: 'Toggle discreet mode',
    cmd_toggle_theme: 'Toggle light/dark theme',

    settings_title: 'Settings & Preferences',
    settings_subtitle: 'Customize your currency, monthly budget, Tunisian categories, and offline simulation.',
    settings_appearance: 'Appearance & Currency',
    settings_theme_label: 'Visual theme',
    settings_theme_light: 'Emerald Light',
    settings_theme_dark: 'Obsidian Dark',
    settings_currency_label: 'Active currency',
    settings_budget_section: 'Budget & Alerts',
    settings_monthly_budget: 'Monthly budget',
    settings_alert_threshold: 'Alert threshold (%)',
    settings_categories_section: 'Expense categories',
    settings_add_category: 'Add category',
    settings_category_name: 'Category name',
    settings_offline_section: 'Network & Synchronization',
    settings_simulate_offline: 'Simulate offline mode',
    settings_simulate_offline_hint: 'Operations are saved to IndexedDB and automatically synced when connectivity returns.',
    settings_demo_section: 'Data & Reset',
    settings_reset_demo: 'Reset Demo sandbox',
    settings_reset_demo_confirm: 'Restore the initial 19 demo transactions and 2,450.750 DT balance?',
    settings_reset_prefs: 'Reset preferences',
    settings_reset_prefs_confirm: 'Restore TND currency, default budget, and original categories?',
    settings_saved: 'Preferences saved.',

    profile_title: 'My Elite Profile',
    profile_subtitle: 'Manage your account details and security preferences.',
    full_name: 'Full Name',
    email: 'Email Address',
    username: 'Username',
    password: 'Password',
    current_password: 'Current Password',
    new_password: 'New Password',
    confirm_password: 'Confirm Password',
    change_password: 'Change Password',
    security: 'Account Security',
    personal_info: 'Personal Information',
    login_title: 'Sign in to SmartWallet',
    login_subtitle: 'Access your digital wallet securely.',
    login_button: 'Sign in',
    login_no_account: "Don't have an account? Create one",
    register_title: 'Create your SmartWallet account',
    register_subtitle: 'Get started with a Tunisian Dinar wallet in seconds.',
    register_button: 'Sign up',
    register_has_account: 'Already have an account? Sign in',
    demo_mode_cta: 'Explore Demo Mode',
    demo_banner_title: 'Demo Mode Active',
    demo_banner_subtitle: 'Realistic local TND ledger · No server writes',

    home_hero_eyebrow: 'TUNISIAN FINTECH · MILLIME PRECISION',
    home_hero_title: 'Your smart wallet, effortless even offline.',
    home_hero_subtitle:
      'Track spending in Tunisian Dinars down to the millime, send instant P2P transfers, and stay on top of your monthly budget.',
    home_cta_start: 'Get started',
    home_cta_demo: 'Try Live Demo',
    home_cta_login: 'Sign in',
    home_features_title: 'Built for financial reliability',
    home_feature_offline_title: 'Offline-First with IndexedDB',
    home_feature_offline_desc: 'Record operations without internet and automatically sync when connectivity returns.',
    home_feature_millimes_title: 'Exact millime arithmetic',
    home_feature_millimes_desc: 'Integer minor-unit math with zero floating-point drift across TND, EUR, and USD.',
    home_feature_realtime_title: 'Analytics & Budget Alerts',
    home_feature_realtime_desc: '30-day cumulative curve, monthly trends, and customizable Tunisian categories.',
  },
};
