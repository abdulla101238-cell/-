// key: [Arabic, English]
const D = {
  // general
  appName: ['رَصْد', 'RASD'],
  appTagline: ['نظام إدارة الحضور والانصراف', 'Attendance Management System'],
  motto: ['دقة • التزام • كفاءة', 'Accuracy • Commitment • Efficiency'],
  save: ['حفظ', 'Save'], cancel: ['إلغاء', 'Cancel'], close: ['إغلاق', 'Close'], edit: ['تعديل', 'Edit'], delete: ['حذف', 'Delete'],
  add: ['إضافة', 'Add'], search: ['بحث...', 'Search...'], confirm: ['تأكيد', 'Confirm'], yes: ['نعم', 'Yes'], no: ['لا', 'No'],
  loading: ['جارٍ التحميل...', 'Loading...'], noData: ['لا توجد بيانات', 'No data'], all: ['الكل', 'All'], actions: ['إجراءات', 'Actions'],
  from: ['من', 'From'], to: ['إلى', 'To'], apply: ['تطبيق', 'Apply'], reset: ['إعادة تعيين', 'Reset'], refresh: ['تحديث', 'Refresh'],
  saved: ['تم الحفظ بنجاح', 'Saved successfully'], done: ['تمت العملية بنجاح', 'Done'], optional: ['اختياري', 'optional'],
  reason: ['سبب التعديل', 'Reason'], reasonPh: ['اكتب سبب الإجراء (إلزامي)', 'Enter a reason (required)'],
  enable: ['تفعيل', 'Enable'], disable: ['تعطيل', 'Disable'], active: ['نشط', 'Active'], inactive: ['معطّل', 'Disabled'],
  status: ['الحالة', 'Status'], date: ['التاريخ', 'Date'], time: ['الوقت', 'Time'], day: ['اليوم', 'Day'], notes: ['ملاحظات', 'Notes'],
  minutes: ['دقيقة', 'min'], hours: ['ساعة', 'hrs'], hoursShort: ['س', 'h'], minShort: ['د', 'm'], total: ['الإجمالي', 'Total'],
  language: ['اللغة', 'Language'], theme: ['المظهر', 'Theme'], light: ['نهاري', 'Light'], dark: ['ليلي', 'Dark'],
  arabic: ['العربية', 'Arabic'], english: ['English', 'English'], toggleLang: ['English', 'العربية'],
  columns: ['الأعمدة', 'Columns'], exportExcel: ['Excel', 'Excel'], exportPdf: ['PDF', 'PDF'], print: ['طباعة', 'Print'],
  rows: ['سجل', 'rows'], showing: ['عرض', 'Showing'], logout: ['تسجيل الخروج', 'Log out'], back: ['رجوع', 'Back'],
  fullscreen: ['ملء الشاشة', 'Fullscreen'], kioskMode: ['وضع شاشة التسجيل (Kiosk)', 'Kiosk mode'],
  openKiosk: ['فتح شاشة التسجيل', 'Open check-in screen'], selectAll: ['تحديد الكل', 'Select all'], selected: ['محدد', 'selected'],
  required: ['مطلوب', 'required'], view: ['عرض', 'View'], details: ['التفاصيل', 'Details'], none: ['—', '—'],

  // weekdays
  wd0: ['الأحد', 'Sunday'], wd1: ['الاثنين', 'Monday'], wd2: ['الثلاثاء', 'Tuesday'], wd3: ['الأربعاء', 'Wednesday'],
  wd4: ['الخميس', 'Thursday'], wd5: ['الجمعة', 'Friday'], wd6: ['السبت', 'Saturday'],

  // nav
  nav_dashboard: ['لوحة التحكم', 'Dashboard'], nav_teachers: ['المعلمون والمعلمات', 'Teachers'], nav_attendance: ['سجل الحضور والانصراف', 'Attendance Log'],
  nav_present: ['الموجودون حالياً', 'Present Now'], nav_cycles: ['دورات التصحيح', 'Marking Cycles'], nav_reports: ['التقارير والإحصائيات', 'Reports'],
  nav_audit: ['سجل التعديلات', 'Audit Log'], nav_backup: ['النسخ الاحتياطي', 'Backup & Restore'], nav_settings: ['إعدادات النظام', 'Settings'],
  nav_alerts: ['تنبيهات الشاشة', 'Kiosk Alerts'], adminPanel: ['لوحة الإدارة', 'Admin Panel'], currentCycle: ['الدورة الحالية', 'Current cycle'],
  noCycle: ['لا توجد دورة نشطة', 'No active cycle'],

  // kiosk
  kiosk_welcome: ['أهلاً وسهلاً بكم', 'Welcome'], kiosk_enterId: ['يرجى إدخال الرقم الشخصي', 'Please enter your personal number'],
  kiosk_idPh: ['الرقم الشخصي', 'Personal number'], kiosk_checkIn: ['تسجيل الحضور', 'Check in'], kiosk_checkOut: ['تسجيل الانصراف', 'Check out'],
  kiosk_clear: ['مسح', 'Clear'], kiosk_back: ['حذف', 'Del'], kiosk_hello: ['مرحباً', 'Hello'],
  kiosk_currentlyIn: ['مسجل حضور منذ', 'Checked in since'], kiosk_notIn: ['غير مسجل حضور حالياً', 'Not checked in'],
  kiosk_inOk: ['تم تسجيل الحضور بنجاح', 'Checked in successfully'], kiosk_outOk: ['تم تسجيل الانصراف بنجاح', 'Checked out successfully'],
  kiosk_inMsg: ['نتمنى لكِ يوم عمل موفقاً', 'Have a productive day'], kiosk_outMsg: ['شكراً لجهودكم، في أمان الله', 'Thank you for your efforts. Goodbye'],
  kiosk_session: ['مدة هذه الفترة', 'This session'], kiosk_dayTotal: ['إجمالي اليوم', 'Total today'], kiosk_lateBy: ['تأخير', 'Late by'],
  kiosk_pending: ['لديك سجلات غير مكتملة، يرجى مراجعة المسؤول', 'You have incomplete records — please see the administrator'],
  kiosk_footer: ['نظام إدارة الحضور والانصراف', 'Attendance Management System'], kiosk_admin: ['الإدارة', 'Admin'],
  kiosk_exitTitle: ['الخروج من وضع الشاشة', 'Exit kiosk mode'], kiosk_exitBtn: ['خروج من وضع الشاشة', 'Exit kiosk'],
  kiosk_quit: ['إغلاق البرنامج', 'Quit application'], kiosk_noCycle: ['لا توجد دورة تصحيح نشطة حالياً — يرجى مراجعة المسؤول', 'No active marking cycle — please contact the administrator'],
  kiosk_time: ['الوقت', 'Time'],

  // errors
  err_INVALID_ID: ['الرقم الشخصي غير صحيح، يجب أن يتكون من أرقام فقط', 'Invalid personal number — digits only'],
  err_ID_REQUIRED: ['يرجى إدخال الرقم الشخصي', 'Please enter the personal number'],
  err_ID_NOT_FOUND: ['الرقم الشخصي غير مسجل في النظام، يرجى مراجعة المسؤول', 'Personal number not registered — please see the administrator'],
  err_TEACHER_INACTIVE: ['هذا الحساب معطّل، يرجى مراجعة المسؤول', 'This account is disabled — please see the administrator'],
  err_ALREADY_CHECKED_IN: ['أنت مسجل حضور بالفعل منذ {since}، سجّل الانصراف أولاً', 'Already checked in since {since}. Check out first'],
  err_NOT_CHECKED_IN: ['لا يوجد تسجيل حضور مفتوح، يرجى تسجيل الحضور أولاً', 'No open check-in found. Please check in first'],
  err_TOO_SOON: ['تم تسجيل عملية قبل لحظات، يرجى الانتظار قليلاً', 'An action was just recorded. Please wait a moment'],
  err_NO_ACTIVE_CYCLE: ['لا توجد دورة تصحيح نشطة حالياً', 'No active marking cycle'],
  err_INVALID_LOGIN: ['اسم المستخدم أو كلمة المرور غير صحيحة', 'Invalid username or password'],
  err_AUTH_REQUIRED: ['يرجى تسجيل الدخول', 'Please log in'], err_SESSION_EXPIRED: ['انتهت الجلسة بسبب عدم النشاط، يرجى تسجيل الدخول مجدداً', 'Session expired. Please log in again'],
  err_DUPLICATE_ID: ['الرقم الشخصي {personal_no} مسجل مسبقاً', 'Personal number {personal_no} already exists'],
  err_NAME_REQUIRED: ['الاسم مطلوب', 'Name is required'], err_REQUIRED_FIELDS: ['يرجى تعبئة الحقول المطلوبة', 'Please fill the required fields'],
  err_REASON_REQUIRED: ['يجب كتابة سبب الإجراء', 'A reason is required'], err_INVALID_TIME_RANGE: ['وقت الانصراف يجب أن يكون بعد وقت الحضور وفي نفس اليوم', 'Check-out must be after check-in on the same day'],
  err_INVALID_DATE_RANGE: ['تاريخ النهاية يجب أن يكون بعد تاريخ البداية', 'End date must be after start date'],
  err_OVERLAPPING_RECORD: ['يتداخل هذا السجل مع سجل آخر لنفس المعلم', 'This record overlaps another record for the same teacher'],
  err_TIME_REQUIRED: ['يجب إدخال وقت الحضور أو الانصراف', 'Enter a check-in or check-out time'],
  err_TEACHER_HAS_RECORDS: ['لا يمكن حذف معلم لديه سجلات حضور ({count})، يمكنك تعطيله بدلاً من ذلك', 'Cannot delete a teacher with attendance records ({count}). Disable instead'],
  err_CYCLE_HAS_RECORDS: ['لا يمكن حذف دورة تحتوي على سجلات، يمكنك أرشفتها', 'Cannot delete a cycle with records. Archive it instead'],
  err_CYCLE_ARCHIVED: ['الدورة مؤرشفة', 'Cycle is archived'], err_WEAK_PASSWORD: ['كلمة المرور قصيرة جداً (6 أحرف على الأقل)', 'Password too short (min 6 characters)'],
  err_WRONG_PASSWORD: ['كلمة المرور غير صحيحة', 'Wrong password'], err_USERNAME_EXISTS: ['اسم المستخدم مستخدم مسبقاً', 'Username already exists'],
  err_LAST_ADMIN: ['لا يمكن تعطيل آخر مسؤول نشط', 'Cannot disable the last active admin'], err_NOT_FOUND: ['العنصر غير موجود', 'Not found'],
  err_INVALID_BACKUP_FILE: ['ملف النسخة الاحتياطية غير صالح', 'Invalid backup file'], err_WRONG_BACKUP_PASSWORD: ['كلمة مرور النسخة الاحتياطية غير صحيحة', 'Wrong backup password'],
  err_UNSUPPORTED_FILE: ['صيغة الملف غير مدعومة (xlsx أو csv)', 'Unsupported file (xlsx or csv)'], err_FILE_TOO_LARGE: ['حجم الملف كبير جداً (2MB كحد أقصى)', 'File too large (max 2MB)'],
  err_UNEXPECTED_ERROR: ['حدث خطأ غير متوقع', 'Unexpected error'], err_ALREADY_SETUP: ['تم إعداد النظام مسبقاً', 'Already set up'],
  err_INVALID_TIME_RANGE_C: ['وقت النهاية يجب أن يكون بعد وقت البداية', 'End time must be after start time'],

  // setup / login
  setup_title: ['الإعداد الأولي للنظام', 'Initial setup'], setup_sub: ['أنشئ حساب المسؤول وأول دورة تصحيح للبدء', 'Create the admin account and first marking cycle'],
  setup_admin: ['حساب المسؤول', 'Administrator account'], setup_cycle: ['دورة التصحيح الأولى', 'First marking cycle'], setup_finish: ['إنهاء الإعداد والبدء', 'Finish setup'],
  username: ['اسم المستخدم', 'Username'], password: ['كلمة المرور', 'Password'], confirmPassword: ['تأكيد كلمة المرور', 'Confirm password'],
  fullName: ['الاسم الكامل', 'Full name'], passwordMismatch: ['كلمتا المرور غير متطابقتين', 'Passwords do not match'],
  login_title: ['تسجيل دخول الإدارة', 'Admin login'], login_sub: ['هذه المنطقة مخصصة لمسؤولي اللجنة فقط', 'Restricted to committee administrators'],
  login_btn: ['دخول', 'Log in'], backToKiosk: ['العودة لشاشة التسجيل', 'Back to check-in screen'],

  // dashboard
  dash_title: ['لوحة التحكم الرئيسية', 'Dashboard'], dash_today: ['مؤشرات اليوم', 'Today'], dash_range: ['مؤشرات الفترة', 'Period'],
  k_total: ['إجمالي المعلمين', 'Total teachers'], k_present: ['حضروا اليوم', 'Present today'], k_in: ['الموجودون حالياً', 'Currently in'],
  k_left: ['المنصرفون', 'Checked out'], k_absent: ['لم يحضروا', 'Not present'], k_late: ['المتأخرون', 'Late'],
  k_notOut: ['لم يسجلوا الانصراف', 'Not checked out'], k_rate: ['نسبة الحضور', 'Attendance rate'], k_todayHours: ['ساعات العمل اليوم', 'Hours today'],
  k_rangeHours: ['ساعات الفترة', 'Period hours'], k_cycleHours: ['إجمالي ساعات الدورة', 'Cycle total hours'], k_avg: ['متوسط ساعات اليوم للمعلم', 'Avg daily hours'],
  k_incomplete: ['سجلات غير مكتملة', 'Incomplete records'], k_rangeRate: ['نسبة الحضور للفترة', 'Period attendance'], k_rangeAbsent: ['حالات الغياب', 'Absences'],
  k_rangeLate: ['حالات التأخير', 'Late arrivals'], k_workdays: ['أيام العمل', 'Working days'],
  chart_daily: ['الحضور والغياب اليومي', 'Daily attendance'], chart_hours: ['ساعات العمل اليومية', 'Daily work hours'],
  chart_subject: ['الساعات حسب المادة', 'Hours by subject'], chart_arrivals: ['توزيع أوقات الحضور اليوم', "Today's arrival times"],
  present: ['حاضرون', 'Present'], absent: ['غائبون', 'Absent'], late: ['متأخرون', 'Late'],
  recent: ['آخر العمليات', 'Recent activity'], ev_in: ['حضور', 'In'], ev_out: ['انصراف', 'Out'], viewAll: ['عرض الكل', 'View all'],
  alertsPending: ['تنبيهات تحتاج مراجعة', 'Alerts need review'], incompleteNotice: ['يوجد {n} سجل غير مكتمل لا يُحتسب حتى اعتماده', '{n} incomplete records are not counted until approved'],
  officialHours: ['الدوام الرسمي', 'Official hours'], dateRange: ['الفترة', 'Period'], wholeCycle: ['كامل الدورة', 'Whole cycle'], thisWeek: ['هذا الأسبوع', 'This week'], todayLbl: ['اليوم', 'Today'],

  // teachers
  t_title: ['إدارة المعلمين والمعلمات', 'Teachers'], t_add: ['إضافة معلم', 'Add teacher'], t_import: ['استيراد من Excel', 'Import Excel'],
  t_template: ['تنزيل نموذج Excel', 'Download template'], t_edit: ['تعديل بيانات المعلم', 'Edit teacher'],
  personal_no: ['الرقم الشخصي', 'Personal No.'], name: ['الاسم', 'Name'], school: ['المدرسة', 'School'], subject: ['المادة', 'Subject'],
  group_name: ['مجموعة التصحيح', 'Marking group'], phone: ['الهاتف', 'Phone'], in_cycle: ['مشارك في الدورة الحالية', 'In current cycle'],
  records: ['السجلات', 'Records'], t_count: ['معلم/ة', 'teachers'], t_activeOnly: ['النشطون', 'Active'], t_disabledOnly: ['المعطّلون', 'Disabled'],
  t_confirmDelete: ['حذف المعلم نهائياً؟', 'Delete teacher permanently?'], t_disableQ: ['تعطيل المعلم؟ لن يتمكن من التسجيل', 'Disable teacher? They will not be able to check in'],
  imp_title: ['استيراد المعلمين من ملف Excel', 'Import teachers from Excel'], imp_pick: ['اختيار ملف', 'Choose file'],
  imp_hint: ['يجب أن يحتوي الملف على عمودَي "الرقم الشخصي" و"الاسم". الأعمدة الأخرى اختيارية: المدرسة، المادة، مجموعة التصحيح، الهاتف.', 'File must contain "Personal Number" and "Name" columns. Optional: School, Subject, Marking Group, Phone.'],
  imp_new: ['جديد', 'New'], imp_exists: ['مسجل مسبقاً', 'Exists'], imp_dupFile: ['مكرر في الملف', 'Duplicate in file'], imp_invalid: ['غير صالح', 'Invalid'],
  imp_mode: ['عند وجود رقم مسجل مسبقاً', 'For existing personal numbers'], imp_skip: ['تجاهله والإبقاء على البيانات الحالية', 'Skip and keep current data'],
  imp_update: ['تحديث بياناته من الملف', 'Update from file'], imp_addCycle: ['إضافتهم للدورة الحالية', 'Add to current cycle'], imp_commit: ['استيراد', 'Import'],
  imp_result: ['تمت إضافة {added}، وتحديث {updated}، وتجاهل {skipped}', 'Added {added}, updated {updated}, skipped {skipped}'],
  st_new: ['جديد', 'New'], st_exists: ['موجود', 'Exists'], st_duplicate_in_file: ['مكرر في الملف (السطر {n})', 'Duplicate (line {n})'], st_invalid_id: ['رقم غير صالح', 'Invalid number'],
  st_missing_name: ['الاسم مفقود', 'Missing name'], st_missing_id: ['الرقم مفقود', 'Missing number'], line: ['السطر', 'Line'],

  // attendance
  a_title: ['سجل الحضور والانصراف', 'Attendance log'], a_add: ['إضافة سجل يدوي', 'Add manual record'], a_edit: ['تعديل السجل', 'Edit record'],
  check_in: ['الحضور', 'Check-in'], check_out: ['الانصراف', 'Check-out'], duration: ['المدة', 'Duration'], source: ['المصدر', 'Source'],
  teacher: ['المعلم/ة', 'Teacher'], s_open: ['متواجد', 'In'], s_closed: ['مكتمل', 'Complete'], s_incomplete: ['غير مكتمل', 'Incomplete'],
  src_kiosk: ['الشاشة', 'Kiosk'], src_manual: ['يدوي', 'Manual'], src_edited: ['معدّل', 'Edited'],
  a_closeSelected: ['إغلاق المحدد بوقت نهاية الدوام', 'Close selected at official end time'], a_deleteQ: ['حذف هذا السجل؟', 'Delete this record?'],
  a_onlyIncomplete: ['غير المكتملة فقط', 'Incomplete only'], a_approveHint: ['السجلات غير المكتملة لا تُحتسب ساعاتها حتى يتم إدخال وقت الانصراف واعتمادها', 'Incomplete records are not counted until fixed'],
  a_fix: ['معالجة', 'Fix'], selectTeacher: ['اختر المعلم/ة', 'Select teacher'],

  // present now
  p_title: ['المتواجدون حالياً داخل اللجنة', 'Currently in the committee'], p_since: ['منذ', 'Since'], p_elapsed: ['المدة الحالية', 'Elapsed'],
  p_checkout: ['تسجيل انصراف', 'Check out'], p_empty: ['لا يوجد أحد داخل اللجنة حالياً', 'Nobody is currently checked in'],
  p_closeNow: ['تسجيل انصراف الآن', 'Check out now'],

  // cycles
  c_title: ['إدارة دورات التصحيح المركزي', 'Marking cycles'], c_add: ['دورة جديدة', 'New cycle'], c_edit: ['تعديل الدورة', 'Edit cycle'],
  c_name: ['اسم الدورة', 'Cycle name'], c_year: ['العام الدراسي', 'Academic year'], c_semester: ['الفصل الدراسي', 'Semester'],
  c_start: ['تاريخ البداية', 'Start date'], c_end: ['تاريخ النهاية', 'End date'], c_workdays: ['أيام العمل المعتمدة', 'Working days'],
  c_holidays: ['أيام العطل (تُستثنى)', 'Holidays (excluded)'], c_startTime: ['بداية الدوام', 'Start time'], c_endTime: ['نهاية الدوام', 'End time'],
  c_lateGrace: ['سماحية التأخير (دقيقة)', 'Late grace (min)'], c_earlyGrace: ['سماحية الانصراف المبكر (دقيقة)', 'Early leave grace (min)'],
  c_subjects: ['المواد', 'Subjects'], c_groups: ['مجموعات التصحيح', 'Marking groups'], c_listHint: ['افصل بين العناصر بفاصلة أو سطر جديد', 'Separate with commas or new lines'],
  c_current: ['الحالية', 'Current'], c_setCurrent: ['تعيين كدورة حالية', 'Set as current'], c_archive: ['أرشفة', 'Archive'], c_restore: ['استعادة من الأرشيف', 'Restore'],
  c_archived: ['مؤرشفة', 'Archived'], c_active: ['نشطة', 'Active'], c_participants: ['المشاركون', 'Participants'], c_records: ['السجلات', 'Records'],
  c_manage: ['إدارة المشاركين', 'Manage participants'], c_includeAll: ['إضافة جميع المعلمين النشطين', 'Include all active teachers'],
  c_makeCurrent: ['تعيينها كدورة حالية', 'Make current'], c_partHint: ['حدد المعلمين المشاركين في هذه الدورة (يُحتسب الغياب للمشاركين فقط)', 'Select participating teachers (absence is computed for participants only)'],
  c_addHoliday: ['إضافة عطلة', 'Add holiday'], c_reports: ['التقارير', 'Reports'],

  // reports
  r_title: ['التقارير والإحصائيات', 'Reports & statistics'], r_type: ['نوع التقرير', 'Report type'], r_generate: ['عرض التقرير', 'Generate'],
  r_daily: ['كشف الحضور والانصراف اليومي', 'Daily attendance sheet'], r_all: ['كشف الحضور والانصراف لجميع المعلمين', 'Attendance — all teachers'],
  r_teacher: ['كشف حضور وانصراف معلم محدد', 'Attendance — single teacher'], r_totals: ['كشف إجمالي ساعات العمل لكل معلم', 'Total hours per teacher'],
  r_absence: ['كشف الغياب والتأخير', 'Absence & lateness'], r_present: ['كشف المعلمين الموجودين حالياً', 'Currently present'],
  r_notout: ['كشف من لم يسجلوا انصرافهم', 'Not checked out'], r_bySubject: ['تقرير حسب المادة الدراسية', 'By subject'],
  r_bySchool: ['تقرير حسب المدرسة', 'By school'], r_byGroup: ['تقرير حسب مجموعة التصحيح', 'By marking group'],
  r_final: ['التقرير النهائي الشامل لفترة التصحيح', 'Final comprehensive report'], r_custom: ['تقرير مخصص', 'Custom report'],
  r_records: ['سجلات الحضور التفصيلية', 'Detailed records'], r_cycle: ['الدورة', 'Cycle'], r_filters: ['التصفية', 'Filters'],
  r_base: ['مصدر البيانات', 'Data source'], r_base_daily: ['يومي لكل معلم', 'Daily per teacher'], r_base_totals: ['إجماليات لكل معلم', 'Totals per teacher'], r_base_records: ['السجلات التفصيلية', 'Raw records'],
  r_statusFilter: ['حالة اليوم', 'Day status'], r_generated: ['تاريخ الإصدار', 'Generated'], r_period: ['الفترة', 'Period'],
  r_chooseTeacher: ['يرجى اختيار المعلم', 'Please choose a teacher'], r_sortBy: ['ترتيب حسب', 'Sort by'], r_asc: ['تصاعدي', 'Ascending'], r_desc: ['تنازلي', 'Descending'],
  r_signCommittee: ['رئيس لجنة التصحيح', 'Committee head'], r_signPrincipal: ['مديرة المدرسة', 'School principal'], r_signPrepared: ['أعدّه', 'Prepared by'],
  r_onlyLate: ['التأخير فقط', 'Late only'], r_onlyAbsent: ['الغياب فقط', 'Absent only'], r_onlyEarly: ['الانصراف المبكر فقط', 'Early leave only'],

  // columns
  col_date: ['التاريخ', 'Date'], col_weekday: ['اليوم', 'Day'], col_personal_no: ['الرقم الشخصي', 'Personal No.'], col_name: ['الاسم', 'Name'],
  col_school: ['المدرسة', 'School'], col_subject: ['المادة', 'Subject'], col_group_name: ['المجموعة', 'Group'], col_first_in: ['أول حضور', 'First in'],
  col_last_out: ['آخر انصراف', 'Last out'], col_sessions: ['عدد الفترات', 'Sessions'], col_worked: ['ساعات العمل', 'Worked'], col_late: ['التأخير', 'Late'],
  col_early: ['انصراف مبكر', 'Early leave'], col_status: ['الحالة', 'Status'], col_present_days: ['أيام الحضور', 'Days present'],
  col_absent_days: ['أيام الغياب', 'Days absent'], col_avg: ['متوسط اليوم', 'Daily avg'], col_late_days: ['أيام التأخير', 'Late days'],
  col_early_days: ['أيام الانصراف المبكر', 'Early days'], col_incomplete: ['غير مكتمل', 'Incomplete'], col_attendance_rate: ['نسبة الحضور', 'Attendance %'],
  col_check_in: ['الحضور', 'Check-in'], col_check_out: ['الانصراف', 'Check-out'], col_minutes: ['المدة', 'Duration'], col_source: ['المصدر', 'Source'],
  col_key: ['البند', 'Item'], col_teachers: ['عدد المعلمين', 'Teachers'], col_since: ['منذ', 'Since'], col_elapsed: ['المدة', 'Elapsed'], col_notes: ['ملاحظات', 'Notes'],
  col_index: ['م', '#'],
  ds_present: ['حاضر', 'Present'], ds_absent: ['غائب', 'Absent'], ds_in: ['متواجد', 'In'], ds_incomplete: ['غير مكتمل', 'Incomplete'],

  // audit
  au_title: ['سجل التعديلات والعمليات', 'Audit log'], au_admin: ['المسؤول', 'Admin'], au_action: ['العملية', 'Action'],
  au_before: ['قبل', 'Before'], au_after: ['بعد', 'After'], au_entity: ['العنصر', 'Entity'],

  // backup
  b_title: ['النسخ الاحتياطي والاستعادة', 'Backup & restore'], b_create: ['إنشاء نسخة احتياطية الآن', 'Create backup now'],
  b_export: ['تصدير نسخة محمية لنقلها لجهاز آخر', 'Export protected backup (transfer)'], b_import: ['استيراد نسخة من ملف', 'Import backup file'],
  b_local: ['النسخ المحلية', 'Local backups'], b_restore: ['استعادة', 'Restore'], b_folder: ['فتح المجلد', 'Open folder'],
  b_size: ['الحجم', 'Size'], b_kind: ['النوع', 'Type'], b_created: ['تاريخ الإنشاء', 'Created'],
  b_kind_auto: ['تلقائية', 'Automatic'], b_kind_manual: ['يدوية', 'Manual'], b_kind_exit: ['عند الإغلاق', 'On exit'], b_kind_prerestore: ['قبل الاستعادة', 'Pre-restore'], b_kind_startup: ['عند التشغيل', 'Startup'],
  b_restoreQ: ['سيتم استبدال جميع البيانات الحالية ببيانات هذه النسخة (مع حفظ نسخة من الوضع الحالي أولاً). أدخل كلمة مرورك للتأكيد.', 'All current data will be replaced (a safety copy is saved first). Enter your password to confirm.'],
  b_filePassword: ['كلمة مرور ملف النسخة', 'Backup file password'], b_filePasswordHint: ['ستُطلب هذه الكلمة عند استعادة الملف على أي جهاز، احتفظ بها في مكان آمن', 'Required to restore this file on any computer. Keep it safe'],
  b_yourPassword: ['كلمة مرور حسابك', 'Your account password'], b_restored: ['تمت الاستعادة بنجاح، يرجى تسجيل الدخول مجدداً', 'Restored. Please log in again'],
  b_info: ['يحفظ النظام البيانات تلقائياً بعد كل عملية، وينشئ نسخاً احتياطية مشفرة دورياً وعند إغلاق البرنامج. لنقل البيانات إلى جهاز آخر استخدم "تصدير نسخة محمية" ثم "استيراد نسخة" على الجهاز الجديد.', 'Data is saved after every operation; encrypted backups are created periodically and on exit. To move data to another computer, export a protected backup and import it there.'],

  // settings
  s_title: ['إعدادات النظام', 'Settings'], s_identity: ['الهوية والشعارات', 'Identity & logos'], s_kiosk: ['شاشة التسجيل', 'Check-in screen'],
  s_rules: ['قواعد التسجيل', 'Rules'], s_system: ['النظام والتشغيل', 'System'], s_admins: ['حسابات المسؤولين', 'Administrators'], s_security: ['الأمان', 'Security'],
  s_systemName: ['اسم النظام', 'System name'], s_schoolName: ['اسم المدرسة', 'School name'], s_committee: ['اسم اللجنة', 'Committee name'],
  s_ministry: ['اسم الوزارة', 'Ministry name'], s_ministryLogo: ['شعار الوزارة', 'Ministry logo'], s_schoolLogo: ['شعار المدرسة / اللجنة', 'School / committee logo'],
  s_choose: ['اختيار صورة', 'Choose image'], s_remove: ['إزالة', 'Remove'], s_welcome: ['رسالة الترحيب', 'Welcome message'],
  s_ar: ['(عربي)', '(Arabic)'], s_en: ['(إنجليزي)', '(English)'], s_sound: ['التنبيهات الصوتية', 'Sound alerts'],
  s_resetSec: ['مدة عرض رسالة النجاح (ثانية)', 'Success message duration (sec)'], s_showDuration: ['عرض مدة العمل عند الانصراف', 'Show work duration at check-out'],
  s_idMin: ['أقل طول للرقم الشخصي', 'Min personal number length'], s_idMax: ['أكبر طول للرقم الشخصي', 'Max personal number length'],
  s_gap: ['أقل فاصل بين عمليتين (ثانية)', 'Min gap between actions (sec)'], s_kioskStart: ['تشغيل شاشة التسجيل بوضع ملء الشاشة عند بدء البرنامج', 'Start in kiosk mode'],
  s_autoStart: ['تشغيل البرنامج تلقائياً عند تشغيل الكمبيوتر', 'Launch at computer startup'], s_backupHours: ['النسخ الاحتياطي التلقائي كل (ساعة)', 'Auto backup every (hours)'],
  s_backupKeep: ['عدد النسخ التلقائية المحفوظة', 'Automatic backups to keep'], s_idle: ['تسجيل خروج المسؤول بعد عدم النشاط (دقيقة)', 'Admin auto logout after (min)'],
  s_changePassword: ['تغيير كلمة المرور', 'Change password'], s_oldPassword: ['كلمة المرور الحالية', 'Current password'], s_newPassword: ['كلمة المرور الجديدة', 'New password'],
  s_addAdmin: ['إضافة مسؤول', 'Add admin'], s_lastLogin: ['آخر دخول', 'Last login'], s_dataDir: ['مجلد البيانات', 'Data folder'], s_version: ['الإصدار', 'Version'],
  s_resetPassword: ['تعيين كلمة مرور', 'Set password'], s_kioskHint: ['للخروج من وضع الشاشة: زر الإدارة أعلى الشاشة أو Ctrl+Shift+Q ثم إدخال بيانات المسؤول', 'To exit kiosk: Admin button or Ctrl+Shift+Q, then admin credentials'],
};

export const dict = D;
export function translate(lang, key, vars) {
  const e = D[key];
  let s = e ? e[lang === 'en' ? 1 : 0] : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v ?? '');
  return s;
}
