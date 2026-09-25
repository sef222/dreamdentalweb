"use client";
import { useState, useEffect, useCallback } from "react";
import AppLayout, { hasPermission } from "@/components/AppLayout";
import { useCurrency } from "@/utils/currency";
import { useLanguage } from "@/utils/useLanguage";
import { Card, Button, Badge, Input, Select, Skeleton, EmptyState } from "@/components/ui";
import { cachedFetch, invalidateCache } from "@/utils/cache";
import { CustomToothIcon } from "../../components/CustomToothIcon";
import { Package, CircleDollarSign, Trash2 } from "lucide-react";

function TabButton({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "10px 16px",
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--primary)" : "var(--text-secondary)",
        borderBottom: `2px solid ${active ? "var(--primary)" : "transparent"}`,
        backgroundColor: "transparent",
        borderTop: "none",
        borderInlineStart: "none",
        borderInlineEnd: "none",
        cursor: "pointer",
        transition: "all 150ms",
      }}
    >
      {children}
    </button>
  );
}

// Local Input removed to use the one from ui.jsx

export default function ProceduresPage() {
  const { format } = useCurrency();
  const { language, isRTL, t } = useLanguage();
  const isArabic = language === "ar";
  const [activeTab, setActiveTab] = useState("templates");
  
  const [data, setData] = useState({
    templates: [],
    categories: [],
  });
  const [bundles, setBundles] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [pricingRules, setPricingRules] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [pricingForm, setPricingForm] = useState({ pricing_type: "", price: 0, label: "" });

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    name_ar: "",
    category_id: "",
    default_cost: 0,
    estimated_duration_minutes: 30,
    description: "",
    emoji: "🦷",
    color_tag: "var(--primary)",
    tooth_selection_support: "none",
    is_active: true,
    materials: [],
  });

  const [inventoryItems, setInventoryItems] = useState([]);

  useEffect(() => {
    fetch("/api/inventory", { headers: { Authorization: `Bearer ${sessionStorage.getItem("dental_token")}` } })
      .then(res => res.json())
      .then(d => setInventoryItems(d.items || []))
      .catch(console.error);
  }, []);

  const [showBundleForm, setShowBundleForm] = useState(false);
  const [bundleForm, setBundleForm] = useState({
    name: "",
    name_ar: "",
    description: "",
    emoji: "📦",
    discount_percent: 0,
    discount_type: "percent",
    discount_amount: 0,
    ignore_order: false,
    is_active: true,
    items: [],
  });

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const url = `/api/procedures?search=${encodeURIComponent(search)}&active_only=true`;
      const d = await cachedFetch(url, 5 * 60_000);
      if (d) setData(d);
    } catch (e) {
      console.error(e);
      setError("Failed to load templates");
    } finally {
      setLoading(false);
    }
  }, [search]);

  const loadBundles = useCallback(async () => {
    setLoading(true);
    try {
      const d = await cachedFetch("/api/procedures/bundles", 5 * 60_000);
      setBundles(d.bundles || []);
    } catch (e) {
      console.error(e);
      setError("Failed to load bundles");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPricing = useCallback(async (templateId) => {
    if (!templateId) return;
    setLoading(true);
    try {
      const url = `/api/procedures/pricing?template_id=${templateId}`;
      const d = await cachedFetch(url, 5 * 60_000);
      if (d) setPricingRules(d.pricing || []);
    } catch (e) {
      console.error(e);
      setError("Failed to load pricing");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "templates" || activeTab === "pricing") {
      loadTemplates();
    }
    if (activeTab === "bundles") loadBundles();
  }, [activeTab, loadTemplates, loadBundles]);

  useEffect(() => {
    if (activeTab === "pricing" && selectedTemplate) {
      loadPricing(selectedTemplate.id);
    }
  }, [activeTab, selectedTemplate, loadPricing]);

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = form.id ? `/api/procedures/${form.id}` : "/api/procedures";
      const method = form.id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setShowForm(false);
        invalidateCache("/api/procedures");
        invalidateCache("/api/procedures/catalog");
        loadTemplates();
      } else {
        const d = await res.json();
        setError(d.error || "Failed to save");
      }
    } catch (err) {
      setError("Failed to save template");
    }
  };

  const deleteTemplate = async (id) => {
    const message = t("Are you sure you want to delete this template?");
    if (!window.confirm(message)) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/procedures/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to delete template");
        return;
      }
      invalidateCache("/api/procedures");
      invalidateCache("/api/procedures/catalog");
      loadTemplates();
    } catch (err) {
      console.error(err);
      setError("Failed to delete template");
    }
  };

  const handleSaveBundle = async (e) => {
    e.preventDefault();
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = bundleForm.id ? `/api/procedures/bundles/${bundleForm.id}` : "/api/procedures/bundles";
      const method = bundleForm.id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bundleForm),
      });
      if (res.ok) {
        setShowBundleForm(false);
        invalidateCache("/api/procedures/bundles");
        invalidateCache("/api/procedures/catalog");
        loadBundles();
      } else {
        const d = await res.json();
        setError(d.error || "Failed to save bundle");
      }
    } catch (err) {
      setError("Failed to save bundle");
    }
  };

  const deleteBundle = async (id) => {
    const message = t("Are you sure you want to delete this bundle?");
    if (!window.confirm(message)) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/procedures/bundles/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to delete bundle");
        return;
      }
      invalidateCache("/api/procedures/bundles");
      invalidateCache("/api/procedures/catalog");
      loadBundles();
    } catch (err) {
      console.error(err);
      setError("Failed to delete bundle");
    }
  };

  const handleSavePricing = async (e) => {
    e.preventDefault();
    try {
      const token = sessionStorage.getItem("dental_token");
      const url = pricingForm.id ? `/api/procedures/pricing/${pricingForm.id}` : "/api/procedures/pricing";
      const method = pricingForm.id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...pricingForm, template_id: selectedTemplate.id }),
      });
      if (res.ok) {
        setPricingForm({ pricing_type: "", price: 0, label: "" });
        invalidateCache("/api/procedures/pricing");
        invalidateCache("/api/procedures/catalog");
        loadPricing(selectedTemplate.id);
      } else {
        const d = await res.json();
        setError(d.error || "Failed to save pricing");
      }
    } catch (err) {
      setError("Failed to save pricing");
    }
  };

  const deletePricing = async (id) => {
    if (!window.confirm(t("Delete this pricing rule?"))) return;
    try {
      const token = sessionStorage.getItem("dental_token");
      const res = await fetch(`/api/procedures/pricing/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to delete pricing rule");
        return;
      }
      invalidateCache("/api/procedures/pricing");
      invalidateCache("/api/procedures/catalog");
      loadPricing(selectedTemplate.id);
    } catch (err) {
      console.error(err);
      setError("Failed to delete pricing rule");
    }
  };

  const getCategoryName = (id) => {
    const c = data.categories.find((c) => c.id === id);
    return c ? (isArabic ? c.name_ar || c.name : c.name) : "-";
  };

  return (
    <AppLayout>
      <div className="p-4 md:p-8 min-h-screen">
        <div className="mobile-stack mobile-gap-3" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "var(--text-main)" }}>
            {t("Procedures Management")}
          </h1>
          {activeTab === "templates" && (
            <button
              onClick={() => {
                setForm({
                  name: "", name_ar: "", category_id: "", default_cost: 0,
                  estimated_duration_minutes: 30, description: "", emoji: "🦷",
                  color_tag: "var(--primary)", is_active: true
                });
                setShowForm(true);
              }}
              style={{
                backgroundColor: "var(--primary)", color: "var(--bg-surface)", border: "none",
                padding: "8px 16px", borderRadius: 8, cursor: "pointer",
                fontWeight: 500, fontSize: 14
              }}
            >
              {t("+ New Procedure")}
            </button>
          )}
        </div>

        <div className="mobile-scroll-x mobile-gap-3" style={{ borderBottom: "1px solid var(--border-color)", marginBottom: 24, display: "flex", gap: 16 }}>
          <TabButton active={activeTab === "templates"} onClick={() => setActiveTab("templates")}>
            <CustomToothIcon className="h-5 w-5 inline-block" /> {t("Templates")}
          </TabButton>
          <TabButton active={activeTab === "bundles"} onClick={() => setActiveTab("bundles")}>
            <Package className="h-5 w-5 inline-block" /> {t("Bundles")}
          </TabButton>
          <TabButton active={activeTab === "pricing"} onClick={() => setActiveTab("pricing")}>
            <CircleDollarSign className="h-5 w-5 inline-block" /> {t("Pricing")}
          </TabButton>
        </div>

        {loading && (
          <div style={{
            position: "relative",
            width: "100%",
            height: "4px",
            backgroundColor: "var(--bg-subtle)",
            overflow: "hidden",
            borderRadius: "2px",
            marginBottom: "16px",
          }}>
            <div style={{
              position: "absolute",
              top: 0,
              left: 0,
              bottom: 0,
              width: "40%",
              backgroundColor: "var(--primary)",
              borderRadius: "2px",
              animation: "bundlesLoadingAnim 1.2s ease-in-out infinite",
            }} />
            <style>{`
              @keyframes bundlesLoadingAnim {
                0% { left: -40%; width: 30%; }
                50% { left: 40%; width: 60%; }
                100% { left: 100%; width: 30%; }
              }
            `}</style>
          </div>
        )}

        {error && (
          <div style={{ backgroundColor: "var(--danger-bg)", color: "var(--danger)", padding: 12, borderRadius: 8, marginBottom: 20 }}>
            {error}
          </div>
        )}

        {/* --- TEMPLATES TAB --- */}
        {activeTab === "templates" && (
          <div>
            <Input
              type="text"
              placeholder={t("Search procedures...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              isRTL={isRTL}
            />

            {loading && data.templates.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <Skeleton height="32px" width="32px" borderRadius="50%" />
                        <div>
                          <Skeleton height="18px" width="100px" style={{ marginBottom: 4 }} />
                          <Skeleton height="12px" width="60px" />
                        </div>
                      </div>
                      <Skeleton height="12px" width="12px" borderRadius="50%" />
                    </div>
                    <Skeleton height="16px" width="80%" style={{ marginBottom: 16 }} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <Skeleton height="32px" width="50%" />
                      <Skeleton height="32px" width="50%" />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {data.templates.map(tmpl => (
                  <div key={tmpl.id} style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 12, overflow: "hidden" }}>
                        <div style={{ fontSize: 24 }}>{tmpl.emoji}</div>
                        <div style={{ overflow: "hidden" }}>
                          <div style={{ fontWeight: 600, color: "var(--text-main)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {isArabic && tmpl.name_ar ? tmpl.name_ar : tmpl.name}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{getCategoryName(tmpl.category_id)}</div>
                        </div>
                      </div>
                      <div style={{
                        width: 12, height: 12, borderRadius: "50%", backgroundColor: tmpl.color_tag || "var(--border-color)", flexShrink: 0
                      }} />
                    </div>
                    
                    <div style={{ display: "flex", gap: 16, marginBottom: 12, fontSize: 13 }}>
                      <div>
                        <span style={{ color: "var(--text-secondary)" }}>{t("Cost:")}</span>{" "}
                        <span style={{ fontWeight: 500 }}>{format(tmpl.default_cost)}</span>
                      </div>
                      <div>
                        <span style={{ color: "var(--text-secondary)" }}>{t("Duration:")}</span>{" "}
                        <span style={{ fontWeight: 500 }}>{tmpl.estimated_duration_minutes}m</span>
                      </div>
                    </div>

                    {tmpl.materials && tmpl.materials.length > 0 && (
                      <div style={{ marginBottom: 14, fontSize: 12, color: "var(--text-secondary)", backgroundColor: "var(--bg-app)", padding: "6px 10px", borderRadius: 6, lineHeight: 1.4 }}>
                        <span style={{ fontWeight: 600, color: "var(--text-main)" }}>{t("Materials")}: </span>
                        {tmpl.materials.map(m => `${m.inventory_item_name} (${m.quantity_used} ${m.unit || "unit"})`).join(", ")}
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        onClick={() => {
                          setForm(tmpl);
                          setShowForm(true);
                        }}
                        style={{ flex: 1, padding: "6px", backgroundColor: "var(--bg-subtle)", border: "1px solid var(--border-color)", borderRadius: 6, cursor: "pointer", fontSize: 13 }}
                      >
                        {t("Edit")}
                      </button>
                      <button
                        onClick={() => deleteTemplate(tmpl.id)}
                        style={{ flex: 1, padding: "6px", backgroundColor: "var(--danger-bg)", color: "var(--danger)", border: "1px solid #FCA5A5", borderRadius: 6, cursor: "pointer", fontSize: 13 }}
                      >
                        {t("Delete")}
                      </button>
                    </div>
                  </div>
                ))}
                {data.templates.length === 0 && !loading && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <EmptyState icon={<CustomToothIcon className="h-5 w-5" />} title={t("No procedures")} description={t("No procedures logged yet.")} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* --- BUNDLES TAB --- */}
        {activeTab === "bundles" && (
          <div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
              <Button onClick={() => {
                setBundleForm({ name: "", name_ar: "", description: "", emoji: "📦", discount_percent: 0, discount_type: "percent", discount_amount: 0, ignore_order: false, is_active: true, items: [] });
                setShowBundleForm(true);
              }}>{t("+ New Bundle")}</Button>
            </div>
            {loading && bundles.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                      <Skeleton height="32px" width="32px" borderRadius="50%" />
                      <Skeleton height="20px" width="60px" />
                    </div>
                    <Skeleton height="20px" width="70%" style={{ marginBottom: 8 }} />
                    <Skeleton height="14px" width="90%" style={{ marginBottom: 16 }} />
                    <Skeleton height="20px" width="50%" style={{ marginBottom: 16 }} />
                    <Skeleton height="1px" width="100%" style={{ marginBottom: 12 }} />
                    <Skeleton height="14px" width="40%" style={{ marginBottom: 8 }} />
                    <Skeleton height="14px" width="80%" style={{ marginBottom: 4 }} />
                    <Skeleton height="14px" width="65%" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {bundles.map(b => (
                  <div key={b.id} style={{ backgroundColor: "var(--bg-surface)", border: "1px solid var(--border-color)", borderRadius: 12, padding: 20 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div style={{ fontSize: 24, marginBottom: 8 }}>{b.emoji}</div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button onClick={() => {
                          setBundleForm(b);
                          setShowBundleForm(true);
                        }} style={{ background: "none", border: "none", color: "var(--text-secondary)", cursor: "pointer", fontSize: 13 }}>
                          {t("Edit")}
                        </button>
                        <button onClick={() => deleteBundle(b.id)} style={{ background: "none", border: "none", color: "var(--danger)", cursor: "pointer", fontSize: 13 }}>
                          {t("Delete")}
                        </button>
                      </div>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 16, color: "var(--text-main)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{isArabic && b.name_ar ? b.name_ar : b.name}</div>
                    <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.description}</div>
                    <div style={{ fontSize: 14, fontWeight: 500, color: "var(--primary)" }}>
                      {b.discount_type === "fixed" ? format(b.discount_amount || 0) : `${b.discount_percent}%`} Discount → {format(b.calculated_cost)}
                    </div>
                    <hr style={{ border: "none", borderTop: "1px solid var(--border-color)", margin: "12px 0" }} />
                    <div style={{ fontSize: 13 }}>
                      <div style={{ fontWeight: 500, marginBottom: 8, color: "var(--text-main)" }}>Includes:</div>
                      {(b.items || []).map(item => (
                        <div key={item.id} style={{ color: "var(--text-secondary)", marginBottom: 4, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {item.template_emoji} {item.template_name} × {Number(item.quantity || 1)}{item.is_required === false ? " (optional)" : ""}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {bundles.length === 0 && !loading && (
                  <div style={{ gridColumn: "1 / -1" }}>
                    <EmptyState icon={<Package className="h-5 w-5" />} title={t("No bundles")} description={t("No procedures logged yet.")} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* --- PRICING TAB --- */}
        {activeTab === "pricing" && (
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            <Card className="w-full lg:w-72 shrink-0 p-4">
              <h3 style={{ margin: "0 0 16px 0", fontSize: 16 }}>{t("Procedures")}</h3>
              {loading && !data.templates.length ? <Skeleton height="200px" /> : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {data.templates.map(tmpl => (
                    <div
                      key={tmpl.id}
                      onClick={() => setSelectedTemplate(tmpl)}
                      style={{
                        padding: "10px 12px", borderRadius: 8, cursor: "pointer",
                        backgroundColor: selectedTemplate?.id === tmpl.id ? "var(--primary-bg)" : "transparent",
                        color: selectedTemplate?.id === tmpl.id ? "var(--primary)" : "var(--text-main)",
                        border: `1px solid ${selectedTemplate?.id === tmpl.id ? "var(--primary)" : "transparent"}`,
                        transition: "all 0.2s",
                        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"
                      }}
                    >
                      {tmpl.emoji} {isArabic && tmpl.name_ar ? tmpl.name_ar : tmpl.name}
                    </div>
                  ))}
                </div>
              )}
            </Card>
            
            <div className="mobile-scroll-x" style={{ flex: 1, overflowX: "auto" }}>
              {selectedTemplate ? (
                <Card style={{ padding: 24 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 24 }}>
                    <h2 style={{ margin: 0, fontSize: 20 }}>
                      {selectedTemplate.emoji} {isArabic && selectedTemplate.name_ar ? selectedTemplate.name_ar : selectedTemplate.name} {t("Custom Pricing")}
                    </h2>
                  </div>
                  
                  {loading ? <Skeleton height="150px" /> : (
                    <>
                      <table className="responsive-table w-full mb-6 border-collapse" style={{ textAlign: "start" }}>
                        <thead>
                          <tr style={{ borderBottom: "1px solid var(--border-color)", color: "var(--text-muted)", fontSize: 13 }}>
                            <th style={{ padding: "12px 8px", fontWeight: 500 }}>{t("Pricing Type")}</th>
                            <th style={{ padding: "12px 8px", fontWeight: 500 }}>{t("Label / Company")}</th>
                            <th style={{ padding: "12px 8px", fontWeight: 500 }}>{t("Price")}</th>
                            <th style={{ padding: "12px 8px", fontWeight: 500 }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {pricingRules.map(pr => (
                            <tr key={pr.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                              <td data-label={t("Pricing Type")} style={{ padding: "12px 8px", fontWeight: 500 }}>{pr.pricing_type}</td>
                              <td data-label={t("Label / Company")} style={{ padding: "12px 8px", color: "var(--text-secondary)" }}>{pr.label || "-"}</td>
                              <td data-label={t("Price")} style={{ padding: "12px 8px", fontWeight: 600, color: "var(--primary)" }}>{format(pr.price)}</td>
                              <td style={{ padding: "12px 8px", textAlign: "end" }}>
                                <Button variant="ghost" onClick={() => deletePricing(pr.id)}><Trash2 className="h-5 w-5 inline-block" /></Button>
                              </td>
                            </tr>
                          ))}
                          {pricingRules.length === 0 && (
                            <tr>
                              <td colSpan={4} style={{ padding: "24px 8px", textAlign: "center", color: "var(--text-muted)" }}>
                                {t("No custom pricing configured. The default cost will be used.")}
                                <br/>(Default: {format(selectedTemplate.default_cost)})
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>

                      <div style={{ backgroundColor: "var(--bg-surface)", padding: 20, borderRadius: "var(--radius-md)" }}>
                        <h4 style={{ margin: "0 0 16px 0", fontSize: 14 }}>{t("Add New Pricing Rule")}</h4>
                        <form onSubmit={handleSavePricing} style={{ display: "flex", gap: 16, alignItems: "flex-end", flexWrap: "wrap" }}>
                          <Select
                            label={t("Type")}
                            value={pricingForm.pricing_type}
                            onChange={e => setPricingForm({...pricingForm, pricing_type: e.target.value})}
                            options={[
                              { value: "insurance", label: t("Insurance") },
                              { value: "vip", label: "VIP" },
                              { value: "discount", label: t("Special Discount") },
                            ]}
                            required
                            className="mobile-full"
                            style={{ flex: 1, width: "100%", marginBlockEnd: 0 }}
                            isRTL={isRTL}
                          />
                          <Input
                            label={t("Label")}
                            value={pricingForm.label}
                            onChange={e => setPricingForm({...pricingForm, label: e.target.value})}
                            placeholder="e.g. Bupa Class A"
                            className="mobile-full"
                            style={{ flex: 1, width: "100%", marginBlockEnd: 0 }}
                            isRTL={isRTL}
                          />
                          <Input
                            label={t("Price")}
                            type="number"
                            value={pricingForm.price}
                            onChange={e => setPricingForm({...pricingForm, price: e.target.value})}
                            required
                            style={{ width: 120, marginBlockEnd: 0 }}
                            isRTL={isRTL}
                          />
                          <Button type="submit" variant="primary">+</Button>
                        </form>
                      </div>
                    </>
                  )}
                </Card>
              ) : (
                <EmptyState 
                  icon={<CircleDollarSign className="h-5 w-5" />} 
                  title={t("Pricing Management")} 
                  description={t("Select a procedure from the sidebar to manage its custom pricing tiers.")}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <div className="mobile-bottom-sheet" style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: "rgba(0,0,0,0.5)", zIndex: 100,
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <div style={{
            backgroundColor: "var(--bg-surface)", borderRadius: 12, width: 500, maxWidth: "90%",
            maxHeight: "90vh", overflowY: "auto",
            direction: isRTL ? "rtl" : "ltr"
          }}>
            <div style={{ padding: 20, borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between" }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>{form.id ? "Edit Procedure" : "New Procedure"}</h2>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer" }}>×</button>
            </div>
            <form onSubmit={handleSaveTemplate} style={{ padding: 20 }}>
              <Input label={t("Name")} value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} required isRTL={isRTL} />
              <Input label={t("Arabic Name")} value={form.name_ar} onChange={(e) => setForm({...form, name_ar: e.target.value})} isRTL={isRTL} />
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Select
                  label={t("Category")}
                  value={form.category_id}
                  onChange={(e) => setForm({...form, category_id: e.target.value})}
                  options={data.categories.map(c => ({ value: c.id, label: isArabic && c.name_ar ? c.name_ar : c.name }))}
                  isRTL={isRTL}
                />
                <Select
                  label={t("Tooth Selection")}
                  value={form.tooth_selection_support}
                  onChange={(e) => setForm({...form, tooth_selection_support: e.target.value})}
                  options={[
                    { value: "none", label: t("None") },
                    { value: "single", label: t("Single Tooth") },
                    { value: "multiple", label: t("Multiple Teeth") },
                    { value: "quadrant", label: t("Quadrant") },
                    { value: "arch", label: t("Arch") },
                  ]}
                  isRTL={isRTL}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label={t("Cost")} type="number" value={form.default_cost} onChange={(e) => setForm({...form, default_cost: e.target.value})} isRTL={isRTL} />
                <Input label={t("Duration (min)")} type="number" value={form.estimated_duration_minutes} onChange={(e) => setForm({...form, estimated_duration_minutes: e.target.value})} isRTL={isRTL} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label="Emoji" value={form.emoji} onChange={(e) => setForm({...form, emoji: e.target.value})} isRTL={isRTL} />
                <Input label="Color Tag (Hex)" value={form.color_tag} onChange={(e) => setForm({...form, color_tag: e.target.value})} isRTL={isRTL} />
              </div>

              <Input label="Description" value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} isRTL={isRTL} />

                <div style={{ marginTop: 24, marginBottom: 24 }}>
                  <h3 style={{ fontSize: 16, marginBottom: 12 }}>Inventory Materials Used</h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {(form.materials || []).map((mat, idx) => (
                      <div key={idx} className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                        <Select
                          value={mat.inventory_item_id}
                          onChange={(e) => {
                            const newMats = [...(form.materials || [])];
                            newMats[idx].inventory_item_id = e.target.value;
                            setForm({ ...form, materials: newMats });
                          }}
                          style={{ flex: 1 }}
                          options={[
                            { value: "", label: `-- ${t("Select Material")} --` },
                            ...inventoryItems.map(item => ({
                              value: item.id,
                              label: `${item.name} (${item.unit}) - ${item.quantity} in stock`
                            }))
                          ]}
                        />
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={mat.quantity_used}
                          onChange={(e) => {
                            const newMats = [...(form.materials || [])];
                            newMats[idx].quantity_used = parseFloat(e.target.value) || 0;
                            setForm({ ...form, materials: newMats });
                          }}
                          style={{ width: 100 }}
                          placeholder="Qty"
                        />
                        <button type="button" onClick={() => {
                          const newMats = [...(form.materials || [])];
                          newMats.splice(idx, 1);
                          setForm({ ...form, materials: newMats });
                        }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16 }}><Trash2 className="h-5 w-5 inline-block" /></button>
                      </div>
                    ))}
                    <button type="button" onClick={() => {
                      setForm({ ...form, materials: [...(form.materials || []), { inventory_item_id: "", quantity_used: 1 }] });
                    }} style={{ padding: "8px 16px", borderRadius: 6, border: "1px dashed var(--border-color)", backgroundColor: "transparent", cursor: "pointer", width: "fit-content" }}>
                      + Add Material
                    </button>
                  </div>
                </div>

              <div className="mt-6 flex flex-col sm:flex-row justify-end gap-3 w-full">
                <button type="button" onClick={() => setShowForm(false)} style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid #D1D5DB", backgroundColor: "var(--bg-surface)" }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: "8px 16px", borderRadius: 6, border: "none", backgroundColor: "var(--primary)", color: "var(--bg-surface)" }}>
                  Save Template
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBundleForm && (
        <div className="mobile-bottom-sheet" style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: "rgba(0,0,0,0.5)", zIndex: 100,
          display: "flex", alignItems: "center", justifyContent: "center"
        }}>
          <div style={{
            backgroundColor: "var(--bg-surface)", borderRadius: 12, width: 600, maxWidth: "90%",
            maxHeight: "90vh", overflowY: "auto",
            direction: isRTL ? "rtl" : "ltr"
          }}>
            <div style={{ padding: 20, borderBottom: "1px solid var(--border-color)", display: "flex", justifyContent: "space-between" }}>
              <h2 style={{ margin: 0, fontSize: 18, color: "var(--text-main)" }}>{bundleForm.id ? "Edit Bundle" : "New Bundle"}</h2>
              <button onClick={() => setShowBundleForm(false)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--text-muted)" }}>×</button>
            </div>
            <form onSubmit={handleSaveBundle} style={{ padding: 20 }}>
              <Input label={isArabic ? "الاسم" : "Name"} value={bundleForm.name} onChange={(e) => setBundleForm({...bundleForm, name: e.target.value})} required isRTL={isRTL} />
              <Input label={isArabic ? "الاسم بالعربي" : "Arabic Name"} value={bundleForm.name_ar} onChange={(e) => setBundleForm({...bundleForm, name_ar: e.target.value})} isRTL={isRTL} />
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label="Emoji" value={bundleForm.emoji} onChange={(e) => setBundleForm({...bundleForm, emoji: e.target.value})} isRTL={isRTL} />
                <Select
                  label={isArabic ? "نوع الخصم" : "Discount Type"}
                  value={bundleForm.discount_type || "percent"}
                  onChange={(e) => setBundleForm({...bundleForm, discount_type: e.target.value})}
                  options={[
                    { value: "percent", label: isArabic ? "نسبة مئوية" : "Percentage" },
                    { value: "fixed", label: isArabic ? "مبلغ ثابت" : "Fixed Amount" },
                  ]}
                  isRTL={isRTL}
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input label={isArabic ? "نسبة الخصم (%)" : "Discount Percent (%)"} type="number" value={bundleForm.discount_percent} onChange={(e) => setBundleForm({...bundleForm, discount_percent: e.target.value})} isRTL={isRTL} />
                <Input label={isArabic ? "مبلغ الخصم" : "Fixed Discount Amount"} type="number" value={bundleForm.discount_amount || 0} onChange={(e) => setBundleForm({...bundleForm, discount_amount: e.target.value})} isRTL={isRTL} />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
                <input
                  type="checkbox"
                  checked={bundleForm.ignore_order === true}
                  onChange={(e) => setBundleForm({...bundleForm, ignore_order: e.target.checked})}
                />
                {isArabic ? "تجاهل ترتيب الإجراءات عند فحص الباقة" : "Ignore procedure order when checking bundle integrity"}
              </label>

              <Input label={t("Description")} value={bundleForm.description} onChange={(e) => setBundleForm({...bundleForm, description: e.target.value})} isRTL={isRTL} />

              <div style={{ marginBlockStart: 16 }}>
                <label style={{ display: "block", marginBlockEnd: 8, fontSize: 14, fontWeight: 500, color: "var(--text-secondary)" }}>
                  {t("Included Procedures")}
                </label>
                <Select
                  value=""
                  onChange={(e) => {
                    const tid = e.target.value;
                    if (!tid) return;
                    const tmpl = data.templates.find(item => item.id == tid);
                    if (tmpl) {
                      setBundleForm(prev => ({
                        ...prev,
                        items: [...prev.items, { template_id: tmpl.id, template_name: tmpl.name, template_emoji: tmpl.emoji, quantity: 1, is_required: true }]
                      }));
                    }
                  }}
                  options={[
                    { value: "", label: isArabic ? "أضف إجراء..." : "Add procedure..." },
                    ...data.templates.map(tmpl => ({ value: tmpl.id, label: `${tmpl.emoji} ${isArabic && tmpl.name_ar ? tmpl.name_ar : tmpl.name}` }))
                  ]}
                  isRTL={isRTL}
                />
                
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                  {bundleForm.items.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_90px_110px_32px] gap-2 items-start sm:items-center p-2 bg-main rounded border border-color text-main">
                      <span>{item.template_emoji} {item.template_name}</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={item.quantity || 1}
                        onChange={(e) => {
                          const nextItems = [...bundleForm.items];
                          nextItems[idx] = { ...nextItems[idx], quantity: Number(e.target.value) || 1 };
                          setBundleForm(prev => ({ ...prev, items: nextItems }));
                        }}
                        style={{ padding: "6px 8px", border: "1px solid var(--border-color)", borderRadius: 6, background: "var(--bg-surface)", color: "var(--text-main)" }}
                      />
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--text-secondary)" }}>
                        <input
                          type="checkbox"
                          checked={item.is_required !== false}
                          onChange={(e) => {
                            const nextItems = [...bundleForm.items];
                            nextItems[idx] = { ...nextItems[idx], is_required: e.target.checked };
                            setBundleForm(prev => ({ ...prev, items: nextItems }));
                          }}
                        />
                        Required
                      </label>
                      <button type="button" onClick={() => {
                        setBundleForm(prev => ({
                          ...prev,
                          items: prev.items.filter((_, i) => i !== idx)
                        }));
                      }} style={{ background: "none", border: "none", color: "var(--danger)", cursor: "pointer" }}>×</button>
                    </div>
                  ))}
                  {bundleForm.items.length === 0 && (
                    <div style={{ fontSize: 13, color: "var(--text-muted)" }}>{t("No procedures added yet")}</div>
                  )}
                </div>
              </div>

              <div className="mt-6 flex flex-col sm:flex-row justify-end gap-3 w-full">
                <button type="button" onClick={() => setShowBundleForm(false)} style={{ padding: "8px 16px", borderRadius: 6, border: "1px solid var(--border-color)", backgroundColor: "var(--bg-surface)", color: "var(--text-main)" }}>
                  Cancel
                </button>
                <button type="submit" style={{ padding: "8px 16px", borderRadius: 6, border: "none", backgroundColor: "var(--primary)", color: "var(--bg-surface)" }}>
                  Save Bundle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </AppLayout>
  );
}
