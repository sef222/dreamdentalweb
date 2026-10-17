import { CustomToothIcon } from "../../../components/CustomToothIcon";
import { File, Folder } from "lucide-react";
import React, { useState, useRef } from "react";
import { toast } from "sonner";
import { Button, Select, Input } from "@/components/ui";
import { usePatientXraysList, useSecureImage } from "@/hooks/usePatientXrays";
import { useQueryClient } from "@tanstack/react-query";
import { useLanguage } from "@/utils/useLanguage";

const BASE_XRAY_TYPES = [
  { key: "Panoramic", value: "Panoramic" },
  { key: "Bitewing", value: "Bitewing" },
  { key: "Periapical", value: "Periapical" },
  { key: "CBCT", value: "CBCT" },
  { key: "Other", value: "Other" },
];

function SecureXRayImage({ xrayId, altText }) {
  const { t } = useLanguage();
  const { data: imageUrl, isLoading, isError } = useSecureImage(xrayId);
  const [imgFailed, setImgFailed] = React.useState(false);

  if (isLoading) {
    return (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
        <div style={{ width: 24, height: 24, border: "2px solid var(--border-color)", borderTopColor: "var(--primary)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
      </div>
    );
  }

  if (isError || !imageUrl || imgFailed) {
    return (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--danger)", fontSize: 12 }}>
        {t("Failed to load")}
      </div>
    );
  }

  return (
    <img
      src={imageUrl}
      alt={altText}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
      loading="lazy"
      onError={() => setImgFailed(true)}
    />
  );
}

export default function PatientXRays({ patientId }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { data: xrays = [], isLoading } = usePatientXraysList(patientId);

  const xrayTypeOptions = BASE_XRAY_TYPES.map((type) => ({
    label: t(type.key),
    value: type.value,
  }));

  const [isUploading, setIsUploading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedXray, setSelectedXray] = useState(null);

  // Form state
  const [file, setFile] = useState(null);
  const [xrayType, setXrayType] = useState("Panoramic");
  const [dateTaken, setDateTaken] = useState(new Date().toISOString().split("T")[0]);
  const [notes, setNotes] = useState("");
  const fileInputRef = useRef(null);

  const getToken = () => sessionStorage.getItem("dental_token");

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      toast.error(t("Please select a file"));
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("xrayType", xrayType);
    formData.append("dateTaken", dateTaken);
    formData.append("notes", notes);

    try {
      const res = await fetch(`/api/patients/${patientId}/xrays`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      const data = await res.json();

      if (res.ok) {
        toast.success(t("X-Ray uploaded successfully"));
        queryClient.invalidateQueries(['patient-xrays', patientId]);
        closeModal();
      } else {
        toast.error(data.error || t("Upload failed"));
      }
    } catch (err) {
      toast.error(t("An error occurred during upload"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (xrayId) => {
    try {
      const res = await fetch(`/api/patients/${patientId}/xrays/${xrayId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (res.ok) {
        toast.success(t("X-Ray deleted"));
        queryClient.invalidateQueries(['patient-xrays', patientId]);
        setSelectedXray(null);
      } else {
        const data = await res.json();
        toast.error(data.error || t("Failed to delete X-Ray"));
      }
    } catch (err) {
      toast.error(t("An error occurred"));
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setFile(null);
    setNotes("");
    setXrayType("Panoramic");
    setDateTaken(new Date().toISOString().split("T")[0]);
  };

  const openInViewer = (xray) => {
    const url = `/xray-viewer?id=${xray.id}`;
    window.open(url, "_blank");
  };

  if (isLoading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 250, color: "var(--text-muted)" }}>
        {t("Loading X-Rays...")}
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("X-Rays")}</h2>
        <Button onClick={() => setIsModalOpen(true)}>{t("+ Add X-Ray")}</Button>
      </div>

      {/* Empty State */}
      {xrays.length === 0 ? (
        <div style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          padding: 48, backgroundColor: "var(--bg-app)", borderRadius: "var(--radius-lg)",
          border: "2px dashed var(--border-color)",
        }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}><CustomToothIcon className="h-5 w-5 inline-block" /></div>
          <h3 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 8px", color: "var(--text-main)" }}>{t("No X-Rays Found")}</h3>
          <p style={{ fontSize: 13, color: "var(--text-muted)", textAlign: "center", maxWidth: 340, marginBottom: 20 }}>
            {t("Upload patient X-Rays to keep a complete digital record of their dental history.")}
          </p>
          <Button variant="secondary" onClick={() => setIsModalOpen(true)}>{t("Upload First X-Ray")}</Button>
        </div>
      ) : (
        /* Gallery Grid */
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
          gap: 20,
        }}>
          {xrays.map((xray) => (
            <div
              key={xray.id}
              onClick={() => openInViewer(xray)}
              style={{
                backgroundColor: "var(--bg-card)",
                border: "1px solid var(--border-color)",
                borderRadius: "var(--radius-lg)",
                overflow: "hidden",
                cursor: "pointer",
                transition: "all 0.2s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "var(--primary)";
                e.currentTarget.style.boxShadow = "var(--shadow-md)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "var(--border-color)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <div style={{
                aspectRatio: "4/3",
                backgroundColor: "#0B1120",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}>
                <SecureXRayImage xrayId={xray.id} altText={xray.xray_type} />
              </div>
              <div style={{ padding: "12px 14px", borderTop: "1px solid var(--border-color)" }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: "var(--text-main)" }}>{t(xray.xray_type)}</div>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
                  {new Date(xray.date_taken).toLocaleDateString()}
                </div>
                {xray.notes && (
                  <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 6, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {xray.notes}
                  </div>
                )}
              </div>
              {/* Delete button */}
              <div style={{ padding: "0 14px 12px", display: "flex", gap: 8 }}>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm(t("Delete this X-Ray? This cannot be undone."))) {
                      handleDelete(xray.id);
                    }
                  }}
                  style={{
                    padding: "5px 10px", fontSize: 11, fontWeight: 600,
                    backgroundColor: "transparent", color: "var(--danger)",
                    border: "1px solid var(--danger)", borderRadius: 6, cursor: "pointer",
                  }}
                >
                  {t("Delete")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      {isModalOpen && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 50,
          display: "flex", alignItems: "center", justifyContent: "center",
          backgroundColor: "rgba(0,0,0,0.5)", backdropFilter: "blur(4px)",
          padding: 16,
        }}>
          <div style={{
            backgroundColor: "var(--bg-card)",
            borderRadius: "var(--radius-lg)",
            boxShadow: "var(--shadow-lg)",
            width: "100%", maxWidth: 440,
            border: "1px solid var(--border-color)",
          }}>
            {/* Modal Header */}
            <div style={{
              padding: "16px 24px",
              borderBottom: "1px solid var(--border-color)",
              display: "flex", justifyContent: "space-between", alignItems: "center",
            }}>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>{t("Upload X-Ray")}</h3>
              <button onClick={closeModal} style={{ background: "none", border: "none", fontSize: 20, color: "var(--text-muted)", cursor: "pointer" }}>×</button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleUpload} style={{ padding: 24 }}>
              {/* File Dropzone */}
              <div
                style={{
                  border: `2px dashed ${file ? "var(--primary)" : "var(--border-color)"}`,
                  borderRadius: "var(--radius-md)",
                  padding: 24,
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                  cursor: "pointer",
                  backgroundColor: file ? "var(--primary-bg)" : "var(--bg-app)",
                  marginBottom: 16,
                  transition: "all 0.2s ease",
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  ref={fileInputRef}
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      setFile(e.target.files[0]);
                    }
                  }}
                />
                {file ? (
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 28, marginBottom: 6 }}><File className="h-5 w-5 inline-block" /></div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)" }}>{file.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>{(file.size / 1024 / 1024).toFixed(2)} {t("MB")}</div>
                  </div>
                ) : (
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 28, marginBottom: 6 }}><Folder className="h-5 w-5 inline-block" /></div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: "var(--text-main)" }}>{t("Click or drag file here")}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 4 }}>{t("Supports JPG, PNG, WEBP")}</div>
                  </div>
                )}
              </div>

              <Select
                label={t("X-Ray Type")}
                value={xrayType}
                onChange={(e) => setXrayType(e.target.value)}
                required
                options={xrayTypeOptions}
              />

              <Input
                label={t("Date Taken")}
                type="date"
                value={dateTaken}
                onChange={(e) => setDateTaken(e.target.value)}
                required
              />

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: "block", marginBottom: 6, fontSize: 13, fontWeight: 500, color: "var(--text-secondary)" }}>
                  {t("Notes (Optional)")}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t("Add any relevant notes...")}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--input-border)",
                    backgroundColor: "var(--bg-app)",
                    color: "var(--text-main)",
                    fontSize: 14,
                    resize: "vertical",
                    height: 80,
                    fontFamily: "Inter, sans-serif",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, paddingTop: 8 }}>
                <Button variant="ghost" onClick={closeModal}>{t("Cancel")}</Button>
                <Button type="submit" disabled={isUploading || !file}>
                  {isUploading ? t("Uploading...") : t("Save X-Ray")}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
