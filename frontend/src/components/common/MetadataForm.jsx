// frontend/src/components/common/MetadataForm.jsx
import React, { useMemo, useEffect } from "react";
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
    total_weight_1: "",
    total_weight_designer_2: "",
    total_weight_2: "",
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

  // Every single-select chip toggles off when clicked a second time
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
            {isBacklog ? "1. Identity, Date & Concept Designer" : "1. Identity, Date, Grade & Designers"}
          </span>

          <div className={`grid ${isBacklog ? "grid-cols-1" : "grid-cols-2"} gap-2`}>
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

            {!isBacklog && (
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
            )}
          </div>

          <div className={`grid ${isBacklog ? "grid-cols-1" : "grid-cols-2"} gap-2 pt-1 border-t border-slate-100`}>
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

            {!isBacklog && (
              <ChipGroup
                label="Grade"
                options={GRADE_OPTIONS}
                selected={formData.grade}
                onSelect={(g) => toggleSingle("grade", g)}
              />
            )}
          </div>

          {/* Backlog Mode: Concept Designer 1 only */}
          {isBacklog ? (
            <div className="pt-1 border-t border-slate-100">
              <SearchableSelect
                label="Concept Designer 1"
                options={dropdowns.designers || []}
                value={formData.concept_designer_1 || ""}
                onChange={(val) => setField("concept_designer_1", val)}
                placeholder="Search concept designer..."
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
                            initiation_trigger: prev.initiation_type === t ? prev.initiation_trigger : "",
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

              <div className="grid grid-cols-1 gap-2 pt-1 border-t border-slate-100">
                <SearchableSelect
                  label="Creative Designer"
                  options={dropdowns.designers || []}
                  value={formData.creative_designer || ""}
                  onChange={(val) => setField("creative_designer", val)}
                  placeholder="Search creative designer..."
                />

                <div className="grid grid-cols-2 gap-2">
                  <SearchableSelect
                    label="Concept Designer 1"
                    options={dropdowns.designers || []}
                    value={formData.concept_designer_1 || ""}
                    onChange={(val) => setField("concept_designer_1", val)}
                    placeholder="Select designer..."
                  />
                  <SearchableSelect
                    label="Concept Designer 2 (Opt)"
                    options={dropdowns.designers || []}
                    value={formData.concept_designer_2 || ""}
                    onChange={(val) => setField("concept_designer_2", val)}
                    placeholder="Select designer..."
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* 2. Hierarchical Classifications */}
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
      </div>

      {/* ════════════ COLUMN 2 (RIGHT) ════════════ */}
      <div className="space-y-3">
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

        {/* Sections 4–7 (Daily Mode & Edit Mode) */}
        {!isBacklog && (
          <>
            {/* 4. Designer Total Weight Lineage */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
                4. Designer Total Weight Lineage
              </span>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                  <SearchableSelect
                    label="Total Wt Designer 1"
                    options={dropdowns.designers || []}
                    value={formData.total_weight_designer_1 || ""}
                    onChange={(val) => setField("total_weight_designer_1", val)}
                    placeholder="Select designer..."
                  />
                  <div>
                    <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
                      Total Weight (g)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.total_weight_1}
                      onChange={(e) => setField("total_weight_1", e.target.value)}
                      placeholder="0.00 g"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="p-2 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                  <SearchableSelect
                    label="Total Wt Designer 2 (Opt)"
                    options={dropdowns.designers || []}
                    value={formData.total_weight_designer_2 || ""}
                    onChange={(val) => setField("total_weight_designer_2", val)}
                    placeholder="Select designer..."
                  />
                  <div>
                    <label className="block text-[9px] font-bold text-slate-600 mb-0.5">
                      Total Weight (g)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.total_weight_2}
                      onChange={(e) => setField("total_weight_2", e.target.value)}
                      placeholder="0.00 g"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Commercial Scope */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
                5. Commercial Scope
              </span>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">
                    Customer Number
                  </label>
                  <select
                    value={formData.customer_number || ""}
                    onChange={(e) => setField("customer_number", e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs bg-white outline-none focus:border-blue-600"
                  >
                    <option value="">-- None --</option>
                    {(dropdowns.customer_numbers || []).map((cn) => (
                      <option key={cn} value={cn}>
                        {cn}
                      </option>
                    ))}
                  </select>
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

            {/* 6. Collection Context & Team Notes */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block border-b pb-1">
                6. Collection Context & Team Notes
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

            {/* 7. Production File Attachment Flags */}
            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                7. Production File Attachments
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
          </>
        )}
      </div>
    </div>
  );
}