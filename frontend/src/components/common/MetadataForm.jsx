// frontend/src/components/common/MetadataForm.jsx
import React, { useMemo, useEffect, useState } from "react";
import SearchableSelect from "./SearchableSelect";

const INITIATION_OPTIONS = {
  Internal: ["Merchandiser", "BDM", "MD", "Cloning"],
  Customer: ["Brief", "Cloning"],
};

const GRADE_OPTIONS = ["Easy", "Medium", "Hard"];

const ASSET_SLOTS = [
  { key: "side_view", label: "Side View", icon: "📐" },
  { key: "three_d", label: "3D View", icon: "🔮" },
  { key: "coral_view", label: "Coral", icon: "📄" },
  { key: "cad", label: "CAD (.3dm)", icon: "💻" },
  { key: "final_photo", label: "Final Photo", icon: "📸" },
];

export function getTodayDateString() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function formatAutoSketchNumber({
  sketchDate,
  mainCategory,
  firstCategory,
  diamondWeight,
  nextSerial,
  dropdowns,
}) {
  const year = sketchDate
    ? parseInt(sketchDate.split("-")[0], 10)
    : new Date().getFullYear();
  const yearOffset = year - 2024;
  const yearChar = String.fromCharCode(Math.max(65, 90 - yearOffset));

  const prodCode = dropdowns?.main_category_codes?.[mainCategory] || "";
  const salesCode =
    firstCategory && mainCategory
      ? dropdowns?.category_codes?.[mainCategory]?.[firstCategory] || ""
      : "";

  const serialStr = String(nextSerial || 1).padStart(5, "0");
  const parsedDia = parseFloat(diamondWeight);
  const diaStr = !isNaN(parsedDia)
    ? String(Math.round(parsedDia * 100)).padStart(3, "0")
    : "000";

  return `SM LD ${yearChar}${prodCode}${serialStr}-${diaStr}${salesCode}`;
}

export function getInitialMetadataForm(defaultMainCategory = "") {
  return {
    sketch_number: "",
    auto_generate_sketch: true,
    sketch_date: getTodayDateString(),
    grade: "",
    style_number: "",
    initiation_type: "Internal",
    initiation_trigger: "",
    creative_designer: "",
    concept_designer_1: "",
    concept_designer_2: "",
    main_category: defaultMainCategory,
    categories: [],
    subcategory_1: [],
    subcategory_2: [],
    metal_type: "",
    metal_weight: "",
    diamond_type: "",
    diamond_weight: "",
    setting_type: "",
    shapes: [],
    cuts: [],
    colour_stones: [],
    total_weight_designer_1: "",
    total_weight_designer_2: "",
    customer_number: "",
    market: "",
    is_exclusive: false,
    collection: "",
    remarks: "",
    assets: {
      side_view: false,
      three_d: false,
      coral_view: false,
      cad: false,
      final_photo: false,
    },
  };
}

