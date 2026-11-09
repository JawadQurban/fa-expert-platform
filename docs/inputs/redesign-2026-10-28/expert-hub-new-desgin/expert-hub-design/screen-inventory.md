# Expert Hub — Screen Inventory

365 screens across 8 modules. File = `screens/<folder>/<File>.dc.html`. Type: Screen = main page, State = a variant of a main screen (error, empty, filtered…), guessed from the file name.

## 1. Public — 32 screens

Folder: `screens/01-public/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | PUB-Landing-v2 | الصفحة الرئيسية — عن المنصة · من يمكنه التقديم؟ | Screen |
| 2 | PUB-Landing-Why-v2 | تبويب «لماذا تنضم إلى منصة الخبراء؟» | Screen |
| 3 | PUB-Landing-Goals-v2 | تبويب «أهداف المنصة» | Screen |
| 4 | PUB-Landing-Fields-v2 | تبويب «المجالات المطلوبة» | Screen |
| 5 | PUB-Landing-Terms-v2 | تبويب «شروط الانضمام» | Screen |
| 6 | TR-Directory-v2 | دليل الخبراء والمدربين | Screen |
| 7 | TR-Directory-Filters-v2 | تصفية بمجال التخصص | Screen |
| 8 | PUB-Directory-Empty-v2 | لا يوجد خبراء مطابقون | State |
| 9 | PUB-Directory-Error-v2 | تعذّر تحميل الدليل | State |
| 10 | TR-Directory-Profile-v2 | الملف العام | Screen |
| 11 | PUB-Profile-NoPrograms-v2 | لا برامج منفَّذة بعد | Screen |
| 12 | PUB-Profile-Hidden-v2 | هذا الملف غير متاح | Screen |
| 13 | PUB-Profile-Error-v2 | تعذّر تحميل الملف | State |
| 14 | PUB-Login-v2 | تسجيل الدخول | Screen |
| 15 | PUB-Login-Expired-v2 | انتهت الجلسة | State |
| 16 | PUB-Login-Redirecting-v2 | جارٍ التحويل إلى الدخول الموحّد | Screen |
| 17 | PUB-Callback-v2 | جارٍ تسجيل دخولك | Screen |
| 18 | PUB-Callback-Failed-v2 | تعذّر تسجيل الدخول | State |
| 19 | PUB-Unauthorized-v2 | لا تملك صلاحية الوصول | Screen |
| 20 | PUB-NotFound-v2 | الصفحة غير موجودة | State |
| 21 | PUB-Activate-v2 | التحقق عبر يقين | Screen |
| 22 | PUB-Activate-Verifying-v2 | جارٍ التحقق | Screen |
| 23 | PUB-Activate-Failed-v2 | تعذّر التحقق من هويتك | State |
| 24 | PUB-Activate-Email-v2 | تأكيد التفعيل عبر البريد | Screen |
| 25 | PUB-Activate-Existing-v2 | لديك حساب لدى الأكاديمية | Screen |
| 26 | PUB-Activate-Success-v2 | تم تفعيل حسابك | Screen |
| 27 | PUB-Activate-Invalid-v2 | رابط غير صالح | State |
| 28 | PUB-Activate-Expired-v2 | انتهت صلاحية الرابط | State |
| 29 | PUB-Activate-Used-v2 | سبق استخدام الرابط | Screen |
| 30 | PUB-Activate-Unavailable-v2 | التفعيل غير متاح حاليًا | State |
| 31 | PUB-Activate-Error-v2 | تعذّر إتمام التفعيل | State |
| 32 | PUB-Landing-SignedIn-v2 | الصفحة الرئيسية — مستخدم مسجّل الدخول | Screen |

## 2. Join request — 37 screens

Folder: `screens/02-join-request/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | J-Identity-v2 | تأكيد الهوية — مواطن أو مقيم (يقين) | Screen |
| 2 | J-Identity-Manual-v2 | تأكيد الهوية — أجنبي أو خليجي (يدوي) | Screen |
| 3 | J-Identity-Failed-v2 | تعذّر التحقق عبر يقين | State |
| 4 | J-Identity-NoMatch-v2 | تم التحقق — لا يوجد حساب سابق | Screen |
| 5 | J-Identity-Matched-v2 | تم التحقق — وجدنا حسابك السابق | Screen |
| 6 | J-Identity-Blocked-Trainer-v2 | تم التحقق — أنت مدرب معتمد | State |
| 7 | J-Identity-Blocked-Open-v2 | تم التحقق — لديك طلب قائم | State |
| 8 | J-Identity-Unavailable-v2 | التحقق من الهوية غير متاح | State |
| 9 | J-Services-v2 | 1 · اختيار الخدمات | Screen |
| 10 | J-Services-Guest-v2 | 1 · زائر — حفظ المسودة يتطلّب الدخول | Screen |
| 11 | J-Services-Error-v2 | 1 · لم تُختر خدمة | State |
| 12 | J-Draft-Resumed-v2 | تم استئناف المسودة | Screen |
| 13 | J-Draft-Failed-v2 | تعذّر حفظ المسودة | State |
| 14 | J-Personal-v2 | 2 · المعلومات الأساسية | Screen |
| 15 | J-Personal-Prefill-v2 | 2 · حقول معبّأة من بيانات الأكاديمية | Screen |
| 16 | J-Personal-Verified-v2 | 2 · بيانات موثّقة من يقين (زائر) | Screen |
| 17 | J-Personal-Errors-v2 | 2 · أخطاء التحقق | State |
| 18 | J-Unsaved-v2 | تغييرات غير محفوظة | Screen |
| 19 | J-Education-v2 | 3 · المؤهلات العلمية — لا شهادات مهنية | Screen |
| 20 | J-Certs-Filled-v2 | 3 · إضافة شهادة مهنية | Screen |
| 21 | J-Experience-v2 | 4 · الخبرة العملية والسيرة الذاتية | Screen |
| 22 | J-Training-v2 | 5 · الخبرة التدريبية والمحتوى | Screen |
| 23 | J-Upload-Errors-v2 | 5 · أخطاء المرفقات | State |
| 24 | J-Availability-v2 | 6 · الجاهزية والإتاحة | Screen |
| 25 | J-Review-v2 | 7 · المراجعة والتقديم | Screen |
| 26 | J-Review-Missing-v2 | 7 · عناصر ناقصة | Screen |
| 27 | J-Review-Guest-v2 | 7 · زائر — تسجيل الدخول مطلوب للتقديم | Screen |
| 28 | J-Confirm-v2 | تأكيد تقديم الطلب | Screen |
| 29 | J-Submit-Failed-v2 | تعذّر تقديم الطلب | State |
| 30 | J-Submitted-v2 | تم تقديم طلبك بنجاح | Screen |
| 31 | J-Blocked-v2 | لا يمكن إنشاء طلب جديد | State |
| 32 | J-Blocked-Trainer-v2 | أنت مدرب معتمد بالفعل | State |
| 33 | J-Schema-Unavailable-v2 | نموذج الطلب غير متاح | State |
| 34 | J-Load-Error-v2 | تعذّر تحميل النموذج | State |
| 35 | J-Nom-Form-v2 | ترشيح موظف — تعبئة نيابةً عن المتقدّم | Screen |
| 36 | J-Nom-Success-v2 | ترشيح — تم التقديم | Screen |
| 37 | J-Nom-Blocked-v2 | ترشيح — لا يمكن فتح طلب | State |

