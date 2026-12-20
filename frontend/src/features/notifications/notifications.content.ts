import type { Locale } from '@/types';
import type {
  AudienceCode,
  EmailBrandStage,
  NotificationChannel,
  NotificationLogDto,
  SlaUnit,
} from './notification.types';
import { arNumber } from '../../shared/formatting';

/**
 * CAP-07 copy — Arabic authoritative, English best-effort.
 *
 * What this copy has to carry, because the screens alone cannot:
 *
 * - **The routing is a draft, not policy** (`DM-GAP-08`), and the matrix says so
 *   at the top — the same handling as CAP-08's grid.
 * - **Why there is no channel choice.** `BR-0702` fires email and in-platform
 *   together; an administrator looking for a per-channel toggle is told it is
 *   the rule rather than a missing control.
 * - **Why a draft template cannot be routed.** `BR-0701` allows only approved
 *   bilingual templates; a draft is listed with its status and refused on save.
 */

export interface NotificationsContent {
  readonly nav: {
    readonly label: string;
    readonly matrix: string;
    readonly templates: string;
    readonly sla: string;
    readonly log: string;
  };

  readonly matrix: {
    readonly documentTitle: string;
    readonly title: string;
    readonly intro: string;
    readonly unapprovedTitle: string;
    readonly unapprovedBody: string;
    readonly bothChannelsNote: string;
    readonly catalogueNote: string;
    readonly noTemplatesTitle: string;
    readonly noTemplatesBody: string;
    readonly capabilityLabel: string;
    /** «CAP-xx — name (n events)»: the code beside the name (P-395 reverses P-205). */
    readonly capabilityOption: (code: string, capability: string, count: number) => string;
    readonly eventLabel: string;
    readonly evidenceLabel: string;
    readonly routingLabel: string;
    readonly unrouted: string;
    readonly routedTo: (template: string) => string;
    readonly templateLabel: (event: string) => string;
    readonly audienceLegend: (event: string) => string;
    readonly activeLabel: (event: string) => string;
    readonly save: string;
    readonly routedCount: (routed: number, total: number) => string;
    /** Names the list of explanatory notes above the matrix. */
    readonly notesLabel: string;
    /** The visible word over each event's audience checkboxes. */
    readonly audienceHeading: string;
    /** A template option, with its status: a draft is listed and refused on save (`BR-0701`). */
    readonly templateOption: (code: string, status: string) => string;
  };

  readonly templates: {
    readonly documentTitle: string;
    readonly title: string;
    readonly intro: string;
    readonly adminOnlyNote: string;
    readonly bilingualNote: string;
    readonly readOnlyNotice: string;
    readonly empty: string;
    readonly newTemplate: string;
    readonly edit: (code: string) => string;
    readonly approve: (code: string) => string;
    readonly editorHeading: string;
    readonly codeLabel: string;
    readonly subjectArLabel: string;
    readonly subjectEnLabel: string;
    readonly bodyArLabel: string;
    readonly bodyEnLabel: string;
    readonly placeholderHelp: (names: string) => string;
    readonly save: string;
    readonly cancel: string;
    readonly versionLine: (version: number, name: string, date: string) => string;
    readonly statuses: Readonly<Record<'draft' | 'approved', string>>;
    readonly notesLabel: string;
    /** The tile beside each template: one template, two languages. */
    readonly bilingualMark: string;
    /** Visible row actions; the accessible name stays `edit(code)` / `approve(code)`. */
    readonly editShort: string;
    readonly approveShort: string;
    readonly arabicGroup: string;
    readonly englishGroup: string;
    /** `P-404` — the header and footer that frame the email. */
    readonly brandLabel: string;
    readonly brandHelp: string;
    readonly brandOptions: Readonly<Record<'unified' | EmailBrandStage, string>>;
    readonly brandNote: string;
  };

