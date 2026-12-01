import type { Locale } from '@/types';
import type { ApplicationService } from './application.types';
import type { ValidationMessages } from './applicationValidation';
import type { FieldGroupKey } from './applicationFormLayout';
import { getMyApplicationsContent } from './myApplications.content';

/**
 * EH-TP-05 (New Application) copy — Arabic authoritative, English best-effort.
 * Service labels are **reused from the one approved source**
 * (`myApplications.content.ts`) so the five BRD §6 labels never fork. Field and
 * section labels live in the form schema itself (`BR-0103` — centrally
 * configured), not here.
 */

export interface NewApplicationContent {
  readonly documentTitle: string;
  readonly title: string;
  readonly intro: string;
  readonly breadcrumbLabel: string;
  readonly breadcrumbApplications: string;
  readonly stepperLabel: string;
  /** The step card's position pill, from the derived step list. */
  readonly stepCounter: (step: number, total: number) => string;
  /**
   * P-395 — one step can show several schema sections; its name joins
   * theirs («المؤهلات العلمية والشهادات المهنية»).
   */
  readonly joinStepTitles: (titles: readonly string[]) => string;
  /**
   * The wizard's fixed steps. The steps BETWEEN them are one per schema
   * section and take their names from the schema itself
   * (`dm-gap-01.2026-09-21`), so a new section needs no copy here.
   */
  readonly steps: {
    readonly services: string;
    readonly attachments: string;
    readonly review: string;
  };
  /**
   * One line under each step's name (FADS kit, EH-TP-05). They describe THIS
   * form's own steps — what the person is about to do — and claim nothing
   * about what a service covers.
   */
  /** Shown when the Academy's own record filled fields in (owner ruling). */
  readonly prefill: {
    readonly title: string;
    readonly body: string;
  };
  readonly stepDescriptions: {
    readonly services: string;
    readonly attachments: string;
    readonly review: string;
  };
  /** Repeatable groups — the nouns themselves come from the schema. */
  /** A section's field group: its header tag while a field holds an error. */
  readonly fieldGroup: {
    readonly needsFix: string;
    /** P-395 — a sub-group whose required answers are all valid. */
    readonly complete: string;
    /** P-395 — a sub-group with nothing required in it. */
    readonly optional: string;
    /** P-395 — sub-group titles inside a section (J-Personal). */
    readonly titles: Readonly<Record<FieldGroupKey, string>>;
  };
  /**
   * P-395 (J-Personal-Verified) — the `P-392` identity the Academy verified,
   * shown as a summary card. It does not name a source: for a signed-in
   * applicant it is the Academy's own record (FAST), not always Yaqeen.
   */
  readonly verified: {
    readonly title: string;
    readonly note: string;
    readonly nameAr: string;
    readonly nameEn: string;
  };
  readonly repeatable: {
    /** P-395 — a collapsed entry's «تعديل», and its name for a screen reader. */
    readonly edit: string;
    readonly editLabel: (entry: string) => string;
    /** A collapsed entry with nothing answered yet. */
    readonly noAnswers: string;
    /** A collapsed entry's file, in its summary line. */
    readonly attached: (label: string) => string;
    readonly remove: string;
    readonly removeLabel: (entry: string) => string;
    readonly added: (entry: string) => string;
    readonly removed: (entry: string) => string;
    readonly empty: string;
  };
  readonly services: Readonly<Record<ApplicationService, string>>;
  readonly serviceStep: {
    readonly legend: string;
    readonly hint: string;
    /** `BR-0113`: Speaker is internal-only — never self-service selectable. */
    readonly speakerNote: string;
    readonly noneSelectedError: string;
    readonly requiredBecause: (services: string) => string;
    /** Live-region announcement when the visible/required fields change. */
    readonly fieldsUpdated: string;
  };
  readonly attachmentsStep: {
    readonly intro: string;
    readonly requiredTag: string;
    readonly optionalTag: string;
    readonly hint: (formats: string, maxMb: number, maxCount: number) => string;
    readonly browseLabel: string;
    readonly removeLabel: string;
    readonly uploadFailed: string;
    /** The proxy refused the body before the API saw it (413). */
    readonly uploadTooLargeForServer: string;
    /** Appended to an unexpected failure so it can be reported precisely. */
    readonly uploadFailureCode: (status: number) => string;
    readonly removeFailed: string;
    /** BUG-064 — open an uploaded file to check it. */
    readonly openFile: string;
    readonly openFileLabel: (fileName: string) => string;
  };
  readonly review: {
    readonly intro: string;
    readonly servicesTitle: string;
    readonly attachmentsTitle: string;
    readonly missingTitle: string;
    readonly notProvided: string;
    readonly editSection: string;
    readonly yes: string;
    readonly no: string;
  };
  readonly actions: {
    readonly next: string;
    /** «التالي: <next step>» — the next button names where it goes. */
    readonly nextStep: (title: string) => string;
    readonly back: string;
    readonly saveDraft: string;
    readonly submit: string;
    readonly retry: string;
    readonly goToApplications: string;
    readonly viewDetails: string;
  };
  readonly draft: {
    readonly resumedNotice: string;
    readonly savedPrefix: string;
    readonly saving: string;
    readonly saveFailed: string;
  };
  readonly confirm: {
    readonly title: string;
    readonly body: string;
    readonly confirmLabel: string;
    readonly cancelLabel: string;
    readonly dismissLabel: string;
  };
  readonly unsaved: {
    readonly title: string;
    readonly body: string;
    readonly leaveLabel: string;
    readonly stayLabel: string;
    readonly dismissLabel: string;
  };
  readonly success: {
    readonly title: string;
    readonly body: string;
    readonly referenceLabel: string;
  };
  readonly blocked: {
    readonly title: string;
    readonly body: string;
    readonly viewCurrent: string;
  };
  /** J-01/F3/AC-4 — an accredited trainer adds a service (J-03) instead of
   *  re-applying, so this block needs its own wording and its own exit. */
  readonly blockedTrainer: {
    readonly title: string;
    readonly body: string;
    readonly addService: string;
  };
  readonly schemaUnavailable: {
    readonly title: string;
    readonly body: string;
  };
  /** J-02 — a staff member fills the form for an existing user (`F-0102`). */
  readonly nomination: {
    readonly title: string;
    readonly onBehalf: (name: string) => string;
    /** NominationsPage's breadcrumb root — kept as it is on that page. */
    readonly breadcrumbRoot: string;
    /** P-395 — the form's breadcrumb root and its success exit (J-Nom-Form, J-Nom-Success). */
    readonly joinRequests: string;
    readonly breadcrumbList: string;
    readonly successTitle: string;
    readonly successBody: (name: string) => string;
    readonly backToSearch: string;
    readonly openInInbox: string;
    readonly blockedTitle: string;
    readonly blockedOpen: (name: string) => string;
    readonly blockedTrainer: (name: string) => string;
    readonly search: {
      readonly documentTitle: string;
      readonly title: string;
      readonly lead: string;
      readonly regionLabel: string;
      readonly label: string;
      readonly placeholder: string;
      readonly hint: string;
      readonly resultsLabel: string;
      readonly noResultsTitle: string;
      readonly noResultsBody: (term: string) => string;
      readonly columns: {
        readonly name: string;
        readonly email: string;
        readonly userId: string;
        readonly action: string;
      };
      readonly select: string;
      readonly blocked: Readonly<Record<'self' | 'approved-trainer' | 'open-application', string>>;
      readonly notFoundTitle: string;
      readonly notFoundBody: string;
    };
  };
  /** Control labels for the DS DatePicker the `date` fields render. */
  readonly datePicker: {
    readonly placeholder: string;
    readonly todayLabel: string;
    readonly previousMonthLabel: string;
    readonly nextMonthLabel: string;
    readonly yearDropdownLabel: string;
  };
  /** Control labels for the DS NumberInput the `number` fields render. */
  readonly numberInput: {
    readonly incrementLabel: string;
    readonly decrementLabel: string;
  };
  /**
   * A `multi-select` shown as a dropdown (`display: 'dropdown'`) — the
   * Kingdom's cities, the Academy's programmes (BUG-004/BUG-005).
   */
  readonly multiSelect: {
    readonly placeholder: string;
    readonly noOptions: string;
    readonly loading: string;
    /** The accessible name of the chosen values' list. */
    readonly chosen: (fieldLabel: string) => string;
    /** The remove button's accessible name. */
    readonly remove: (valueLabel: string) => string;
    /** The list fetched at runtime could not be had — «أخرى» still works. */
    readonly runtimeUnavailable: string;
  };
  readonly errors: {
    readonly loadFailedTitle: string;
    readonly loadFailedBody: string;
    readonly submitFailedTitle: string;
    readonly submitFailedBody: string;
  };
  readonly validation: ValidationMessages & {
    readonly summaryTitle: string;
    readonly missingAttachment: (label: string) => string;
    /**
     * BUG-066 — a stored file in a format the form no longer accepts (a DOC or
     * DOCX saved before the join request became PDF-only): replace it.
     */
    readonly replaceAttachment: (label: string, fileName: string, formats: string) => string;
  };
}