## 3. Trainer portal — 87 screens

Folder: `screens/03-trainer-portal/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | TR-Home-v2 | أكمل بيانات ملفك | Screen |
| 2 | TR-Home-v2-Empty | مستخدم مسجل — لا يوجد نشاط بعد | State |
| 3 | TR-Home-v2-Error | تعذّر تحميل الصفحة | State |
| 4 | TR-Applications-v2 | طلباتي — كل الحالات + طلبات إضافة الخدمة | Screen |
| 5 | TR-Applications-v2-NoResults | لا توجد نتائج مطابقة | State |
| 6 | TR-Applications-v2-Empty | لا توجد طلبات بعد | State |
| 7 | TR-Applications-v2-Error | تعذّر تحميل الطلبات | State |
| 8 | TR-App-Draft-v2 | مسودة | Screen |
| 9 | TR-App-Submitted-v2 | مُقدَّم | Screen |
| 10 | TR-App-Review-v2 | قيد المراجعة | Screen |
| 11 | TR-App-Updating-v2 | قيد التحديث | Screen |
| 12 | TR-App-Interview-v2 | مقابلة مجدولة — اختيار الموعد | Screen |
| 13 | TR-App-Interview-Confirm-v2 | تأكيد موعد المقابلة | Screen |
| 14 | TR-App-Interview-Confirmed-v2 | موعدك المؤكَّد | Screen |
| 15 | TR-App-Reschedule-v2 | طلب موعد آخر | Screen |
| 16 | TR-App-Reschedule-Pending-v2 | طلب الموعد الآخر قيد المعالجة | Screen |
| 17 | TR-App-Interview-Done-v2 | مقابلة مكتملة | Screen |
| 18 | TR-App-Accreditation-v2 | الاعتماد قيد الإجراء — مستثنى من المقابلة | Screen |
| 19 | TR-App-Approved-v2 | معتمد | Screen |
| 20 | TR-App-BankData-v2 | معتمد — استكمال البيانات المصرفية | Screen |
| 21 | TR-App-Agreement-v2 | بانتظار توقيع الاتفاقية | Screen |
| 22 | TR-App-Agreement-Sign-v2 | التوقيع الإلكتروني | Screen |
| 23 | TR-App-Agreement-Modify-v2 | طلب تعديل | Screen |
| 24 | TR-App-Agreement-Modify-Sent-v2 | أُرسل طلب التعديل | Screen |
| 25 | TR-App-Agreement-Reject-v2 | رفض الاتفاقية | Screen |
| 26 | TR-App-Active-v2 | نشط — حالة المزامنة | Screen |
| 27 | TR-App-Rejected-v2 | مرفوض | Screen |
| 28 | TR-App-Closed-v2 | مغلق — رُفضت الاتفاقية | Screen |
| 29 | TR-App-NotFound-v2 | الطلب غير موجود | State |
| 30 | TR-AddSvc-v2 | إضافة خدمة جديدة | Screen |
| 31 | TR-AddSvc-Confirm-v2 | تأكيد إضافة الخدمة | Screen |
| 32 | TR-AddSvc-Success-v2 | تم إرسال الطلب | Screen |
| 33 | TR-AddSvc-Pending-v2 | طلب قيد المراجعة لنفس الخدمة | Screen |
| 34 | TR-AddSvc-None-v2 | لا توجد خدمة يمكن إضافتها | Screen |
| 35 | TR-AddSvc-NoAgreement-v2 | رُفض تلقائيًا — لا اتفاقية سارية | Screen |
| 36 | TR-AddSvc-NotEligible-v2 | غير متاح | Screen |
| 37 | TR-AddSvc-Unavailable-v2 | تعذّر التحقق من الخدمات | State |
| 38 | TR-Eng-Offers-v2 | عروض الإسناد | Screen |
| 39 | TR-Eng-Accept-v2 | تأكيد قبول العرض | Screen |
| 40 | TR-Eng-Reject-v2 | تأكيد رفض العرض | Screen |
| 41 | TR-Eng-Accepted-v2 | تأكَّد ارتباطك | Screen |
| 42 | TR-Eng-Rejected-v2 | رُفض العرض | Screen |
| 43 | TR-Eng-Gone-v2 | لم يعد العرض متاحًا | Screen |
| 44 | TR-Eng-Confirmed-v2 | ارتباطاتي المؤكَّدة | Screen |
| 45 | TR-Eng-Past-v2 | الارتباطات السابقة | Screen |
| 46 | TR-Eng-Offers-Empty-v2 | لا توجد عروض | State |
| 47 | TR-Eng-Confirmed-Empty-v2 | لا توجد ارتباطات مؤكَّدة | State |
| 48 | TR-Eng-Past-Empty-v2 | لا توجد ارتباطات سابقة | State |
| 49 | TR-Eng-Error-v2 | تعذّر التحميل | State |
| 50 | TR-Eng-Detail-v2 | لم يبدأ بعد — حضوري | Screen |
| 51 | TR-Eng-Detail-Online-v2 | جارٍ التنفيذ — تغيّرت المواعيد | Screen |
| 52 | TR-Eng-Detail-Enrolment-v2 | المسجّلون | Screen |
| 53 | TR-Eng-Detail-Attendance-v2 | الحضور والغياب | Screen |
| 54 | TR-Eng-Detail-Evaluations-v2 | تقييمات المتدربين (MTM) | Screen |
| 55 | TR-Eng-Detail-Unavailable-v2 | البيانات غير متاحة | State |
| 56 | TR-Eng-Withdraw-v2 | الاعتذار عن الارتباط | Screen |
| 57 | TR-Eng-Withdrawn-v2 | سُجّل اعتذارك | Screen |
| 58 | TR-Eng-Withdraw-Deadline-v2 | انقضت مهلة الاعتذار | Screen |
| 59 | TR-Eng-Detail-Completed-v2 | منتهٍ | Screen |
| 60 | TR-Eng-Detail-Cancelled-v2 | ملغى — أُلغيت الخطة | Screen |
| 61 | TR-Eng-Detail-NotFound-v2 | غير موجود | State |
| 62 | TR-Subs-v2 | رفع المواد والمحتوى | Screen |
| 63 | TR-Subs-Changes-v2 | مطلوب رفع نسخة جديدة | Screen |
| 64 | TR-Subs-Approved-v2 | اعتُمد الملف | Screen |
| 65 | TR-Subs-Errors-v2 | أخطاء الرفع | State |
| 66 | TR-Subs-Empty-v2 | لا توجد مواد مطلوبة | State |
| 67 | TR-Ent-v2 | مستحقاتي المالية | Screen |
| 68 | TR-Ent-Empty-v2 | لا توجد مستحقات | State |
| 69 | TR-Notif-v2 | إشعاراتي | Screen |
| 70 | TR-Notif-Empty-v2 | لا توجد إشعارات | State |
| 71 | TR-Profile-v2 | نظرة عامة | Screen |
| 72 | TR-Profile-BankData-v2 | البيانات المصرفية مطلوبة | Screen |
| 73 | TR-Profile-Request-Change-v2 | طلب تغيير حقل من النظام الرسمي | Screen |
| 74 | TR-Profile-Bio-Draft-v2 | نبذة — مسودة مقترحة | Screen |
| 75 | TR-Profile-Bio-Pending-v2 | نبذة — قيد المراجعة | Screen |
| 76 | TR-Profile-Bio-Returned-v2 | نبذة — أُعيدت للتعديل | Screen |
| 77 | TR-Profile-Not-Accredited-v2 | غير معتمد بعد | Screen |
| 78 | TR-Profile-Services-v2 | الخدمات والتخصصات | Screen |
| 79 | TR-Profile-Programs-v2 | البرامج وسجلات الأكاديمية | Screen |
| 80 | TR-Profile-Ratings-v2 | التقييمات | Screen |
| 81 | TR-Profile-Visibility-v2 | الظهور العام | Screen |
| 82 | TR-Profile-Consent-v2 | تأكيد تغيير الظهور | Screen |
| 83 | TR-Profile-Visibility-NA-v2 | الظهور غير متاح قبل الاعتماد | Screen |
| 84 | TR-Profile-Error-v2 | تعذّر تحميل الملف | State |
| 85 | TR-Header-Account-v2 | الترويسة — قائمة الحساب مفتوحة | Screen |
| 86 | TR-Notif-Loading-v2 | إشعاراتي — جارٍ التحميل | State |
| 87 | TR-Notif-Error-v2 | إشعاراتي — تعذّر التحميل | State |

## 4. Staff: request flow — 56 screens

Folder: `screens/04-staff-request-flow/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | SR-Home-v2 | لوحة العمل | Screen |
| 2 | SR-Home-Error-v2 | لوحة العمل — تعذّر التحميل | State |
| 3 | SR-Requests-v2 | طلبات الانضمام — الكل | Screen |
| 4 | SR-Requests-Interview-v2 | طلبات الانضمام — مقابلة مجدولة | Screen |
| 5 | SR-Requests-NoResults-v2 | طلبات الانضمام — لا نتائج | State |
| 6 | SR-Requests-Empty-v2 | طلبات الانضمام — لا توجد طلبات | State |
| 7 | SR-Requests-Error-v2 | طلبات الانضمام — تعذّر التحميل | State |
| 8 | SR-Nominations-v2 | تسجيل متقدّم جديد — نتائج البحث | Screen |
| 9 | SR-Nominations-None-v2 | تسجيل متقدّم جديد — لا نتائج | Screen |
| 10 | SR-App-v2 | الفرز — النتيجة الموضوعية والقرار | Screen |
| 11 | SR-App-Errors-v2 | الفرز — أخطاء القرار | State |
| 12 | SR-App-Accept-v2 | تأكيد قبول الطلب | Screen |
| 13 | SR-App-Reject-v2 | تأكيد رفض الطلب | Screen |
| 14 | SR-App-Recorded-v2 | تم تسجيل قرار القبول | Screen |
| 15 | SR-App-Rejected-v2 | تم تسجيل قرار الرفض | Screen |
| 16 | SR-App-Data-v2 | الفرز — بيانات الطلب | Screen |
| 17 | SR-App-Low-v2 | نتيجة دون الحد الأدنى — ترشيح داخلي | Screen |
| 18 | SR-App-Later-v2 | فُرز سابقًا — انتقل للمرحلة التالية | Screen |
| 19 | SR-App-NotFound-v2 | الطلب غير موجود | State |
| 20 | SR-Int-Awaiting-v2 | بانتظار اختيار المتقدم للموعد | Screen |
| 21 | SR-Int-ReschedReq-v2 | طلب المتقدم مواعيد أخرى | Screen |
| 22 | SR-Int-Scheduled-v2 | لم يحن موعد المقابلة | Screen |
| 23 | SR-Int-Evaluate-v2 | تقييم العضو | Screen |
| 24 | SR-Int-NotAttend-v2 | لم يحضر المتقدم (نافذة) | Screen |
| 25 | SR-Int-Reschedule-v2 | إعادة الجدولة (نافذة) | Screen |
| 26 | SR-Int-NoShow-v2 | لم يحضر المتقدم | Screen |
| 27 | SR-Int-Submitted-v2 | بانتظار بقية الأعضاء | Screen |
| 28 | SR-Int-Result-v2 | النتيجة وقرار ما بعد المقابلة | Screen |
| 29 | SR-Int-NoPass-v2 | لم يجتز حد النجاح | Screen |
| 30 | SR-Int-Refer-v2 | تحويل إلى لجنة الاعتماد (نافذة) | Screen |
| 31 | SR-Int-Reject-v2 | رفض بعد المقابلة (نافذة) | Screen |
| 32 | SR-Int-Forwarded-v2 | حُوّل إلى لجنة الاعتماد | Screen |
| 33 | SR-Com-Form-v2 | تشكيل لجنة الاعتماد | Screen |
| 34 | SR-Com-FormErrors-v2 | تشكيل اللجنة — أخطاء | State |
| 35 | SR-Com-Vote-v2 | دور العضو — القرار | Screen |
| 36 | SR-Com-NotTurn-v2 | ليس دورك بعد | Screen |
| 37 | SR-Com-Approve-v2 | تأكيد الموافقة (نافذة) | Screen |
| 38 | SR-Com-Reject-v2 | تأكيد الرفض (نافذة) | Screen |
| 39 | SR-Com-Changes-v2 | طلب تعديل (نافذة) | Screen |
| 40 | SR-Com-Modification-v2 | طلب تعديل — التسلسل متوقف | Screen |
| 41 | SR-Com-Approved-v2 | اعتُمد — بانتظار البيانات المصرفية | Screen |
| 42 | SR-Com-BankReady-v2 | البيانات المصرفية مكتملة | Screen |
| 43 | SR-Com-Rejected-v2 | رُفض الطلب | Screen |
| 44 | SR-Agr-Gate-v2 | الاتفاقية — بانتظار البيانات المصرفية | Screen |
| 45 | SR-Agr-Data-v2 | بيانات الاتفاقية | Screen |
| 46 | SR-Agr-DataErrors-v2 | بيانات الاتفاقية — أخطاء | State |
| 47 | SR-Agr-Signers-v2 | تشكيل تسلسل التوقيع الداخلي | Screen |
| 48 | SR-Agr-Track-v2 | تسلسل التوقيع والإرسال | Screen |
| 49 | SR-Agr-Sign-v2 | التوقيع الإلكتروني (نافذة) | Screen |
| 50 | SR-Agr-Approve-v2 | الموافقة (نافذة) | Screen |
| 51 | SR-Agr-Modify-v2 | طلب تعديل (نافذة) | Screen |
| 52 | SR-Agr-Modification-v2 | طلب تعديل — التسلسل متوقف | Screen |
| 53 | SR-Agr-Sent-v2 | أُرسلت إلى المتقدم | Screen |
| 54 | SR-Agr-Changes-v2 | طلب المتقدم تعديلًا | Screen |
| 55 | SR-Header-More-v2 | الترويسة — قائمة «المزيد» مفتوحة | Screen |
| 56 | SR-Header-Account-v2 | الترويسة — قائمة الحساب مفتوحة | Screen |

