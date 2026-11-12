import type { Locale } from '@/types';
import { getMyApplicationsContent } from '../applications/myApplications.content';
import type { AssignmentRequestStatus, AssignmentServiceType } from './assignment.types';
import type {
  MatchExclusionReason,
  CandidatePreviousOffer,
  WeightedCriterionId,
} from './matching.types';
import type { ProspectiveTrainerStatus } from './prospectiveTrainer.types';
import type { RankOrderLabels } from './rankOrder';
import type {
  CentreRequestType,
  CentreRequestValidationCode,
  CONSULTATION_TYPES,
  DeliveryMode,
  LANGUAGES,
  PERIODS,
  TRAINEE_LEVELS,
} from './centreRequestForm.types';
import { arNumber } from '../../shared/formatting';
import { getTrainerClassificationLabels } from '../directory/directory.content';

/**
 * EH-INT-09 (Assignment Requests) copy — Arabic authoritative, English
 * best-effort.
 *
 * Two things this copy is deliberate about:
 *
 * - **The pulled data is labelled as pulled.** F3/AC-1 says there is no manual
 *   entry, so every panel says where its values came from. A read-only field
 *   with no explanation looks like a form someone disabled by mistake.
 * - **The undefined services say *why* they are unavailable.** J-16's matrices
 *   for Consultant, Content Developer and Question Writer are empty and marked
 *   pending. "Not available" would read as a bug; "the data for this service is
 *   not defined yet" is the truth.
 */

export interface AssignmentsContent {
  readonly documentTitle: string;
  readonly listTitle: string;
  readonly listDescription: string;
  readonly create: string;
  readonly resultsLabel: string;
  readonly columns: {
    readonly reference: string;
    readonly service: string;
    readonly program: string;
    readonly headcount: string;
    readonly status: string;
    readonly created: string;
  };
  readonly statuses: Readonly<Record<AssignmentRequestStatus, string>>;
  readonly headcountValue: (count: number) => string;
  /** F4/AC-2 — a multi-person request is a distinct case, and is marked. */
  readonly multiHeadcountNote: string;
  readonly empty: { readonly title: string; readonly body: string };

  readonly form: {
    readonly documentTitle: string;
    readonly breadcrumbLabel: string;
    readonly breadcrumbList: string;
    readonly title: string;
    readonly intro: string;
    /** Kept for the list and matching pages: the accreditation service labels. */
    readonly services: Readonly<Record<AssignmentServiceType, string>>;
    /* — الخيارات الرئيسية (the workbook's main options) — */
    readonly mainHeading: string;
    readonly centreLabel: string;
    readonly requestTypeLabel: string;
    /** «الفئة المطلوبة» — shown only for a type routed to several categories. */
    readonly serviceTypeLabel: string;
    readonly serviceTypeHint: string;
    readonly responsibleLabel: string;
    readonly responsibleHint: string;
    /** Notion «Assignment Matrix» — «نوع الطلب». */
    readonly requestTypes: Readonly<Record<CentreRequestType, string>>;
    /* — بيانات البرنامج التدريبي — */
    readonly detailsHeading: string;
    /** Field labels, per the matrix's form that uses each wording. */
    readonly fields: {
      /** Forms 1–2 «اسم البرنامج». */
      readonly programName: string;
      /** Form 3 «اسم الفعالية». */
      readonly eventName: string;
      /** Form 4 «اسم البرنامج/المحتوى». */
      readonly contentTitle: string;
      /** Form 5 «اسم الاختبار». */
      readonly testName: string;
      readonly daysCount: string;
      /** Forms 1–3 «التاريخ المقرر». */
      readonly dateFrom: string;
      readonly dateTo: string;
      /** Forms 4–5 — the same Arabic wording, "Required date" in English. */
      readonly requiredDateFrom: string;
      readonly requiredDateTo: string;
      /** Form 6 «التاريخ المطلوب لتقديم الاستشارة». */
      readonly consultationDateFrom: string;
      readonly consultationDateTo: string;
      readonly period: string;
      readonly deliveryMechanism: string;
      readonly city: string;
      readonly trainingLanguage: string;
      readonly contentLanguage: string;
      readonly consultationLanguage: string;
      readonly traineeLevel: string;
      /** Forms 2–3 «اسم العميل (البرامج الخاصة)». */
      readonly clientName: string;
      /** Forms 4–5 — same Arabic wording, "Client name" in English. */
      readonly clientNameShort: string;
      /** Forms 1–3 «إضافة مدرب محدد من اختيار العميل / المركز». */
      readonly specificNominee: string;
      /** Forms 4–5 «إضافة مدرب/مختص محدد». */
      readonly specificPerson: string;
      /** Form 6 «إضافة استشاري محدد من اختيار العميل / المركز». */
      readonly specificConsultant: string;
      readonly consultationTopic: string;
      readonly expectedHours: string;
      readonly consultationType: string;
      readonly beneficiary: string;
      readonly specializationDomain: string;
      /** J-16/F4 — «العدد المطلوب من الخبراء»; ≥ 1, no approved maximum. */
      readonly requiredHeadcount: string;
      /** Forms 1–3 «النشرة التعريفية». */
      readonly brochure: string;
      /** Form 4 — same Arabic wording, "Brief / brochure" in English. */
      readonly briefBrochure: string;
      /** Form 5 «المادة» (Notion, 2026-09-29). */
      readonly material: string;
      /** Form 6 «المرفقات». */
      readonly attachments: string;
      /** UAT `BUG-079` — forms 2–3 «وصف الطلب», in place of the brochure. */
      readonly requestDescription: string;
      readonly notes: string;
    };
    /** The matrix's option lists. */
    readonly options: {
      readonly daysOther: string;
      readonly periods: Readonly<Record<(typeof PERIODS)[number], string>>;
      readonly deliveryModes: Readonly<Record<DeliveryMode, string>>;
      readonly languages: Readonly<Record<(typeof LANGUAGES)[number], string>>;
      readonly traineeLevels: Readonly<Record<(typeof TRAINEE_LEVELS)[number], string>>;
      readonly consultationTypes: Readonly<Record<(typeof CONSULTATION_TYPES)[number], string>>;
    };
    readonly cityHint: string;
    readonly hoursHint: string;
    readonly headcountHint: string;
    /** J-16/F5 — what naming a person does to the request. */
    readonly nomineeHint: string;
    /* — the repeatable named-expert picker (up to `requiredHeadcount`) — */
    readonly addNominee: string;
    /** UAT `BUG-080` — «إرفاق السيرة الذاتية لمدرب جديد»: a new trainer by CV. */
    readonly prospective: {
      readonly heading: string;
      readonly hint: string;
      readonly add: string;
      readonly card: (position: number) => string;
      readonly remove: (position: number) => string;
      readonly fullName: string;
      readonly email: string;
      readonly mobile: string;
      readonly contactHint: string;
      readonly cv: string;
    };
    /** Names the picker on slot n, and the card it fills. */
    readonly nomineeSlot: (position: number) => string;
    readonly nomineeRemove: (position: number) => string;
    /** The identifying value the nominee lookup serves beside the name. */
    readonly nomineeReference: (id: string) => string;
    /** Announced politely whenever the count changes. */
    readonly nomineeCount: (chosen: number, headcount: number) => string;
    /** Why «+ إضافة خبير» is unavailable. */
    readonly nomineeLimit: (headcount: number) => string;
    readonly notesPlaceholder: string;
    /** «مجال التخصص» is searchable (UAT `BUG-078`); said when nothing matches. */
    readonly domainNoMatches: string;
    /** UAT `BUG-079` — forms 2–3: the brochure OR a description, either is enough. */
    readonly briefOrDescriptionHint: string;
    readonly optionalHint: string;
    /** RUN-030 / BUG-004 — picking the FAST programme and plan (forms 1–2). */
    readonly fast: {
      readonly heading: string;
      readonly searchLabel: string;
      readonly programmeLabel: string;
      readonly planLabel: string;
      readonly loading: string;
      readonly noProgrammes: string;
      readonly noPlans: string;
      readonly planOption: (code: string, from: string, to: string, city: string) => string;
      readonly closed: string;
      readonly failed: string;
      readonly clear: string;
      /** Form 4 — a programme, no plan (`P-363`). */
      readonly programmeHeading: string;
    };
    readonly submit: string;
    /** «النشرة التعريفية» — stored before the request is sent. */
    readonly upload: {
      /** J-01's document rule, stated beside the uploader. */
      readonly hint: string;
      readonly browseLabel: string;
      readonly removeLabel: string;
      readonly formatError: string;
      readonly sizeError: string;
      /** 422 — the server refused the file under the same rule. */
      readonly refused: string;
      /** 400 `file-required` — an empty file. */
      readonly empty: string;
      readonly forbidden: string;
      readonly failed: string;
    };
    readonly errors: Readonly<Record<CentreRequestValidationCode, string>> & {
      /** Heads the error summary above the form footer (AS-New-Errors). */
      readonly summaryTitle: string;
    };
    readonly successTitle: string;
    readonly successBody: (reference: string) => string;
    readonly successNext: string;
    readonly backToList: string;
    readonly createAnother: string;
  };