  readonly sla: {
    readonly documentTitle: string;
    readonly title: string;
    readonly intro: string;
    readonly centralNote: string;
    readonly coverageNote: (defined: number, total: number) => string;
    readonly capabilityLabel: string;
    readonly noCapability: string;
    readonly sourceLabel: string;
    readonly onBreachLabel: string;
    readonly undefinedDuration: string;
    readonly recordDerived: string;
    readonly durationValue: (duration: number, unit: string) => string;
    readonly remindersValue: (offsets: string) => string;
    readonly noReminders: string;
    readonly edit: (name: string) => string;
    readonly editorHeading: (name: string) => string;
    readonly durationLabel: string;
    readonly unitLabel: string;
    readonly remindersLabel: string;
    readonly remindersHelp: string;
    readonly save: string;
    readonly cancel: string;
    readonly units: Readonly<Record<SlaUnit, string>>;
    readonly notesLabel: string;
    /** The visible edit action; the accessible name stays `edit(name)`. */
    readonly editShort: string;
    readonly columns: {
      readonly deadline: string;
      readonly reminders: string;
      readonly action: string;
    };
  };

  readonly log: {
    readonly documentTitle: string;
    readonly title: string;
    readonly intro: string;
    readonly notesLabel: string;
    readonly bothChannelsNote: string;
    readonly languageNote: string;
    readonly searchLabel: string;
    readonly searchPlaceholder: string;
    readonly statusLabel: string;
    readonly channelLabel: string;
    readonly allStatuses: string;
    readonly allChannels: string;
    /** RUN-023 — the date range, both ends inclusive. */
    readonly fromLabel: string;
    readonly toLabel: string;
    /** The DS DatePicker's own words (P-395 — it replaces the native input). */
    readonly datePicker: {
      readonly placeholder: string;
      readonly today: string;
      readonly previousMonth: string;
      readonly nextMonth: string;
      readonly selectYear: string;
    };
    /** Introduces the row of currently-applied filters. */
    readonly activeHeading: string;
    /** Accessible name for a chip's remove control. */
    readonly removeFilter: (label: string, value: string) => string;
    readonly resultsLabel: string;
    readonly empty: string;
    readonly columns: {
      readonly event: string;
      readonly recipient: string;
      readonly channel: string;
      readonly language: string;
      readonly template: string;
      readonly status: string;
      readonly sentAt: string;
    };
    readonly statuses: Readonly<Record<NotificationLogDto['sendStatus'], string>>;
    readonly failureLabel: string;
    readonly templateVersion: (code: string, version: number) => string;
  };

  /** J-25 — the recipient's own in-platform notifications, and the header bell. */
  readonly inbox: {
    readonly documentTitle: string;
    readonly title: string;
    readonly intro: string;
    readonly empty: string;
    readonly emptyBody: string;
    readonly listLabel: string;
    readonly newLabel: string;
    readonly bellLabel: (unread: number) => string;
  };

  readonly channels: Readonly<Record<NotificationChannel, string>>;
  readonly audiences: Readonly<Record<AudienceCode, string>>;
  readonly languages: Readonly<Record<Locale, string>>;

  readonly errors: {
    readonly loadTitle: string;
    readonly loadBody: string;
    readonly actionFailed: string;
    readonly retry: string;
    readonly templateRequired: string;
    readonly templateNotApproved: string;
    readonly audienceRequired: string;
    readonly codeRequired: string;
    readonly subjectArRequired: string;
    readonly subjectEnRequired: string;
    readonly bodyArRequired: string;
    readonly bodyEnRequired: string;
    readonly unknownPlaceholder: string;
    readonly durationPositive: string;
    readonly reminderPositive: string;
    readonly reminderWithinDuration: string;
  };
}