## 5. Staff: assignment and service requests — 42 screens

Folder: `screens/05-staff-assignment-service-requests/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | SRQ-List-v2 | طلبات إضافة الخدمات | Screen |
| 2 | SRQ-Filtered-v2 | تصفية نشطة — لا توجد طلبات مطابقة | State |
| 3 | SRQ-Error-v2 | تعذّر تحميل الطلبات | State |
| 4 | SRQ-Detail-v2 | طلب إضافة خدمة — بانتظار القرار | Screen |
| 5 | SRQ-Detail-Empty-v2 | لا بيانات ولا مرفقات مطلوبة | State |
| 6 | SRQ-Approve-v2 | اعتماد الطلب وإرفاق الملحق | Screen |
| 7 | SRQ-Approve-Errors-v2 | الاعتماد — أخطاء الملحق | State |
| 8 | SRQ-Reject-v2 | رفض الطلب — سبب آخر | Screen |
| 9 | SRQ-Reject-Errors-v2 | الرفض — لم يُختر سبب | State |
| 10 | SRQ-Approved-v2 | اعتُمد الطلب | Screen |
| 11 | SRQ-Rejected-v2 | رُفض الطلب | Screen |
| 12 | SRQ-NoAgreement-v2 | لا توجد اتفاقية سارية — رفض تلقائي | Screen |
| 13 | SRQ-NotAuthorized-v2 | لا صلاحية لاتخاذ القرار | Screen |
| 14 | SRQ-ActionFailed-v2 | تعذّر تنفيذ القرار | State |
| 15 | SRQ-NotFound-v2 | الطلب غير موجود | State |
| 16 | AS-Requests-v2 | طلبات الإسناد | Screen |
| 17 | AS-Empty-v2 | لا توجد طلبات إسناد | State |
| 18 | AS-Error-v2 | تعذّر تحميل البيانات | State |
| 19 | AS-New-v2 | طلب تقديم البرنامج — الخيارات الرئيسية | Screen |
| 20 | AS-New-Errors-v2 | أخطاء الخيارات الرئيسية | State |
| 21 | AS-New-Program-v2 | برنامج تدريبي عام — مرتبط بخطة FAST | Screen |
| 22 | AS-New-FastClosed-v2 | خطة FAST مغلقة | Screen |
| 23 | AS-New-Event-v2 | ورشة عمل / لقاء / ندوة | Screen |
| 24 | AS-New-Consultation-v2 | استشارات | Screen |
| 25 | AS-New-Nominees-v2 | تسمية خبراء محددين — غير مؤهل وبلوغ العدد | Screen |
| 26 | AS-New-Success-v2 | تم إرسال الطلب | Screen |
| 27 | AS-Match-v2 | قبل تشغيل محرك المطابقة | Screen |
| 28 | AS-Match-Ranked-v2 | المرشحون المرتّبون — اخترت 3 من 6 | Screen |
| 29 | AS-Match-Full-v2 | القائمة مكتملة — جاهزة للإرسال | Screen |
| 30 | AS-Pool-v2 | أُرسلت القائمة — قرار الجهة الطالبة | Screen |
| 31 | AS-Pool-Errors-v2 | قرار الجهة الطالبة — أخطاء | State |
| 32 | AS-Pool-Decided-v2 | نتيجة المراجعة | Screen |
| 33 | AS-Pool-Rejected-v2 | رُفضت القائمة بالكامل | Screen |
| 34 | AS-Match-Returned-v2 | عاد الطلب إلى المطابقة | Screen |
| 35 | AS-Match-NoAuth-v2 | لا صلاحية | Screen |
| 36 | AS-Slot-v2 | استُنفد المرشحون — مطابقة جديدة | Screen |
| 37 | AS-Slot-Ranked-v2 | مرشحو المقعد — اختيار 3 | Screen |
| 38 | AS-Slot-Awaiting-v2 | بانتظار قرار الجهة الطالبة | Screen |
| 39 | AS-Slot-Decided-v2 | اعتُمد المرشحون | Screen |
| 40 | AS-Slot-Rejected-v2 | رُفضت القائمة الجديدة بالكامل | Screen |
| 41 | AS-Slot-Stale-v2 | تغيّرت حالة المقعد | Screen |
| 42 | AS-Slot-NoCycle-v2 | لا توجد دورة إعادة توجيه | Screen |

## 6. Staff: content, agreements, trainers — 67 screens

Folder: `screens/06-staff-content-agreements-trainers/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | TRN-List-v2 | قاعدة المدربين (مع المتحدثين في النتائج) | Screen |
| 2 | TRN-Filtered-v2 | تصفية نشطة — لا يوجد مدربون مطابقون | State |
| 3 | TRN-Error-v2 | تعذّر تحميل قاعدة المدربين | State |
| 4 | TRN-Profile-v2 | الملف الشامل — نظرة عامة | Screen |
| 5 | TRN-Eng-v2 | الملف — السجل مع الأكاديمية | Screen |
| 6 | TRN-Agr-v2 | الملف — الاتفاقية | Screen |
| 7 | TRN-Ratings-v2 | الملف — التقييم | Screen |
| 8 | TRN-Docs-v2 | الملف — المرفقات والبيانات المصرفية | Screen |
| 9 | TRN-Idle-v2 | ملف — دون ارتباطات حديثة | Screen |
| 10 | TRN-Suspended-v2 | ملف — موقوف | Screen |
| 11 | TRN-Manual-v2 | حالة مضبوطة يدويًا — حُفظت | Screen |
| 12 | TRN-StatusError-v2 | ضبط الحالة — تعارض | State |
| 13 | TRN-Card-v2 | البطاقة التعريفية — التصدير غير متاح | Screen |
| 14 | TRN-NotFound-v2 | المدرب غير موجود | State |
| 15 | TRN-Bios-v2 | النبذ بانتظار المراجعة | Screen |
| 16 | TRN-Bio-Return-v2 | إعادة للتعديل | Screen |
| 17 | TRN-Bio-ReturnError-v2 | إعادة — السبب مطلوب | State |
| 18 | TRN-Bio-Approved-v2 | اعتُمدت النبذة | Screen |
| 19 | TRN-Bio-Conflict-v2 | عدّل المدرب النبذة | State |
| 20 | TRN-Bios-Empty-v2 | لا توجد نبذ | State |
| 21 | TRN-Bios-Error-v2 | تعذّر تحميل النبذ | State |
| 22 | TRN-Speakers-v2 | سجل المتحدثين | Screen |
| 23 | TRN-Speakers-NoResults-v2 | لا توجد نتائج | State |
| 24 | TRN-Speakers-Empty-v2 | لا يوجد متحدثون بعد | State |
| 25 | TRN-Speakers-Error-v2 | تعذّر التحميل | State |
| 26 | TRN-Speaker-v2 | سجل المتحدث | Screen |
| 27 | TRN-Speaker-Created-v2 | أُضيف المتحدث | Screen |
| 28 | TRN-Speaker-New-v2 | إضافة متحدث | Screen |
| 29 | TRN-Speaker-Errors-v2 | إضافة — حقول مطلوبة | State |
| 30 | TRN-Speaker-Duplicate-v2 | سجل بنفس الاسم | Screen |
| 31 | TRN-Speaker-Edit-v2 | تعديل سجل المتحدث | Screen |
| 32 | TRN-Speaker-Unsaved-v2 | مغادرة دون حفظ | Screen |
| 33 | TRN-Speaker-NotFound-v2 | المتحدث غير موجود | State |
| 34 | AGR-List-v2 | إدارة الاتفاقيات | Screen |
| 35 | AGR-Filtered-v2 | تصفية — لا توجد اتفاقيات مطابقة | State |
| 36 | AGR-Error-v2 | تعذّر تحميل الاتفاقيات | State |
| 37 | AGR-Detail-v2 | الاتفاقية — سارية | Screen |
| 38 | AGR-Renew-v2 | تجديد الاتفاقية | Screen |
| 39 | AGR-Renewed-v2 | تم التجديد | Screen |
| 40 | AGR-Suspend-v2 | إيقاف الاتفاقية | Screen |
| 41 | AGR-Suspended-v2 | موقوفة | Screen |
| 42 | AGR-Reactivate-v2 | إعادة التفعيل | Screen |
| 43 | AGR-End-v2 | إنهاء الاتفاقية | Screen |
| 44 | AGR-Ended-v2 | مُنهاة — لا إجراءات | Screen |
| 45 | AGR-Expired-v2 | منتهية — التجديد فقط | State |
| 46 | AGR-NotStarted-v2 | لم تبدأ بعد | Screen |
| 47 | AGR-ActionFailed-v2 | تعذّر تنفيذ الإجراء | State |
| 48 | AGR-NotFound-v2 | الاتفاقية غير موجودة | State |
| 49 | AGR-Template-v2 | نموذج الاتفاقية الموحّد | Screen |
| 50 | AGR-Template-Errors-v2 | النموذج — أخطاء | State |
| 51 | AGR-Template-Saved-v2 | تم حفظ النموذج | Screen |
| 52 | CT-Queue-v2 | بانتظار الاعتماد | Screen |
| 53 | CT-Queue-Empty-v2 | لا يوجد ما ينتظر الاعتماد | State |
| 54 | CT-Queue-Error-v2 | تعذّر التحميل | State |
| 55 | CT-Review-v2 | مراجعة المادة العلمية | Screen |
| 56 | CT-Changes-v2 | طلب رفع نسخة جديدة | Screen |
| 57 | CT-Changes-Error-v2 | الملاحظة مطلوبة | State |
| 58 | CT-Approved-v2 | اعتُمد — قيد المزامنة | Screen |
| 59 | CT-Requested-v2 | أُرسلت الملاحظة | Screen |
| 60 | CT-Content-v2 | مراجعة المحتوى — الجولة 2 | Screen |
| 61 | CT-Content-Approved-v2 | اعتُمد — حُفظ في المنصة | Screen |
| 62 | CT-ActionFailed-v2 | تعذّر تنفيذ الإجراء | State |
| 63 | CT-NotFound-v2 | الملف غير موجود | State |
| 64 | ENT-List-v2 | سجل المستحقات | Screen |
| 65 | ENT-Unlinked-v2 | غير المكتملة الربط فقط | Screen |
| 66 | ENT-Empty-v2 | لا توجد سجلات مطابقة | State |
| 67 | ENT-Error-v2 | تعذّر تحميل المستحقات | State |