const ar: NewApplicationContent = {
  documentTitle: 'طلب جديد | منصة الخبراء والمدربين',
  title: 'طلب انضمام جديد',
  intro:
    'اختر الخدمة أو الخدمات التي ترغب في تقديمها، وأكمل الحقول المطلوبة، وأرفق مستنداتك، ثم راجع طلبك وقدّمه. يمكنك حفظ طلبك كمسودة في أي وقت.',
  breadcrumbLabel: 'مسار التنقل',
  breadcrumbApplications: 'طلباتي',
  stepperLabel: 'خطوات الطلب',
  stepCounter: (step, total) => `الخطوة ${step} من ${total}`,
  joinStepTitles: (titles) => titles.join(' و'),
  steps: {
    services: 'اختيار الخدمات',
    attachments: 'المرفقات',
    review: 'المراجعة والتقديم',
  },
  prefill: {
    title: 'عبّأنا بعض الحقول من بياناتك لدى الأكاديمية',
    body: 'بيانات الهوية الموثّقة لدى الأكاديمية للعرض فقط ولا تُعدّل هنا. راجع بقية الحقول وعدّل ما تغيّر منها. لن يُرسل شيء حتى تكمل الطلب وترسله بنفسك.',
  },
  stepDescriptions: {
    services: 'اختر ما تتقدّم له',
    attachments: 'أرفق مستنداتك',
    review: 'راجع وأرسل',
  },
  fieldGroup: {
    needsFix: 'يحتاج تصحيح',
    complete: 'مكتمل',
    optional: 'اختياري',
    titles: {
      name: 'الاسم',
      identity: 'الهوية',
      sector: 'القطاع والمجال',
      links: 'الروابط',
      other: 'بيانات أخرى',
    },
  },
  verified: {
    title: 'بيانات موثّقة',
    note: 'بيانات هويتك الموثّقة لدى الأكاديمية تُعرض كما هي ولا تُعدَّل هنا.',
    nameAr: 'الاسم (بالعربية)',
    nameEn: 'الاسم (بالإنجليزية)',
  },
  repeatable: {
    edit: 'تعديل',
    editLabel: (entry) => `تعديل ${entry}`,
    noAnswers: 'لم تُعبّأ بعد.',
    attached: (label) => `${label} مرفقة`,
    remove: 'إزالة',
    removeLabel: (entry) => `إزالة ${entry}`,
    added: (entry) => `تمت إضافة ${entry}.`,
    removed: (entry) => `تم حذف ${entry}.`,
    empty: 'لم تُضف أي مدخلات بعد.',
  },
  services: getMyApplicationsContent('ar').services,
  serviceStep: {
    legend: 'الخدمات المطلوبة',
    hint: 'يمكنك اختيار خدمة واحدة أو أكثر في طلب واحد، وتتحدد الحقول المطلوبة تلقائيًا وفق اختيارك.',
    speakerNote:
      'خدمة «متحدث» تُسجَّل داخليًا من قبل الأكاديمية لمناسبات محددة، ولا تتوفر عبر التقديم الذاتي.',
    noneSelectedError: 'اختر خدمة واحدة على الأقل للمتابعة.',
    requiredBecause: (services) => `مطلوب لخدمة: ${services}`,
    fieldsUpdated: 'تم تحديث الحقول المطلوبة وفق الخدمات المختارة.',
  },
  attachmentsStep: {
    intro: 'أرفق المستندات المطلوبة وفق الخدمات التي اخترتها. يتم التحقق من الملف فور رفعه.',
    requiredTag: 'مطلوب',
    optionalTag: 'اختياري',
    hint: (formats, maxMb, maxCount) =>
      `الصيغ المقبولة: ${formats} — الحد الأقصى ${maxMb} م.ب لكل ملف، وعدد الملفات ${maxCount}.`,
    browseLabel: 'اختر ملفًا',
    removeLabel: 'إزالة',
    uploadFailed: 'تعذّر رفع الملف. أزِله ثم أعد المحاولة.',
    uploadTooLargeForServer:
      'حجم الملف أكبر مما يقبله الخادم. جرّب ملفًا أصغر، أو أبلغ الدعم الفني بذلك.',
    uploadFailureCode: (status) => ` (رمز ${status})`,
    removeFailed: 'تعذّر حذف الملف، وما زال محفوظًا في الطلب. أعد المحاولة.',
    openFile: 'عرض الملف',
    openFileLabel: (fileName) => `عرض الملف ${fileName} في نافذة جديدة`,
  },
  review: {
    intro: 'راجع بيانات طلبك قبل التقديم. يمكنك تعديل أي قسم قبل الإرسال.',
    servicesTitle: 'الخدمات المختارة',
    attachmentsTitle: 'المرفقات',
    missingTitle: 'عناصر ناقصة يجب إكمالها قبل التقديم',
    notProvided: 'لم يُدخل',
    editSection: 'تعديل',
    yes: 'نعم',
    no: 'لا',
  },
  actions: {
    next: 'التالي',
    nextStep: (title) => `التالي: ${title}`,
    back: 'السابق',
    saveDraft: 'حفظ كمسودة',
    submit: 'تقديم الطلب',
    retry: 'إعادة المحاولة',
    goToApplications: 'الذهاب إلى طلباتي',
    viewDetails: 'عرض تفاصيل الطلب',
  },
  draft: {
    resumedNotice: 'تم استئناف مسودتك المحفوظة.',
    savedPrefix: 'آخر حفظ:',
    saving: 'جارٍ الحفظ…',
    saveFailed: 'تعذّر حفظ المسودة. حاول مرة أخرى.',
  },
  confirm: {
    title: 'تأكيد تقديم الطلب',
    body: 'بعد التقديم سيُصدر رقم مرجعي لطلبك ولن يمكنك تعديله من هذه الصفحة. هل تريد المتابعة؟',
    confirmLabel: 'تأكيد التقديم',
    cancelLabel: 'إلغاء',
    dismissLabel: 'إغلاق',
  },
  unsaved: {
    title: 'تغييرات غير محفوظة',
    body: 'لديك تغييرات لم تُحفظ. إذا غادرت الصفحة الآن فستفقد هذه التغييرات.',
    leaveLabel: 'مغادرة دون حفظ',
    stayLabel: 'البقاء في الصفحة',
    dismissLabel: 'إغلاق',
  },
  success: {
    title: 'تم تقديم طلبك بنجاح',
    body: 'استلمت الأكاديمية طلبك وسيصلك إشعار عند كل تحديث لحالته. احتفظ برقمك المرجعي للمتابعة.',
    referenceLabel: 'الرقم المرجعي',
  },
  blocked: {
    title: 'لا يمكن إنشاء طلب جديد',
    body: 'لديك طلب قيد المعالجة، ولا يمكن تقديم طلب جديد قبل اكتمال معالجته.',
    viewCurrent: 'عرض الطلب الحالي',
  },
  blockedTrainer: {
    title: 'أنت مدرب معتمد بالفعل',
    body: 'حسابك يحمل دور مدرب معتمد، ولا حاجة لتقديم طلب انضمام جديد. لإضافة خدمة لم تُعتمد لك بعد، استخدم طلب «إضافة خدمة» على طلبك المعتمد — ولن يُطلب منك سوى الحقول الناقصة لتلك الخدمة.',
    addService: 'إضافة خدمة',
  },
  nomination: {
    title: 'تسجيل متقدّم جديد',
    onBehalf: (name) =>
      `تُعبّئ هذا الطلب نيابةً عن: ${name}. يُسجَّل الطلب باسمه وعلى حسابه، ويُسجَّل اسمك بصفتك من رشّحه، ويُبلَّغ المتقدّم عند تقديم الطلب.`,
    breadcrumbRoot: 'صندوق الطلبات',
    joinRequests: 'طلبات الانضمام',
    breadcrumbList: 'تسجيل متقدّم',
    successTitle: 'تم تقديم الطلب نيابةً عن المتقدّم',
    successBody: (name) =>
      `قُدّم الطلب باسم ${name} ودخل قائمة الفرز مباشرةً، وسيصله إشعار بتقديمه.`,
    backToSearch: 'تسجيل متقدّم آخر',
    openInInbox: 'صندوق الطلبات',
    blockedTitle: 'لا يمكن فتح طلب لهذا المستخدم',
    blockedOpen: (name) =>
      `لدى ${name} طلب قيد المعالجة، ولا يُفتح له طلب جديد قبل اكتمال معالجته.`,
    blockedTrainer: (name) =>
      `${name} مدرب معتمد بالفعل؛ تُضاف له الخدمات عبر طلب «إضافة خدمة» لا بطلب انضمام جديد.`,
    search: {
      documentTitle: 'تسجيل متقدّم جديد — منصة الخبراء',
      title: 'تسجيل متقدّم جديد',
      lead: 'ابحث عن المستخدم برقم المستخدم أو اسمه أو بريده الإلكتروني، ثم عبّئ طلب الانضمام نيابةً عنه. يجب أن يكون للمتقدّم حساب في المنصة.',
      regionLabel: 'البحث عن مستخدم',
      label: 'رقم المستخدم أو الاسم أو البريد الإلكتروني',
      placeholder: 'مثال: نورة أو noura@example.sa',
      hint: 'حرفان على الأقل.',
      resultsLabel: 'المستخدمون المطابقون',
      noResultsTitle: 'لا يوجد مستخدم مطابق',
      noResultsBody: (term) =>
        `لم نجد حسابًا يطابق «${term}». يجب أن يسجّل المتقدّم الدخول إلى المنصة مرة واحدة على الأقل قبل ترشيحه.`,
      columns: {
        name: 'الاسم',
        email: 'البريد الإلكتروني',
        userId: 'رقم المستخدم',
        action: 'الإجراء',
      },
      select: 'تعبئة الطلب',
      blocked: {
        self: 'لا يمكنك ترشيح نفسك',
        'approved-trainer': 'مدرب معتمد',
        'open-application': 'لديه طلب قيد المعالجة',
      },
      notFoundTitle: 'المستخدم غير موجود',
      notFoundBody: 'لم يُعثر على هذا المستخدم أو أن حسابه غير نشط. ابحث عنه من جديد.',
    },
  },
  schemaUnavailable: {
    title: 'نموذج الطلب غير متاح حاليًا',
    body: 'لم يتم اعتماد خريطة حقول الطلب بعد. يُرجى المحاولة لاحقًا أو التواصل مع الأكاديمية.',
  },
  errors: {
    loadFailedTitle: 'تعذّر تحميل نموذج الطلب',
    loadFailedBody: 'حدث خطأ أثناء تحميل النموذج. يُرجى المحاولة مرة أخرى.',
    submitFailedTitle: 'تعذّر تقديم الطلب',
    submitFailedBody: 'حدث خطأ أثناء تقديم طلبك. لم يُفقد ما أدخلته — حاول مرة أخرى.',
  },
  datePicker: {
    placeholder: 'اختر تاريخًا',
    todayLabel: 'اليوم',
    previousMonthLabel: 'الشهر السابق',
    nextMonthLabel: 'الشهر التالي',
    yearDropdownLabel: 'اختر السنة',
  },
  numberInput: {
    incrementLabel: 'زيادة',
    decrementLabel: 'إنقاص',
  },
  multiSelect: {
    placeholder: 'ابحث واختر',
    noOptions: 'لا توجد نتائج مطابقة.',
    loading: 'جارٍ تحميل القائمة…',
    chosen: (fieldLabel) => `ما اخترته في «${fieldLabel}»`,
    remove: (valueLabel) => `إزالة ${valueLabel}`,
    runtimeUnavailable:
      'تعذّر تحميل قائمة برامج الأكاديمية الآن. اختر «أخرى» واكتب ما ترغب في تقديمه.',
  },
  validation: {
    required: 'هذا الحقل مطلوب.',
    maxLength: (max) => `الحد الأقصى ${max} حرفًا.`,
    invalidValue: 'القيمة المدخلة غير صحيحة.',
    dateNotFuture: 'لا يمكن أن يكون التاريخ في المستقبل.',
    dateNotPast: 'لا يمكن أن يكون التاريخ في الماضي.',
    dateTooEarly: (earliestYear) => `لا يمكن أن يسبق التاريخ عام ${earliestYear}.`,
    dateBeforeStart: 'لا يمكن أن يسبق تاريخ الانتهاء تاريخ البدء.',
    fileFormat: (formats) => `صيغة الملف غير مقبولة. الصيغ المسموحة: ${formats}.`,
    fileSize: (maxMb) => `حجم الملف يتجاوز الحد الأقصى (${maxMb} م.ب).`,
    fileCount: (max) => `الحد الأقصى لعدد الملفات هو ${max}.`,
    summaryTitle: 'أكمل العناصر التالية للمتابعة:',
    missingAttachment: (label) => `المرفق «${label}» مطلوب.`,
    replaceAttachment: (label, fileName, formats) =>
      `الملف «${fileName}» في «${label}» بصيغة لم تعد مقبولة. احذفه وارفع بدلًا منه ملفًا بصيغة ${formats}.`,
  },
};

