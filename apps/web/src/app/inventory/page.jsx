"use client";
import { useState, useEffect, useCallback } from "react";
import { Package, Search, AlertTriangle, Mailbox, Clock } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";

export default function InventoryPage() {
  const { t } = useLanguage();
  const money = useCurrency();
  const [data, setData] = useState({
    items: [],
    categories: [],
    low_stock_count: 0,
    expiring_count: 0,
  });
  const [search, setSearch] = useState("");
  const [filterLow, setFilterLow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const emptyForm = {
    name: "",
    sku: "",
    category_id: "",
    description: "",
    quantity: 0,
    unit: "piece",
    min_quantity: 0,
    unit_cost: 0,
    expiry_date: "",
    location: "",
    cabinet_label: "",
    supplier_name: "",
  };
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = sessionStorage.getItem("dental_token");
      const params = new URLSearchParams({
        search,
        ...(filterLow ? { low_stock: "true" } : {}),
      });
      const res = await fetch(`/api/inventory?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch (e) {
      setError("Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, [search, filterLow]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = editItem ? `/api/inventory/${editItem.id}` : "/api/inventory";
      const method = editItem ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error);
        setSaving(false);
        return;
      }
      setShowForm(false);
      setEditItem(null);
      setForm(emptyForm);
      load();
    } catch (e) {
      setError("Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (item) => {
    setEditItem(item);
    setForm({
      name: item.name,
      sku: item.sku || "",
      category_id: item.category_id || "",
      description: item.description || "",
      quantity: item.quantity,
      unit: item.unit,
      min_quantity: item.min_quantity,
      unit_cost: item.unit_cost,
      expiry_date: item.expiry_date ? item.expiry_date.slice(0, 10) : "",
      location: item.location || "",
      cabinet_label: item.cabinet_label || "",
      supplier_name: item.supplier_name || "",
    });
    setShowForm(true);
  };

  const isLow = (item) =>
    parseFloat(item.quantity) <= parseFloat(item.min_quantity);
  const isExpiring = (item) =>
    item.expiry_date &&
    new Date(item.expiry_date) <= new Date(Date.now() + 30 * 86400000);

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen" style={{ fontFamily: "Inter, sans-serif" }}>
        {/* Header */}
        <div
          className="mobile-flex-wrap mobile-gap-3"
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: 20,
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
              {t("Inventory")}
            </h1>
            <p style={{ color: "var(--text-secondary)", fontSize: 14, margin: "4px 0 0" }}>
              {data.items.length} {t("items")}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              setEditItem(null);
              setForm(emptyForm);
              setShowForm(true);
            }}
          >
            + {t("Add Item")}
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
          {[
            {
              label: t("Total Items"),
              value: data.items.length,
              color: "var(--primary)",
              icon: Package,
            },
            {
              label: t("Low Stock"),
              value: data.low_stock_count,
              color: "var(--danger)",
              icon: AlertTriangle,
            },
            {
              label: t("Expiring (30d)"),
              value: data.expiring_count,
              color: "var(--warning)",
              icon: Clock,
            },
          ].map((s) => (
            <div
              key={s.label}
              style={{
                backgroundColor: "var(--bg-surface)",
                border: "1px solid var(--border-color)",
                borderRadius: 10,
                padding: "14px 18px",
                display: "flex",
                alignItems: "center",
                gap: 12,
              }}
            >
              <span style={{ fontSize: 22 }}>
                {typeof s.icon === 'function' || (s.icon && typeof s.icon === 'object') ? <s.icon className="h-5 w-5" /> : s.icon}
              </span>
              <div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: s.color,
                    letterSpacing: "-0.02em",
                  }}
                >
                  {s.value}
                </div>
                <div
                  style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}
                >
                  {s.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Search & Filters */}
        <div
          style={{
            display: "flex",
            gap: 10,
            marginBottom: 16,
            flexWrap: "wrap",
          }}
        >
          <div
            className="mobile-full"
            style={{
              flex: 1,
              width: "100%",
              backgroundColor: "var(--bg-surface)",
              border: "1px solid var(--border-color)",
              borderRadius: 8,
              padding: "9px 14px",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search by name, SKU, cabinet label, or location...")}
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
          <button
            onClick={() => setFilterLow((f) => !f)}
            style={{
              padding: "9px 16px",
              border: `1px solid ${filterLow ? "var(--danger)" : "var(--border-color)"}`,
              borderRadius: 8,
              backgroundColor: filterLow ? "var(--danger-bg)" : "var(--bg-surface)",
              color: filterLow ? "var(--danger)" : "var(--text-main)",
              fontSize: 13,
              fontWeight: 500,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <AlertTriangle className="h-4 w-4" />
            {t("Low Stock Only")}
          </button>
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
            <table className="responsive-table w-full border-collapse text-sm">
              <thead>
                <tr
                  style={{
                    backgroundColor: "var(--bg-app)",
                    borderBottom: "1px solid var(--border-color)",
                  }}
                >
                  {[
                    "Item Name",
                    "Cabinet",
                    "Location",
                    "Category",
                    "Stock",
                    "Min. Stock",
                    "Unit Cost",
                    "Expiry",
                    "Status",
                    "Actions",
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "11px 14px",
                        textAlign: ["Stock", "Min. Stock", "Unit Cost", "Actions"].includes(h) ? "end" : "start",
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
                      colSpan={10}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      {t("Loading...")}
                    </td>
                  </tr>
                ) : data.items.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      style={{
                        textAlign: "center",
                        padding: 40,
                        color: "var(--text-muted)",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                        <Package className="h-8 w-8 text-muted-foreground" />
                        <span>{search
                          ? t("No inventory items found for your search.")
                          : t("No inventory items found.")}</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  data.items.map((item, i) => {
                    const low = isLow(item);
                    const exp = isExpiring(item);
                    return (
                      <tr
                        key={item.id}
                        style={{
                          borderBottom:
                            i < data.items.length - 1
                              ? "1px solid var(--bg-subtle)"
                              : "none",
                          backgroundColor: low ? "var(--bg-surface)BEB" : "transparent",
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.backgroundColor = low
                            ? "var(--warning-bg)"
                            : "var(--bg-app)")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.backgroundColor = low
                            ? "var(--bg-surface)BEB"
                            : "transparent")
                        }
                      >
                        <td data-label="Item Name" style={{ padding: "11px 14px", textAlign: "start" }}>
                          <div style={{ fontWeight: 600, color: "var(--text-main)" }}>
                            {item.name}
                          </div>
                          {item.sku && (
                            <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                              SKU: <bdi dir="ltr">{item.sku}</bdi>
                            </div>
                          )}
                        </td>
                        <td data-label="Cabinet" style={{ padding: "11px 14px", textAlign: "start" }}>
                          {item.cabinet_label && (
                            <span
                              style={{
                                backgroundColor: "var(--bg-subtle)",
                                color: "var(--text-main)",
                                fontSize: 12,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 6,
                                border: "1px solid var(--border-color)",
                                fontFamily: "monospace",
                              }}
                            >
                              <bdi dir="ltr">{item.cabinet_label}</bdi>
                            </span>
                          )}
                        </td>
                        <td data-label="Location"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontSize: 13,
                            textAlign: "start",
                          }}
                        >
                          {item.location || "—"}
                        </td>
                        <td data-label="Category"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontSize: 13,
                            textAlign: "start",
                          }}
                        >
                          {item.category_name || "—"}
                        </td>
                        <td data-label="Stock" style={{ padding: "11px 14px", textAlign: "end" }}>
                          <span
                            style={{
                              fontWeight: 700,
                              fontSize: 16,
                              color: low ? "var(--danger)" : "var(--text-main)",
                            }}
                          >
                            {item.quantity}
                          </span>
                          <span
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              marginInlineStart: 4,
                            }}
                          >
                            {item.unit}
                          </span>
                        </td>
                        <td data-label="Min. Stock"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontSize: 13,
                            textAlign: "end",
                          }}
                        >
                          {item.min_quantity} {item.unit}
                        </td>
                        <td data-label="Unit Cost"
                          style={{
                            padding: "11px 14px",
                            color: "var(--text-secondary)",
                            fontSize: 13,
                            textAlign: "end",
                          }}
                        >
                          {money.format(item.unit_cost)}
                        </td>
                        <td data-label="Expiry"
                          style={{
                            padding: "11px 14px",
                            color: exp ? "var(--danger)" : "var(--text-secondary)",
                            fontSize: 13,
                            fontWeight: exp ? 600 : 400,
                            textAlign: "start",
                          }}
                        >
                          {item.expiry_date
                            ? new Date(item.expiry_date).toLocaleDateString(
                                "en",
                              )
                            : "—"}
                        </td>
                        <td data-label="Status" style={{ padding: "11px 14px", textAlign: "start" }}>
                          {low ? (
                            <span
                              style={{
                                backgroundColor: "var(--danger-bg)",
                                color: "var(--danger)",
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 999,
                                border: "1px solid var(--danger-border)",
                              }}
                            >
                              {t("LOW STOCK")}
                            </span>
                          ) : exp ? (
                            <span
                              style={{
                                backgroundColor: "var(--bg-surface)BEB",
                                color: "#D97706",
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 999,
                                border: "1px solid var(--warning-border)",
                              }}
                            >
                              {t("EXPIRING")}
                            </span>
                          ) : (
                            <span
                              style={{
                                backgroundColor: "#F0FDF4",
                                color: "#059669",
                                fontSize: 11,
                                fontWeight: 600,
                                padding: "2px 8px",
                                borderRadius: 999,
                                border: "1px solid #BBF7D0",
                              }}
                            >
                              {t("OK")}
                            </span>
                          )}
                        </td>
                        <td data-label="Actions" style={{ padding: "11px 14px", textAlign: "end" }}>
                          <button
                            onClick={() => openEdit(item)}
                            style={{
                              color: "var(--primary)",
                              border: "1px solid var(--primary-border)",
                              backgroundColor: "var(--primary-bg)",
                              borderRadius: 6,
                              padding: "4px 10px",
                              fontSize: 12,
                              cursor: "pointer",
                              fontWeight: 500,
                            }}
                          >
                            {t("Edit")}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add/Edit Modal */}
        {showForm && (
          <div className="mobile-bottom-sheet"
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
                maxWidth: 580,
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
                  {editItem ? t("Edit Item") : t("Add Inventory Item")}
                </h2>
                <button
                  onClick={() => {
                    setShowForm(false);
                    setEditItem(null);
                  }}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={ls}>{t("Item Name *")}</label>
                    <input
                      value={form.name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, name: e.target.value }))
                      }
                      required
                      style={is}
                      placeholder={t("e.g. Latex Gloves Medium")}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("SKU / Barcode")}</label>
                    <input
                      value={form.sku}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, sku: e.target.value }))
                      }
                      style={is}
                      placeholder={t("SKU-001")}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Category")}</label>
                    <select
                      value={form.category_id}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, category_id: e.target.value }))
                      }
                      style={is}
                    >
                      <option value="">{t("Select category")}</option>
                      {data.categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={ls}>{t("Cabinet Label")}</label>
                    <input
                      value={form.cabinet_label}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          cabinet_label: e.target.value,
                        }))
                      }
                      style={is}
                      placeholder={t("A-01")}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Location")}</label>
                    <input
                      value={form.location}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, location: e.target.value }))
                      }
                      style={is}
                      placeholder={t("Cabinet A")}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Current Quantity")}</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={form.quantity}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, quantity: e.target.value }))
                      }
                      style={is}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Unit")}</label>
                    <input
                      value={form.unit}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, unit: e.target.value }))
                      }
                      style={is}
                      placeholder={t("piece, box, ml, etc.")}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Min. Stock (Alert Level)")}</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={form.min_quantity}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, min_quantity: e.target.value }))
                      }
                      style={is}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Unit Cost")} ({money.currency})</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={form.unit_cost}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, unit_cost: e.target.value }))
                      }
                      style={is}
                    />
                  </div>
                  <div>
                    <label style={ls}>{t("Expiry Date")}</label>
                    <input
                      type="date"
                      value={form.expiry_date}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, expiry_date: e.target.value }))
                      }
                      style={is}
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={ls}>{t("Supplier Name")}</label>
                    <input
                      value={form.supplier_name}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          supplier_name: e.target.value,
                        }))
                      }
                      style={is}
                      placeholder={t("Supplier company name")}
                    />
                  </div>
                </div>
                {error && (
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
                    {error}
                  </div>
                )}
                <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditItem(null);
                    }}
                    style={{
                      flex: 1,
                      padding: "10px",
                      border: "1px solid var(--border-color)",
                      borderRadius: 8,
                      fontSize: 14,
                      cursor: "pointer",
                      color: "var(--text-main)",
                      backgroundColor: "var(--bg-surface)",
                    }}
                  >
                    {t("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    style={{
                      flex: 2,
                      padding: "10px",
                      backgroundColor: "var(--primary)",
                      color: "var(--bg-surface)",
                      border: "none",
                      borderRadius: 8,
                      fontSize: 14,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    {saving
                      ? t("Saving...")
                      : editItem
                        ? t("Update Item")
                        : t("Add Item")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
const ls = {
  display: "block",
  fontSize: 13,
  fontWeight: 500,
  color: "var(--text-main)",
  marginBottom: 6,
};
const is = {
  width: "100%",
  padding: "9px 12px",
  border: "1px solid var(--border-color)",
  borderRadius: 8,
  fontSize: 14,
  color: "var(--text-main)",
  outline: "none",
  boxSizing: "border-box",
  fontFamily: "Inter, sans-serif",
  backgroundColor: "var(--bg-surface)",
};