## 7. Staff (R- set) — confirm still current before building — 11 screens

Folder: `screens/07-staff-r-set/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | R-Dashboard | الرئيسية — لوحة العمل | Screen |
| 2 | R-Applicants-Board | المتقدمون — لوحة المراحل | Screen |
| 3 | R-Applicants-Table | المتقدمون — جدول | Screen |
| 4 | R-Applicant | طلب متقدم — قرار الفرز | Screen |
| 5 | R-Applicant-Data | طلب متقدم — بيانات الطلب | Screen |
| 6 | R-Trainers | قاعدة المدربين | Screen |
| 7 | R-Trainer | ملف المدرب 360 — نظرة عامة | Screen |
| 8 | R-Trainer-Confirmed | ملف المدرب — ارتباطات مؤكدة | Screen |
| 9 | R-Trainer-Past | ملف المدرب — ارتباطات سابقة | Screen |
| 10 | R-Matching | المطابقة والترشيح — 3 من 6 | Screen |
| 11 | R-Matching-Full | المطابقة والترشيح — القائمة مكتملة | Screen |

## 8. Admin and notifications — 33 screens

Folder: `screens/08-admin-notifications/`

| # | File | Screen | Type |
| --- | --- | --- | --- |
| 1 | ADM-Perm-v2 | مصفوفة الأدوار والصلاحيات — CAP-01 | Screen |
| 2 | ADM-Perm-Search-v2 | بحث عبر كل القدرات | Screen |
| 3 | ADM-Perm-Empty-v2 | لا توجد صلاحيات مطابقة | State |
| 4 | ADM-Perm-Failed-v2 | تعذّر تنفيذ الإجراء | State |
| 5 | ADM-Perm-Error-v2 | تعذّر تحميل البيانات | State |
| 6 | ADM-Users-v2 | المستخدمون والأدوار | Screen |
| 7 | ADM-Users-Assign-v2 | إسناد منسق مركز مع المركز | Screen |
| 8 | ADM-Users-ScopeError-v2 | المركز مطلوب | State |
| 9 | ADM-Users-Already-v2 | الدور مُسند بالفعل | Screen |
| 10 | ADM-Users-NoRoles-v2 | مستخدم بلا أدوار — لم تُقرأ بياناته | Screen |
| 11 | ADM-Users-Empty-v2 | لا يوجد مستخدمون مطابقون | State |
| 12 | ADM-Users-Error-v2 | تعذّر التحميل | State |
| 13 | ADM-NMatrix-v2 | مصفوفة الإشعارات المركزية | Screen |
| 14 | ADM-NMatrix-NoTemplates-v2 | لا توجد قوالب معتمدة بعد | Screen |
| 15 | ADM-NMatrix-Errors-v2 | أخطاء التوجيه | State |
| 16 | ADM-NMatrix-Error-v2 | تعذّر التحميل | State |
| 17 | ADM-Templates-v2 | قوالب الرسائل | Screen |
| 18 | ADM-Templates-Edit-v2 | محرّر القالب | Screen |
| 19 | ADM-Templates-Errors-v2 | محرّر القالب — أخطاء | State |
| 20 | ADM-Templates-ReadOnly-v2 | العرض فقط | Screen |
| 21 | ADM-Templates-Empty-v2 | لا توجد قوالب بعد | State |
| 22 | ADM-SLA-v2 | إدارة المهل الزمنية | Screen |
| 23 | ADM-SLA-Edit-v2 | تعديل مهلة محددة | Screen |
| 24 | ADM-SLA-Reminders-v2 | تعديل تذكيرات مهلة من السجل | Screen |
| 25 | ADM-SLA-Errors-v2 | تعديل مهلة — أخطاء | State |
| 26 | ADM-Log-v2 | سجل الإشعارات | Screen |
| 27 | ADM-Log-Filtered-v2 | تصفية: أخفق | State |
| 28 | ADM-Log-Empty-v2 | لا توجد سجلات مطابقة | State |
| 29 | ADM-Log-Error-v2 | تعذّر التحميل | State |
| 30 | ADM-Inbox-v2 | إشعاراتي (الموظف) | Screen |
| 31 | ADM-Inbox-Empty-v2 | لا توجد إشعارات بعد | State |
| 32 | ADM-Inbox-Loading-v2 | إشعاراتي — جارٍ التحميل | State |
| 33 | ADM-Inbox-Error-v2 | إشعاراتي — تعذّر التحميل | State |

