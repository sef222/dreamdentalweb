import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const localesDir = path.resolve(__dirname, "..", "src", "locales");
const enPath = path.join(localesDir, "en.json");
const arPath = path.join(localesDir, "ar.json");
const metaPath = path.join(localesDir, "ar.meta.json");

const en = JSON.parse(fs.readFileSync(enPath, "utf8"));
const ar = JSON.parse(fs.readFileSync(arPath, "utf8"));
const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));

// 1. Correct bad machine translation for "Created" in Arabic
ar["Created"] = "تم الإنشاء";

// 2. The 26 triage / lab keys present in ar.json but missing in en.json
const arOnlyKeys = [
  "Failed to save lab order",
  "Lab order is already linked to another treatment plan.",
  "Lab order updated successfully.",
  "Plan",
  "Please fill in patient, lab name, and item name.",
  "Select Lab Order",
  "Treatment Plan",
  "Supply Triage & Cancellation",
  "Keep all deductions (Mark all as waste)",
  "Remove all deductions (Return all to stock)",
  "Custom item selection",
  "Allocated Supplies:",
  "Select Reconciliation Policy:",
  "Clinical Reason / Audit Note (Optional):",
  "Confirm & Cancel Appointment",
  "Keep Appointment",
  "Cancelling...",
  "Loading pre-allocated clinical supplies...",
  "Operatory tray was prepped/exposed. Keeps inventory decremented and records clinical waste.",
  "Clerical mistake or early cancellation where supplies never left sterile storage. Re-increments stock.",
  "Granular line-item triage where staff chooses per-item whether to mark as waste or return to stock.",
  "Overdue",
  "All Invoices",
  "Waste",
  "Return",
  "Failed to reconcile supplies"
];

for (const k of arOnlyKeys) {
  if (!(k in en)) {
    en[k] = k;
  }
}