/** Reusable button-chip picker for single-select and multi-select fields. */
function ChipGroup({
  label,
  options = [],
  selected,
  onSelect,
  tone = "blue",
  size = "sm",
  maxHeight = "",
  pill = false,
  badge = "",
}) {
  const isSelected = (opt) =>
    Array.isArray(selected) ? selected.includes(opt) : selected === opt;

  const activeStyle =
    tone === "rose"
      ? "bg-rose-50 border-rose-300 text-rose-600 font-bold"
      : "bg-blue-600 border-blue-600 text-white shadow-xs";

  const sizeStyle =
    size === "xs"
      ? "px-1.5 py-0.5 text-[9px]"
      : "px-2 py-0.5 text-[10px]";

  return (
    <div>
      {label && (
        <div className="flex justify-between items-center mb-1">
          <label className="text-[10px] font-bold text-slate-700">{label}</label>
          {badge && <span className="text-[9px] text-slate-400">{badge}</span>}
        </div>
      )}
      <div className={`flex flex-wrap gap-1 ${maxHeight}`}>
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onSelect(opt)}
            className={`${sizeStyle} ${pill ? "rounded-full" : "rounded"} font-semibold border transition ${
              isSelected(opt)
                ? activeStyle
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}

const DESIGNER_ROLES = [
  { key: "creative_designer", short: "CR", label: "Creative" },
  { key: "concept_designer_1", short: "CON1", label: "Concept 1" },
  { key: "concept_designer_2", short: "CON2", label: "Concept 2" },
  { key: "total_weight_designer_1", short: "TWT1", label: "Total Wt 1" },
  { key: "total_weight_designer_2", short: "TWT2", label: "Total Wt 2" },
];

function DesignerRolePicker({ designers = [], formData, setFormData, roles = DESIGNER_ROLES }) {
  const [activeRole, setActiveRole] = useState(roles[0]?.key || "creative_designer");

  useEffect(() => {
    if (!roles.some((r) => r.key === activeRole)) {
      setActiveRole(roles[0]?.key || "creative_designer");
    }
  }, [roles, activeRole]);

  const handleAssign = (code) => {
    setFormData((prev) => ({
      ...prev,
      [activeRole]: prev[activeRole] === code ? "" : code,
    }));
  };

  const clearRole = (roleKey, e) => {
    e.stopPropagation();
    setFormData((prev) => ({ ...prev, [roleKey]: "" }));
  };

  const getAssignedBadges = (code) =>
    roles.filter((r) => formData[r.key] === code).map((r) => r.short);

  return (
    <div className="space-y-2">
      {/* Top Row: Role Pills */}
      <div className="flex flex-wrap gap-1.5">
        {roles.map((r) => {
          const isCurrent = activeRole === r.key;
          const val = formData[r.key] || "";
          return (
            <button
              key={r.key}
              type="button"
              onClick={() => setActiveRole(r.key)}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition ${
                isCurrent
                  ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                  : val
                  ? "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
                  : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>{r.short}:</span>
              <span className="font-mono">{val || "—"}</span>
              {val && (
                <span
                  onClick={(e) => clearRole(r.key, e)}
                  className={`ml-0.5 px-1 rounded hover:bg-black/15 cursor-pointer ${
                    isCurrent ? "text-white" : "text-slate-500"
                  }`}
                >
                  ×
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Grid: All Active Designer Short Codes */}
      <div className="flex flex-wrap gap-1 p-2 rounded-lg bg-slate-50 border border-slate-200">
        {designers.length === 0 ? (
          <span className="text-[10px] text-slate-400">No active designers found.</span>
        ) : (
          designers.map((code) => {
            const badges = getAssignedBadges(code);
            const isActiveSelected = formData[activeRole] === code;
            return (
              <button
                key={code}
                type="button"
                onClick={() => handleAssign(code)}
                className={`px-2 py-1 rounded border text-[10px] font-mono font-bold flex items-center gap-1 transition ${
                  isActiveSelected
                    ? "bg-blue-600 border-blue-600 text-white shadow-xs"
                    : badges.length > 0
                    ? "bg-white border-blue-300 text-blue-700"
                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                }`}
              >
                <span>{code}</span>
                {badges.map((b) => (
                  <span
                    key={b}
                    className={`px-1 rounded text-[8px] font-sans font-bold ${
                      isActiveSelected
                        ? "bg-white/25 text-white"
                        : "bg-blue-100 text-blue-700"
                    }`}
                  >
                    {b}
                  </span>
                ))}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function MetadataForm({
  formData,
  setFormData,
  dropdowns,
  nextSerial = 1,
  isEditMode = false,
  mode = "daily",
}) {
  const cascade = dropdowns?.cascade || {};
  const isBacklog = mode === "backlog" && !isEditMode;

  const selectableDesigners = useMemo(() => {
    const active = dropdowns?.active_designers || dropdowns?.designers || [];
    if (!isEditMode) return active;
    // In Edit mode, keep any already-assigned Inactive designer visible
    const assigned = [
      formData.creative_designer,
      formData.concept_designer_1,
      formData.concept_designer_2,
      formData.total_weight_designer_1,
      formData.total_weight_designer_2,
    ].filter(Boolean);
    return Array.from(new Set([...active, ...assigned]));
  }, [dropdowns, isEditMode, formData]);

  const selectedCustomerObj = useMemo(() => {
    if (!formData.customer_number) return null;
    return (
      (dropdowns?.customers || []).find(
        (c) => c.customer_number === formData.customer_number
      ) || null
    );
  }, [dropdowns?.customers, formData.customer_number]);

  useEffect(() => {
    if (isEditMode || !formData.auto_generate_sketch) return;
    const generated = formatAutoSketchNumber({
      sketchDate: formData.sketch_date,
      mainCategory: formData.main_category,
      firstCategory: formData.categories?.[0] || "",
      diamondWeight: formData.diamond_weight,
      nextSerial,
      dropdowns,
    });
    if (formData.sketch_number !== generated) {
      setFormData((prev) => ({ ...prev, sketch_number: generated }));
    }
  }, [
    isEditMode,
    formData.auto_generate_sketch,
    formData.sketch_date,
    formData.main_category,
    formData.categories,
    formData.diamond_weight,
    nextSerial,
    dropdowns,
  ]);

  const availableCategories = useMemo(
    () => Object.keys(cascade[formData.main_category] || {}),
    [cascade, formData.main_category]
  );

  const availableSub1 = useMemo(() => {
    const list = [];
    (formData.categories || []).forEach((cat) => {
      (cascade[formData.main_category]?.[cat]?.sub1 || []).forEach((item) => {
        if (!list.includes(item)) list.push(item);
      });
    });
    return list;
  }, [cascade, formData.main_category, formData.categories]);

  const availableSub2 = useMemo(() => {
    const list = [];
    (formData.categories || []).forEach((cat) => {
      (cascade[formData.main_category]?.[cat]?.sub2 || []).forEach((item) => {
        if (!list.includes(item)) list.push(item);
      });
    });
    return list;
  }, [cascade, formData.main_category, formData.categories]);

  const setField = (key, value) =>
    setFormData((prev) => ({ ...prev, [key]: value }));

  const toggleSingle = (key, value) =>
    setFormData((prev) => ({ ...prev, [key]: prev[key] === value ? "" : value }));

  const toggleMulti = (key, value, max = null) => {
    setFormData((prev) => {
      const current = prev[key] || [];
      if (current.includes(value)) {
        return { ...prev, [key]: current.filter((item) => item !== value) };
      }
      if (max !== null && current.length >= max) return prev;
      return { ...prev, [key]: [...current, value] };
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
      {/* ════════════ COLUMN 1 (LEFT) ════════════ */}
      <div className="space-y-3">
        {/* 1. Identity, Date, Grade & Designers */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
            {isBacklog
              ? "1. Identity, Date & Concept Designer"
              : "1. Identity, Date, Grade & Designers"}
          </span>

          {/* Backlog: Sketch Number & Date side by side */}
          {isBacklog ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] font-bold text-slate-700">
                    Sketch Number <span className="text-rose-500">*</span>
                  </label>
                  {!isEditMode && !formData.auto_generate_sketch && (
                    <button
                      type="button"
                      onClick={() => setField("auto_generate_sketch", true)}
                      className="text-[9px] font-bold text-blue-600 hover:underline"
                    >
                      ↺ Reset Auto
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={formData.sketch_number}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      sketch_number: e.target.value,
                      auto_generate_sketch: false,
                    }))
                  }
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-slate-800 outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  Sketch Date
                </label>
                <input
                  type="date"
                  value={formData.sketch_date || getTodayDateString()}
                  onChange={(e) => setField("sketch_date", e.target.value)}
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-600"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <label className="text-[10px] font-bold text-slate-700">
                      Sketch Number <span className="text-rose-500">*</span>
                    </label>
                    {!isEditMode && !formData.auto_generate_sketch && (
                      <button
                        type="button"
                        onClick={() => setField("auto_generate_sketch", true)}
                        className="text-[9px] font-bold text-blue-600 hover:underline"
                      >
                        ↺ Reset Auto
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={formData.sketch_number}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        sketch_number: e.target.value,
                        auto_generate_sketch: false,
                      }))
                    }
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-mono font-bold text-slate-800 outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                    Style Number
                  </label>
                  <input
                    type="text"
                    value={formData.style_number}
                    onChange={(e) => setField("style_number", e.target.value)}
                    placeholder="e.g. RG-10000-015 (Optional)"
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-bold text-blue-600 outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                    Sketch Date
                  </label>
                  <input
                    type="date"
                    value={formData.sketch_date || getTodayDateString()}
                    onChange={(e) => setField("sketch_date", e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-600"
                  />
                </div>

                <ChipGroup
                  label="Grade"
                  options={GRADE_OPTIONS}
                  selected={formData.grade}
                  onSelect={(g) => toggleSingle("grade", g)}
                />
              </div>
            </>
          )}

          {/* Backlog Mode: CON1 only */}
          {isBacklog ? (
            <div className="pt-1 border-t border-slate-100">
              <label className="block text-[10px] font-bold text-slate-700 mb-1">
                Concept Designer 1 (CON1)
              </label>
              <DesignerRolePicker
                designers={selectableDesigners}
                formData={formData}
                setFormData={setFormData}
                roles={DESIGNER_ROLES.filter((r) => r.key === "concept_designer_1")}
              />
            </div>
          ) : (
            <>
              <div className="pt-1 border-t border-slate-100">
                <label className="block text-[10px] font-bold text-slate-700 mb-1">
                  Initiation Trigger
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex rounded border border-slate-200 bg-slate-100 p-0.5">
                    {["Internal", "Customer"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            initiation_type: t,
                            initiation_trigger:
                              prev.initiation_type === t ? prev.initiation_trigger : "",
                          }))
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                          formData.initiation_type === t
                            ? "bg-white text-blue-600 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {t === "Internal" ? "💡 Internal" : "💼 Customer"}
                      </button>
                    ))}
                  </div>
                  <ChipGroup
                    options={INITIATION_OPTIONS[formData.initiation_type] || []}
                    selected={formData.initiation_trigger}
                    onSelect={(v) => toggleSingle("initiation_trigger", v)}
                    tone="rose"
                  />
                </div>
              </div>

              <div className="pt-1 border-t border-slate-100">
                <label className="block text-[10px] font-bold text-slate-700 mb-1">
                  Designers (Click a role, then click a code)
                </label>
                <DesignerRolePicker
                  designers={selectableDesigners}
                  formData={formData}
                  setFormData={setFormData}
                />
              </div>
            </>
          )}
        </div>

        {/* Commercial Scope & Collection Context (Below Section 1 in New Sketch / Edit Mode) */}
        {!isBacklog && (
          <>
            {/* Commercial Scope */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
                4. Commercial Scope
              </span>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <SearchableSelect
                    label="Customer Number"
                    options={dropdowns.customer_numbers || []}
                    value={formData.customer_number || ""}
                    onChange={(val) => setField("customer_number", val)}
                    placeholder="Search customer #..."
                  />
                  {selectedCustomerObj && (
                    <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                        <strong>Name:</strong> {selectedCustomerObj.customer_name || "—"}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                        <strong>Group:</strong> {selectedCustomerObj.customer_group || "—"}
                      </span>
                    </div>
                  )}
                </div>

                <ChipGroup
                  label="Market"
                  options={dropdowns.markets}
                  selected={formData.market}
                  onSelect={(m) => toggleSingle("market", m)}
                  size="xs"
                />
              </div>

              {isEditMode && (
                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setField("is_exclusive", !formData.is_exclusive)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[10px] font-bold transition ${
                      formData.is_exclusive
                        ? "bg-rose-50 border-rose-300 text-rose-600"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <span>
                      {formData.is_exclusive
                        ? `🔒 Exclusive (${formData.customer_number || "Locked"})`
                        : "🔓 Open Catalog"}
                    </span>
                    <span className="text-[8px]">
                      {formData.is_exclusive ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Collection Context & Team Notes */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
                5. Collection Context & Team Notes
              </span>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  Collection / Capsule Theme
                </label>
                <input
                  type="text"
                  value={formData.collection}
                  onChange={(e) => setField("collection", e.target.value)}
                  placeholder="e.g. Bridal Festive 2026, Summer Minimalist"
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                  Remarks / Internal Jargon & Creative Notes
                </label>
                <textarea
                  rows={2}
                  value={formData.remarks}
                  onChange={(e) => setField("remarks", e.target.value)}
                  placeholder="e.g. Hollowed shank to hit price point, bezel set center stone..."
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-600 resize-none"
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* ════════════ COLUMN 2 (RIGHT) ════════════ */}
      <div className="space-y-3">
        {/* 2. Hierarchical Classifications (Above Section 3 in both Backlog & New Sketch) */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
            2. Hierarchical Classifications
          </span>

          <ChipGroup
            label="Main Category *"
            options={dropdowns.main_categories}
            selected={formData.main_category}
            onSelect={(cat) =>
              setFormData((prev) => ({
                ...prev,
                main_category: prev.main_category === cat ? "" : cat,
                categories: [],
                subcategory_1: [],
                subcategory_2: [],
              }))
            }
          />

          <ChipGroup
            label="Category (Max 3)"
            badge={`${(formData.categories || []).length}/3`}
            options={availableCategories}
            selected={formData.categories}
            onSelect={(cat) => toggleMulti("categories", cat, 3)}
            pill
            maxHeight="max-h-20 overflow-y-auto"
          />

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
            <ChipGroup
              label="Subcategory 1"
              options={availableSub1}
              selected={formData.subcategory_1}
              onSelect={(s1) => toggleMulti("subcategory_1", s1, 3)}
              size="xs"
              pill
              maxHeight="max-h-16 overflow-y-auto"
            />
            <ChipGroup
              label="Subcategory 2"
              options={availableSub2}
              selected={formData.subcategory_2}
              onSelect={(s2) => toggleMulti("subcategory_2", s2, 3)}
              size="xs"
              pill
              maxHeight="max-h-16 overflow-y-auto"
            />
          </div>
        </div>

        {/* 3. Metal, Diamond, Gemstones & Setting Type */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
            3. Metal, Diamond, Setting & Gemstones
          </span>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <ChipGroup
                label="Metal Type"
                options={dropdowns.metals}
                selected={formData.metal_type}
                onSelect={(m) => toggleSingle("metal_type", m)}
                size="xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                Metal Wt (g)
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.metal_weight}
                onChange={(e) => setField("metal_weight", e.target.value)}
                placeholder="0.00"
                className="w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
            <div className="col-span-2">
              <ChipGroup
                label="Diamond Type"
                options={dropdowns.diamonds}
                selected={formData.diamond_type}
                onSelect={(d) => toggleSingle("diamond_type", d)}
                size="xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 mb-0.5">
                Dia Wt (ct)
              </label>
              <input
                type="number"
                step="0.01"
                value={formData.diamond_weight}
                onChange={(e) => setField("diamond_weight", e.target.value)}
                placeholder="0.00 ct"
                className="w-full rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-blue-600"
              />
            </div>
          </div>

          {/* Setting Type (Single-select, shown in both Backlog & New Sketch) */}
          <div className="pt-1 border-t border-slate-100">
            <ChipGroup
              label="Setting Type"
              options={dropdowns.setting_types || []}
              selected={formData.setting_type}
              onSelect={(st) => toggleSingle("setting_type", st)}
              size="xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100">
            <ChipGroup
              label={`Shape (${(formData.shapes || []).length})`}
              options={dropdowns.shapes}
              selected={formData.shapes}
              onSelect={(s) => toggleMulti("shapes", s)}
              size="xs"
              maxHeight="max-h-14 overflow-y-auto"
            />
            <ChipGroup
              label={`Cut (${(formData.cuts || []).length})`}
              options={dropdowns.cuts}
              selected={formData.cuts}
              onSelect={(c) => toggleMulti("cuts", c)}
              size="xs"
              maxHeight="max-h-14 overflow-y-auto"
            />
            <ChipGroup
              label={`Stones (${(formData.colour_stones || []).length})`}
              options={dropdowns.colour_stones}
              selected={formData.colour_stones}
              onSelect={(cs) => toggleMulti("colour_stones", cs)}
              tone="rose"
              size="xs"
              maxHeight="max-h-14 overflow-y-auto"
            />
          </div>
        </div>

        {/* Production File Attachment Flags (New Sketch & Edit Mode) */}
        {!isBacklog && (
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
              6. Production File Attachments
            </span>

            <div className="grid grid-cols-5 gap-1.5">
              {ASSET_SLOTS.map((slot) => {
                const isUploaded = !!formData.assets?.[slot.key];
                return (
                  <button
                    key={slot.key}
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        assets: {
                          ...(prev.assets || {}),
                          [slot.key]: !isUploaded,
                        },
                      }))
                    }
                    className={`p-1.5 rounded-lg border text-center transition flex flex-col items-center justify-center gap-0.5 ${
                      isUploaded
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800 shadow-xs"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:border-rose-300 hover:bg-rose-50/40"
                    }`}
                  >
                    <span className="text-sm">{slot.icon}</span>
                    <span className="text-[9px] font-bold truncate block w-full">
                      {slot.label}
                    </span>
                    <span
                      className={`text-[8px] font-bold px-1 rounded-full ${
                        isUploaded
                          ? "bg-emerald-200 text-emerald-900"
                          : "text-slate-400"
                      }`}
                    >
                      {isUploaded ? "✓ Attached" : "+ Add"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}