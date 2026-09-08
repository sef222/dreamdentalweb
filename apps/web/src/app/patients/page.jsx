"use client";
import { Search, Mailbox, Check } from "lucide-react";
import { useState, useCallback } from "react";
import AppLayout from "@/components/AppLayout";
import { useLanguage } from "@/utils/useLanguage";
import { useCachedFetch, invalidateCache } from "@/utils/cache";
import { Button, Input, Select, Card, Skeleton, Badge } from "@/components/ui";
import { createMedicalDeclarationPrinter } from "@/components/MedicalDeclarationPrint";

export default function PatientsPage() {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [printPatient, setPrintPatient] = useState(null);
  const [formError, setFormError] = useState("");
  const { data: settingsData } = useCachedFetch("/api/settings");
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    date_of_birth: "",
    gender: "",
    national_id: "",
    email: "",
    blood_type: "",
    notes: "",
    phones: [{ phone: "", label: "Mobile", is_primary: true }],
  });
  const [saving, setSaving] = useState(false);

  const { data, isLoading: loading, error, mutate: load } = useCachedFetch(
    `/api/patients?search=${encodeURIComponent(search)}&page=${page}&limit=20`
  );
  
  const patients = data?.patients || [];
  const total = data?.total || 0;

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch("/api/patients", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        setFormError(d.error);
        setSaving(false);
        return;
      }
      setShowForm(false);
      setForm({
        first_name: "",
        last_name: "",
        date_of_birth: "",
        gender: "",
        national_id: "",
        email: "",
        blood_type: "",
        notes: "",
        phones: [{ phone: "", label: "Mobile", is_primary: true }],
      });
      invalidateCache("/api/reports");
      load(); // re-trigger fetch
    } catch (e) {
      setFormError("Failed to save");

    } finally {
      setSaving(false);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <AppLayout>
      <div
        className="p-4 md:p-8 min-h-screen"
        style={{
          fontFamily: "Inter, sans-serif",
        }}
      >
        {/* Header */}
        <div
          className="mobile-stack mobile-gap-3"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: 24,
          }}
        >
          <div>
            <h1
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: "var(--text-main)",
                margin: 0,
                letterSpacing: "-0.02em",
              }}
            >
              {t("Patients")}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
              {total.toLocaleString()} {t("total patients")}
            </p>
          </div>
          <Button onClick={() => setShowForm(true)} variant="primary">
            + {t("New Patient")}
          </Button>
        </div>

        {/* Search */}
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            border: "1px solid var(--border-color)",
            borderRadius: 8,
            padding: "10px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 20,
          }}
        >
          <span style={{ color: "var(--text-muted)", fontSize: 16 }}><Search className="h-5 w-5 inline-block" /></span>
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("Search by name, phone, ID, or file number...")}
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              fontSize: 14,
              color: "var(--text-main)",
              fontFamily: "Inter, sans-serif",
              backgroundColor: "transparent",
            }}
          />
        </div>

        {error && (
          <div
            style={{
              backgroundColor: "var(--danger-bg)",
              border: "1px solid var(--danger-border)",
              borderRadius: 8,
              padding: "10px 14px",
              color: "var(--danger)",
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        {/* Table */}
        <div
          style={{
            backgroundColor: "var(--bg-surface)",
            border: "1px solid var(--border-color)",
            borderRadius: 12,
            overflow: "hidden",
          }}
        >
          <div className="mobile-scroll-x" style={{ overflowX: "auto" }}>
            <table
              className="responsive-table"
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 14,
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderBottom: "1px solid var(--border-color)",
                  }}
                >
                  {[
                    "File #",
                    "Patient Name",
                    "Phone",
                    "DOB",
                    "Gender",
                    "Appointments",
                    "Outstanding",
                    "Actions",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "11px 16px",
                        textAlign: "start",
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--text-secondary)",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {t(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={8}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      {t("Loading...")}
                    </td>
                  </tr>
                ) : patients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 24 }}><Mailbox className="h-5 w-5 inline-block" /></span>
                        <span>{search
                          ? t("No patients found for your search.")
                          : t("No patients found.")}</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  patients.map((p, i) => (
                    <tr
                      key={p.id}
                      style={{
                        borderBottom:
                          i < patients.length - 1
                            ? "1px solid var(--bg-subtle)"
                            : "none",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.backgroundColor = "var(--bg-app)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.backgroundColor = "transparent")
                      }
                    >
                      <td style={{ padding: "12px 16px" }}>
                        <span
                          style={{
                            backgroundColor: "var(--primary-bg)",
                            color: "var(--primary)",
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 999,
                            border: "1px solid var(--primary-border)",
                          }}
                        >
                          {p.file_number}
                        </span>
                      </td>
                      <td data-label="Patient Name" style={{ padding: "12px 16px" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: "50%",
                              backgroundColor: "var(--bg-subtle)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: 13,
                              fontWeight: 700,
                              color: "var(--text-main)",
                              flexShrink: 0,
                            }}
                          >
                            {p.first_name[0]}
                            {p.last_name[0]}
                          </div>
                          <a href={`/patients/${p.id}`} style={{ textDecoration: "none", color: "inherit" }} className="hover-text-primary">
                            <div style={{ fontWeight: 600 }}>
                              {p.first_name} {p.last_name}
                            </div>
                            {p.email && (
                              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                                {p.email}
                              </div>
                            )}
                          </a>
                        </div>
                      </td>
                      <td
                        data-label="Phone"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                        }}
                      >
                        {p.primary_phone || "—"}
                      </td>
                      <td
                        data-label="DOB"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                        }}
                      >
                        {p.date_of_birth
                          ? new Date(p.date_of_birth).toLocaleDateString("en")
                          : "—"}
                      </td>
                      <td data-label="Gender" style={{ padding: "12px 16px" }}>
                        {p.gender && (
                          <span
                            style={{
                              backgroundColor:
                                p.gender === "male" ? "var(--primary-bg)" : "#FDF2F8",
                              color:
                                p.gender === "male" ? "var(--primary)" : "#9333EA",
                              fontSize: 11,
                              fontWeight: 500,
                              padding: "2px 8px",
                              borderRadius: 999,
                              border: `1px solid ${p.gender === "male" ? "var(--primary-border)" : "#E9D5FF"}`,
                            }}
                          >
                            {p.gender === "male" ? t("Male") : p.gender === "female" ? t("Female") : p.gender}
                          </span>
                        )}
                      </td>
                      <td
                        data-label="Appointments"
                        style={{
                          padding: "12px 16px",
                          color: "var(--text-secondary)",
                          fontSize: 13,
                        }}
                      >
                        {p.appointment_count || 0}
                      </td>
                      <td data-label="Outstanding" style={{ padding: "12px 16px" }}>
                        {parseFloat(p.total_outstanding || 0) > 0 ? (
                          <span style={{
                            color: "var(--danger)",
                            fontWeight: 600,
                            fontSize: 13,
                          }}>
                            {parseFloat(p.total_outstanding).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span style={{ color: "var(--success)", fontSize: 13, fontWeight: 500 }}><Check className="h-5 w-5 inline-block" /> {t("Settled")}</span>
                        )}
                      </td>
                      <td data-label="Actions" style={{ padding: "12px 16px" }}>
                        <a
                          href={`/patients/${p.id}`}
                          style={{
                            color: "var(--primary)",
                            textDecoration: "none",
                            fontSize: 13,
                            fontWeight: 500,
                            padding: "5px 10px",
                            border: "1px solid var(--primary-border)",
                            borderRadius: 6,
                            backgroundColor: "var(--primary-bg)",
                          }}
                        >
                          {t("View Profile")} &rarr;
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid var(--bg-subtle)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                {t("Page")} {page} {t("of")} {totalPages}
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  style={{
                    padding: "5px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: page === 1 ? "default" : "pointer",
                    color: page === 1 ? "#D1D5DB" : "var(--text-main)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  &larr; {t("Prev")}
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  style={{
                    padding: "5px 12px",
                    border: "1px solid var(--border-color)",
                    borderRadius: 6,
                    fontSize: 13,
                    cursor: page === totalPages ? "default" : "pointer",
                    color: page === totalPages ? "#D1D5DB" : "var(--text-main)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  {t("Next")} &rarr;
                </button>
              </div>
            </div>
          )}
        </div>

        {/* New Patient Modal */}
        {showForm && (
          <div
            className="mobile-bottom-sheet"
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0,0,0,0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 100,
              padding: 20,
            }}
          >
            <div
              style={{
                backgroundColor: "var(--bg-surface)",
                borderRadius: 12,
                width: "100%",
                maxWidth: 560,
                maxHeight: "90vh",
                overflowY: "auto",
              }}
            >
              <div
                style={{
                  padding: "20px 24px",
                  borderBottom: "1px solid var(--border-color)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <h2
                  style={{
                    fontSize: 18,
                    fontWeight: 600,
                    color: "var(--text-main)",
                    margin: 0,
                  }}
                >
                  {t("New Patient")}
                </h2>
                <button
                  onClick={() => setShowForm(false)}
                  style={{
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    fontSize: 20,
                    color: "var(--text-muted)",
                  }}
                >
                  ×
                </button>
              </div>
              <form onSubmit={handleSave} style={{ padding: 24 }}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Input
                      label={t("First Name")}
                      value={form.first_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, first_name: e.target.value }))
                      }
                      required
                      placeholder={t("First name")}
                    />
                  </div>
                  <div>
                    <Input
                      label={t("Last Name")}
                      value={form.last_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, last_name: e.target.value }))
                      }
                      required
                      placeholder={t("Last name")}
                    />
                  </div>
                  <div>
                    <Input
                      label={t("Date of Birth")}
                      type="date"
                      value={form.date_of_birth}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          date_of_birth: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Select
                      label={t("Gender")}
                      value={form.gender}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, gender: e.target.value }))
                      }
                      options={[
                        { label: t("Male"), value: "male" },
                        { label: t("Female"), value: "female" }
                      ]}
                    />
                  </div>
                  <div>
                    <Input
                      label={t("National ID")}
                      value={form.national_id}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, national_id: e.target.value }))
                      }
                      placeholder={t("National ID number")}
                    />
                  </div>
                  <div>
                    <Select
                      label={t("Blood Type")}
                      value={form.blood_type}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, blood_type: e.target.value }))
                      }
                      options={[
                        { label: t("Unknown"), value: "" },
                        ...["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((b) => ({ label: b, value: b }))
                      ]}
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <Input
                      label={t("Email")}
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, email: e.target.value }))
                      }
                      placeholder={t("patient@email.com")}
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <Input
                      label={t("Phone Number")}
                      value={form.phones[0].phone}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          phones: [{ ...p.phones[0], phone: e.target.value }],
                        }))
                      }
                      placeholder="+966 50 000 0000"
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <Input
                      label={t("Notes")}
                      value={form.notes}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, notes: e.target.value }))
                      }
                      placeholder={t("Any notes about this patient...")}
                    />
                  </div>
                </div>
                {formError && (
                  <div
                    style={{
                      backgroundColor: "var(--danger-bg)",
                      border: "1px solid var(--danger-border)",
                      borderRadius: 8,
                      padding: "8px 12px",
                      color: "var(--danger)",
                      fontSize: 13,
                      marginTop: 12,
                    }}
                  >
                    {formError}
                  </div>
                )}
                <div className="flex flex-col md:flex-row gap-3 mt-5">
                  <Button variant="secondary" onClick={() => setShowForm(false)} style={{ flex: 1 }}>
                    {t("Cancel")}
                  </Button>
                  <Button 
                    variant="outline" 
                    type="button" 
                    onClick={() => {
                      if (!form.first_name) {
                        setFormError(t("Please enter patient first name to print declaration."));
                        return;
                      }
                      createMedicalDeclarationPrinter({
                        patientName: `${form.first_name || ""} ${form.last_name || ""}`.trim(),
                        date: new Date().toISOString(),
                        notes: form.notes,
                        clinicName: settingsData?.settings?.clinic_name,
                      })();
                     }} 
                    style={{ flex: 1 }}
                  >
                    {t("Print Med Decl.")}
                  </Button>
                  <Button type="submit" disabled={saving} style={{ flex: 2 }}>
                    {saving ? t("Saving...") : t("Create Patient")}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
