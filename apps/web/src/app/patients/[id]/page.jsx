"use client";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import AppLayout from "@/components/AppLayout";
import { Card, Badge, Button, Input, Select } from "@/components/ui";
import { invalidateCache } from "@/utils/cache";
import { useTime } from "@/utils/useTime";
import { ToothMap } from "@/components/ToothMap";
import { createMedicalDeclarationPrinter } from "@/components/MedicalDeclarationPrint";
import PatientXRays from "./PatientXRays";
import { Phone, CheckCircle2, XCircle, Sparkles, TestTube, Folder, Droplet } from "lucide-react";
import { useLanguage } from "@/utils/useLanguage";

const TABS = ["overview", "appointments", "dental_chart", "notes", "xrays"];
const STATUS_COLORS = {
  scheduled: "var(--primary)",
  confirmed: "#8B5CF6",
  arrived: "var(--warning)",
  in_treatment: "var(--danger)",
  completed: "var(--success)",
  cancelled: "var(--text-secondary)",
};

export default function PatientPage({ params }) {
  const navigate = useNavigate();
  const { id } = params;
  const { t } = useLanguage();
  const { formatDate, formatTime, formatDateTime } = useTime();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("overview");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [success, setSuccess] = useState("");
  const [showFamilyAdd, setShowFamilyAdd] = useState(false);
  const [familySearchText, setFamilySearchText] = useState("");
  const [familySearchResults, setFamilySearchResults] = useState([]);
  const [isPrimary, setIsPrimary] = useState(false);
  const [clinicName, setClinicName] = useState("");

  const toPrimaryEquivalent = (n) => {
    if (n >= 11 && n <= 15) return n + 40;
    if (n >= 21 && n <= 25) return n + 40;
    if (n >= 31 && n <= 35) return n + 40;
    if (n >= 41 && n <= 45) return n + 40;
    if (n >= 50 && n <= 89) return n;
    return null;
  };

  const toPermanentEquivalent = (n) => {
    if (n >= 51 && n <= 55) return n - 40;
    if (n >= 61 && n <= 65) return n - 40;
    if (n >= 71 && n <= 75) return n - 40;
    if (n >= 81 && n <= 85) return n - 40;
    if (n >= 11 && n <= 48) return n;
    return null;
  };

  const getToothLabel = (tooth) => {
    const n = parseInt(tooth, 10);
    if (n >= 11 && n <= 18) return `TR-${n - 10}`;
    if (n >= 21 && n <= 28) return `TL-${n - 20}`;
    if (n >= 41 && n <= 48) return `BR-${n - 40}`;
    if (n >= 31 && n <= 38) return `BL-${n - 30}`;
    if (n >= 51 && n <= 55) return `TR-${String.fromCharCode(64 + (n - 50))}`;
    if (n >= 61 && n <= 65) return `TL-${String.fromCharCode(64 + (n - 60))}`;
    if (n >= 81 && n <= 85) return `BR-${String.fromCharCode(64 + (n - 80))}`;
    if (n >= 71 && n <= 75) return `BL-${String.fromCharCode(64 + (n - 70))}`;
    return t("Tooth {number}", { number: tooth });
  };

  useEffect(() => {
    load();
  }, [id]);

  const load = async () => {
    setLoading(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const [res, settingsRes] = await Promise.all([
        fetch(`/api/patients/${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`/api/settings`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
      ]);
      
      if (!res.ok) throw new Error("Not found");
      const d = await res.json();
      setData(d);
      
      if (settingsRes && settingsRes.ok) {
        const s = await settingsRes.json();
        setClinicName(s?.settings?.clinic_name || "");
      }

      setForm({
        first_name: d.patient.first_name,
        last_name: d.patient.last_name,
        date_of_birth: d.patient.date_of_birth?.slice(0, 10) || "",
        gender: d.patient.gender || "",
        national_id: d.patient.national_id || "",
        email: d.patient.email || "",
        blood_type: d.patient.blood_type || "",
        occupation: d.patient.occupation || "",
        notes: d.patient.notes || "",
        phones: d.phones.length
          ? d.phones
          : [{ phone: "", label: "Mobile", is_primary: true }],
        addresses: d.addresses,
        medical: d.medical || {
          allergies: [],
          chronic_diseases: [],
          medications: [],
          smoking: false,
          alcohol: false,
          notes: "",
        },
        emergency: d.emergency,
      });
    } catch (e) {
      setError(t("Patient not found"));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/patients/${id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      setSuccess(t("Patient updated!"));
      setEditing(false);
      invalidateCache("/api/patients");
      invalidateCache("/api/reports");
      load();
      setTimeout(() => setSuccess(""), 3000);
    } catch (e) {
      setError(t("Failed to save changes"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const patientName = `${patient?.first_name || ""} ${patient?.last_name || ""}`.trim();
    if (!window.confirm(t("Deactivate {name}? They will be removed from the active patient list.", { name: patientName || t("this patient") }))) return;

    setDeleting(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/patients/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(result.error || t("Failed to delete patient"));
      navigate("/patients");
    } catch (e) {
      setError(e.message || t("Failed to delete patient"));
      setDeleting(false);
    }
  };

  const addToArray = (field, val) =>
    setForm((f) => ({
      ...f,
      medical: { ...f.medical, [field]: [...(f.medical?.[field] || []), val] },
    }));
  const removeFromArray = (field, idx) =>
    setForm((f) => ({
      ...f,
      medical: {
        ...f.medical,
        [field]: (f.medical?.[field] || []).filter((_, i) => i !== idx),
      },
    }));

  if (loading)
    return (
      <AppLayout>
        <div
          style={{
            padding: 60,
            textAlign: "center",
            color: "var(--text-muted)",
            fontFamily: "Inter, sans-serif",
          }}
        >
          {t("Loading patient profile...")}
        </div>
      </AppLayout>
    );
  if (error && !data)
    return (
      <AppLayout>
        <div
          style={{
            padding: 40,
            color: "var(--danger)",
            fontFamily: "Inter, sans-serif",
          }}
        >
          {error}
        </div>
      </AppLayout>
    );

  const {
    patient,
    family,
    familyMembers,
    familySuggestions,
    phones,
    addresses,
    medical,
    emergency,
    insurance,
    timeline,
    appointments,
    chart_entries,
    tooth_states,
  } = data;

  // Build tooth states from tooth_states (modern) or chart_entries (fallback)
  const toothStates = {};
  if (tooth_states && tooth_states.length > 0) {
    tooth_states.forEach(state => {
      if (state.tooth_number) {
        const n = parseInt(state.tooth_number, 10);
        const perm = toPermanentEquivalent(n);
        const prim = toPrimaryEquivalent(n);
        if (perm) toothStates[perm] = state.state_type;
        if (prim) toothStates[prim] = state.state_type;
        toothStates[n] = state.state_type;
      }
    });
  } else if (chart_entries) {
    // Sort so newest overwrites older
    [...chart_entries].sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at)).forEach(entry => {
      if (entry.tooth_number) {
        const n = parseInt(entry.tooth_number, 10);
        const perm = toPermanentEquivalent(n);
        const prim = toPrimaryEquivalent(n);
        if (perm) toothStates[perm] = entry.condition;
        if (prim) toothStates[prim] = entry.condition;
        toothStates[n] = entry.condition;
      }
    });
  }

  return (
    <AppLayout>
      <div style={{ minHeight: "100vh" }} className="p-3 sm:p-6 md:p-8 fade-in">
        {/* Patient Header */}
        <Card className="p-4 sm:p-6 md:p-8" style={{ marginBottom: 24, display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-start" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mobile-stack" style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 16 }}>
              <div style={{ width: 64, height: 64, borderRadius: "var(--radius-xl)", backgroundColor: "var(--primary-bg)", color: "var(--primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, fontWeight: 700, flexShrink: 0 }}>
                {patient.first_name[0]}{patient.last_name[0]}
              </div>
              <div>
                <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--text-main)", letterSpacing: "-0.01em" }}>
                  {patient.first_name} {patient.last_name}
                </h1>
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <Badge status="active">{t("File:")} {patient.file_number}</Badge>
                  {patient.gender && <Badge>{t(patient.gender) || patient.gender}</Badge>}
                  {patient.blood_type && (
                    <Badge status="overdue">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                        <Droplet size={11} /> {patient.blood_type}
                      </span>
                    </Badge>
                  )}
                  {phones.length > 0 && <span style={{ fontSize: 13, color: "var(--text-muted)" }}><Phone className="h-5 w-5 inline-block" /> {phones[0].phone}</span>}
                </div>
              </div>
            </div>
            
            <div className="hide-below-598 grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
              <Button variant="secondary" style={{ padding: "8px 6px", fontSize: "12px", whiteSpace: "nowrap" }} onClick={() => navigate(`/appointments?patient_id=${id}&new=true`)}>{t("+ Appointment")}</Button>
              <Button variant="secondary" style={{ padding: "8px 6px", fontSize: "12px", whiteSpace: "nowrap" }} onClick={() => navigate(`/treatment-plans?patient_id=${id}&new=true`)}>{t("+ Treatment Plan")}</Button>
              <Button variant="secondary" style={{ padding: "8px 6px", fontSize: "12px", whiteSpace: "nowrap" }} onClick={() => navigate(`/labs?patient_id=${id}&new=true`)}>{t("+ Lab Order")}</Button>
              <Button variant="secondary" style={{ padding: "8px 6px", fontSize: "12px", whiteSpace: "nowrap" }} onClick={() => navigate(`/financial?patient_id=${id}&new=true`)}>{t("+ Invoice")}</Button>
            </div>
          </div>

          <div className="mobile-full" style={{ display: "flex", gap: 12, flexDirection: "column" }}>
            {/* Financial Summary */}
            <div style={{
              backgroundColor: "var(--bg-app)",
              border: "1px solid var(--border-color)",
              borderRadius: 10,
              padding: "14px 16px",
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-secondary)", marginBottom: 2 }}>{t("Financial Summary")}</div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span style={{ color: "var(--text-secondary)" }}>{t("Total Billed")}</span>
                <span style={{ fontWeight: 600, color: "var(--text-main)" }}>
                  {patient.total_billed != null
                    ? parseFloat(patient.total_billed).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : "-"}
                </span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span style={{ color: "var(--text-secondary)" }}>{t("Total Paid")}</span>
                <span style={{ fontWeight: 600, color: "var(--success)" }}>
                  {patient.total_paid != null
                    ? parseFloat(patient.total_paid).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : "-"}
                </span>
              </div>
              <div style={{ height: 1, backgroundColor: "var(--border-color)", margin: "2px 0" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                <span style={{ fontWeight: 600, color: "var(--text-main)" }}>{t("Outstanding")}</span>
                <span style={{ fontWeight: 700, color: patient.total_outstanding != null ? (parseFloat(patient.total_outstanding) > 0 ? "var(--danger)" : "var(--success)") : "var(--text-secondary)" }}>
                  {patient.total_outstanding != null ? (
                    parseFloat(patient.total_outstanding) > 0
                      ? parseFloat(patient.total_outstanding).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      : <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><CheckCircle2 className="h-3.5 w-3.5" /> {t("Settled")}</span>
                  ) : "-"}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              {editing ? (
                <>
                  <Button variant="ghost" onClick={() => setEditing(false)}>{t("Cancel")}</Button>
                  <Button variant="primary" onClick={handleSave} disabled={saving}>{saving ? t("Saving...") : t("Save Changes")}</Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" onClick={() => setEditing(true)}>{t("Edit Profile")}</Button>
                  <Button variant="danger" onClick={handleDelete} disabled={deleting}>
                    {deleting ? t("Deleting...") : t("Delete Patient")}
                  </Button>
                </>
              )}
            </div>
            {success && (
              <div style={{ color: "var(--success)", fontSize: 13, textAlign: "end", fontWeight: 500 }}>
                <CheckCircle2 className="h-5 w-5 inline-block" /> {success}
              </div>
            )}
            {error && (
              <div style={{ color: "var(--danger)", fontSize: 13, textAlign: "end", fontWeight: 500 }}>
                <XCircle className="h-5 w-5 inline-block" /> {error}
              </div>
            )}
          </div>
        </Card>

          {/* Tabs */}
          <div
            style={{
              display: "flex",
              gap: 16,
              borderBottom: "1px solid var(--border-color)",
              marginBottom: 24,
              overflowX: "auto"
            }}
          >
            {TABS.map((tabKey) => {
              const tabLabels = {
                overview: "Overview",
                appointments: "Appointments",
                dental_chart: "Dental Chart",
                notes: "Notes",
                xrays: "Xrays",
              };
              const label = t(tabLabels[tabKey] || tabKey.replace("_", " "));
              return (
                <button
                  key={tabKey}
                  onClick={() => setTab(tabKey)}
                  style={{
                    padding: "12px 4px",
                    border: "none",
                    borderBottom: tab === tabKey ? "2px solid var(--primary)" : "2px solid transparent",
                    backgroundColor: "transparent",
                    color: tab === tabKey ? "var(--text-main)" : "var(--text-muted)",
                    fontSize: 14,
                    fontWeight: tab === tabKey ? 600 : 500,
                    cursor: "pointer",
                    marginBottom: -1,
                    fontFamily: "Inter, sans-serif",
                    textTransform: "capitalize",
                    whiteSpace: "nowrap",
                    transition: "all 0.2s"
                  }}
                  onMouseEnter={e => e.currentTarget.style.color = tab === tabKey ? "var(--text-main)" : "var(--text-secondary)"}
                  onMouseLeave={e => e.currentTarget.style.color = tab === tabKey ? "var(--text-main)" : "var(--text-muted)"}
                >
                  {label}
                </button>
              );
            })}
          </div>

        <div style={{ padding: "24px 0px" }}>
          {/* X-Rays Tab */}
          {tab === "xrays" && (
            <PatientXRays patientId={patient.id} />
          )}

          {/* Notes Tab */}
          {tab === "notes" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <h2 style={{ fontSize: 20, margin: 0 }}>{t("Patient Notes")}</h2>
                <div style={{ display: "flex", gap: 12 }}>
                  {!editing ? (
                    <Button variant="secondary" onClick={() => setEditing(true)}>{t("Edit Notes")}</Button>
                  ) : (
                    <Button variant="primary" onClick={handleSave} disabled={saving}>
                      {saving ? t("Saving...") : t("Save Notes")}
                    </Button>
                  )}
                  <Button variant="outline" onClick={() => createMedicalDeclarationPrinter({
                    patientName: `${patient?.first_name || ""} ${patient?.last_name || ""}`.trim(),
                    patientId: patient?.file_number || patient?.id,
                    date: new Date().toISOString(),
                    notes: editing ? form.notes : patient?.notes,
                    clinicName: clinicName,
                  })()}>
                    {t("Print Medical Declaration")}
                  </Button>
                </div>
              </div>
              <Card style={{ padding: 24 }}>
                {editing ? (
                  <textarea
                    value={form.notes || ""}
                    onChange={(e) => setForm(p => ({ ...p, notes: e.target.value }))}
                    placeholder={t("Enter patient notes here...")}
                    style={{
                      width: "100%",
                      minHeight: "200px",
                      padding: 12,
                      borderRadius: 8,
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-main)",
                      color: "var(--text-main)",
                      fontFamily: "inherit",
                      resize: "vertical"
                    }}
                  />
                ) : (
                  <div style={{ whiteSpace: "pre-wrap", color: "var(--text-main)", minHeight: "100px" }}>
                    {patient.notes || <span style={{ color: "var(--text-muted)" }}>{t("No notes added yet.")}</span>}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* Dental Chart Tab */}
          {tab === "dental_chart" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <h2 style={{ fontSize: 20, margin: 0 }}>{t("Dental Chart")}</h2>
                <Button onClick={() => navigate(`/dental-chart?patient_id=${id}`)}>{t("Open Full Charting Tool")}</Button>
              </div>
              <Card style={{ padding: 32, textAlign: "center" }}>
                <div style={{ marginBottom: 16 }}>
                  <button
                    onClick={() => setIsPrimary(v => !v)}
                    style={{
                      padding: "6px 16px",
                      borderRadius: "6px",
                      border: "1px solid var(--border-color)",
                      backgroundColor: "var(--bg-surface)",
                      cursor: "pointer",
                      fontSize: "13px",
                      fontWeight: "500",
                      color: "var(--text-main)",
                    }}
                  >
                    {isPrimary ? t("Switch to Permanent Teeth") : t("Switch to Primary Teeth")}
                  </button>
                </div>
                <ToothMap
                  toothStates={toothStates}
                  selectionMode="none"
                  readOnly={true}
                  isPrimary={isPrimary}
                  showToggle={false}
                />
              </Card>
              <h3 style={{ marginTop: 24, fontSize: 16 }}>{t("History")}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {(() => {
                  const displayEntries = (chart_entries || [])
                    .map(e => ({
                      ...e,
                      display_tooth: isPrimary ? toPrimaryEquivalent(parseInt(e.tooth_number, 10)) : toPermanentEquivalent(parseInt(e.tooth_number, 10))
                    }))
                    .filter(e => e.display_tooth !== null);

                  if (displayEntries.length === 0) {
                    return (
                      <div style={{ color: "var(--text-secondary)", textAlign: "center", padding: 24 }}>
                        {isPrimary ? t("No primary teeth entries yet.") : t("No permanent teeth entries yet.")}
                      </div>
                    );
                  }

                  return displayEntries.map((entry, idx) => (
                    <div key={idx} style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 8, padding: 16, display: "flex", justifyContent: "space-between" }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{getToothLabel(entry.display_tooth)}: {t(entry.condition) || entry.condition}</div>
                        <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{entry.notes || t("No notes")}</div>
                      </div>
                      <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                        {formatDate(entry.recorded_at)}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {/* Overview Tab */}
          {tab === "overview" && (
            <div
              className="mobile-grid-1"
              style={{
                display: "grid",
                gridTemplateColumns: "2fr 1fr",
                gap: 20,
              }}
            >
              <div
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                {/* Basic Info */}
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 20,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 16,
                      marginTop: 0,
                    }}
                  >
                    {t("Personal Information")}
                  </h3>
                  {editing ? (
                    <div
                      className="mobile-grid-1"
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 14,
                      }}
                    >
                      {[
                        ["first_name", "First Name", "text"],
                        ["last_name", "Last Name", "text"],
                        ["date_of_birth", "Date of Birth", "date"],
                        ["national_id", "National ID", "text"],
                        ["email", "Email", "email"],
                        ["occupation", "Occupation", "text"],
                      ].map(([k, l, tType]) => (
                        <div key={k}>
                          <label
                            style={{
                              display: "block",
                              fontSize: 12,
                              fontWeight: 500,
                              color: "var(--text-secondary)",
                              marginBottom: 4,
                            }}
                          >
                            {t(l)}
                          </label>
                          <input
                            type={tType}
                            value={form[k] || ""}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, [k]: e.target.value }))
                            }
                            style={inp}
                          />
                        </div>
                      ))}
                      <div>
                        <label
                          style={{
                            display: "block",
                            fontSize: 12,
                            fontWeight: 500,
                            color: "var(--text-secondary)",
                            marginBottom: 4,
                          }}
                        >
                          {t("Gender")}
                        </label>
                        <select
                          value={form.gender || ""}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, gender: e.target.value }))
                          }
                          style={inp}
                        >
                          <option value="">{t("Select")}</option>
                          <option value="male">{t("Male")}</option>
                          <option value="female">{t("Female")}</option>
                        </select>
                      </div>
                      <div>
                        <label
                          style={{
                            display: "block",
                            fontSize: 12,
                            fontWeight: 500,
                            color: "var(--text-secondary)",
                            marginBottom: 4,
                          }}
                        >
                          {t("Blood Type")}
                        </label>
                        <select
                          value={form.blood_type || ""}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              blood_type: e.target.value,
                            }))
                          }
                          style={inp}
                        >
                          <option value="">{t("Unknown")}</option>
                          {[
                            "A+",
                            "A-",
                            "B+",
                            "B-",
                            "AB+",
                            "AB-",
                            "O+",
                            "O-",
                          ].map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div style={{ gridColumn: "1 / -1" }}>
                        <label
                          style={{
                            display: "block",
                            fontSize: 12,
                            fontWeight: 500,
                            color: "var(--text-secondary)",
                            marginBottom: 4,
                          }}
                        >
                          {t("Notes")}
                        </label>
                        <textarea
                          value={form.notes || ""}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, notes: e.target.value }))
                          }
                          rows={3}
                          style={{ ...inp, resize: "vertical" }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div
                      className="mobile-grid-1"
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: 14,
                      }}
                    >
                      {[
                        [
                          "Date of Birth",
                          patient.date_of_birth
                            ? formatDate(patient.date_of_birth)
                            : "—",
                        ],
                        ["National ID", patient.national_id || "—"],
                        ["Email", patient.email || "—"],
                        ["Occupation", patient.occupation || "—"],
                        ["Referred By", patient.referred_by || "—"],
                        [
                          "Registered",
                          formatDate(patient.created_at),
                        ],
                      ].map(([l, v]) => (
                        <div key={l}>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              fontWeight: 500,
                              marginBottom: 2,
                            }}
                          >
                            {t(l)}
                          </div>
                          <div
                            style={{
                              fontSize: 14,
                              color: "var(--text-main)",
                              fontWeight: 500,
                            }}
                          >
                            {v}
                          </div>
                        </div>
                      ))}
                      {patient.notes && (
                        <div style={{ gridColumn: "1 / -1" }}>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              fontWeight: 500,
                              marginBottom: 2,
                            }}
                          >
                            {t("Notes")}
                          </div>
                          <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                            {patient.notes}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Family / Household */}
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 20,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 16,
                      marginTop: 0,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center"
                    }}
                  >
                    {t("Household & Family")}
                    {!family && (
                      <Button variant="secondary" size="small" onClick={async () => {
                        const token = sessionStorage.getItem("dental_token");
                        const res = await fetch("/api/families", {
                          method: "POST",
                          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                          body: JSON.stringify({ name: `${patient.last_name} Family`, primary_contact_id: patient.id })
                        });
                        if (res.ok) load();
                      }}>
                        {t("+ Create Family Group")}
                      </Button>
                    )}
                  </h3>
                  
                  {family ? (
                    <div>
                      <div style={{ marginBottom: 12, fontSize: 13, color: "var(--text-secondary)" }}>
                        {t("Group:")} <strong>{family.name}</strong>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {familyMembers?.map(m => (
                          <div key={m.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", backgroundColor: "var(--bg-surface)", borderRadius: "var(--radius-sm)", border: "1px solid var(--border-color)" }}>
                            <div>
                              <a href={`/patients/${m.id}`} style={{ fontSize: 14, fontWeight: 500, color: "inherit", textDecoration: "none" }} className="hover-text-primary">
                                {m.first_name} {m.last_name}
                              </a>
                              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{m.phone || t("No phone")}</div>
                            </div>
                            <Badge>{t("Member")}</Badge>
                          </div>
                        ))}
                        {familyMembers?.length === 0 && <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{t("You are the only member in this family group.")}</div>}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{t("This patient is not linked to any family group.")}</div>
                  )}

                  {family && (
                    <div style={{ marginTop: 16, paddingTop: 16, borderTop: "1px dashed var(--border-color)" }}>
                      {!showFamilyAdd ? (
                        <Button variant="secondary" size="small" onClick={() => setShowFamilyAdd(true)}>
                          {t("+ Add Member Manually")}
                        </Button>
                      ) : (
                        <div>
                          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                            <Input 
                              placeholder={t("Search patient by name or phone...")} 
                              value={familySearchText}
                              onChange={async (e) => {
                                const v = e.target.value;
                                setFamilySearchText(v);
                                if (v.length >= 1) {
                                  const token = sessionStorage.getItem("dental_token");
                                  const r = await fetch("/api/patients?search=" + encodeURIComponent(v), { headers: { Authorization: `Bearer ${token}` }});
                                  if (r.ok) {
                                    const d = await r.json();
                                    setFamilySearchResults((d.patients || []).filter(p => p.id !== patient.id && p.family_id !== family.id));
                                  }
                                } else {
                                  setFamilySearchResults([]);
                                }
                              }}
                            />
                            <Button variant="ghost" onClick={() => { setShowFamilyAdd(false); setFamilySearchResults([]); setFamilySearchText(""); }}>{t("Cancel")}</Button>
                          </div>
                          {familySearchResults.length > 0 && (
                            <div style={{ border: "1px solid var(--border-color)", borderRadius: 8, maxHeight: 150, overflowY: "auto", backgroundColor: "var(--bg-surface)" }}>
                              {familySearchResults.map(p => (
                                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid var(--bg-subtle)" }}>
                                  <div>
                                    <div style={{ fontSize: 14, fontWeight: 500 }}>{p.first_name} {p.last_name}</div>
                                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{p.phone || p.file_number}</div>
                                  </div>
                                  <Button size="small" variant="primary" onClick={async () => {
                                    const token = sessionStorage.getItem("dental_token");
                                    const res = await fetch("/api/families", {
                                      method: "PUT",
                                      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                                      body: JSON.stringify({ family_id: family.id, patient_id: p.id })
                                    });
                                    if (res.ok) {
                                      setShowFamilyAdd(false);
                                      setFamilySearchText("");
                                      setFamilySearchResults([]);
                                      load();
                                    }
                                  }}>{t("Add")}</Button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Smart Suggestions */}
                  {familySuggestions?.length > 0 && !family && (
                    <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px dashed var(--border-color)" }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--primary)", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}><Sparkles className="h-5 w-5 inline-block" /> {t("Smart Suggestions")}</div>
                      <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>{t("We found patients with the same primary phone number. Are they related?")}</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {familySuggestions.map(s => (
                          <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", backgroundColor: "var(--primary-bg)", borderRadius: "var(--radius-sm)", border: "1px solid var(--primary-border)" }}>
                            <div>
                              <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text-main)" }}>{s.first_name} {s.last_name}</div>
                              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{s.phone}</div>
                            </div>
                            <Button size="small" variant="primary" onClick={async () => {
                              const token = sessionStorage.getItem("dental_token");
                              const res = await fetch("/api/families", {
                                method: "POST",
                                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                                body: JSON.stringify({ name: `${patient.last_name} Family`, primary_contact_id: patient.id, member_ids: [s.id] })
                              });
                              if (res.ok) load();
                            }}>{t("Link to Family")}</Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {familySuggestions?.length > 0 && family && (
                    <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px dashed var(--border-color)" }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "var(--primary)", marginBottom: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}><Sparkles className="h-5 w-5 inline-block" /> {t("Smart Suggestions")}</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {familySuggestions.map(s => (
                          <div key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", backgroundColor: "var(--primary-bg)", borderRadius: "var(--radius-sm)", border: "1px solid var(--primary-border)" }}>
                            <div>
                              <div style={{ fontSize: 14, fontWeight: 500, color: "var(--text-main)" }}>{s.first_name} {s.last_name}</div>
                              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{s.phone}</div>
                            </div>
                            <Button size="small" variant="primary" onClick={async () => {
                              const token = sessionStorage.getItem("dental_token");
                              const res = await fetch("/api/families", {
                                method: "PUT",
                                headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                                body: JSON.stringify({ family_id: family.id, patient_id: s.id })
                              });
                              if (res.ok) load();
                            }}>{t("Add to Group")}</Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Contact */}
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 20,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 14,
                      marginTop: 0,
                    }}
                  >
                    {t("Contact Numbers")}
                  </h3>
                  {editing ? (
                    <div>
                      {(form.phones || []).map((ph, i) => (
                        <div
                          key={i}
                          className="mobile-grid-1"
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 100px auto",
                            gap: 8,
                            marginBottom: 8,
                          }}
                        >
                          <input
                            value={ph.phone}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                phones: f.phones.map((p, idx) =>
                                  idx === i
                                    ? { ...p, phone: e.target.value }
                                    : p,
                                ),
                              }))
                            }
                            style={inp}
                            placeholder="+966 50 000 0000"
                          />
                          <select
                            value={ph.label}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                phones: f.phones.map((p, idx) =>
                                  idx === i
                                    ? { ...p, label: e.target.value }
                                    : p,
                                ),
                              }))
                            }
                            style={inp}
                          >
                            <option value="Mobile">{t("Mobile")}</option>
                            <option value="Home">{t("Home")}</option>
                            <option value="Work">{t("Work")}</option>
                          </select>
                          {form.phones.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  phones: f.phones.filter(
                                    (_, idx) => idx !== i,
                                  ),
                                }))
                              }
                              style={{
                                color: "var(--danger)",
                                border: "none",
                                background: "none",
                                cursor: "pointer",
                                fontSize: 18,
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            phones: [
                              ...f.phones,
                              { phone: "", label: "Mobile", is_primary: false },
                            ],
                          }))
                        }
                        style={{
                          fontSize: 12,
                          color: "var(--primary)",
                          border: "none",
                          background: "none",
                          cursor: "pointer",
                          fontWeight: 600,
                          padding: 0,
                        }}
                      >
                        {t("+ Add Phone")}
                      </button>
                    </div>
                  ) : phones.length === 0 ? (
                    <div style={{ color: "var(--text-muted)", fontSize: 13 }}>
                      {t("No phone numbers")}
                    </div>
                  ) : (
                    phones.map((ph) => (
                      <div
                        key={ph.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "6px 0",
                          borderBottom: "1px solid var(--bg-subtle)",
                        }}
                      >
                        <span
                          style={{
                            fontSize: 14,
                            color: "var(--text-main)",
                            fontWeight: 500,
                          }}
                        >
                          <Phone className="h-5 w-5 inline-block" /> {ph.phone}
                        </span>
                        <span
                          style={{
                            fontSize: 11,
                            color: "var(--text-muted)",
                            backgroundColor: "var(--bg-subtle)",
                            padding: "1px 6px",
                            borderRadius: 4,
                          }}
                        >
                          {t(ph.label) || ph.label}
                        </span>
                        {ph.is_primary && (
                          <span
                            style={{
                              fontSize: 10,
                              color: "var(--primary)",
                              backgroundColor: "var(--primary-bg)",
                              padding: "1px 6px",
                              borderRadius: 999,
                              border: "1px solid var(--primary-border)",
                            }}
                          >
                            {t("PRIMARY")}
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* Emergency Contact */}
                {emergency.length > 0 && (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      borderRadius: 12,
                      padding: 20,
                    }}
                  >
                    <h3
                      style={{
                        fontSize: 15,
                        fontWeight: 600,
                        color: "var(--text-main)",
                        marginBottom: 14,
                        marginTop: 0,
                      }}
                    >
                      {t("Emergency Contacts")}
                    </h3>
                    {emergency.map((ec) => (
                      <div
                        key={ec.id}
                        style={{
                          padding: "10px 0",
                          borderBottom: "1px solid var(--bg-subtle)",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: "var(--text-main)",
                          }}
                        >
                          {ec.name}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-secondary)",
                            marginTop: 2,
                          }}
                        >
                          {t(ec.relationship) || ec.relationship} · {ec.phone}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Insurance */}
                {insurance.length > 0 && (
                  <div
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      borderRadius: 12,
                      padding: 20,
                    }}
                  >
                    <h3
                      style={{
                        fontSize: 15,
                        fontWeight: 600,
                        color: "var(--text-main)",
                        marginBottom: 14,
                        marginTop: 0,
                      }}
                    >
                      {t("Insurance")}
                    </h3>
                    {insurance.map((ins) => (
                      <div
                        key={ins.id}
                        style={{
                          padding: "10px 0",
                          borderBottom: "1px solid var(--bg-subtle)",
                        }}
                      >
                        <div
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: "var(--text-main)",
                          }}
                        >
                          {ins.provider}
                        </div>
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--text-secondary)",
                            marginTop: 2,
                          }}
                        >
                          {t("Policy:")} {ins.policy_number} · {t("Coverage:")}{" "}
                          {ins.coverage_percentage}% · {t("Expires:")}{" "}
                          {ins.expiry_date
                            ? formatDate(ins.expiry_date)
                            : "—"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column - Timeline */}
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 12,
                  padding: 20,
                  height: "fit-content",
                }}
              >
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    marginBottom: 16,
                    marginTop: 0,
                  }}
                >
                  {t("Patient Timeline")}
                </h3>
                {timeline.length === 0 ? (
                  <div style={{ color: "var(--text-muted)", fontSize: 13 }}>
                    {t("No timeline events")}
                  </div>
                ) : (
                  timeline.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        display: "flex",
                        gap: 10,
                        paddingBottom: 14,
                        marginBottom: 14,
                        borderBottom: "1px solid var(--bg-subtle)",
                      }}
                    >
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          backgroundColor: "var(--primary)",
                          marginTop: 6,
                          flexShrink: 0,
                        }}
                      />
                      <div>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "var(--text-main)",
                          }}
                        >
                          {ev.title}
                        </div>
                        {ev.description && (
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-secondary)",
                              marginTop: 2,
                            }}
                          >
                            {ev.description}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 11,
                            color: "var(--text-muted)",
                            marginTop: 4,
                          }}
                        >
                          {formatDateTime(ev.event_date)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Medical Tab */}
          {tab === "medical" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {["allergies", "chronic_diseases", "medications"].map((field) => {
                const labels = {
                  allergies: "Allergies",
                  chronic_diseases: "Chronic Diseases",
                  medications: "Current Medications",
                };
                const placeholders = {
                  allergies: "e.g. Penicillin",
                  chronic_diseases: "e.g. Diabetes",
                  medications: "e.g. Metformin 500mg",
                };
                const items =
                  (editing ? form.medical?.[field] : medical?.[field]) || [];
                return (
                  <div
                    key={field}
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-color)",
                      borderRadius: 12,
                      padding: 20,
                    }}
                  >
                    <h3
                      style={{
                        fontSize: 15,
                        fontWeight: 600,
                        color: "var(--text-main)",
                        marginBottom: 14,
                        marginTop: 0,
                      }}
                    >
                      {t(labels[field])}
                    </h3>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {items.map((item, i) => (
                        <span
                          key={i}
                          style={{
                            backgroundColor: "var(--bg-subtle)",
                            color: "var(--text-main)",
                            fontSize: 13,
                            padding: "4px 12px",
                            borderRadius: 999,
                            border: "1px solid var(--border-color)",
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          {item}
                          {editing && (
                            <button
                              type="button"
                              onClick={() => removeFromArray(field, i)}
                              style={{
                                color: "var(--danger)",
                                border: "none",
                                background: "none",
                                cursor: "pointer",
                                fontSize: 14,
                                padding: 0,
                                lineHeight: 1,
                              }}
                            >
                              ×
                            </button>
                          )}
                        </span>
                      ))}
                      {editing && (
                        <button
                          type="button"
                          onClick={() => {
                            const val = prompt(`${t("Add")} ${t(labels[field])}:`);
                            if (val) addToArray(field, val.trim());
                          }}
                          style={{
                            backgroundColor: "var(--primary-bg)",
                            color: "var(--primary)",
                            fontSize: 13,
                            padding: "4px 12px",
                            borderRadius: 999,
                            border: "1px dashed var(--primary-border)",
                            cursor: "pointer",
                          }}
                        >
                          {t("+ Add")}
                        </button>
                      )}
                      {items.length === 0 && !editing && (
                        <span style={{ color: "var(--text-muted)", fontSize: 13 }}>
                          {t("None recorded")}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Lifestyle */}
              <div
                style={{
                  backgroundColor: "var(--bg-surface)",
                  border: "1px solid var(--border-color)",
                  borderRadius: 12,
                  padding: 20,
                }}
              >
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    marginBottom: 14,
                    marginTop: 0,
                  }}
                >
                  {t("Lifestyle Factors")}
                </h3>
                <div style={{ display: "flex", gap: 16 }}>
                  {["smoking", "alcohol"].map((field) => {
                    const val = editing
                      ? form.medical?.[field]
                      : medical?.[field];
                    return (
                      <div
                        key={field}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        {editing ? (
                          <input
                            type="checkbox"
                            checked={!!val}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                medical: {
                                  ...f.medical,
                                  [field]: e.target.checked,
                                },
                              }))
                            }
                          />
                        ) : null}
                        <span
                          style={{
                            fontSize: 14,
                            color: "var(--text-main)",
                            fontWeight: 500,
                            textTransform: "capitalize",
                          }}
                        >
                          {t(field)}:{" "}
                          <span
                            style={{
                              color: val ? "var(--danger)" : "var(--success)",
                              fontWeight: 700,
                            }}
                          >
                            {val ? t("Yes") : t("No")}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {editing && (
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 20,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 12,
                      marginTop: 0,
                    }}
                  >
                    {t("Medical Notes")}
                  </h3>
                  <textarea
                    value={form.medical?.notes || ""}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        medical: { ...f.medical, notes: e.target.value },
                      }))
                    }
                    rows={4}
                    style={{ ...inp, resize: "vertical", width: "100%" }}
                    placeholder={t("Additional medical notes...")}
                  />
                </div>
              )}
              {!editing && medical?.notes && (
                <div
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    border: "1px solid var(--border-color)",
                    borderRadius: 12,
                    padding: 20,
                  }}
                >
                  <h3
                    style={{
                      fontSize: 15,
                      fontWeight: 600,
                      color: "var(--text-main)",
                      marginBottom: 8,
                      marginTop: 0,
                    }}
                  >
                    {t("Medical Notes")}
                  </h3>
                  <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: 0 }}>
                    {medical.notes}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Appointments Tab */}
          {tab === "appointments" && (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 12,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    margin: 0,
                  }}
                >
                  {t("Appointments")} ({appointments.length})
                </h3>
                <a
                  href={`/appointments?patient=${id}`}
                  style={{
                    fontSize: 13,
                    color: "var(--primary)",
                    textDecoration: "none",
                    fontWeight: 500,
                  }}
                >
                  {t("+ Book Appointment")}
                </a>
              </div>
              {appointments.length === 0 ? (
                <div
                  style={{
                    padding: 40,
                    textAlign: "center",
                    color: "var(--text-muted)",
                    fontSize: 13,
                  }}
                >
                  {t("No appointments yet")}
                </div>
              ) : (
                appointments.map((appt, i) => (
                  <div
                    key={appt.id}
                    style={{
                      padding: "14px 20px",
                      borderBottom:
                        i < appointments.length - 1
                          ? "1px solid var(--bg-subtle)"
                          : "none",
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                    }}
                  >
                    <div
                      style={{ width: 48, textAlign: "center", flexShrink: 0 }}
                    >
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: "var(--text-main)",
                        }}
                      >
                        {formatDate(appt.scheduled_at, {
                          month: "short",
                          day: "numeric",
                        })}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {formatTime(appt.scheduled_at)}
                      </div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 500,
                          color: "var(--text-main)",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <span>{t(appt.treatment_type) || t("General Consultation")}</span>
                        {(appt.has_lab_ready || appt.has_lab_order || (appt.lab_orders && appt.lab_orders.length > 0)) && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              color: appt.has_lab_ready ? "#047857" : (appt.status === "completed" || appt.lab_orders?.every(l => l.status === "delivered") ? "#4338CA" : "#D97706"),
                              backgroundColor: appt.has_lab_ready ? "#D1FAE5" : (appt.status === "completed" || appt.lab_orders?.every(l => l.status === "delivered") ? "#EEF2FF" : "#FEF3C7"),
                              border: `1px solid ${appt.has_lab_ready ? "#A7F3D0" : (appt.status === "completed" || appt.lab_orders?.every(l => l.status === "delivered") ? "#C7D2FE" : "#FDE68A")}`,
                              padding: "1px 6px",
                              borderRadius: 8,
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                            }}
                          >
                            <TestTube className="h-5 w-5 inline-block" /> {appt.has_lab_ready ? t("Lab Ready") : (appt.status === "completed" || appt.lab_orders?.every(l => l.status === "delivered") ? t("Lab Completed") : t("Lab Linked"))}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                        {appt.dentist_name ? `Dr. ${appt.dentist_name}` : ""}{" "}
                        {appt.chair_name ? `· ${appt.chair_name}` : ""}
                      </div>
                    </div>
                    <span
                      style={{
                        backgroundColor: STATUS_COLORS[appt.status] + "15",
                        color: STATUS_COLORS[appt.status] || "var(--text-secondary)",
                        fontSize: 11,
                        fontWeight: 600,
                        padding: "3px 8px",
                        borderRadius: 999,
                      }}
                    >
                      {t(appt.status) || appt.status.replace("_", " ").toUpperCase()}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Documents Tab */}
          {tab === "documents" && (
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 12,
                padding: 32,
                textAlign: "center",
              }}
            >
              <div style={{ fontSize: 48, marginBottom: 12 }}><Folder className="h-5 w-5 inline-block" /></div>
              <h3
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  color: "var(--text-main)",
                  marginBottom: 8,
                }}
              >
                {t("Document Management")}
              </h3>
              <p style={{ color: "var(--text-secondary)", fontSize: 14, marginBottom: 20 }}>
                {t("Upload and manage X-rays, photos, and documents for this patient.")}
              </p>
              <p style={{ color: "var(--text-muted)", fontSize: 12 }}>
                {t("Document upload feature — connect to your file storage to enable uploads.")}
              </p>
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}

const inp = {
  width: "100%",
  padding: "8px 12px",
  border: "1px solid var(--border-color)",
  borderRadius: 8,
  fontSize: 13,
  color: "var(--text-main)",
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "Inter, sans-serif",
  backgroundColor: "var(--bg-surface)",
};