const en: NewApplicationContent = {
  documentTitle: 'New Application | Expert & Trainer Hub',
  title: 'New join application',
  intro:
    'Choose the service(s) you want to offer, complete the required fields, attach your documents, then review and submit. You can save a draft at any time.',
  breadcrumbLabel: 'Breadcrumb',
  breadcrumbApplications: 'My applications',
  stepperLabel: 'Application steps',
  stepCounter: (step, total) => `Step ${step} of ${total}`,
  joinStepTitles: (titles) => titles.join(' & '),
  steps: {
    services: 'Select services',
    attachments: 'Attachments',
    review: 'Review & submit',
  },
  prefill: {
    title: 'We filled some fields in from your Financial Academy record',
    body: 'Identity details the Academy has verified are shown read-only and cannot be changed here. Check the other fields and correct anything that has changed. Nothing is sent until you complete and submit the application yourself.',
  },
  stepDescriptions: {
    services: 'Choose what you are applying for',
    attachments: 'Attach your documents',
    review: 'Review and submit',
  },
  fieldGroup: {
    needsFix: 'Needs correction',
    complete: 'Complete',
    optional: 'Optional',
    titles: {
      name: 'Name',
      identity: 'Identity',
      sector: 'Sector and field',
      links: 'Links',
      other: 'Other details',
    },
  },
  verified: {
    title: 'Verified details',
    note: 'Identity details the Academy has verified are shown as they are and cannot be changed here.',
    nameAr: 'Name (Arabic)',
    nameEn: 'Name (English)',
  },
  repeatable: {
    edit: 'Edit',
    editLabel: (entry) => `Edit ${entry}`,
    noAnswers: 'Not filled in yet.',
    attached: (label) => `${label} attached`,
    remove: 'Remove',
    removeLabel: (entry) => `Remove ${entry}`,
    added: (entry) => `${entry} added.`,
    removed: (entry) => `${entry} removed.`,
    empty: 'No entries added yet.',
  },
  services: getMyApplicationsContent('en').services,
  serviceStep: {
    legend: 'Requested services',
    hint: 'Select one or more services in a single application — the required fields adjust automatically.',
    speakerNote:
      'The “Speaker” service is registered internally by the Academy for specific events and is not available through self-service application.',
    noneSelectedError: 'Select at least one service to continue.',
    requiredBecause: (services) => `Required for: ${services}`,
    fieldsUpdated: 'The required fields were updated to match your selected services.',
  },
  attachmentsStep: {
    intro:
      'Attach the documents required for your selected services. Files are validated as soon as they are uploaded.',
    requiredTag: 'Required',
    optionalTag: 'Optional',
    hint: (formats, maxMb, maxCount) =>
      `Accepted formats: ${formats} — up to ${maxMb} MB per file, ${maxCount} file(s).`,
    browseLabel: 'Choose a file',
    removeLabel: 'Remove',
    uploadFailed: 'The file could not be uploaded. Remove it and try again.',
    uploadTooLargeForServer:
      'The file is larger than the server accepts. Try a smaller one, or report this to support.',
    uploadFailureCode: (status) => ` (code ${status})`,
    removeFailed: 'The file could not be removed and is still on the application. Try again.',
    openFile: 'View file',
    openFileLabel: (fileName) => `View the file ${fileName} in a new window`,
  },
  review: {
    intro: 'Review your application before submitting. You can edit any section first.',
    servicesTitle: 'Selected services',
    attachmentsTitle: 'Attachments',
    missingTitle: 'Missing items to complete before submitting',
    notProvided: 'Not provided',
    editSection: 'Edit',
    yes: 'Yes',
    no: 'No',
  },
  actions: {
    next: 'Next',
    nextStep: (title) => `Next: ${title}`,
    back: 'Back',
    saveDraft: 'Save draft',
    submit: 'Submit application',
    retry: 'Try again',
    goToApplications: 'Go to My applications',
    viewDetails: 'View application details',
  },
  draft: {
    resumedNotice: 'Your saved draft has been resumed.',
    savedPrefix: 'Last saved:',
    saving: 'Saving…',
    saveFailed: 'Could not save the draft. Try again.',
  },
  confirm: {
    title: 'Confirm submission',
    body: 'After submitting, a reference number is issued and the application can no longer be edited from this page. Continue?',
    confirmLabel: 'Confirm & submit',
    cancelLabel: 'Cancel',
    dismissLabel: 'Close',
  },
  unsaved: {
    title: 'Unsaved changes',
    body: 'You have unsaved changes. If you leave now, those changes will be lost.',
    leaveLabel: 'Leave without saving',
    stayLabel: 'Stay on this page',
    dismissLabel: 'Close',
  },
  success: {
    title: 'Your application has been submitted',
    body: 'The Academy has received your application; you will be notified on every status update. Keep your reference number for follow-up.',
    referenceLabel: 'Reference number',
  },
  blocked: {
    title: 'A new application cannot be started',
    body: 'You already have an application in progress; a new one cannot be submitted until it is decided.',
    viewCurrent: 'View current application',
  },
  blockedTrainer: {
    title: 'You are already an accredited trainer',
    body: 'Your account holds an approved Trainer role, so a new join application is not needed. To add a service you are not yet approved for, use the Add Service request on your approved application — you will only be asked for the fields missing for that service.',
    addService: 'Add a service',
  },
  nomination: {
    title: 'Register a new applicant',
    onBehalf: (name) =>
      `You are filling this application on behalf of ${name}. It is recorded in their name and on their account, you are recorded as the nominator, and the applicant is notified when it is submitted.`,
    breadcrumbRoot: 'Application inbox',
    joinRequests: 'Join requests',
    breadcrumbList: 'Register an applicant',
    successTitle: 'Application submitted on the applicant’s behalf',
    successBody: (name) =>
      `The application was submitted in ${name}’s name and went straight into screening; they will be notified.`,
    backToSearch: 'Register another applicant',
    openInInbox: 'Application inbox',
    blockedTitle: 'An application cannot be opened for this user',
    blockedOpen: (name) =>
      `${name} already has an application in progress; a new one cannot be opened until it is decided.`,
    blockedTrainer: (name) =>
      `${name} is already an accredited trainer; services are added through an add-service request, not a new application.`,
    search: {
      documentTitle: 'Register a new applicant — Expert Hub',
      title: 'Register a new applicant',
      lead: 'Find the user by user id, name or email, then fill the join application on their behalf. The applicant must have an account on the platform.',
      regionLabel: 'Find a user',
      label: 'User id, name or email',
      placeholder: 'e.g. Noura or noura@example.sa',
      hint: 'At least two characters.',
      resultsLabel: 'Matching users',
      noResultsTitle: 'No matching user',
      noResultsBody: (term) =>
        `No account matches “${term}”. The applicant must sign in to the platform at least once before they can be nominated.`,
      columns: {
        name: 'Name',
        email: 'Email',
        userId: 'User id',
        action: 'Action',
      },
      select: 'Fill the application',
      blocked: {
        self: 'You cannot nominate yourself',
        'approved-trainer': 'Accredited trainer',
        'open-application': 'Has an application in progress',
      },
      notFoundTitle: 'User not found',
      notFoundBody: 'This user was not found or their account is inactive. Search for them again.',
    },
  },
  schemaUnavailable: {
    title: 'The application form is currently unavailable',
    body: 'The application field map has not been approved yet. Please try again later or contact the Academy.',
  },
  errors: {
    loadFailedTitle: 'Could not load the application form',
    loadFailedBody: 'Something went wrong while loading the form. Please try again.',
    submitFailedTitle: 'Could not submit the application',
    submitFailedBody:
      'Something went wrong while submitting. Nothing you entered was lost — try again.',
  },
  datePicker: {
    placeholder: 'Select a date',
    todayLabel: 'Today',
    previousMonthLabel: 'Previous month',
    nextMonthLabel: 'Next month',
    yearDropdownLabel: 'Select year',
  },
  numberInput: {
    incrementLabel: 'Increase',
    decrementLabel: 'Decrease',
  },
  multiSelect: {
    placeholder: 'Search and choose',
    noOptions: 'No matching results.',
    loading: 'Loading the list…',
    chosen: (fieldLabel) => `Your choices for “${fieldLabel}”`,
    remove: (valueLabel) => `Remove ${valueLabel}`,
    runtimeUnavailable:
      'The Academy’s programme list could not be loaded right now. Choose “Other” and name what you would like to deliver.',
  },
  validation: {
    required: 'This field is required.',
    maxLength: (max) => `Maximum length is ${max} characters.`,
    invalidValue: 'The entered value is invalid.',
    dateNotFuture: 'The date cannot be in the future.',
    dateNotPast: 'The date cannot be in the past.',
    dateTooEarly: (earliestYear) => `The date cannot be earlier than ${earliestYear}.`,
    dateBeforeStart: 'The end date cannot be before the start date.',
    fileFormat: (formats) => `File format not accepted. Allowed formats: ${formats}.`,
    fileSize: (maxMb) => `The file exceeds the maximum size (${maxMb} MB).`,
    fileCount: (max) => `The maximum number of files is ${max}.`,
    summaryTitle: 'Complete the following to continue:',
    missingAttachment: (label) => `The attachment “${label}” is required.`,
    replaceAttachment: (label, fileName, formats) =>
      `The file “${fileName}” in “${label}” is in a format no longer accepted. Remove it and upload a ${formats} file instead.`,
  },
};

const CONTENT: Record<Locale, NewApplicationContent> = { ar, en };

export function getNewApplicationContent(locale: Locale): NewApplicationContent {
  return CONTENT[locale] ?? CONTENT.ar;
}