  /** J-17 — matching, the pool, and the requesting party's decision. */
  readonly matching: {
    readonly documentTitle: (reference: string) => string;
    readonly heading: string;
    readonly poolSizeNote: (required: number, pool: number) => string;
    /** F1 — the engine. */
    readonly runEngine: string;
    readonly running: string;
    /** Says the model is a draft. The internal version id is not shown —
     *  it identifies a seed row, and means nothing to a matching officer. */
    readonly modelVersion: (version: string) => string;
    readonly rankedHeading: string;
    readonly scoreLabel: string;
    readonly criteria: Readonly<Record<WeightedCriterionId, string>>;
    /** F1/AC-2 — excluded entirely, and the page says why. */
    readonly excludedHeading: string;
    readonly excludedNote: string;
    readonly exclusionReasons: Readonly<Record<MatchExclusionReason, string>>;
    /** UAT `BUG-040` — the request in full, beside the candidates. */
    readonly requestDetailsHeading: string;
    readonly requestFields: { readonly reference: string; readonly createdBy: string };
    /** A slot came back to matching after the pool was decided. */
    readonly returnedTitle: string;
    readonly returnedBody: string;
    /** F2 — the manual path. */
    readonly manualHeading: string;
    readonly manualDescription: string;
    readonly manualSearchLabel: string;
    /** `BUG-039` — the manual results, under the search box that asked. */
    readonly manualResultsLabel: string;
    readonly manualNoResults: (query: string) => string;
    readonly manualExcludedNote: string;
    /** `P-388` — shown to whoever approves the pool. */
    readonly overrideNote: string;
    readonly selectedCount: (selected: number, required: number) => string;
    /** `BUG-039` — the selection, named, whichever path found each person. */
    readonly selectedHeading: string;
    readonly removeSelected: (name: string) => string;
    /** F3 — sending the pool. */
    readonly sendPool: string;
    readonly sendNote: string;
    readonly priceLabel: string;
    /** UAT `BUG-074` — beside the name of someone offered this request before. */
    readonly previousOffer: Readonly<Record<CandidatePreviousOffer, string>>;
    /** UAT `BUG-081` — the people the centre or client named, for review. */
    /** UAT `BUG-080` — the new trainers named by CV, tracked by the team. */
    readonly prospective: {
      readonly heading: string;
      readonly description: string;
      readonly statuses: Readonly<Record<ProspectiveTrainerStatus, string>>;
      readonly cvLink: (fileName: string) => string;
      readonly contact: string;
      readonly markContacted: string;
      readonly drop: string;
      readonly userIdLabel: string;
      readonly userIdHint: string;
      readonly link: string;
      readonly linkedTo: (name: string) => string;
      readonly application: (reference: string) => string;
      readonly nominate: string;
      readonly failed: string;
      readonly userNotFound: string;
      readonly alreadyLinked: string;
      readonly changed: string;
    };
    readonly requestedNominees: {
      readonly tag: string;
      readonly title: string;
      readonly body: (names: string) => string;
      /** Owner ruling 2026-11-12 — a named person who fails a rule is a note, not a refusal. */
      readonly reasonsNote: string;
    };
    readonly priceUnavailable: string;
    readonly priceSource: (reference: string) => string;
    readonly identityCardLink: string;
    /** F4 — the requesting party. */
    readonly decisionHeading: string;
    readonly decisionDescription: string;
    readonly approve: string;
    readonly reject: string;
    readonly rankHeading: string;
    readonly rankHint: string;
    /** Drag-to-rank's buttons and announcement (P-395). */
    readonly rankOrder: RankOrderLabels;
    readonly submitDecision: string;
    readonly decidedHeading: string;
    readonly goingForward: string;
    readonly backups: string;
    readonly fullRejectionTitle: string;
    readonly fullRejectionBody: string;
    /** AS-Pool-Rejected «إعادة المطابقة» — to the slot's re-routing (P-395). */
    readonly reMatch: string;
    readonly reMatchSlot: (slot: number) => string;
    readonly errors: Readonly<
      Record<'pool-size-wrong' | 'decisions-incomplete' | 'ranking-mismatch', string>
    >;
    readonly notAuthorized: string;
    readonly poolSentTitle: string;
    readonly poolSentBody: string;
    /** The pool card's size, e.g. «6 مرشحين». */
    readonly candidateCount: (count: number) => string;
    /** The decision bar's progress, e.g. «قررت 2 من 6». */
    readonly decidedCount: (decided: number, total: number) => string;
    /** Introduces the rating in «classification · التقييم 4.5». */
    readonly evaluationShort: string;
    /** The trainer classification, read from the directory's one approved list. */
    readonly classifications: ReturnType<typeof getTrainerClassificationLabels>;
    /** The request-details card's disclosure control. */
    readonly requestDetailsShow: string;
    readonly requestDetailsHide: string;
  };