const ar: NotificationsContent = {
  nav: {
    label: 'إدارة التواصل والإشعارات',
    matrix: 'مصفوفة الإشعارات',
    templates: 'قوالب الرسائل',
    sla: 'إدارة المهل',
    log: 'سجل الإشعارات',
  },

  matrix: {
    documentTitle: 'مصفوفة الإشعارات — منصة الخبراء',
    title: 'مصفوفة الإشعارات المركزية',
    intro: 'اربط كل حدث بقالبه وجمهوره المستهدف، من مكان واحد ولكل القدرات.',
    unapprovedTitle: 'هذه المصفوفة مسوّدة عمل ولم تُعتمد بعد',
    unapprovedBody:
      'لم يُعتمد بعد توجيه الأحداث (الحدث ← القالب ← الجمهور)، فالمصفوفة تبدأ بلا توجيه عمدًا. ما تراه بجانب كل حدث هو نص الرحلة التي عرّفته، لا قرارًا معتمدًا.',
    bothChannelsNote:
      'كل حدث معرَّف في المصفوفة يُرسَل بالبريد الإلكتروني وإشعار داخل المنصة معًا؛ لذلك لا يوجد اختيار للقناة في هذه الشاشة.',
    catalogueNote:
      'قائمة الأحداث مصدرها القدرات نفسها: كل قدرة تُطلق حدثها، وهذه الشاشة تحدد المستلم والقالب. لا تُنشأ الأحداث من هنا، والقدرات التي لا رحلة لها لم تُعلن أحداثها بعد.',
    noTemplatesTitle: 'لا توجد قوالب معتمدة بعد',
    noTemplatesBody:
      'لا يمكن توجيه أي حدث قبل اعتماد قالب ثنائي اللغة له. ابدأ من شاشة «قوالب الرسائل».',
    capabilityLabel: 'القدرة',
    capabilityOption: (code, capability, count) =>
      `${code} — ${capability} (${arNumber(count)} حدث)`,
    eventLabel: 'الحدث',
    evidenceLabel: 'ما نصّت عليه الرحلة',
    routingLabel: 'التوجيه',
    unrouted: 'بلا توجيه — لن يُرسل هذا الحدث أي إشعار.',
    routedTo: (template) => `موجَّه عبر القالب ${template}`,
    templateLabel: (event) => `قالب الرسالة للحدث ${event}`,
    audienceLegend: (event) => `الجمهور المستهدف للحدث ${event}`,
    activeLabel: (event) => `تفعيل توجيه الحدث ${event}`,
    save: 'حفظ التوجيه',
    routedCount: (routed, total) => `وُجِّه ${arNumber(routed)} من ${arNumber(total)} حدث`,
    notesLabel: 'ملاحظات عن المصفوفة',
    audienceHeading: 'الجمهور المستهدف',
    templateOption: (code, status) => `${code} — ${status}`,
  },

  templates: {
    documentTitle: 'قوالب الرسائل — منصة الخبراء',
    title: 'قوالب الرسائل ثنائية اللغة',
    intro: 'صياغة واحدة معتمدة لكل رسالة رسمية، بالعربية والإنجليزية معًا.',
    adminOnlyNote: 'إنشاء القوالب وتعديلها من صلاحيات مشرف النظام وحده.',
    bilingualNote:
      'لا يُعتمد القالب إلا باكتمال اللغتين معًا؛ ولا يُوجَّه أي حدث إلى قالب غير معتمد. أي تعديل على قالب معتمد يعيده إلى مسوّدة ويوقف توجيهه.',
    readOnlyNotice: 'ليس لديك صلاحية تعديل القوالب؛ العرض فقط.',
    empty: 'لا توجد قوالب بعد. أنشئ أول قالب لتبدأ المصفوفة بالعمل.',
    newTemplate: 'قالب جديد',
    edit: (code) => `تعديل القالب ${code}`,
    approve: (code) => `اعتماد القالب ${code}`,
    editorHeading: 'محرّر القالب',
    codeLabel: 'رمز القالب',
    subjectArLabel: 'عنوان الرسالة (عربي)',
    subjectEnLabel: 'عنوان الرسالة (إنجليزي)',
    bodyArLabel: 'نص الرسالة (عربي)',
    bodyEnLabel: 'نص الرسالة (إنجليزي)',
    placeholderHelp: (names) => `المتغيرات المتاحة: ${names}. تُكتب هكذا: {{name}}`,
    save: 'حفظ القالب',
    cancel: 'إلغاء',
    versionLine: (version, name, date) => `الإصدار ${arNumber(version)} — ${name} في ${date}`,
    statuses: { draft: 'مسوّدة', approved: 'معتمد' },
    notesLabel: 'ملاحظات عن القوالب',
    bilingualMark: 'AR·EN',
    editShort: 'تعديل',
    approveShort: 'اعتماد',
    arabicGroup: 'العربية',
    englishGroup: 'English',
    brandLabel: 'هوية البريد',
    brandHelp: 'الترويسة والتذييل اللذان يظهران في البريد الإلكتروني.',
    brandOptions: {
      unified: 'الأكاديمية المالية — القالب الموحّد',
      welcome: 'وصل — نرحب بك',
      prepare: 'وصل — نهيئك',
      meet: 'وصل — نلتقي',
      launch: 'وصل — ننطلق',
      advance: 'وصل — نرتقي',
    },
    brandNote:
      'هوية البريد هي ترويسته وتذييله لا صياغته: تغييرها وحدها يُبقي القالب معتمدًا وموجَّهًا.',
  },

  sla: {
    documentTitle: 'إدارة المهل — منصة الخبراء',
    title: 'إدارة المهل الزمنية',
    intro: 'كل المهل والتذكيرات عبر القدرات، تُدار وتُعدَّل من هنا.',
    centralNote:
      'كل مهلة زمنية وتذكيرها، مهما كانت القدرة المصدر، تُدار من هذه الشاشة وحدها ولا تُعدَّل من داخل القدرة.',
    coverageNote: (defined, total) =>
      `${arNumber(defined)} من ${arNumber(total)} مهلة لها مدة محددة؛ الباقي وردت في الرحلات دون رقم، ولم يُفترض لها أي قيمة.`,
    capabilityLabel: 'القدرة',
    noCapability: 'لم تُسنَد لقدرة في وثيقة المتطلبات',
    sourceLabel: 'المصدر',
    onBreachLabel: 'عند انتهاء المهلة',
    undefinedDuration: 'المدة غير محددة',
    recordDerived: 'المهلة من تاريخ السجل نفسه؛ ما يُضبط هنا هو التذكيرات.',
    durationValue: (duration, unit) => `${arNumber(duration)} ${unit}`,
    remindersValue: (offsets) => `تذكيرات قبل: ${offsets}`,
    noReminders: 'لا توجد تذكيرات محددة.',
    edit: (name) => `تعديل مهلة ${name}`,
    editorHeading: (name) => `تعديل مهلة ${name}`,
    durationLabel: 'المدة',
    unitLabel: 'الوحدة',
    remindersLabel: 'التذكيرات (أيام قبل الموعد)',
    remindersHelp: 'أرقام مفصولة بفواصل، مثل: 90، 30، 5',
    save: 'حفظ المهلة',
    cancel: 'إلغاء',
    units: { days: 'يوم', 'business-days': 'يوم عمل' },
    notesLabel: 'ملاحظات عن المهل',
    editShort: 'تعديل',
    columns: { deadline: 'المهلة', reminders: 'التذكيرات', action: 'الإجراء' },
  },

  log: {
    documentTitle: 'سجل الإشعارات — منصة الخبراء',
    title: 'سجل الإشعارات',
    intro: 'كل إشعار أُرسل وحالته، لمتابعة المتعثّر منها.',
    notesLabel: 'ملاحظات عن السجل',
    bothChannelsNote:
      'الحدث الواحد ينتج سجلّين: البريد وإشعار المنصة، لأنهما يُرسلان معًا. قد ينجح أحدهما ويخفق الآخر.',
    languageNote:
      'يُرسل كل إشعار بلغة واحدة، تُحدَّد من «اللغة الأساسية» في ملف المستلم؛ ولا تُرسل نسخة ثنائية اللغة.',
    searchLabel: 'بحث في السجل',
    searchPlaceholder: 'اسم المستلم أو رمز الحدث أو القالب',
    statusLabel: 'حالة الإرسال',
    channelLabel: 'القناة',
    allStatuses: 'كل الحالات',
    allChannels: 'كل القنوات',
    fromLabel: 'من تاريخ',
    toLabel: 'إلى تاريخ',
    datePicker: {
      placeholder: 'اختر تاريخًا',
      today: 'اليوم',
      previousMonth: 'الشهر السابق',
      nextMonth: 'الشهر التالي',
      selectYear: 'اختر السنة',
    },
    activeHeading: 'التصفية النشطة:',
    removeFilter: (label, value) => `أزل تصفية ${label}: ${value}`,
    resultsLabel: 'سجل الإشعارات',
    empty: 'لا توجد سجلات مطابقة.',
    columns: {
      event: 'الحدث',
      recipient: 'المستلم',
      channel: 'القناة',
      language: 'اللغة',
      template: 'القالب',
      status: 'الحالة',
      sentAt: 'وقت الإرسال',
    },
    statuses: { success: 'نجح', failure: 'أخفق' },
    failureLabel: 'سبب الإخفاق',
    templateVersion: (code, version) => `${code} — الإصدار ${arNumber(version)}`,
  },

  inbox: {
    documentTitle: 'إشعاراتي — منصة الخبراء',
    title: 'إشعاراتي',
    intro: 'الإشعارات التي أرسلتها المنصة إليك، الأحدث أولًا.',
    empty: 'لا توجد إشعارات بعد',
    emptyBody: 'ستظهر هنا الإشعارات التي تصلك عن طلباتك واتفاقيتك وعروض الإسناد.',
    listLabel: 'قائمة الإشعارات',
    newLabel: 'جديد',
    bellLabel: (unread) =>
      unread === 0
        ? 'الإشعارات'
        : `الإشعارات، ${unread} ${unread === 1 ? 'إشعار جديد' : 'إشعارات جديدة'}`,
  },
  channels: { email: 'البريد الإلكتروني', 'in-platform': 'إشعار داخل المنصة' },
  audiences: {
    record_subject: 'صاحب السجل (المدرب أو مقدّم الطلب)',
    acting_staff: 'الموظف المسؤول عن الإجراء',
    trainer: 'المدربون',
    staff: 'موظفو إدارة المدربين',
    manager: 'مدير إدارة المدربين',
    centre_coordinator: 'منسقو المراكز',
    system_administrator: 'مشرف النظام',
    executive: 'الإدارة العليا',
  },
  languages: { ar: 'العربية', en: 'الإنجليزية' },

  errors: {
    loadTitle: 'تعذّر تحميل البيانات',
    loadBody: 'حدث خطأ أثناء التحميل. يُرجى المحاولة مرة أخرى.',
    actionFailed: 'تعذّر تنفيذ الإجراء. يُرجى المحاولة مرة أخرى.',
    retry: 'إعادة المحاولة',
    templateRequired: 'اختر قالبًا لتوجيه هذا الحدث.',
    templateNotApproved: 'لا يمكن التوجيه إلى قالب غير معتمد.',
    audienceRequired: 'اختر جمهورًا واحدًا على الأقل.',
    codeRequired: 'رمز القالب مطلوب.',
    subjectArRequired: 'عنوان الرسالة بالعربية مطلوب.',
    subjectEnRequired: 'عنوان الرسالة بالإنجليزية مطلوب.',
    bodyArRequired: 'نص الرسالة بالعربية مطلوب.',
    bodyEnRequired: 'نص الرسالة بالإنجليزية مطلوب.',
    unknownPlaceholder: 'النص يحتوي متغيرًا غير معروف.',
    durationPositive: 'المدة يجب أن تكون رقمًا صحيحًا أكبر من صفر.',
    reminderPositive: 'كل تذكير يجب أن يكون رقمًا صحيحًا أكبر من صفر.',
    reminderWithinDuration: 'التذكير يجب أن يسبق انتهاء المهلة.',
  },
};