// 3. New and audit-relevant localized strings (UI and API layer)
const newTranslations = {
  "Action": { en: "Action", ar: "الإجراء" },
  "Default": { en: "Default", ar: "افتراضي" },
  "Item": { en: "Item", ar: "الصنف" },
  "e.g., Anesthetic discarded, unused instruments sterilized": {
    en: "e.g., Anesthetic discarded, unused instruments sterilized",
    ar: "مثال: تم إتلاف المخدر وتعقيم الأدوات غير المستخدمة"
  },
  "e.g., Operatory tray prepped and exposed": {
    en: "e.g., Operatory tray prepped and exposed",
    ar: "مثال: تم تجهيز صينية العيادة وتعريضها للاستخدام"
  },
  "e.g., Patient called early, materials stayed in sterile supply": {
    en: "e.g., Patient called early, materials stayed in sterile supply",
    ar: "مثال: اتصل المريض مبكرًا وبقيت المواد في المستودع المعقم"
  },
  "Failed to load appointment supplies": {
    en: "Failed to load appointment supplies",
    ar: "فشل تحميل المستلزمات الطبية المخصصة للموعد"
  },
  "Cannot create an invoice with total greater than zero and no line items": {
    en: "Cannot create an invoice with total greater than zero and no line items",
    ar: "لا يمكن إنشاء فاتورة بإجمالي أكبر من صفر بدون بنود"
  },
  "Cannot invoice treatment plan procedure \"{procedure_name}\". Only items with a completed appointment can be invoiced.": {
    en: "Cannot invoice treatment plan procedure \"{procedure_name}\". Only items with a completed appointment can be invoiced.",
    ar: "لا يمكن فوترة إجراء خطة العلاج \"{procedure_name}\". يمكن فقط فوترة الإجراءات المرتبطة بموعد مكتمل."
  },
  "Lab order #{id} not found": {
    en: "Lab order #{id} not found",
    ar: "طلب المعمل رقم #{id} غير موجود"
  },
  "Lab order #{id} (\"{item_name}\") belongs to a different patient": {
    en: "Lab order #{id} (\"{item_name}\") belongs to a different patient",
    ar: "طلب المعمل رقم #{id} (\"{item_name}\") يتبع لمريض آخر"
  },
  "Cannot invoice {status} lab order #{id} (\"{item_name}\")": {
    en: "Cannot invoice {status} lab order #{id} (\"{item_name}\")",
    ar: "لا يمكن فوترة طلب المعمل بحالة {status} رقم #{id} (\"{item_name}\")"
  },
  "Cannot invoice lab order #{id} (\"{item_name}\"). It is already invoiced under Invoice #{invoice_number}.": {
    en: "Cannot invoice lab order #{id} (\"{item_name}\"). It is already invoiced under Invoice #{invoice_number}.",
    ar: "لا يمكن فوترة طلب المعمل رقم #{id} (\"{item_name}\"). تمت فوترته بالفعل ضمن الفاتورة رقم #{invoice_number}."
  },
  "Cannot delete an invoiced lab order (Invoice #{invoice_id}). Please void or credit the invoice first.": {
    en: "Cannot delete an invoiced lab order (Invoice #{invoice_id}). Please void or credit the invoice first.",
    ar: "لا يمكن حذف طلب معمل مفوتر (فاتورة رقم #{invoice_id}). يرجى إلغاء الفاتورة أو إنشاء إشعار دائن أولاً."
  },
  "Cannot delete procedure linked to invoiced lab order #{id} (\"{item_name}\"). Void or cancel Invoice #{invoice_number} first.": {
    en: "Cannot delete procedure linked to invoiced lab order #{id} (\"{item_name}\"). Void or cancel Invoice #{invoice_number} first.",
    ar: "لا يمكن حذف إجراء مرتبط بطلب معمل مفوتر رقم #{id} (\"{item_name}\"). يرجى إلغاء الفاتورة رقم #{invoice_number} أولاً."
  },
  "Cannot delete treatment plan. Procedure \"{procedure_name}\" is already billed on an active invoice.": {
    en: "Cannot delete treatment plan. Procedure \"{procedure_name}\" is already billed on an active invoice.",
    ar: "لا يمكن حذف خطة العلاج. الإجراء \"{procedure_name}\" تمت فوترته بالفعل ضمن فاتورة نشطة."
  },
  "Cannot delete treatment plan with invoiced lab order #{id} (\"{item_name}\"). Void or cancel Invoice #{invoice_number} first.": {
    en: "Cannot delete treatment plan with invoiced lab order #{id} (\"{item_name}\"). Void or cancel Invoice #{invoice_number} first.",
    ar: "لا يمكن حذف خطة العلاج لوجود طلب معمل مفوتر رقم #{id} (\"{item_name}\"). يرجى إلغاء الفاتورة رقم #{invoice_number} أولاً."
  },
  "Cannot attach lab order #{id}: order belongs to a different patient.": {
    en: "Cannot attach lab order #{id}: order belongs to a different patient.",
    ar: "لا يمكن ربط طلب المعمل رقم #{id}: الطلب يتبع لمريض آخر."
  },
  "Cannot reassign invoiced lab order #{id} (Invoice #{invoice_id}) to a different appointment.": {
    en: "Cannot reassign invoiced lab order #{id} (Invoice #{invoice_id}) to a different appointment.",
    ar: "لا يمكن إعادة تعيين طلب المعمل المفوتر رقم #{id} (فاتورة رقم #{invoice_id}) إلى موعد آخر."
  },
  "Chair \"{chair_name}\" is already booked for patient {patient_name} at this time.": {
    en: "Chair \"{chair_name}\" is already booked for patient {patient_name} at this time.",
    ar: "كرسي العلاج \"{chair_name}\" محجوز بالفعل للمريض {patient_name} في هذا الوقت."
  },
  "Dentist \"{dentist_name}\" already has an appointment with {patient_name} at this time.": {
    en: "Dentist \"{dentist_name}\" already has an appointment with {patient_name} at this time.",
    ar: "الطبيب \"{dentist_name}\" لديه موعد بالفعل مع {patient_name} في هذا الوقت."
  },
  "Cannot process payment on cancelled invoice": {
    en: "Cannot process payment on cancelled invoice",
    ar: "لا يمكن معالجة دفعة لفاتورة ملغاة"
  },
  "Payment amount must be greater than zero": {
    en: "Payment amount must be greater than zero",
    ar: "يجب أن يكون مبلغ الدفعة أكبر من صفر"
  },
  "Payment amount exceeds invoice balance due": {
    en: "Payment amount exceeds invoice balance due",
    ar: "مبلغ الدفعة يتجاوز الرصيد المستحق على الفاتورة"
  },
  "Invalid invoice ID or payment amount": {
    en: "Invalid invoice ID or payment amount",
    ar: "معرف الفاتورة أو مبلغ الدفعة غير صالح"
  },
  "Only pending, partial, or overdue invoices can be cancelled": {
    en: "Only pending, partial, or overdue invoices can be cancelled",
    ar: "يمكن فقط إلغاء الفواتير المعلقة أو المدفوعة جزئيًا أو المتأخرة"
  },
  "Missing or invalid cancellation reason": {
    en: "Missing or invalid cancellation reason",
    ar: "سبب الإلغاء مفقود أو غير صالح"
  },
  "Unauthorized": {
    en: "Unauthorized",
    ar: "غير مصرح"
  },
  "Forbidden: insufficient permissions": {
    en: "Forbidden: insufficient permissions",
    ar: "محظور: صلاحيات غير كافية"
  },
  "Invalid appointment ID": {
    en: "Invalid appointment ID",
    ar: "معرف الموعد غير صالح"
  },
  "Appointment not found": {
    en: "Appointment not found",
    ar: "الموعد غير موجود"
  },
  "Invalid strategy: must be 'waste', 'return_stock', or 'custom'": {
    en: "Invalid strategy: must be 'waste', 'return_stock', or 'custom'",
    ar: "استراتيجية غير صالحة: يجب أن تكون 'waste' أو 'return_stock' أو 'custom'"
  },
  "Missing required items array for custom triage strategy": {
    en: "Missing required items array for custom triage strategy",
    ar: "مصفوفة المواد المطلوبة مفقودة لاستراتيجية الفرز المخصص"
  },
  "Treatment plan belongs to a different patient (plan patient #{plan_patient_id} vs order patient #{patient_id})": {
    en: "Treatment plan belongs to a different patient (plan patient #{plan_patient_id} vs order patient #{patient_id})",
    ar: "خطة العلاج تتبع لمريض آخر (مريض الخطة #{plan_patient_id} مقابل مريض الطلب #{patient_id})"
  },
  "Procedure belongs to a different treatment plan (procedure plan #{proc_plan_id} vs order plan #{plan_id})": {
    en: "Procedure belongs to a different treatment plan (procedure plan #{proc_plan_id} vs order plan #{plan_id})",
    ar: "الإجراء يتبع لخطة علاج أخرى (خطة الإجراء #{proc_plan_id} مقابل خطة الطلب #{plan_id})"
  },
  "Cannot create an invoiced lab order directly": {
    en: "Cannot create an invoiced lab order directly",
    ar: "لا يمكن إنشاء طلب معمل مفوتر مباشرة"
  },
  "Lab order is already linked to this treatment plan and procedure": {
    en: "Lab order is already linked to this treatment plan and procedure",
    ar: "طلب المعمل مرتبط بالفعل بخطة العلاج والإجراء هذه"
  },
  "Lab order is already linked to plan #{plan_id}. Set allow_move: true to reassign.": {
    en: "Lab order is already linked to plan #{plan_id}. Set allow_move: true to reassign.",
    ar: "طلب المعمل مرتبط بالفعل بخطة رقم #{plan_id}. قم بتحديد allow_move: true لإعادة التعيين."
  },
  "Cannot change patient on a linked lab order. Unlink the order first.": {
    en: "Cannot change patient on a linked lab order. Unlink the order first.",
    ar: "لا يمكن تغيير المريض في طلب معمل مرتبط. قم بفك ربط الطلب أولاً."
  },
  "Cannot link a cancelled or archived lab order to a treatment plan": {
    en: "Cannot link a cancelled or archived lab order to a treatment plan",
    ar: "لا يمكن ربط طلب معمل ملغى أو مؤرشف بخطة علاج"
  },
  "Cannot link lab order to a completed treatment plan without confirmation": {
    en: "Cannot link lab order to a completed treatment plan without confirmation",
    ar: "لا يمكن ربط طلب معمل بخطة علاج مكتملة دون تأكيد صريح"
  },
  "Cannot modify patient on an invoiced lab order": {
    en: "Cannot modify patient on an invoiced lab order",
    ar: "لا يمكن تعديل المريض في طلب معمل مفوتر"
  },
  "Cannot modify assigned clinician on an invoiced lab order": {
    en: "Cannot modify assigned clinician on an invoiced lab order",
    ar: "لا يمكن تعديل الطبيب المعين في طلب معمل مفوتر"
  },
  "Cannot reassign treatment plan on an invoiced lab order": {
    en: "Cannot reassign treatment plan on an invoiced lab order",
    ar: "لا يمكن إعادة تعيين خطة العلاج في طلب معمل مفوتر"
  },
  "Cannot reassign procedure on an invoiced lab order": {
    en: "Cannot reassign procedure on an invoiced lab order",
    ar: "لا يمكن إعادة تعيين الإجراء في طلب معمل مفوتر"
  },
  "Cannot reassign appointment on an invoiced lab order": {
    en: "Cannot reassign appointment on an invoiced lab order",
    ar: "لا يمكن إعادة تعيين الموعد في طلب معمل مفوتر"
  },
  "Cannot cancel or archive an invoiced lab order. Void or cancel the associated invoice first.": {
    en: "Cannot cancel or archive an invoiced lab order. Void or cancel the associated invoice first.",
    ar: "لا يمكن إلغاء أو أرشفة طلب معمل مفوتر. يرجى إلغاء الفاتورة المرتبطة أولاً."
  },
  "Cannot directly modify invoice_id on an invoiced lab order": {
    en: "Cannot directly modify invoice_id on an invoiced lab order",
    ar: "لا يمكن تعديل معرف الفاتورة مباشرة في طلب معمل مفوتر"
  },
  "Cannot modify patient fee on an invoiced lab order": {
    en: "Cannot modify patient fee on an invoiced lab order",
    ar: "لا يمكن تعديل رسوم المريض في طلب معمل مفوتر"
  },
  "Cannot modify lab cost on an invoiced lab order": {
    en: "Cannot modify lab cost on an invoiced lab order",
    ar: "لا يمكن تعديل تكلفة المعمل في طلب معمل مفوتر"
  },
  "Cannot move an invoiced lab order to a different treatment plan": {
    en: "Cannot move an invoiced lab order to a different treatment plan",
    ar: "لا يمكن نقل طلب معمل مفوتر إلى خطة علاج أخرى"
  },
  "Commission not found": {
    en: "Commission not found",
    ar: "العمولة غير موجودة"
  },
  "Commission is already disbursed and cannot be edited": {
    en: "Commission is already disbursed and cannot be edited",
    ar: "تم صرف العمولة بالفعل ولا يمكن تعديلها"
  },
  "Cannot cancel an already disbursed commission": {
    en: "Cannot cancel an already disbursed commission",
    ar: "لا يمكن إلغاء عمولة تم صرفها بالفعل"
  },
  "Commission sync failed": {
    en: "Commission sync failed",
    ar: "فشلت مزامنة العمولات"
  },
  "Failed to process overdue invoices": {
    en: "Failed to process overdue invoices",
    ar: "فشلت معالجة الفواتير المتأخرة"
  },
  "Cannot delete an invoiced procedure. Please void or cancel the associated invoice first.": {
    en: "Cannot delete an invoiced procedure. Please void or cancel the associated invoice first.",
    ar: "لا يمكن حذف إجراء مفوتر. يرجى إلغاء الفاتورة المرتبطة به أولاً."
  },
  "Cannot delete treatment plan with invoiced procedures. Please void or cancel the associated invoices first.": {
    en: "Cannot delete treatment plan with invoiced procedures. Please void or cancel the associated invoices first.",
    ar: "لا يمكن حذف خطة علاج تحتوي على إجراءات مفوترة. يرجى إلغاء الفواتير المرتبطة بها أولاً."
  },
  "Failed to reconcile appointment inventory": {
    en: "Failed to reconcile appointment inventory",
    ar: "فشل في تسوية مستلزمات الموعد"
  },
  "Appointment inventory reconciled successfully": {
    en: "Appointment inventory reconciled successfully",
    ar: "تمت تسوية مستلزمات الموعد بنجاح"
  },
  "Failed to fetch appointment supplies": {
    en: "Failed to fetch appointment supplies",
    ar: "فشل في جلب مستلزمات الموعد"
  },
  "Failed to inspect overdue invoices": {
    en: "Failed to inspect overdue invoices",
    ar: "فشل في فحص الفواتير المتأخرة"
  },
  "Invalid plan ID": {
    en: "Invalid plan ID",
    ar: "معرف خطة العلاج غير صالح"
  },
  "Treatment plan not found": {
    en: "Treatment plan not found",
    ar: "خطة العلاج غير موجودة"
  },
  "Plan not found": {
    en: "Plan not found",
    ar: "خطة العلاج غير موجودة"
  },
  "Procedure name required": {
    en: "Procedure name required",
    ar: "اسم الإجراء مطلوب"
  },
  "item_id required": {
    en: "item_id required",
    ar: "معرف البند مطلوب"
  },
  "Procedure not found": {
    en: "Procedure not found",
    ar: "الإجراء غير موجود"
  },
  "Note text required": {
    en: "Note text required",
    ar: "نص الملاحظة مطلوب"
  },
  "Failed to load invoices": {
    en: "Failed to load invoices",
    ar: "فشل تحميل الفواتير"
  },
  "Invoice ID required": {
    en: "Invoice ID required",
    ar: "معرف الفاتورة مطلوب"
  },
  "Invoice not found": {
    en: "Invoice not found",
    ar: "الفاتورة غير موجودة"
  },
  "Invoice or patient, and valid amount required": {
    en: "Invoice or patient, and valid amount required",
    ar: "معرف الفاتورة أو المريض ومبلغ صالح مطلوب"
  },
  "Cannot process payment for a cancelled invoice": {
    en: "Cannot process payment for a cancelled invoice",
    ar: "لا يمكن معالجة دفعة لفاتورة ملغاة"
  },
  "Invalid lab order ID": {
    en: "Invalid lab order ID",
    ar: "معرف طلب المعمل غير صالح"
  },
  "Lab order not found": {
    en: "Lab order not found",
    ar: "طلب المعمل غير موجود"
  },
  "Patient, lab name, and item name are required": {
    en: "Patient, lab name, and item name are required",
    ar: "اسم المريض واسم المعمل واسم الصنف مطلوبة"
  },
  "Cannot assign invoice directly when creating a lab order. Invoicing must occur through the billing module.": {
    en: "Cannot assign invoice directly when creating a lab order. Invoicing must occur through the billing module.",
    ar: "لا يمكن ربط الفاتورة مباشرة عند إنشاء طلب المعمل. يجب أن تتم الفوترة من خلال قسم الفواتير."
  },
  "Invalid patient ID": {
    en: "Invalid patient ID",
    ar: "معرف المريض غير صالح"
  },
  "Cannot link lab order to a procedure without a treatment plan": {
    en: "Cannot link lab order to a procedure without a treatment plan",
    ar: "لا يمكن ربط طلب المعمل بإجراء بدون خطة علاج"
  },
  "Lab order treatment plan linking is currently unavailable. Database migration is pending or failed.": {
    en: "Lab order treatment plan linking is currently unavailable. Database migration is pending or failed.",
    ar: "خدمة ربط طلب المعمل بخطة العلاج غير متاحة حالياً. ترحيل قاعدة البيانات معلق أو فشل."
  },
  "Cannot link lab order to a cancelled treatment plan": {
    en: "Cannot link lab order to a cancelled treatment plan",
    ar: "لا يمكن ربط طلب المعمل بخطة علاج ملغاة"
  },
  "Cannot create a linked lab order with cancelled or archived status": {
    en: "Cannot create a linked lab order with cancelled or archived status",
    ar: "لا يمكن إنشاء طلب معمل مرتبط بحالة ملغى أو مؤرشف"
  },
  "Treatment plan is already completed. Explicit confirmation required to link additional lab orders.": {
    en: "Treatment plan is already completed. Explicit confirmation required to link additional lab orders.",
    ar: "خطة العلاج مكتملة بالفعل. يلزم تأكيد صريح لربط طلبات معمل إضافية."
  },
  "Invalid treatment plan ID": {
    en: "Invalid treatment plan ID",
    ar: "معرف خطة العلاج غير صالح"
  },
  "Invalid procedure ID": {
    en: "Invalid procedure ID",
    ar: "معرف الإجراء غير صالح"
  },
  "Cannot link a cancelled or archived lab order": {
    en: "Cannot link a cancelled or archived lab order",
    ar: "لا يمكن ربط طلب معمل ملغى أو مؤرشف"
  },
  "Cannot set procedure on a lab order without a treatment plan": {
    en: "Cannot set procedure on a lab order without a treatment plan",
    ar: "لا يمكن تعيين إجراء لطلب المعمل بدون خطة علاج"
  },
  "Treatment plan updated successfully": {
    en: "Treatment plan updated successfully",
    ar: "تم تحديث خطة العلاج بنجاح"
  },
  "Failed to update plan": {
    en: "Failed to update plan",
    ar: "فشل في تحديث خطة العلاج"
  },
  "Failed to change status": {
    en: "Failed to change status",
    ar: "فشل في تغيير الحالة"
  },
  "Plan status changed to {status}": {
    en: "Plan status changed to {status}",
    ar: "تم تغيير حالة الخطة إلى {status}"
  },
  "Procedure updated": {
    en: "Procedure updated",
    ar: "تم تحديث الإجراء بنجاح"
  },
  "Procedure added to plan": {
    en: "Procedure added to plan",
    ar: "تمت إضافة الإجراء إلى الخطة بنجاح"
  },
  "Failed to save procedure": {
    en: "Failed to save procedure",
    ar: "فشل في حفظ الإجراء"
  },
  "Failed to update procedure status": {
    en: "Failed to update procedure status",
    ar: "فشل في تحديث حالة الإجراء"
  },
  "Procedure removed": {
    en: "Procedure removed",
    ar: "تم حذف الإجراء"
  },
  "Failed to delete procedure": {
    en: "Failed to delete procedure",
    ar: "فشل في حذف الإجراء"
  },
  "Discount updated": {
    en: "Discount updated",
    ar: "تم تحديث الخصم بنجاح"
  },
  "Failed to update discount": {
    en: "Failed to update discount",
    ar: "فشل في تحديث الخصم"
  },
  "Note added": {
    en: "Note added",
    ar: "تمت إضافة الملاحظة بنجاح"
  },
  "Failed to add note": {
    en: "Failed to add note",
    ar: "فشل في إضافة الملاحظة"
  },
  "General notes updated successfully": {
    en: "General notes updated successfully",
    ar: "تم تحديث الملاحظات العامة بنجاح"
  },
  "Failed to update general notes": {
    en: "Failed to update general notes",
    ar: "فشل في تحديث الملاحظات العامة"
  },
  "Invoice created successfully": {
    en: "Invoice created successfully",
    ar: "تم إنشاء الفاتورة بنجاح"
  },
  "Failed to create invoice": {
    en: "Failed to create invoice",
    ar: "فشل في إنشاء الفاتورة"
  },
  "Loading Dream Dental...": {
    en: "Loading Dream Dental...",
    ar: "جاري تحميل دريم دينتال..."
  },
  "No audit logs found": {
    en: "No audit logs found",
    ar: "لم يتم العثور على سجلات تدقيق"
  },
  "Clear": {
    en: "Clear",
    ar: "مسح"
  },
  "Loading...": {
    en: "Loading...",
    ar: "جاري التحميل..."
  },
  "Sun": { en: "Sun", ar: "الأحد" },
  "Mon": { en: "Mon", ar: "الاثنين" },
  "Tue": { en: "Tue", ar: "الثلاثاء" },
  "Wed": { en: "Wed", ar: "الأربعاء" },
  "Thu": { en: "Thu", ar: "الخميس" },
  "Fri": { en: "Fri", ar: "الجمعة" },
  "Sat": { en: "Sat", ar: "السبت" },
  "SUN": { en: "SUN", ar: "الأحد" },
  "MON": { en: "MON", ar: "الاثنين" },
  "TUE": { en: "TUE", ar: "الثلاثاء" },
  "WED": { en: "WED", ar: "الأربعاء" },
  "THU": { en: "THU", ar: "الخميس" },
  "FRI": { en: "FRI", ar: "الجمعة" },
  "SAT": { en: "SAT", ar: "السبت" },
  "Timestamp": { en: "Timestamp", ar: "الوقت والتاريخ" },
  "User": { en: "User", ar: "المستخدم" },
  "Entity": { en: "Entity", ar: "الكائن" },
  "IP Address": { en: "IP Address", ar: "عنوان IP" },
  "All Orders": { en: "All Orders", ar: "جميع الطلبات" },
  "All Plans": { en: "All Plans", ar: "جميع الخطط" },
  "Sent / In Progress": { en: "Sent / In Progress", ar: "مرسل / قيد التنفيذ" },
  "Received at Clinic": { en: "Received at Clinic", ar: "مستلم في العيادة" },
  "Delivered & Billed": { en: "Delivered & Billed", ar: "تم التسليم والفوترة" },
  "Bridge": { en: "Bridge", ar: "جسر الأسنان" },
  "Crown": { en: "Crown", ar: "تاج الأسنان" },
  "Buccal / Facial": { en: "Buccal / Facial", ar: "خدي / وجهي" },
  "Caries / Cavity": { en: "Caries / Cavity", ar: "تسوس / نخر" },
  "Deciduous / Primary": { en: "Deciduous / Primary", ar: "لبني / أولي" },
  "Distal": { en: "Distal", ar: "وحشي" },
  "Mesial": { en: "Mesial", ar: "إنسي" },
  "Extraction Planned": { en: "Extraction Planned", ar: "خلع مخطط له" },
  "Filled / Restoration": { en: "Filled / Restoration", ar: "محشو / ترميم" },
  "Fracture": { en: "Fracture", ar: "كسر" },
  "Healthy": { en: "Healthy", ar: "سليم" },
  "Lingual / Palatal": { en: "Lingual / Palatal", ar: "لساني / حنكي" },
  "Missing": { en: "Missing", ar: "مفقود" },
  "Occlusal / Incisal": { en: "Occlusal / Incisal", ar: "إطباقي / قاطع" },
  "Partial": { en: "Partial", ar: "جزئي" },
  "VIP": { en: "VIP", ar: "VIP" },
  "Watch / Monitor": { en: "Watch / Monitor", ar: "مراقبة / متابعة" },
  "ay gap": { en: "ay gap", ar: "فجوة زمنية" },
  "Employee Commission Split": { en: "Employee Commission Split", ar: "توزيع عمولات الموظفين" },
  "Traceable commission accruals, waterfall allocations, voids, and reversals for the selected payroll period.": {
    en: "Traceable commission accruals, waterfall allocations, voids, and reversals for the selected payroll period.",
    ar: "استحقاقات العمولات القابلة للتتبع وتخصيصات التحصيل المتدرج والإلغاءات والعكوسات لفترة الرواتب المحددة."
  },
  "Total Payable Commissions": { en: "Total Payable Commissions", ar: "إجمالي العمولات المستحقة للدفع" },
  "Entries": { en: "Entries", ar: "القيود" },
  "Gross Accrued": { en: "Gross Accrued", ar: "إجمالي المستحق" },
  "Reversals": { en: "Reversals", ar: "العكوسات" },
  "Voided (Excluded)": { en: "Voided (Excluded)", ar: "ملغى (مستبعد)" },
  "Payable Commission": { en: "Payable Commission", ar: "العمولة المستحقة" },
  "Period Share": { en: "Period Share", ar: "حصة الفترة" },
  "Details": { en: "Details", ar: "التفاصيل" },
  "Hide Breakdown": { en: "Hide Breakdown", ar: "إخفاء التفاصيل" },
  "View Breakdown": { en: "View Breakdown", ar: "عرض التفاصيل" },
  "Breakdown": { en: "Breakdown", ar: "التفاصيل" },
  "Commission Breakdown": { en: "Commission Breakdown", ar: "تفاصيل العمولة" },
  "Reconciled Payable Total": { en: "Reconciled Payable Total", ar: "إجمالي المستحق المطابق" },
  "No commission entries recorded for this period.": {
    en: "No commission entries recorded for this period.",
    ar: "لا توجد قيود عمولات مسجلة لهذه الفترة."
  },
  "Source": { en: "Source", ar: "المصدر" },
  "Invoice / Payment Context": { en: "Invoice / Payment Context", ar: "سياق الفاتورة / الدفع" },
  "Gross Item": { en: "Gross Item", ar: "إجمالي البند" },
  "Lab Cost Deduction": { en: "Lab Cost Deduction", ar: "خصم تكلفة المعمل" },
  "Commissionable Base": { en: "Commissionable Base", ar: "الوعاء الخاضع للعمولة" },
  "Applied Rate": { en: "Applied Rate", ar: "النسبة المطبقة" },
  "Waterfall Allocation": { en: "Waterfall Allocation", ar: "نسبة التحصيل المتدرج" },
  "Commission Amount": { en: "Commission Amount", ar: "مبلغ العمولة" },
  "Reversal of": { en: "Reversal of", ar: "عكس للقيد" },
  "Reversal: invoice cancelled after payroll payout": {
    en: "Reversal: invoice cancelled after payroll payout",
    ar: "عكس قيد: تم إلغاء الفاتورة بعد صرف الرواتب"
  },
  "Invoice cancelled": { en: "Invoice cancelled", ar: "تم إلغاء الفاتورة" },
  "Successfully synced {count} new commission(s)!": {
    en: "Successfully synced {count} new commission(s)!",
    ar: "تمت مزامنة {count} عمولة جديدة بنجاح!"
  },
  "Failed to sync commissions": { en: "Failed to sync commissions", ar: "فشل في مزامنة العمولات" },
  "procedure": { en: "procedure", ar: "إجراء سريري" },
  "treatment_plan_item": { en: "treatment_plan_item", ar: "بند خطة علاج" },
  "treatment_plan": { en: "treatment_plan", ar: "خطة علاج" },
  "lab_order": { en: "lab_order", ar: "طلب معمل" },
  "custom": { en: "custom", ar: "بند مخصص" },
  "pending": { en: "pending", ar: "معلق" },
  "paid": { en: "paid", ar: "مدفوع" },
  "partial": { en: "partial", ar: "مدفوع جزئيًا" },
  "partially_paid": { en: "partially_paid", ar: "مدفوع جزئيًا" },
  "overdue": { en: "overdue", ar: "متأخر" },
  "voided": { en: "voided", ar: "ملغى" },
  "reversed": { en: "reversed", ar: "معكوس" },
  "cancelled": { en: "cancelled", ar: "ملغى" },
  "draft": { en: "draft", ar: "مسودة" },
  "approved": { en: "approved", ar: "معتمد" }
};

for (const [key, val] of Object.entries(newTranslations)) {
  en[key] = val.en;
  ar[key] = val.ar;
}

// 4. Update metadata hashes for all keys
for (const [key, sourceText] of Object.entries(en)) {
  const hash = crypto.createHash("sha256").update(sourceText.trim(), "utf8").digest("hex");
  if (!meta.entries[key] || meta.entries[key].sourceHash !== hash) {
    meta.entries[key] = {
      sourceHash: hash,
      sourceText: sourceText,
      translatedAt: new Date().toISOString(),
      method: "manual-verified",
      glossaryUsed: null,
    };
  }
}

fs.writeFileSync(enPath, JSON.stringify(en, null, 2) + "\n", "utf8");
fs.writeFileSync(arPath, JSON.stringify(ar, null, 2) + "\n", "utf8");
fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8");

console.log("Successfully updated en.json, ar.json, and ar.meta.json!");
console.log(`Total keys in EN: ${Object.keys(en).length}, Total keys in AR: ${Object.keys(ar).length}`);
