"use client";
import React, { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Button, Badge, Modal, EmptyState } from "@/components/ui";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { useTime } from "@/utils/useTime";
import { getUser, hasPermission } from "@/lib/auth";
import {
  TestTube,
  Plus,
  Link as LinkIcon,
  Unlink,
  AlertTriangle,
  Loader2,
  Calendar,
  Check,
  X,
} from "lucide-react";

const LAB_STATUS_BADGES = {
  draft: { bg: "var(--bg-surface)", border: "var(--border-color)", text: "var(--text-secondary)", label: "Draft" },
  sent: { bg: "#EFF6FF", border: "#BFDBFE", text: "#1D4ED8", label: "Sent to Lab" },
  received: { bg: "#ECFDF5", border: "#A7F3D0", text: "#059669", label: "Received in Clinic" },
  delivered: { bg: "#F0FDF4", border: "#BBF7D0", text: "#166534", label: "Delivered to Patient" },
  cancelled: { bg: "#FEF2F2", border: "#FECACA", text: "#DC2626", label: "Cancelled" },
};

export default function TreatmentPlanLabOrdersTab({
  plan,
  items = [],
  labOrders = [],
  labLinkEnabled = true,
  currentUser: propUser = null,
  onRefresh,
}) {
  const { t, isRTL } = useLanguage();
  const money = useCurrency();
  const { formatDateTime } = useTime();

  // Resolve user permissions
  const [localUser, setLocalUser] = useState(() => propUser || getUser());
  useEffect(() => {
    if (propUser) {
      setLocalUser(propUser);
    } else {
      setLocalUser(getUser());
    }
  }, [propUser]);

  const canEditLabs = useMemo(() => {
    const user = propUser || localUser;
    if (!user) return false;
    if (user.role_name === "Administrator") return true;
    const hasEditLabOrAppt =
      hasPermission(user, "edit_labs") || hasPermission(user, "edit_appointments");
    const hasViewPlan = hasPermission(user, "view_treatment_plans");
    return Boolean(hasEditLabOrAppt && hasViewPlan);
  }, [propUser, localUser]);

  // Active (non-cancelled) procedures for linking dropdowns
  const activeProcedures = useMemo(() => {
    return items.filter((p) => p.status !== "cancelled");
  }, [items]);

  // Map procedure id to name for fast lookup
  const procedureMap = useMemo(() => {
    const map = new Map();
    items.forEach((p) => {
      map.set(p.id, p);
    });
    return map;
  }, [items]);

  // -------------------------------------------------------------
  // Modals state
  // -------------------------------------------------------------
  // 1. Unlink modal
  const [showUnlinkModal, setShowUnlinkModal] = useState(false);
  const [unlinkTargetOrder, setUnlinkTargetOrder] = useState(null);
  const [isUnlinking, setIsUnlinking] = useState(false);

  // 2. New Lab Order modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newOrderForm, setNewOrderForm] = useState({
    procedure_id: "",
    item_name: "",
    lab_name: "",
    status: "sent",
    cost: "",
    patient_fee: "",
    sent_date: "",
    expected_date: "",
    notes: "",
  });

  // 3. Link Existing modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [eligibleOrders, setEligibleOrders] = useState([]);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [linkProcedureId, setLinkProcedureId] = useState("");
  const [confirmCompletedCheck, setConfirmCompletedCheck] = useState(false);
  const [conflictState, setConflictState] = useState(null);

  // -------------------------------------------------------------
  // Unlink action handler
  // -------------------------------------------------------------
  const handleConfirmUnlink = async () => {
    if (!unlinkTargetOrder) return;
    setIsUnlinking(true);
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const res = await fetch(`/api/labs/${unlinkTargetOrder.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "unlink" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || t("Failed to unlink lab order"));
      }
      toast.success(t("Lab order unlinked successfully"));
      setShowUnlinkModal(false);
      setUnlinkTargetOrder(null);
      if (onRefresh) await onRefresh();
    } catch (e) {
      toast.error(e.message || t("Failed to unlink lab order"));
    } finally {
      setIsUnlinking(false);
    }
  };

  // -------------------------------------------------------------
  // New Lab Order action handler
  // -------------------------------------------------------------
  const handleOpenNewModal = () => {
    const today = new Date().toISOString().split("T")[0];
    setNewOrderForm({
      procedure_id: "",
      item_name: "",
      lab_name: "",
      status: "sent",
      cost: "",
      patient_fee: "",
      sent_date: today,
      expected_date: "",
      notes: "",
    });
    setShowNewModal(true);
  };

  const handleCreateLabOrder = async (e) => {
    e.preventDefault();
    if (!newOrderForm.item_name || !newOrderForm.lab_name) return;
    setIsCreating(true);
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const payload = {
        patient_id: plan?.patient_id,
        treatment_plan_id: plan?.id,
        procedure_id: newOrderForm.procedure_id ? Number(newOrderForm.procedure_id) : null,
        item_name: newOrderForm.item_name.trim(),
        lab_name: newOrderForm.lab_name.trim(),
        status: newOrderForm.status || "draft",
        cost: newOrderForm.cost !== "" ? Number(newOrderForm.cost) : null,
        patient_fee: newOrderForm.patient_fee !== "" ? Number(newOrderForm.patient_fee) : null,
        sent_date: newOrderForm.sent_date || null,
        expected_date: newOrderForm.expected_date || null,
        notes: newOrderForm.notes || "",
      };
      const res = await fetch("/api/labs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || t("Failed to create lab order"));
      }
      toast.success(t("Lab order created and linked successfully"));
      setShowNewModal(false);
      if (onRefresh) await onRefresh();
    } catch (e) {
      toast.error(e.message || t("Failed to create lab order"));
    } finally {
      setIsCreating(false);
    }
  };

  // -------------------------------------------------------------
  // Link Existing action handlers
  // -------------------------------------------------------------
  const handleOpenLinkModal = async () => {
    setShowLinkModal(true);
    setSelectedOrderId(null);
    setLinkProcedureId("");
    setConfirmCompletedCheck(false);
    setConflictState(null);
    setLoadingEligible(true);
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const res = await fetch(`/api/labs?eligible_for_plan_id=${plan?.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || t("Failed to load eligible lab orders"));
      }
      const json = await res.json();
      setEligibleOrders(json.orders || json.lab_orders || []);
    } catch (e) {
      toast.error(e.message || t("Failed to load eligible lab orders"));
      setEligibleOrders([]);
    } finally {
      setLoadingEligible(false);
    }
  };

  const handleLinkOrMoveOrder = async (isMove = false) => {
    if (!selectedOrderId) return;
    setIsLinking(true);
    try {
      const token = typeof window !== "undefined" ? sessionStorage.getItem("dental_token") : null;
      const isCompletedPlan = plan?.status === "completed";
      const payload = {
        action: isMove ? "move" : "link",
        treatment_plan_id: plan?.id,
        procedure_id: linkProcedureId ? Number(linkProcedureId) : null,
        confirm_completed: isCompletedPlan ? true : undefined,
      };
      const res = await fetch(`/api/labs/${selectedOrderId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (res.status === 409) {
          const selectedOrder = eligibleOrders.find((o) => o.id === selectedOrderId);
          setConflictState({
            message: err.error || t("Lab order is already linked to another treatment plan."),
            conflictPlanId: err.conflict_plan_id || selectedOrder?.treatment_plan_id,
            planTitle: selectedOrder?.treatment_plan_title || String(err.conflict_plan_id || ""),
          });
          return;
        }
        throw new Error(err.error || (isMove ? t("Failed to move lab order") : t("Failed to link lab order")));
      }
      const msg = isMove ? t("Lab order moved successfully") : t("Lab order linked successfully");
      toast.success(msg);
      setShowLinkModal(false);
      setConflictState(null);
      if (onRefresh) await onRefresh();
    } catch (e) {
      toast.error(e.message || (isMove ? t("Failed to move lab order") : t("Failed to link lab order")));
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <div
      style={{
        backgroundColor: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        borderRadius: "var(--radius-xl, 16px)",
        padding: 24,
      }}
    >
      {/* Tab Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 20,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-main)", margin: 0 }}>
            {t("Lab Orders")} ({labOrders.length})
          </h3>
          <p style={{ color: "var(--text-secondary)", fontSize: 13, margin: "4px 0 0" }}>
            {t("Track restorations, prosthetics, and dental lab cases linked to this treatment plan.")}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {canEditLabs && (
            <>
              <Button
                variant="primary"
                icon={<Plus className="h-4 w-4" />}
                disabled={labLinkEnabled === false}
                title={labLinkEnabled === false ? t("Lab order linking is disabled.") : undefined}
                onClick={handleOpenNewModal}
              >
                {t("New Lab Order")}
              </Button>

              <Button
                variant="secondary"
                icon={<LinkIcon className="h-4 w-4" />}
                disabled={labLinkEnabled === false}
                title={labLinkEnabled === false ? t("Lab order linking is disabled.") : undefined}
                onClick={handleOpenLinkModal}
              >
                {t("Link Existing Order")}
              </Button>
            </>
          )}

          <a
            href="/labs"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "9px 18px",
              borderRadius: "var(--radius-md, 8px)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-main)",
              border: "1px solid var(--border-color)",
              textDecoration: "none",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <TestTube className="h-4 w-4" /> {t("Open Labs Module")}
          </a>
        </div>
      </div>

      {/* Main Content: Empty State or Table */}
      {labOrders.length === 0 ? (
        <EmptyState
          icon={<TestTube className="h-10 w-10 text-muted opacity-40" />}
          title={t("No lab orders linked")}
          description={t("Track restorations, prosthetics, and dental lab cases linked to this treatment plan.")}
          action={
            canEditLabs ? (
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <Button
                  variant="primary"
                  icon={<Plus className="h-4 w-4" />}
                  disabled={labLinkEnabled === false}
                  title={labLinkEnabled === false ? t("Lab order linking is disabled.") : undefined}
                  onClick={handleOpenNewModal}
                >
                  {t("New Lab Order")}
                </Button>
                <Button
                  variant="secondary"
                  icon={<LinkIcon className="h-4 w-4" />}
                  disabled={labLinkEnabled === false}
                  title={labLinkEnabled === false ? t("Lab order linking is disabled.") : undefined}
                  onClick={handleOpenLinkModal}
                >
                  {t("Link Existing Order")}
                </Button>
              </div>
            ) : null
          }
        />
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid var(--border-color)",
                  textAlign: "start",
                  color: "var(--text-muted)",
                  fontSize: 12,
                  textTransform: "uppercase",
                }}
              >
                <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Order / Restoration")}</th>
                <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Dental Lab")}</th>
                <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Linked Procedure")}</th>
                <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Doctor")}</th>
                <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Status")}</th>
                <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Patient Fee")}</th>
                <th style={{ padding: "10px 12px", textAlign: "end" }}>{t("Lab Cost")}</th>
                <th style={{ padding: "10px 12px", textAlign: "start" }}>{t("Date Created")}</th>
                {canEditLabs && (
                  <th style={{ padding: "10px 12px", textAlign: "center" }}>{t("Actions")}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {labOrders.map((lo) => {
                const badge = LAB_STATUS_BADGES[lo.status] || LAB_STATUS_BADGES.draft;
                const proc = lo.procedure_id ? procedureMap.get(lo.procedure_id) : null;
                const procedureDisplayName =
                  lo.procedure_name ||
                  (proc
                    ? `${proc.procedure_name}${proc.tooth_numbers ? ` (${t("Tooth")} #${proc.tooth_numbers})` : ""}`
                    : lo.procedure_id
                    ? `${t("Procedure")} #${lo.procedure_id}`
                    : "—");

                const hasFee = lo.patient_fee != null && lo.patient_fee !== "" && !isNaN(Number(lo.patient_fee));
                const hasCost = lo.cost != null && lo.cost !== "" && !isNaN(Number(lo.cost));

                return (
                  <tr key={lo.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                    <td style={{ padding: "12px 12px" }}>
                      <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{lo.item_name}</div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                        <bdi dir="ltr">#{lo.id}</bdi>
                      </div>
                    </td>
                    <td style={{ padding: "12px 12px", color: "var(--text-main)", fontWeight: 500 }}>
                      {lo.lab_name}
                    </td>
                    <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                      {procedureDisplayName}
                    </td>
                    <td style={{ padding: "12px 12px", color: "var(--text-secondary)" }}>
                      {lo.doctor_name || "—"}
                    </td>
                    <td style={{ padding: "12px 12px" }}>
                      <Badge
                        status={
                          lo.status === "delivered" || lo.status === "received"
                            ? "success"
                            : lo.status === "cancelled"
                            ? "danger"
                            : lo.status === "sent"
                            ? "primary"
                            : "default"
                        }
                        style={{
                          backgroundColor: badge.bg,
                          color: badge.text || badge.color,
                          borderColor: badge.border,
                        }}
                      >
                        {t(badge.label)}
                      </Badge>
                    </td>
                    <td style={{ padding: "12px 12px", fontWeight: 600, color: "var(--text-main)", textAlign: "end" }}>
                      {hasFee ? money.format(lo.patient_fee) : "-"}
                    </td>
                    <td style={{ padding: "12px 12px", color: "var(--text-secondary)", textAlign: "end" }}>
                      {hasCost ? money.format(lo.cost) : "-"}
                    </td>
                    <td style={{ padding: "12px 12px", color: "var(--text-muted)", fontSize: 12 }}>
                      {formatDateTime(lo.created_at)}
                    </td>
                    {canEditLabs && (
                      <td style={{ padding: "12px 12px", textAlign: "center" }}>
                        <button
                          type="button"
                          onClick={() => {
                            setUnlinkTargetOrder(lo);
                            setShowUnlinkModal(true);
                          }}
                          disabled={!!lo.invoice_id}
                          aria-label={t("Unlink lab order #{id} from plan", { id: lo.id })}
                          title={lo.invoice_id ? t("Cannot unlink an invoiced lab order") : t("Unlink from plan")}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "5px 10px",
                            borderRadius: "var(--radius-sm, 6px)",
                            border: "1px solid var(--border-color)",
                            backgroundColor: "transparent",
                            color: lo.invoice_id ? "var(--text-muted)" : "var(--danger)",
                            fontSize: 12,
                            fontWeight: 500,
                            cursor: lo.invoice_id ? "not-allowed" : "pointer",
                            opacity: lo.invoice_id ? 0.35 : 1,
                            transition: "all 0.15s ease",
                          }}
                        >
                          <Unlink className="h-3.5 w-3.5" />
                          <span>{t("Unlink")}</span>
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* MODAL 1: UNLINK CONFIRMATION                                 */}
      {/* ------------------------------------------------------------- */}
      <Modal
        isOpen={showUnlinkModal}
        onClose={() => {
          if (!isUnlinking) {
            setShowUnlinkModal(false);
            setUnlinkTargetOrder(null);
          }
        }}
        title={t("Unlink Lab Order")}
        description={t("Remove this lab order from the treatment plan.")}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <p style={{ margin: 0, fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6 }}>
            {t(
              "Are you sure you want to unlink lab order {orderName} (#{orderId}) from this treatment plan? The lab order will become standalone and will not be deleted.",
              {
                orderName: unlinkTargetOrder?.item_name || "",
                orderId: unlinkTargetOrder?.id || "",
              }
            )}
          </p>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
            <Button
              variant="secondary"
              onClick={() => {
                setShowUnlinkModal(false);
                setUnlinkTargetOrder(null);
              }}
              disabled={isUnlinking}
            >
              {t("Cancel")}
            </Button>
            <Button
              variant="danger"
              icon={<Unlink className="h-4 w-4" />}
              loading={isUnlinking}
              onClick={handleConfirmUnlink}
            >
              {t("Unlink Order")}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 2: NEW LAB ORDER                                       */}
      {/* ------------------------------------------------------------- */}
      <Modal
        isOpen={showNewModal}
        onClose={() => {
          if (!isCreating) setShowNewModal(false);
        }}
        title={t("New Lab Order")}
        description={t("Create a lab order linked directly to this treatment plan.")}
        size="lg"
      >
        <form onSubmit={handleCreateLabOrder} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Read-only Patient and Treatment Plan */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 12,
              padding: 12,
              backgroundColor: "var(--bg-surface)",
              borderRadius: "var(--radius-md, 8px)",
              border: "1px solid var(--border-color)",
            }}
          >
            <div>
              <span
                style={{
                  fontSize: 11,
                  textTransform: "uppercase",
                  fontWeight: 600,
                  color: "var(--text-muted)",
                  display: "block",
                }}
              >
                {t("Patient")}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)" }}>
                {plan?.patient_name || `Patient #${plan?.patient_id}`}
              </span>
            </div>
            <div>
              <span
                style={{
                  fontSize: 11,
                  textTransform: "uppercase",
                  fontWeight: 600,
                  color: "var(--text-muted)",
                  display: "block",
                }}
              >
                {t("Treatment Plan")}
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-main)" }}>
                {plan?.title}
              </span>
            </div>
          </div>

          {/* Linked Procedure Select */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--text-secondary)",
                marginBottom: 6,
              }}
            >
              {t("Linked Procedure (Optional)")}
            </label>
            <select
              value={newOrderForm.procedure_id}
              onChange={(e) => setNewOrderForm({ ...newOrderForm, procedure_id: e.target.value })}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "var(--radius-md, 8px)",
                border: "1px solid var(--border-color)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-main)",
                fontSize: 13,
              }}
            >
              <option value="">{t("No specific procedure (Plan-level)")}</option>
              {activeProcedures.map((proc) => (
                <option key={proc.id} value={proc.id}>
                  {proc.procedure_name}
                  {proc.tooth_numbers ? ` (${t("Tooth")} #${proc.tooth_numbers})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Item Name & Dental Lab */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Order / Restoration Item")} *
              </label>
              <input
                type="text"
                required
                placeholder={t("e.g. Porcelain Crown, Zirconia Bridge")}
                value={newOrderForm.item_name}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, item_name: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Dental Lab Name")} *
              </label>
              <input
                type="text"
                required
                placeholder={t("e.g. Royal Dental Lab")}
                value={newOrderForm.lab_name}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, lab_name: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
          </div>

          {/* Status, Patient Fee, Lab Cost */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Status")}
              </label>
              <select
                value={newOrderForm.status}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, status: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              >
                <option value="draft">{t("Draft")}</option>
                <option value="sent">{t("Sent to Lab")}</option>
                <option value="received">{t("Received in Clinic")}</option>
                <option value="delivered">{t("Delivered to Patient")}</option>
              </select>
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Patient Fee")}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={newOrderForm.patient_fee}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, patient_fee: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Lab Cost")}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={newOrderForm.cost}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, cost: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
          </div>

          {/* Dates: Shipped / Expected Return */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Sent Date")}
              </label>
              <input
                type="date"
                value={newOrderForm.sent_date}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, sent_date: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 6,
                }}
              >
                {t("Expected Return Date")}
              </label>
              <input
                type="date"
                value={newOrderForm.expected_date}
                onChange={(e) => setNewOrderForm({ ...newOrderForm, expected_date: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--radius-md, 8px)",
                  border: "1px solid var(--border-color)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-main)",
                  fontSize: 13,
                }}
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--text-secondary)",
                marginBottom: 6,
              }}
            >
              {t("Notes / Instructions")}
            </label>
            <textarea
              rows={2}
              value={newOrderForm.notes}
              onChange={(e) => setNewOrderForm({ ...newOrderForm, notes: e.target.value })}
              placeholder={t("Additional instructions for the dental lab...")}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "var(--radius-md, 8px)",
                border: "1px solid var(--border-color)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-main)",
                fontSize: 13,
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* Modal Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
            <Button
              variant="secondary"
              onClick={() => setShowNewModal(false)}
              disabled={isCreating}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={isCreating}
            >
              {t("Create Lab Order")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ------------------------------------------------------------- */}
      {/* MODAL 3: LINK EXISTING ORDER                                  */}
      {/* ------------------------------------------------------------- */}
      <Modal
        isOpen={showLinkModal}
        onClose={() => {
          if (!isLinking) {
            setShowLinkModal(false);
            setConflictState(null);
          }
        }}
        title={t("Link Existing Lab Order")}
        description={t("Select a lab order for this patient to link to this treatment plan.")}
        size="lg"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Completed Plan Warning */}
          {plan?.status === "completed" && (
            <div
              style={{
                padding: 12,
                borderRadius: "var(--radius-md, 8px)",
                backgroundColor: "rgba(234, 179, 8, 0.12)",
                border: "1px solid rgba(234, 179, 8, 0.3)",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#B45309" }}>
                <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  {t(
                    "This treatment plan is completed. Linking or moving a lab order requires explicit confirmation."
                  )}
                </span>
              </div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  color: "var(--text-main)",
                  cursor: "pointer",
                  marginInlineStart: 24,
                }}
              >
                <input
                  type="checkbox"
                  checked={confirmCompletedCheck}
                  onChange={(e) => setConfirmCompletedCheck(e.target.checked)}
                />
                <span>{t("Confirm linking to completed plan")}</span>
              </label>
            </div>
          )}

          {/* 409 Conflict Dialog State */}
          {conflictState && (
            <div
              style={{
                padding: 14,
                borderRadius: "var(--radius-md, 8px)",
                backgroundColor: "rgba(239, 68, 68, 0.08)",
                border: "1px solid rgba(239, 68, 68, 0.25)",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8, color: "var(--danger)" }}>
                <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>
                    {t(
                      "Order #{id} is currently linked to another plan ({planTitle}). Do you want to move it to this treatment plan?",
                      { id: selectedOrderId, planTitle: conflictState.planTitle || conflictState.conflictPlanId }
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                    {conflictState.message}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setConflictState(null)}
                >
                  {t("Cancel")}
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  loading={isLinking}
                  disabled={plan?.status === "completed" && !confirmCompletedCheck}
                  onClick={() => handleLinkOrMoveOrder(true)}
                >
                  {t("Move Order Here")}
                </Button>
              </div>
            </div>
          )}

          {/* Eligible Orders List */}
          {loadingEligible ? (
            <div style={{ textAlign: "center", padding: "32px 0", color: "var(--text-muted)" }}>
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
              <span style={{ fontSize: 13 }}>{t("Loading lab orders...")}</span>
            </div>
          ) : eligibleOrders.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "32px 0",
                color: "var(--text-muted)",
                backgroundColor: "var(--bg-surface)",
                borderRadius: "var(--radius-md, 8px)",
              }}
            >
              <TestTube className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p style={{ margin: 0, fontSize: 13, fontWeight: 500 }}>
                {t("No eligible lab orders found for this patient.")}
              </p>
            </div>
          ) : (
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--text-secondary)",
                  marginBottom: 8,
                }}
              >
                {t("Select Lab Order")} *
              </label>
              <div
                style={{
                  maxHeight: 240,
                  overflowY: "auto",
                  border: "1px solid var(--border-color)",
                  borderRadius: "var(--radius-md, 8px)",
                }}
              >
                {eligibleOrders.map((o) => {
                  const isSelected = selectedOrderId === o.id;
                  const isLinkedElsewhere = o.treatment_plan_id && o.treatment_plan_id !== plan?.id;
                  const badge = LAB_STATUS_BADGES[o.status] || LAB_STATUS_BADGES.draft;

                  return (
                    <div
                      key={o.id}
                      onClick={() => {
                        setSelectedOrderId(o.id);
                        setConflictState(null);
                      }}
                      style={{
                        padding: "10px 14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        cursor: "pointer",
                        borderBottom: "1px solid var(--border-color)",
                        backgroundColor: isSelected ? "var(--bg-surface)" : "transparent",
                        transition: "background-color 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="radio"
                          name="eligible_lab_order"
                          checked={isSelected}
                          onChange={() => {
                            setSelectedOrderId(o.id);
                            setConflictState(null);
                          }}
                        />
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                            <span style={{ fontWeight: 600, fontSize: 13, color: "var(--text-main)" }}>
                              {o.item_name}
                            </span>
                            <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              <bdi dir="ltr">#{o.id}</bdi>
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 2 }}>
                            {o.lab_name}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {isLinkedElsewhere && (
                          <span
                            style={{
                              fontSize: 11,
                              padding: "2px 6px",
                              borderRadius: 4,
                              backgroundColor: "rgba(234, 179, 8, 0.15)",
                              color: "#B45309",
                              fontWeight: 500,
                            }}
                          >
                            {t("Currently linked to Plan #{planId}: {planTitle}", {
                              planId: o.treatment_plan_id,
                              planTitle: o.treatment_plan_title || "",
                            })}
                          </span>
                        )}
                        <Badge
                          status={
                            o.status === "delivered" || o.status === "received"
                              ? "success"
                              : o.status === "cancelled"
                              ? "danger"
                              : o.status === "sent"
                              ? "primary"
                              : "default"
                          }
                          style={{
                            backgroundColor: badge.bg,
                            color: badge.text || badge.color,
                            borderColor: badge.border,
                            fontSize: 11,
                          }}
                        >
                          {t(badge.label)}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Procedure Link */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--text-secondary)",
                marginBottom: 6,
              }}
            >
              {t("Linked Procedure (Optional)")}
            </label>
            <select
              value={linkProcedureId}
              onChange={(e) => setLinkProcedureId(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "var(--radius-md, 8px)",
                border: "1px solid var(--border-color)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-main)",
                fontSize: 13,
              }}
            >
              <option value="">{t("No specific procedure (Plan-level)")}</option>
              {activeProcedures.map((proc) => (
                <option key={proc.id} value={proc.id}>
                  {proc.procedure_name}
                  {proc.tooth_numbers ? ` (${t("Tooth")} #${proc.tooth_numbers})` : ""}
                </option>
              ))}
            </select>
          </div>

          {/* Modal Actions */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
            <Button
              variant="secondary"
              onClick={() => {
                setShowLinkModal(false);
                setConflictState(null);
              }}
              disabled={isLinking}
            >
              {t("Cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={
                !selectedOrderId ||
                isLinking ||
                (plan?.status === "completed" && !confirmCompletedCheck)
              }
              loading={isLinking}
              onClick={() => {
                const selected = eligibleOrders.find((o) => o.id === selectedOrderId);
                if (selected?.treatment_plan_id && selected.treatment_plan_id !== plan?.id) {
                  // Prompt move or execute move
                  handleLinkOrMoveOrder(true);
                } else {
                  handleLinkOrMoveOrder(false);
                }
              }}
            >
              {eligibleOrders.find((o) => o.id === selectedOrderId)?.treatment_plan_id &&
              eligibleOrders.find((o) => o.id === selectedOrderId)?.treatment_plan_id !== plan?.id
                ? t("Move Order Here")
                : t("Link Order")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