const en: NotificationsContent = {
  nav: {
    label: 'Communication and notifications administration',
    matrix: 'Notification matrix',
    templates: 'Message templates',
    sla: 'Deadlines',
    log: 'Notification log',
  },

  matrix: {
    documentTitle: 'Notification matrix — Expert Hub',
    title: 'Central notification matrix',
    intro:
      'Bind each event to its template and its audience, from one place, for every capability.',
    unapprovedTitle: 'This matrix is a working draft and is not approved',
    unapprovedBody:
      'The routing — event → template → audience — has not been approved, so the matrix starts unrouted on purpose. What sits beside each event is the wording of the journey that defined it, not an approved decision.',
    bothChannelsNote:
      'Every event in the matrix sends by email and in-platform together, so there is no channel to choose on this screen.',
    catalogueNote:
      'The event list comes from the capabilities themselves: each capability raises its own event and this screen decides the recipient and the template. Events are not created here, and a capability with no journey has not declared its events yet.',
    noTemplatesTitle: 'No approved templates yet',
    noTemplatesBody:
      'No event can be routed before a bilingual template is approved for it. Start from the Message templates screen.',
    capabilityLabel: 'Capability',
    capabilityOption: (code, capability, count) => `${code} — ${capability} (${count} events)`,
    eventLabel: 'Event',
    evidenceLabel: 'What the journey states',
    routingLabel: 'Routing',
    unrouted: 'Unrouted — this event will send nothing.',
    routedTo: (template) => `Routed via ${template}`,
    templateLabel: (event) => `Message template for ${event}`,
    audienceLegend: (event) => `Audience for ${event}`,
    activeLabel: (event) => `Activate routing for ${event}`,
    save: 'Save routing',
    routedCount: (routed, total) => `${routed} of ${total} events routed`,
    notesLabel: 'Notes on the matrix',
    audienceHeading: 'Target audience',
    templateOption: (code, status) => `${code} — ${status.toLowerCase()}`,
  },

  templates: {
    documentTitle: 'Message templates — Expert Hub',
    title: 'Bilingual message templates',
    intro: 'One approved wording per official message, in Arabic and English together.',
    adminOnlyNote: 'Creating and editing templates is the System Administrator’s alone.',
    bilingualNote:
      'A template is approved only when both languages are complete, and no event may be routed to an unapproved one. Editing an approved template returns it to draft and stops its routing.',
    readOnlyNotice: 'You do not have permission to edit templates; view only.',
    empty: 'No templates yet. Create the first one to put the matrix to work.',
    newTemplate: 'New template',
    edit: (code) => `Edit ${code}`,
    approve: (code) => `Approve ${code}`,
    editorHeading: 'Template editor',
    codeLabel: 'Template code',
    subjectArLabel: 'Subject (Arabic)',
    subjectEnLabel: 'Subject (English)',
    bodyArLabel: 'Body (Arabic)',
    bodyEnLabel: 'Body (English)',
    placeholderHelp: (names) => `Available placeholders: ${names}. Written as {{name}}`,
    save: 'Save template',
    cancel: 'Cancel',
    versionLine: (version, name, date) => `Version ${version} — ${name} on ${date}`,
    statuses: { draft: 'Draft', approved: 'Approved' },
    notesLabel: 'Notes on templates',
    bilingualMark: 'AR·EN',
    editShort: 'Edit',
    approveShort: 'Approve',
    arabicGroup: 'Arabic',
    englishGroup: 'English',
    brandLabel: 'Email identity',
    brandHelp: 'The header and footer the email carries.',
    brandOptions: {
      unified: 'The Financial Academy — unified template',
      welcome: 'Wasl — Welcome (نرحب بك)',
      prepare: 'Wasl — Prepare (نهيئك)',
      meet: 'Wasl — Meet (نلتقي)',
      launch: 'Wasl — Launch (ننطلق)',
      advance: 'Wasl — Advance (نرتقي)',
    },
    brandNote:
      'The email identity is its header and footer, not its wording: changing only it keeps the template approved and routed.',
  },

  sla: {
    documentTitle: 'Deadlines — Expert Hub',
    title: 'Deadline management',
    intro: 'Every deadline and reminder across the capabilities, managed from here.',
    centralNote:
      'Every deadline and its reminder, whatever capability raises the event, is managed from this screen alone and never from inside that capability.',
    coverageNote: (defined, total) =>
      `${defined} of ${total} deadlines have a duration; the rest are named by a journey that gives no number, and none has been assumed.`,
    capabilityLabel: 'Capability',
    noCapability: 'No capability assigned in the requirements document',
    sourceLabel: 'Source',
    onBreachLabel: 'When it runs out',
    undefinedDuration: 'Duration not defined',
    recordDerived:
      'The deadline comes from the record’s own date; only the reminders are set here.',
    durationValue: (duration, unit) => `${duration} ${unit}`,
    remindersValue: (offsets) => `Reminders before: ${offsets}`,
    noReminders: 'No reminders defined.',
    edit: (name) => `Edit the ${name} deadline`,
    editorHeading: (name) => `Edit the ${name} deadline`,
    durationLabel: 'Duration',
    unitLabel: 'Unit',
    remindersLabel: 'Reminders (days before)',
    remindersHelp: 'Comma-separated numbers, e.g. 90, 30, 5',
    save: 'Save deadline',
    cancel: 'Cancel',
    units: { days: 'days', 'business-days': 'business days' },
    notesLabel: 'Notes on deadlines',
    editShort: 'Edit',
    columns: { deadline: 'Deadline', reminders: 'Reminders', action: 'Action' },
  },

  log: {
    documentTitle: 'Notification log — Expert Hub',
    title: 'Notification log',
    intro: 'Every notification sent and its status, so the failed ones can be followed up.',
    notesLabel: 'Notes on the log',
    bothChannelsNote:
      'One event produces two entries — email and in-platform — because they are sent together. One can succeed while the other fails.',
    languageNote:
      'Each notification is sent in one language, taken from the recipient’s primary-language field; no bilingual copy is sent.',
    searchLabel: 'Search the log',
    searchPlaceholder: 'Recipient, event code or template',
    statusLabel: 'Send status',
    channelLabel: 'Channel',
    allStatuses: 'All statuses',
    allChannels: 'All channels',
    fromLabel: 'From date',
    toLabel: 'To date',
    datePicker: {
      placeholder: 'Select a date',
      today: 'Today',
      previousMonth: 'Previous month',
      nextMonth: 'Next month',
      selectYear: 'Select year',
    },
    activeHeading: 'Active filters:',
    removeFilter: (label, value) => `Remove ${label} filter: ${value}`,
    resultsLabel: 'Notification log',
    empty: 'No matching entries.',
    columns: {
      event: 'Event',
      recipient: 'Recipient',
      channel: 'Channel',
      language: 'Language',
      template: 'Template',
      status: 'Status',
      sentAt: 'Sent at',
    },
    statuses: { success: 'Succeeded', failure: 'Failed' },
    failureLabel: 'Failure reason',
    templateVersion: (code, version) => `${code} — version ${version}`,
  },

  inbox: {
    documentTitle: 'My notifications — Expert Hub',
    title: 'My notifications',
    intro: 'The notifications the platform sent you, newest first.',
    empty: 'No notifications yet',
    emptyBody:
      'Notifications about your applications, agreement and assignment offers appear here.',
    listLabel: 'Notifications',
    newLabel: 'New',
    bellLabel: (unread) => (unread === 0 ? 'Notifications' : `Notifications, ${unread} new`),
  },
  channels: { email: 'Email', 'in-platform': 'In-platform' },

  audiences: {
    record_subject: 'The subject of the record (trainer or applicant)',
    acting_staff: 'The staff member responsible for the action',
    trainer: 'Trainers',
    staff: 'Trainer Management staff',
    manager: 'Trainer Management manager',
    centre_coordinator: 'Centre coordinators',
    system_administrator: 'System Administrator',
    executive: 'Senior management',
  },
  languages: { ar: 'Arabic', en: 'English' },

  errors: {
    loadTitle: 'Could not load the data',
    loadBody: 'Something went wrong while loading. Please try again.',
    actionFailed: 'The action could not be completed. Please try again.',
    retry: 'Try again',
    templateRequired: 'Choose a template to route this event.',
    templateNotApproved: 'An unapproved template cannot be routed to.',
    audienceRequired: 'Choose at least one audience.',
    codeRequired: 'A template code is required.',
    subjectArRequired: 'The Arabic subject is required.',
    subjectEnRequired: 'The English subject is required.',
    bodyArRequired: 'The Arabic body is required.',
    bodyEnRequired: 'The English body is required.',
    unknownPlaceholder: 'The text uses an unknown placeholder.',
    durationPositive: 'The duration must be a whole number greater than zero.',
    reminderPositive: 'Every reminder must be a whole number greater than zero.',
    reminderWithinDuration: 'A reminder must fall before the deadline.',
  },
};

const CONTENT: Record<Locale, NotificationsContent> = { ar, en };

export function getNotificationsContent(locale: Locale): NotificationsContent {
  return CONTENT[locale] ?? CONTENT.ar;
}