  readonly errors: {
    readonly loadTitle: string;
    readonly loadBody: string;
    readonly submitFailed: string;
    readonly retry: string;
  };
}

const fmtAr = (value: number) => arNumber(value);

const ar: AssignmentsContent = {
  documentTitle: 'طلبات الإسناد — منصة الخبراء',
  listTitle: 'طلبات الإسناد',
  listDescription: 'طلبات احتياج المراكز والجهات الطالبة، وحالتها في مسار المطابقة والترشيح.',
  create: 'إنشاء طلب إسناد',
  resultsLabel: 'طلبات الإسناد',
  columns: {
    reference: 'رقم الطلب',
    service: 'الخدمة',
    program: 'البرنامج',
    headcount: 'العدد المطلوب',
    status: 'الحالة',
    created: 'تاريخ الإنشاء',
  },
  statuses: {
    matching: 'قيد المطابقة',
    nominated: 'تم الترشيح',
    closed: 'مغلق',
  },
  headcountValue: (count) => (count === 1 ? 'شخص واحد' : `${fmtAr(count)} أشخاص`),
  multiHeadcountNote: 'طلب متعدد: يقبل ترشيح أكثر من شخص عليه.',
  empty: {
    title: 'لا توجد طلبات إسناد',
    body: 'ابدأ بإنشاء طلب إسناد جديد لتحديد الاحتياج.',
  },

  form: {
    documentTitle: 'طلب تقديم برنامج — منصة الخبراء',
    breadcrumbLabel: 'مسار التنقل',
    breadcrumbList: 'طلبات الإسناد',
    title: 'طلب تقديم البرنامج',
    intro:
      'نموذج طلب الخبير أو المدرب المستقل من المراكز: حدّد الخيارات الرئيسية، ثم أكمل بيانات الطلب حسب نوعه.',
    services: {
      trainer: 'مدرب',
      consultant: 'مستشار',
      'content-developer': 'مطوّر محتوى',
      'question-writer': 'كاتب أسئلة',
    },
    mainHeading: 'الخيارات الرئيسية',
    centreLabel: 'اسم المركز',
    requestTypeLabel: 'نوع الطلب',
    serviceTypeLabel: 'الفئة المطلوبة',
    serviceTypeHint: 'يُطابَق الطلب مع الخبراء المعتمدين في هذه الفئة.',
    responsibleLabel: 'اسم المسؤول',
    responsibleHint: 'الموظف المُدخل للطلب.',
    requestTypes: {
      'general-program': 'برنامج تدريبي عام',
      'private-program': 'برنامج تدريبي خاص',
      'training-workshop': 'ورشة عمل',
      meeting: 'لقاء',
      seminar: 'ندوة',
      'content-development-request': 'تطوير محتوى',
      'question-writing': 'كتابة الأسئلة',
      'technical-presentations': 'عروض فنية / محاور البرامج',
      consultations: 'استشارات',
      other: 'أخرى',
    },
    detailsHeading: 'بيانات البرنامج التدريبي',
    fields: {
      programName: 'اسم البرنامج',
      eventName: 'اسم الفعالية',
      contentTitle: 'اسم البرنامج/المحتوى',
      testName: 'اسم الاختبار',
      daysCount: 'عدد الأيام',
      dateFrom: 'التاريخ المقرر (من)',
      dateTo: 'التاريخ المقرر (إلى)',
      requiredDateFrom: 'التاريخ المقرر (من)',
      requiredDateTo: 'التاريخ المقرر (إلى)',
      consultationDateFrom: 'التاريخ المطلوب لتقديم الاستشارة (من)',
      consultationDateTo: 'التاريخ المطلوب لتقديم الاستشارة (إلى)',
      period: 'الفترة',
      deliveryMechanism: 'آلية التنفيذ',
      city: 'المدينة / الموقع',
      trainingLanguage: 'لغة التدريب',
      contentLanguage: 'لغة المحتوى',
      consultationLanguage: 'لغة الاستشارة',
      traineeLevel: 'مستوى المتدربين',
      clientName: 'اسم العميل (البرامج الخاصة)',
      clientNameShort: 'اسم العميل (البرامج الخاصة)',
      specificNominee: 'إضافة مدرب محدد من اختيار العميل / المركز',
      specificPerson: 'إضافة مدرب/مختص محدد',
      specificConsultant: 'إضافة استشاري محدد من اختيار العميل / المركز',
      consultationTopic: 'موضوع الاستشارة',
      expectedHours: 'عدد الساعات المتوقعة',
      consultationType: 'نوع الاستشارة',
      beneficiary: 'الجهة المستفيدة من الاستشارة',
      specializationDomain: 'مجال التخصص',
      requiredHeadcount: 'العدد المطلوب من الخبراء',
      brochure: 'النشرة التعريفية',
      briefBrochure: 'النشرة التعريفية',
      material: 'المادة',
      attachments: 'المرفقات',
      requestDescription: 'وصف الطلب',
      notes: 'ملاحظات',
    },
    options: {
      daysOther: 'أخرى',
      periods: { morning: 'صباحية', evening: 'مسائية' },
      deliveryModes: { onsite: 'حضوري', online: 'عن بُعد', 'live-stream': 'بث مباشر' },
      languages: { ar: 'عربي', en: 'إنجليزي' },
      traineeLevels: { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' },
      consultationTypes: {
        individual: 'استشارة فردية',
        institutional: 'استشارة مؤسسية',
        'case-study': 'دراسة حالة',
        'assessment-audit': 'تقييم / تدقيق',
        other: 'أخرى',
      },
    },
    cityHint: 'اكتب اسم الموقع، أو «تيمز».',
    hoursHint: 'مثال: 6 ساعات.',
    headcountHint: 'عدد الخبراء المطلوبين لهذا الطلب (1 فأكثر).',
    nomineeHint:
      'كل خبير تسمّيه هنا يُعرض على فريق إدارة المدربين ليراجع ملاءمته أثناء المطابقة والترشيح، ولا يُرسل إليه العرض إلا بعد ذلك.',
    addNominee: 'إضافة خبير',
    prospective: {
      heading: 'إرفاق السيرة الذاتية لمدرب جديد',
      hint: 'لمدرب غير معتمد بعد: أرفق سيرته الذاتية وبيانات التواصل، وسيتواصل معه فريق إدارة المدربين لتسجيله واستكمال إجراءات الاعتماد. يستمر الطلب في المطابقة دون انتظاره.',
      add: 'إضافة مدرب جديد',
      card: (position) => `مدرب جديد ${fmtAr(position)}`,
      remove: (position) => `حذف المدرب الجديد ${fmtAr(position)}`,
      fullName: 'الاسم الكامل',
      email: 'البريد الإلكتروني',
      mobile: 'رقم الجوال',
      contactHint: 'أدخل البريد الإلكتروني أو رقم الجوال على الأقل.',
      cv: 'السيرة الذاتية',
    },
    nomineeSlot: (position) => `الخبير المحدد ${fmtAr(position)}`,
    nomineeRemove: (position) => `إزالة الخبير المحدد ${fmtAr(position)}`,
    nomineeReference: (id) => `المعرّف: ${id}`,
    nomineeCount: (chosen, headcount) =>
      `الخبراء المحددون: ${fmtAr(chosen)} من ${fmtAr(headcount)}`,
    nomineeLimit: (headcount) =>
      `بلغت العدد المطلوب (${fmtAr(headcount)}). ارفع العدد المطلوب من الخبراء لإضافة المزيد.`,
    notesPlaceholder: 'اكتب ملاحظاتك هنا',
    domainNoMatches: 'لا يوجد مجال مطابق.',
    briefOrDescriptionHint: 'ارفع النشرة التعريفية أو اكتب وصفًا للطلب؛ يكفي أحدهما.',
    optionalHint: 'اختياري.',
    fast: {
      heading: 'البرنامج والخطة',
      searchLabel: 'اكتب اسم البرنامج أو رمزه',
      programmeLabel: 'البرنامج',
      planLabel: 'الخطة',
      loading: 'جارٍ التحميل…',
      noProgrammes: 'لا توجد برامج مطابقة.',
      noPlans: 'لا توجد خطط مفتوحة لهذا البرنامج.',
      planOption: (code, from, to, city) =>
        `${code} · ${from} – ${to}${city === '' ? '' : ` · ${city}`}`,
      closed: 'هذه الخطة مغلقة أو منتهية أو ملغاة، ولا يمكن ربط الطلب بها. اختر خطة أخرى.',
      failed: 'تعذّر جلب بيانات الخطة. حاول مرة أخرى، أو أدخل البيانات يدويًا.',
      clear: 'إلغاء الربط والإدخال يدويًا',
      programmeHeading: 'البرنامج',
    },
    submit: 'إرسال الطلب',
    upload: {
      hint: 'الصيغ المقبولة: PDF وDOC وDOCX — الحد الأقصى 1 م.ب.',
      browseLabel: 'اختر ملفًا',
      removeLabel: 'إزالة',
      formatError: 'صيغة الملف غير مقبولة. الصيغ المسموحة: PDF وDOC وDOCX.',
      sizeError: 'حجم الملف يتجاوز الحد الأقصى (1 م.ب).',
      refused: 'رُفض الملف: يجب أن يكون PDF أو DOC أو DOCX وألا يتجاوز 1 م.ب.',
      empty: 'الملف فارغ. اختر ملفًا آخر.',
      forbidden: 'ليست لديك صلاحية رفع مرفقات طلبات الإسناد.',
      failed: 'تعذّر رفع الملف. يُرجى المحاولة مرة أخرى.',
    },
    errors: {
      summaryTitle: 'أكمل الحقول المطلوبة',
      'centre-required': 'اختر اسم المركز.',
      'request-type-required': 'اختر نوع الطلب.',
      'responsible-required': 'اختر اسم المسؤول.',
      'program-name-required': 'أدخل الاسم.',
      'days-invalid': 'اختر عدد الأيام.',
      'dates-required': 'حدّد التاريخ (من) و(إلى).',
      'dates-order': 'يجب ألا يسبق التاريخ (إلى) التاريخ (من).',
      'period-required': 'اختر الفترة.',
      'mechanism-required': 'اختر آلية التنفيذ.',
      'city-required': 'أدخل المدينة / الموقع.',
      'language-required': 'اختر اللغة.',
      'trainee-level-required': 'اختر مستوى المتدربين.',
      'client-required': 'أدخل اسم العميل.',
      'topic-required': 'أدخل موضوع الاستشارة.',
      'hours-invalid': 'أدخل عدد ساعات صحيحًا (1 فأكثر).',
      'consultation-type-required': 'اختر نوع الاستشارة.',
      'attachment-required': 'أرفق الملف المطلوب.',
      'brochure-or-description-required': 'ارفع النشرة التعريفية أو اكتب وصفًا للطلب.',
      'fast-plan-required': 'اختر البرنامج وخطته؛ الخطة إلزامية لهذا النوع من الطلبات.',
      'domain-required': 'اختر مجال التخصص.',
      'service-type-required': 'اختر الفئة المطلوبة.',
      'headcount-invalid': 'أدخل عددًا صحيحًا للخبراء (1 فأكثر).',
      'duplicate-nominee': 'لا يمكن اختيار الخبير نفسه أكثر من مرة.',
      'nominees-exceed-headcount': 'عدد الخبراء المحددين يتجاوز العدد المطلوب.',
      'prospective-incomplete':
        'أكمل بيانات كل مدرب جديد: الاسم، والبريد الإلكتروني أو رقم الجوال، والسيرة الذاتية.',
    },
    successTitle: 'تم إرسال الطلب',
    successBody: (reference) => `تم إنشاء طلب الإسناد برقم ${reference}.`,
    successNext: 'انتقل الطلب إلى مسار المطابقة والترشيح، وستصل التحديثات إلى فريق إدارة المدربين.',
    backToList: 'العودة إلى طلبات الإسناد',
    createAnother: 'إنشاء طلب آخر',
  },

  matching: {
    documentTitle: (reference) => `${reference} — المطابقة والترشيح`,
    heading: 'المطابقة والترشيح',
    poolSizeNote: (required, pool) =>
      `الطلب يحتاج ${fmtAr(required)}، ويجب إرسال ${fmtAr(pool)} مرشحًا بالضبط — ثلاثة لكل احتياج.`,
    runEngine: 'تشغيل محرك المطابقة',
    running: 'جارٍ التشغيل…',
    modelVersion: () => 'نموذج المطابقة: نسخة مبدئية — الأوزان غير معتمدة بعد.',
    rankedHeading: 'المرشحون المرتّبون',
    scoreLabel: 'الدرجة',
    criteria: {
      specialization: 'التخصص',
      location: 'المدينة',
      language: 'اللغة',
      'delivery-mode': 'نمط التقديم',
      evaluation: 'التقييم والتصنيف',
      availability: 'عدم تعارض المواعيد',
    },
    excludedHeading: 'مستبعدون',
    excludedNote:
      'استبعدهم محرك المطابقة لعدم استيفاء معيار إقصائي. يمكن اختيارهم يدويًا بالبحث عن الاسم.',
    exclusionReasons: {
      'schedule-conflict': 'تعارض مع ارتباط مؤكَّد',
      'file-status': 'ملف المدرب غير مفعّل',
      'not-accredited': 'غير معتمد للخدمة المطلوبة',
    },
    requestDetailsHeading: 'تفاصيل طلب الإسناد',
    requestFields: { reference: 'رقم الطلب', createdBy: 'مُنشئ الطلب' },
    returnedTitle: 'عاد الطلب إلى المطابقة',
    returnedBody:
      'خلا مقعد بعد اعتماد القائمة السابقة (اعتذار المرشح المحدد أو إلغاء ارتباط من الأكاديمية)، فلم يُرسل العرض لأحد تلقائيًا. ابنِ قائمة مرشحين جديدة للمقاعد الشاغرة لتمر بدورة الترشيح كاملة.',
    manualHeading: 'البحث اليدوي',
    manualDescription:
      'يمكنك بناء قائمة المرشحين يدويًا بدل محرك المطابقة، واختيار أي مدرب حتى إن لم يستوفِ معايير المطابقة.',
    manualSearchLabel: 'بحث باسم المدرب',
    manualResultsLabel: 'نتائج البحث',
    manualNoResults: (query) => `لا يوجد مدرب باسم «${query}».`,
    manualExcludedNote:
      'مطابقون للاسم ولا يستوفون معايير المطابقة للأسباب المبيّنة. يمكنك اختيارهم، وتظهر الأسباب لصاحب الطلب عند الموافقة، إلا من لديه ارتباط مؤكَّد في المواعيد نفسها:',
    overrideNote: 'اختير يدويًا رغم:',
    selectedCount: (selected, required) => `اخترت ${fmtAr(selected)} من ${fmtAr(required)}`,
    selectedHeading: 'المرشحون المختارون',
    removeSelected: (name) => `إزالة ${name}`,
    sendPool: 'إرسال القائمة إلى الجهة الطالبة',
    sendNote: 'تُرسل القائمة دفعة واحدة، ولا يُرسل المرشحون فرادى.',
    priceLabel: 'تفاصيل الاتفاقية',
    previousOffer: {
      rejected: 'سبق ترشيحه — رفض العرض',
      expired: 'سبق ترشيحه — انتهاء المدة دون رد',
    },
    prospective: {
      heading: 'مدربون جدد مقترحون',
      description:
        'أرفقت الجهة الطالبة سيرهم الذاتية. تواصل معهم بنفسك، ثم اربط كل واحد بحسابه بعد تسجيل دخوله وابدأ ترشيحه؛ تتبع الحالة طلبه بعد ذلك. لا يتوقف المقعد على ذلك ويستمر في المطابقة.',
      statuses: {
        new: 'جديد',
        contacted: 'تم التواصل',
        registered: 'مرتبط بحساب',
        applied: 'قدّم طلبًا',
        accredited: 'معتمد',
        dropped: 'مستبعد',
      },
      cvLink: (fileName) => `تنزيل السيرة الذاتية ${fileName}`,
      contact: 'التواصل',
      markContacted: 'تم التواصل',
      drop: 'استبعاد',
      userIdLabel: 'معرّف المستخدم',
      userIdHint: 'بعد أن يسجّل دخوله إلى المنصة.',
      link: 'ربط بالحساب',
      linkedTo: (name) => `مرتبط بالحساب: ${name}`,
      application: (reference) => `الطلب ${reference}`,
      nominate: 'بدء الترشيح',
      failed: 'تعذّر تحميل المدربين الجدد المقترحين.',
      userNotFound: 'لا يوجد مستخدم نشط بهذا المعرّف.',
      alreadyLinked: 'هذا المستخدم مرتبط بمدرب آخر في هذا الطلب.',
      changed: 'تغيّرت حالة هذا المدرب للتو؛ حدّث الصفحة.',
    },
    requestedNominees: {
      tag: 'اختيار الجهة الطالبة',
      title: 'مرشحون سمّتهم الجهة الطالبة',
      body: (names) =>
        `سمّت الجهة الطالبة: ${names}. راجع ملاءمتهم قبل إرسال القائمة؛ أُضيفوا إلى اختيارك ويمكنك إزالتهم، ولا يصلهم عرض إلا بعد اعتماد القائمة.`,
      reasonsNote:
        'لا يستوفي بعضهم قواعد المطابقة لهذا الطلب. يمكنك إبقاؤهم، وتظهر الأسباب لمن يعتمد القائمة؛ أما من لديه ارتباط مؤكَّد يتعارض مع المواعيد فلا يمكن إرساله.',
    },
    priceUnavailable: 'لا يوجد سعر لهذا النمط في اتفاقيته.',
    priceSource: (reference) => `المصدر: الاتفاقية ${reference}`,
    identityCardLink: 'عرض البطاقة التعريفية',
    decisionHeading: 'قرار الجهة الطالبة',
    decisionDescription: 'راجع كل مرشح على حدة: اقبله أو ارفضه. ثم رتّب المقبولين حسب الأفضلية.',
    approve: 'قبول',
    reject: 'رفض',
    rankHeading: 'ترتيب الأفضلية',
    rankHint: 'رتّب المرشحين المقبولين من الأفضل إلى ما دونه.',
    rankOrder: {
      moveUp: 'أعلى',
      moveDown: 'أسفل',
      moveUpLabel: (name) => `نقل ${name} إلى أعلى`,
      moveDownLabel: (name) => `نقل ${name} إلى أسفل`,
      movedTo: (name, position, total) =>
        `${name} الآن في الموضع ${fmtAr(position)} من ${fmtAr(total)}`,
    },
    submitDecision: 'اعتماد القرار',
    decidedHeading: 'نتيجة المراجعة',
    goingForward: 'ينتقل إلى عرض الإسناد',
    backups: 'مرشح احتياطي',
    fullRejectionTitle: 'رُفضت القائمة بالكامل',
    fullRejectionBody:
      'فُتحت دورة إعادة توجيه للفتحة (J-19): شغّل المطابقة من جديد لبناء قائمة مرشحين جديدة.',
    reMatch: 'إعادة المطابقة',
    reMatchSlot: (slot) => `إعادة المطابقة للمقعد ${fmtAr(slot)}`,
    errors: {
      'pool-size-wrong': 'عدد المرشحين يجب أن يكون ثلاثة لكل احتياج بالضبط — لا أقل ولا أكثر.',
      'decisions-incomplete': 'يجب اتخاذ قرار لكل مرشح في القائمة.',
      'ranking-mismatch': 'ترتيب الأفضلية يجب أن يشمل المقبولين جميعًا دون سواهم.',
    },
    notAuthorized: 'ليست لديك صلاحية هذا الإجراء على هذا الطلب.',
    poolSentTitle: 'أُرسلت قائمة المرشحين',
    poolSentBody: 'وصلت القائمة إلى الجهة الطالبة لمراجعتها.',
    candidateCount: (count) => `${fmtAr(count)} مرشحين`,
    decidedCount: (decided, total) => `قررت ${fmtAr(decided)} من ${fmtAr(total)}`,
    evaluationShort: 'التقييم',
    classifications: getTrainerClassificationLabels('ar'),
    requestDetailsShow: 'عرض التفاصيل',
    requestDetailsHide: 'إخفاء التفاصيل',
  },

  errors: {
    loadTitle: 'تعذّر تحميل البيانات',
    loadBody: 'حدث خطأ أثناء التحميل. يُرجى المحاولة مرة أخرى.',
    submitFailed: 'تعذّر إرسال الطلب. يُرجى المحاولة مرة أخرى.',
    retry: 'إعادة المحاولة',
  },
};

const en: AssignmentsContent = {
  documentTitle: 'Assignment requests — Expert Hub',
  listTitle: 'Assignment requests',
  listDescription:
    'Requests raised by centres and requesting parties, and where each stands in matching and nomination.',
  create: 'Create an assignment request',
  resultsLabel: 'Assignment requests',
  columns: {
    reference: 'Reference',
    service: 'Service',
    program: 'Programme',
    headcount: 'People needed',
    status: 'Status',
    created: 'Created',
  },
  statuses: {
    matching: 'In matching',
    nominated: 'Nominated',
    closed: 'Closed',
  },
  headcountValue: (count) => (count === 1 ? '1 person' : `${count} people`),
  multiHeadcountNote: 'Multi-person request: more than one nomination can be made against it.',
  empty: {
    title: 'No assignment requests',
    body: 'Create an assignment request to record a need.',
  },

  form: {
    documentTitle: 'Programme delivery request — Expert Hub',
    breadcrumbLabel: 'Breadcrumb',
    breadcrumbList: 'Assignment requests',
    title: 'Programme delivery request',
    intro:
      'The centres’ expert/independent-trainer request form: set the main options, then complete the request data for its type.',
    services: {
      trainer: 'Trainer',
      consultant: 'Consultant',
      'content-developer': 'Content developer',
      'question-writer': 'Question writer',
    },
    mainHeading: 'Main options',
    centreLabel: 'Center',
    requestTypeLabel: 'Request type',
    serviceTypeLabel: 'Required category',
    serviceTypeHint: 'The request is matched against the experts approved in this category.',
    responsibleLabel: 'Requester name',
    responsibleHint: 'The employee entering the request.',
    requestTypes: {
      'general-program': 'General public program',
      'private-program': 'Private program',
      'training-workshop': 'Workshop',
      meeting: 'Meeting',
      seminar: 'Seminar',
      'content-development-request': 'Content development',
      'question-writing': 'Question writing',
      'technical-presentations': 'Technical presentations / program themes',
      consultations: 'Consultation',
      other: 'Other',
    },
    detailsHeading: 'Training programme data',
    fields: {
      programName: 'Program name',
      eventName: 'Event name',
      contentTitle: 'Title',
      testName: 'Test name',
      daysCount: 'Number of days',
      dateFrom: 'Scheduled date (from)',
      dateTo: 'Scheduled date (to)',
      requiredDateFrom: 'Required date (from)',
      requiredDateTo: 'Required date (to)',
      consultationDateFrom: 'Required date (from)',
      consultationDateTo: 'Required date (to)',
      period: 'Period',
      deliveryMechanism: 'Execution mode',
      city: 'City / location',
      trainingLanguage: 'Training language',
      contentLanguage: 'Content language',
      consultationLanguage: 'Consultation language',
      traineeLevel: 'Trainee level',
      clientName: 'Client name (private programs)',
      clientNameShort: 'Client name',
      specificNominee: 'Add a specific trainer (client/center choice)',
      specificPerson: 'Named person (optional)',
      specificConsultant: 'Named person (optional)',
      consultationTopic: 'Consultation subject',
      expectedHours: 'Expected hours',
      consultationType: 'Consultation type',
      beneficiary: 'Beneficiary entity',
      specializationDomain: 'Specialization / domain',
      requiredHeadcount: 'Required number of experts',
      brochure: 'Prospectus / brochure',
      briefBrochure: 'Brief / brochure',
      material: 'Material',
      attachments: 'Attachments',
      requestDescription: 'Request description',
      notes: 'Notes',
    },
    // The Assignment Matrix gives these values in Arabic only. `languages` is confirmed by the
    // Application Form Matrix's own English («Arabic, English»); the rest stay
    // TEMPORARY_TRANSLATION_REQUIRES_BUSINESS_REVIEW (`23_BUSINESS_REVIEW.md` §3).
    options: {
      daysOther: 'Other',
      periods: { morning: 'Morning', evening: 'Evening' },
      deliveryModes: { onsite: 'On-site', online: 'Online', 'live-stream': 'Live stream' },
      languages: { ar: 'Arabic', en: 'English' },
      traineeLevels: { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' },
      consultationTypes: {
        individual: 'Individual consultation',
        institutional: 'Institutional consultation',
        'case-study': 'Case study',
        'assessment-audit': 'Assessment / audit',
        other: 'Other',
      },
    },
    cityHint: 'Type the location name, or “Teams”.',
    hoursHint: 'Example: 6 hours.',
    headcountHint: 'How many experts this request needs (1 or more).',
    nomineeHint:
      'Each expert named here is shown to the trainer-management team, who review their suitability during matching and nomination; the offer is sent only after that.',
    addNominee: 'Add expert',
    prospective: {
      heading: 'Attach the CV of a new trainer',
      hint: 'For a trainer not yet accredited: attach their CV and contact details, and the trainer-management team will contact them to register and complete accreditation. The request carries on through matching without waiting for them.',
      add: 'Add a new trainer',
      card: (position) => `New trainer ${position}`,
      remove: (position) => `Remove new trainer ${position}`,
      fullName: 'Full name',
      email: 'Email',
      mobile: 'Mobile number',
      contactHint: 'Enter at least an email or a mobile number.',
      cv: 'CV',
    },
    nomineeSlot: (position) => `Named expert ${position}`,
    nomineeRemove: (position) => `Remove named expert ${position}`,
    nomineeReference: (id) => `Reference: ${id}`,
    nomineeCount: (chosen, headcount) => `Named experts: ${chosen} of ${headcount}`,
    nomineeLimit: (headcount) =>
      `The required number (${headcount}) is reached. Raise the required number of experts to add more.`,
    notesPlaceholder: 'Write your notes here',
    domainNoMatches: 'No matching domain.',
    briefOrDescriptionHint: 'Upload the prospectus or describe the request; either one is enough.',
    optionalHint: 'Optional.',
    fast: {
      heading: 'Programme and plan',
      searchLabel: 'Type the programme name or code',
      programmeLabel: 'Programme',
      planLabel: 'Plan',
      loading: 'Loading…',
      noProgrammes: 'No matching programmes.',
      noPlans: 'This programme has no open plans.',
      planOption: (code, from, to, city) =>
        `${code} · ${from} – ${to}${city === '' ? '' : ` · ${city}`}`,
      closed:
        'This plan is closed, over or cancelled, so the request cannot be linked to it. Choose another plan.',
      failed: 'The plan’s details could not be read. Try again, or enter the details by hand.',
      clear: 'Unlink and enter by hand',
      programmeHeading: 'Programme',
    },
    submit: 'Submit request',
    upload: {
      hint: 'Accepted formats: PDF, DOC, DOCX — up to 1 MB.',
      browseLabel: 'Choose a file',
      removeLabel: 'Remove',
      formatError: 'File format not accepted. Allowed: PDF, DOC, DOCX.',
      sizeError: 'The file exceeds the maximum size (1 MB).',
      refused: 'The file was refused: it must be a PDF, DOC or DOCX of 1 MB or less.',
      empty: 'The file is empty. Choose another file.',
      forbidden: 'You do not have permission to upload assignment-request attachments.',
      failed: 'The file could not be uploaded. Please try again.',
    },
    errors: {
      summaryTitle: 'Complete the required fields',
      'centre-required': 'Choose the centre.',
      'request-type-required': 'Choose the request type.',
      'responsible-required': 'Choose the responsible employee.',
      'program-name-required': 'Enter the name.',
      'days-invalid': 'Choose the number of days.',
      'dates-required': 'Set the dates (from) and (to).',
      'dates-order': 'The date (to) cannot be before the date (from).',
      'period-required': 'Choose the period.',
      'mechanism-required': 'Choose the execution mode.',
      'city-required': 'Enter the city / location.',
      'language-required': 'Choose the language.',
      'trainee-level-required': 'Choose the trainee level.',
      'client-required': 'Enter the client name.',
      'topic-required': 'Enter the consultation subject.',
      'hours-invalid': 'Enter a valid number of hours (1 or more).',
      'consultation-type-required': 'Choose the consultation type.',
      'attachment-required': 'Attach the required file.',
      'brochure-or-description-required': 'Upload the prospectus or describe the request.',
      'fast-plan-required': 'Choose the programme and its plan; this request type needs a plan.',
      'domain-required': 'Choose the specialization / domain.',
      'service-type-required': 'Choose the required category.',
      'headcount-invalid': 'Enter a valid number of experts (1 or more).',
      'duplicate-nominee': 'The same expert cannot be named more than once.',
      'nominees-exceed-headcount': 'More experts are named than the request requires.',
      'prospective-incomplete':
        'Complete each new trainer: their name, an email or mobile number, and their CV.',
    },
    successTitle: 'Request submitted',
    successBody: (reference) => `Assignment request ${reference} was created.`,
    successNext:
      'The request entered the matching and nomination path; updates reach the trainer-management team.',
    backToList: 'Back to assignment requests',
    createAnother: 'Create another request',
  },

  matching: {
    documentTitle: (reference) => `${reference} — matching & nomination`,
    heading: 'Matching & nomination',
    poolSizeNote: (required, pool) =>
      `This request needs ${required}, so exactly ${pool} candidates must be sent — three per person needed.`,
    runEngine: 'Run the matching engine',
    running: 'Running…',
    modelVersion: () => 'Matching model: draft — the weights are not approved yet.',
    rankedHeading: 'Ranked candidates',
    scoreLabel: 'Score',
    criteria: {
      specialization: 'Specialization',
      location: 'City',
      language: 'Language',
      'delivery-mode': 'Delivery mode',
      evaluation: 'Evaluation & classification',
      availability: 'No scheduling conflict',
    },
    excludedHeading: 'Excluded',
    excludedNote:
      'The matching engine excluded these candidates for failing an exclusionary criterion. They can still be picked by hand, by searching for the name.',
    exclusionReasons: {
      'schedule-conflict': 'Conflicts with a confirmed engagement',
      'file-status': 'Trainer file is not active',
      'not-accredited': 'Not accredited for the requested service',
    },
    requestDetailsHeading: 'Assignment request details',
    requestFields: { reference: 'Request reference', createdBy: 'Raised by' },
    returnedTitle: 'The request is back in matching',
    returnedBody:
      'A slot became free after the earlier list was decided (the named nominee declined, or the Academy de-linked the trainer), so nobody was offered it automatically. Build a new candidate list for the open slots to take it through the full nomination cycle.',
    manualHeading: 'Manual search',
    manualDescription:
      'You can build the candidate list yourself instead of using the engine, and pick any trainer even if they do not meet the matching criteria.',
    manualSearchLabel: 'Search by trainer name',
    manualResultsLabel: 'Search results',
    manualNoResults: (query) => `No trainer named “${query}”.`,
    manualExcludedNote:
      'These match the name but do not meet the matching criteria, for the reasons shown. You can pick them, and the requesting party sees the reasons when approving, except anyone with a confirmed engagement on the same dates:',
    overrideNote: 'Picked by hand despite:',
    selectedCount: (selected, required) => `${selected} of ${required} selected`,
    selectedHeading: 'Selected candidates',
    removeSelected: (name) => `Remove ${name}`,
    sendPool: 'Send the list to the requesting party',
    sendNote: 'The list is sent as one batch; candidates are never sent one at a time.',
    priceLabel: 'Agreement details',
    previousOffer: {
      rejected: 'Nominated before — declined the offer',
      expired: 'Nominated before — the offer expired unanswered',
    },
    prospective: {
      heading: 'Proposed new trainers',
      description:
        'The requesting party attached their CVs. Contact them yourselves, then link each one to their account once they have signed in and start their nomination; the status then follows their application. The slot does not wait and carries on through matching.',
      statuses: {
        new: 'New',
        contacted: 'Contacted',
        registered: 'Linked to an account',
        applied: 'Applied',
        accredited: 'Accredited',
        dropped: 'Dropped',
      },
      cvLink: (fileName) => `Download the CV ${fileName}`,
      contact: 'Contact',
      markContacted: 'Mark as contacted',
      drop: 'Drop',
      userIdLabel: 'User id',
      userIdHint: 'Once they have signed in to the platform.',
      link: 'Link to account',
      linkedTo: (name) => `Linked to the account: ${name}`,
      application: (reference) => `Application ${reference}`,
      nominate: 'Start the nomination',
      failed: 'The proposed new trainers could not be loaded.',
      userNotFound: 'No active user has this id.',
      alreadyLinked: 'This user is already linked to another referral on this request.',
      changed: 'This referral just changed; refresh the page.',
    },
    requestedNominees: {
      tag: 'Requesting party’s choice',
      title: 'Candidates named by the requesting party',
      body: (names) =>
        `The requesting party named: ${names}. Review their suitability before sending the list; they are already in your selection and can be removed, and no offer reaches them until the list is approved.`,
      reasonsNote:
        'Some of them do not meet the matching rules for this request. You may keep them, and whoever approves the list sees the reasons; someone with a confirmed engagement on these dates cannot be sent.',
    },
    priceUnavailable: 'No price for this delivery mode in their agreement.',
    priceSource: (reference) => `Source: agreement ${reference}`,
    identityCardLink: 'View the identity card',
    decisionHeading: 'Requesting party decision',
    decisionDescription:
      'Review each candidate individually — approve or reject — then rank the approved by preference.',
    approve: 'Approve',
    reject: 'Reject',
    rankHeading: 'Preference order',
    rankHint: 'Rank the approved candidates from most to least preferred.',
    rankOrder: {
      moveUp: 'Up',
      moveDown: 'Down',
      moveUpLabel: (name) => `Move ${name} up`,
      moveDownLabel: (name) => `Move ${name} down`,
      movedTo: (name, position, total) => `${name} is now at position ${position} of ${total}`,
    },
    submitDecision: 'Confirm the decision',
    decidedHeading: 'Review outcome',
    goingForward: 'Moves to the assignment offer',
    backups: 'Ranked backup',
    fullRejectionTitle: 'The whole list was rejected',
    fullRejectionBody:
      'A re-routing cycle is open for the slot (J-19): run matching again to build a new candidate list.',
    reMatch: 'Re-run matching',
    reMatchSlot: (slot) => `Re-run matching for slot ${slot}`,
    errors: {
      'pool-size-wrong':
        'The list must hold exactly three candidates per person needed — no fewer, no more.',
      'decisions-incomplete': 'Every candidate in the list must be decided.',
      'ranking-mismatch': 'The preference order must contain exactly the approved candidates.',
    },
    notAuthorized: 'You do not have permission for this action on this request.',
    poolSentTitle: 'Candidate list sent',
    poolSentBody: 'The list has reached the requesting party for review.',
    candidateCount: (count) => `${count} candidates`,
    decidedCount: (decided, total) => `Decided ${decided} of ${total}`,
    evaluationShort: 'Rating',
    classifications: getTrainerClassificationLabels('en'),
    requestDetailsShow: 'Show details',
    requestDetailsHide: 'Hide details',
  },

  errors: {
    loadTitle: 'Could not load the data',
    loadBody: 'Something went wrong while loading. Please try again.',
    submitFailed: 'The request could not be submitted. Please try again.',
    retry: 'Try again',
  },
};

const CONTENT: Record<Locale, AssignmentsContent> = { ar, en };

export function getAssignmentsContent(locale: Locale): AssignmentsContent {
  return CONTENT[locale] ?? CONTENT.ar;
}

/** Service labels are reused from the one approved source where they overlap. */
export function assignmentServiceLabel(locale: Locale, service: AssignmentServiceType): string {
  return getMyApplicationsContent(locale).services[service];
}
