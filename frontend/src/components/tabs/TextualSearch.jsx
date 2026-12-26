// frontend/src/components/tabs/TextualSearch.jsx
import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  Check,
  Sparkles,
  Upload,
  ImagePlus,
} from "lucide-react";
import { api, getImageUrl } from "../../services/api";
import ProductCard from "../common/ProductCard";
import MetadataForm from "../common/MetadataForm";
import MultiSelectDropdown from "../common/MultiSelectDropdown";
import SearchableSelect from "../common/SearchableSelect";

const GRADE_OPTIONS = ["Easy", "Medium", "Hard"];
const TRIGGER_OPTIONS = ["Merchandiser", "BDM", "MD", "Cloning", "Brief"];
const REVIEW_STATUS_OPTIONS = ["REVIEWED", "NOT_REVIEWED"];

function getEmptyFilters() {
  return {
    q: "",
    date_from: "",
    date_to: "",
    main_categories: [],
    categories: [],
    subcategories_1: [],
    subcategories_2: [],
    grades: [],
    initiation_triggers: [],
    customer_numbers: [],
    customer_names: [],
    customer_groups: [],
    markets: [],
    concept_designers: [],
    total_weight_designers: [],
    metal_types: [],
    metal_weight_min: "",
    metal_weight_max: "",
    diamond_types: [],
    diamond_weight_min: "",
    diamond_weight_max: "",
    shapes: [],
    cuts: [],
    colour_stones: [],
    setting_types: [],
    review_statuses: [],
  };
}

export default function TextualSearch({ userRole = "" }) {
  const canReview = userRole.toLowerCase() === "merchandiser";

  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const limit = 24;
  const totalPages = Math.ceil(totalCount / limit) || 1;

  // Sidebar draft vs applied filters (drives the yellow dot on Apply Filters)
  const [draftFilters, setDraftFilters] = useState(getEmptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(getEmptyFilters);
  const hasUnapplied = useMemo(
    () => JSON.stringify(draftFilters) !== JSON.stringify(appliedFilters),
    [draftFilters, appliedFilters]
  );

  // Integrated AI Search panel state
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiFile, setAiFile] = useState(null);
  const [aiPreview, setAiPreview] = useState(null);
  const [aiText, setAiText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiScoreMap, setAiScoreMap] = useState(null); // { [cropped_product_id]: score }
  const [aiActiveLabel, setAiActiveLabel] = useState("");
  const aiFileRef = useRef(null);

  // Master dropdowns
  const [dropdowns, setDropdowns] = useState({
    cascade: {},
    main_categories: [],
    metals: [],
    diamonds: [],
    shapes: [],
    cuts: [],
    colour_stones: [],
    setting_types: [],
    markets: [],
    designers: [],
    customer_numbers: [],
  });

  // Edit Modal state
  const [editingProduct, setEditingProduct] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [productViews, setProductViews] = useState([]);
  const [newViewTypes, setNewViewTypes] = useState([]);
  const [newViewDesigner, setNewViewDesigner] = useState("");
  const [newViewDate, setNewViewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newViewFile, setNewViewFile] = useState(null);
  const [newViewPreview, setNewViewPreview] = useState(null);
  const [uploadingView, setUploadingView] = useState(false);
  const newViewFileRef = useRef(null);

  useEffect(() => {
    api.getMasterDropdowns()
      .then((data) => setDropdowns(data))
      .catch((e) => console.error("Error loading dropdowns:", e));
  }, []);

  // Derive combined category, subcategory 1 & 2 options from cascade
  const { allCategories, allSub1, allSub2 } = useMemo(() => {
    const cascade = dropdowns.cascade || {};
    const cats = new Set();
    const s1 = new Set();
    const s2 = new Set();

    const activeMainCats =
      draftFilters.main_categories.length > 0
        ? draftFilters.main_categories
        : Object.keys(cascade);

    activeMainCats.forEach((mc) => {
      const catMap = cascade[mc] || {};
      Object.keys(catMap).forEach((cat) => {
        cats.add(cat);
        if (
          draftFilters.categories.length === 0 ||
          draftFilters.categories.includes(cat)
        ) {
          (catMap[cat]?.sub1 || []).forEach((v) => s1.add(v));
          (catMap[cat]?.sub2 || []).forEach((v) => s2.add(v));
        }
      });
    });

    return {
      allCategories: Array.from(cats),
      allSub1: Array.from(s1),
      allSub2: Array.from(s2),
    };
  }, [dropdowns.cascade, draftFilters.main_categories, draftFilters.categories]);

  const toNumberOrNull = (v) => (v === "" || v == null ? null : parseFloat(v));

  const fetchProducts = async (filterState, targetPage, scoreMap = aiScoreMap) => {
    setLoading(true);
    try {
      const payload = {
        ...filterState,
        q: filterState.q.trim() || null,
        date_from: filterState.date_from || null,
        date_to: filterState.date_to || null,
        metal_weight_min: toNumberOrNull(filterState.metal_weight_min),
        metal_weight_max: toNumberOrNull(filterState.metal_weight_max),
        diamond_weight_min: toNumberOrNull(filterState.diamond_weight_min),
        diamond_weight_max: toNumberOrNull(filterState.diamond_weight_max),
        ai_product_ids: scoreMap ? Object.keys(scoreMap).map(Number) : null,
        page: targetPage,
        limit,
      };
      const data = await api.searchProducts(payload);
      setProducts(data.products || []);
      setTotalCount(data.total || 0);
    } catch (err) {
      console.error("Error searching catalog:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts(appliedFilters, page, aiScoreMap);
  }, [appliedFilters, page, aiScoreMap]);

  const handleApplyFilters = () => {
    setPage(1);
    setAppliedFilters({ ...draftFilters });
  };

  const handleResetAll = () => {
    const empty = getEmptyFilters();
    setDraftFilters(empty);
    setAppliedFilters(empty);
    setAiScoreMap(null);
    setAiActiveLabel("");
    setAiFile(null);
    setAiPreview(null);
    setAiText("");
    setPage(1);
  };

  // --- INTEGRATED AI SEARCH (top 2000 combined with sidebar filters) ---
  const runAiImageSearch = async (file) => {
    if (!file) return;
    setAiFile(file);
    setAiPreview(URL.createObjectURL(file));
    setAiLoading(true);
    try {
      const res = await api.searchSimilarByFile(file, {
        min_similarity: 0.0,
        limit: 2000,
      });
      const map = {};
      (res.results || []).forEach((r) => {
        map[r.cropped_product_id] = r.similarity_score;
      });
      setAiScoreMap(map);
      setAiActiveLabel(`Image: ${file.name || "Pasted image"}`);
      setPage(1);
    } catch (err) {
      alert("AI image search failed: " + err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const runAiTextSearch = async () => {
    if (!aiText.trim()) return;
    setAiLoading(true);
    try {
      const res = await api.searchSimilarByText(aiText.trim(), {
        min_similarity: 0.0,
        limit: 2000,
      });
      const map = {};
      (res.results || []).forEach((r) => {
        map[r.cropped_product_id] = r.similarity_score;
      });
      setAiScoreMap(map);
      setAiActiveLabel(`Text: "${aiText.trim()}"`);
      setPage(1);
    } catch (err) {
      alert("AI text search failed: " + err.message);
    } finally {
      setAiLoading(false);
    }
  };

  // Allow Ctrl+V image paste anywhere inside the AI panel
  const handleAiPaste = (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) runAiImageSearch(file);
        break;
      }
    }
  };

  const clearAiSearch = () => {
    setAiScoreMap(null);
    setAiActiveLabel("");
    setAiFile(null);
    setAiPreview(null);
    setAiText("");
    setPage(1);
  };

  // --- MERCHANDISER REVIEW TOGGLE ---
  const handleToggleReview = async (item) => {
    const nextStatus = item.review_status === "REVIEWED" ? "NOT_REVIEWED" : "REVIEWED";
    try {
      const res = await api.toggleReviewStatus(item.metadata_id, nextStatus);
      setProducts((prev) =>
        prev.map((p) =>
          p.metadata_id === item.metadata_id ? { ...p, review_status: res.review_status } : p
        )
      );
    } catch (err) {
      alert(err.message);
    }
  };


  const selectNewViewFile = (file) => {
    if (!file) return;
    if (newViewPreview) URL.revokeObjectURL(newViewPreview);
    setNewViewFile(file);
    setNewViewPreview(URL.createObjectURL(file));
  };

  const clearNewViewFile = () => {
    if (newViewPreview) URL.revokeObjectURL(newViewPreview);
    setNewViewFile(null);
    setNewViewPreview(null);
    if (newViewFileRef.current) newViewFileRef.current.value = "";
  };
  
  // --- EDIT MODAL ---
  const openEditModal = (prod) => {
    setEditingProduct(prod);
    setEditForm({
      sketch_number: prod.sketch_number || "",
      auto_generate_sketch: false,
      sketch_date: prod.sketch_date || "",
      grade: prod.grade || "",
      is_backlog: prod.is_backlog ?? false,
      style_number: prod.style_number || "",
      initiation_type: prod.initiation_type || "Internal",
      initiation_trigger: prod.initiation_trigger || "",
      creative_designer: prod.creative_designer || "",
      concept_designer_1: prod.concept_designer_1 || "",
      concept_designer_2: prod.concept_designer_2 || "",
      design_brief_name: prod.design_brief_name || "",
      reference_sketch_number: prod.reference_sketch_number || "",
      reference_style_number: prod.reference_style_number || "",
      main_category: prod.main_category || "Ring",
      categories: prod.categories || [],
      subcategory_1: prod.subcategory_1 || [],
      subcategory_2: prod.subcategory_2 || [],
      metal_type: prod.metal_type || "",
      metal_weight: prod.metal_weight != null ? String(prod.metal_weight) : "",
      diamond_type: prod.diamond_type || "",
      diamond_weight: prod.diamond_weight != null ? String(prod.diamond_weight) : "",
      setting_type: prod.setting_type || "",
      shapes: prod.shapes || [],
      cuts: prod.cuts || [],
      colour_stones: prod.colour_stones || [],
      total_weight_designer_1: prod.total_weight_designer_1 || "",
      total_weight_designer_2: prod.total_weight_designer_2 || "",
      customer_number: prod.customer_number || "",
      market: prod.market || "",
      is_exclusive: prod.is_exclusive ?? false,
      collection: prod.collection || "",
      remarks: prod.remarks || "",
      
    });
    setProductViews([]);
    setNewViewTypes([]);
    setNewViewDesigner("");
    setNewViewDate(new Date().toISOString().slice(0, 10));
    clearNewViewFile();
    api.getProductViews(prod.metadata_id)
      .then((rows) => setProductViews(rows || []))
      .catch(() => setProductViews([]));
  };

  const handleSaveEdit = async () => {
    if (!editingProduct || !editForm) return;
    setIsSaving(true);
    try {
      await api.updateProductMetadata(editingProduct.metadata_id, {
        cropped_product_id: editingProduct.cropped_product_id,
        ...editForm,
        sketch_date: editForm.sketch_date || null,
        metal_weight: toNumberOrNull(editForm.metal_weight),
        diamond_weight: toNumberOrNull(editForm.diamond_weight),
      });

      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        setEditingProduct(null);
        fetchProducts(appliedFilters, page, aiScoreMap);
      }, 700);
    } catch (err) {
      alert("Error saving: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadNewView = async () => {
    if (!editingProduct || !newViewFile || newViewTypes.length === 0) {
      alert("Select an image file and at least one view type.");
      return;
    }
    setUploadingView(true);
    try {
      await api.uploadViewDirect({
        product_metadata_id: editingProduct.metadata_id,
        view_types: newViewTypes,
        designer: newViewDesigner,
        view_date: newViewDate,
        file: newViewFile,
      });
      clearNewViewFile();
      setNewViewTypes([]);
      const updated = await api.getProductViews(editingProduct.metadata_id);
      setProductViews(updated || []);
    } catch (err) {
      alert("Error uploading view: " + err.message);
    } finally {
      setUploadingView(false);
    }
  };

  const handleDeleteView = async (view) => {
    if (!window.confirm(`Delete ${view.view_types.join(", ")} v${view.version}?`)) return;
    try {
      await api.deleteProductView(view.id);
      setProductViews((prev) => prev.filter((v) => v.id !== view.id));
    } catch (err) {
      alert("Error deleting view: " + err.message);
    }
  };


  const setFilter = (key, value) =>
    setDraftFilters((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="flex h-full min-h-[calc(100vh-80px)] bg-[#F8FAFC]">
      {/* ════════════ LEFT SIDEBAR: MULTI-SELECT FILTERS ════════════ */}
      <div className="w-80 bg-white border-r border-slate-200 p-4 flex flex-col shrink-0 overflow-y-auto space-y-3.5 max-h-[calc(100vh-90px)] sticky top-20">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Filters
            </h3>
          </div>
          <button
            onClick={handleResetAll}
            className="text-[11px] font-bold text-slate-400 hover:text-rose-600 flex items-center gap-1 transition"
          >
            <RotateCcw className="w-3 h-3" /> Reset All
          </button>
        </div>

        {/* Apply Filters Button */}
        <button
          type="button"
          onClick={handleApplyFilters}
          className={`w-full py-2 rounded-xl text-xs font-bold text-white shadow-sm flex items-center justify-center gap-2 transition ${
            hasUnapplied
              ? "bg-blue-600 hover:bg-blue-700"
              : "bg-slate-800 hover:bg-slate-900"
          }`}
        >
          Apply Filters
          {hasUnapplied && <span className="w-2 h-2 rounded-full bg-amber-300" />}
        </button>

        {/* Universal Search */}
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">
            Universal Search
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
            <input
              type="text"
              value={draftFilters.q}
              onChange={(e) => setFilter("q", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleApplyFilters()}
              placeholder="Style, Sketch, Notes..."
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-2.5 py-1.5 text-xs outline-none focus:bg-white focus:border-blue-600"
            />
          </div>
        </div>

        {/* Date From / To */}
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">
            Sketch Date
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="date"
              value={draftFilters.date_from}
              onChange={(e) => setFilter("date_from", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2 py-1 text-[11px] bg-white outline-none focus:border-blue-600"
            />
            <input
              type="date"
              value={draftFilters.date_to}
              onChange={(e) => setFilter("date_to", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2 py-1 text-[11px] bg-white outline-none focus:border-blue-600"
            />
          </div>
        </div>

        <MultiSelectDropdown
          label="Main Category"
          options={dropdowns.main_categories}
          selected={draftFilters.main_categories}
          onChange={(v) => setFilter("main_categories", v)}
          placeholder="All Main Categories"
        />
        <MultiSelectDropdown
          label="Category"
          options={allCategories}
          selected={draftFilters.categories}
          onChange={(v) => setFilter("categories", v)}
          placeholder="All Categories"
        />
        <MultiSelectDropdown
          label="Subcategory 1"
          options={allSub1}
          selected={draftFilters.subcategories_1}
          onChange={(v) => setFilter("subcategories_1", v)}
          placeholder="All Subcategory 1"
        />
        <MultiSelectDropdown
          label="Subcategory 2"
          options={allSub2}
          selected={draftFilters.subcategories_2}
          onChange={(v) => setFilter("subcategories_2", v)}
          placeholder="All Subcategory 2"
        />
        <MultiSelectDropdown
          label="Grade"
          options={GRADE_OPTIONS}
          selected={draftFilters.grades}
          onChange={(v) => setFilter("grades", v)}
          placeholder="All Grades"
        />
        <MultiSelectDropdown
          label="Initiation Trigger"
          options={TRIGGER_OPTIONS}
          selected={draftFilters.initiation_triggers}
          onChange={(v) => setFilter("initiation_triggers", v)}
          placeholder="All Triggers"
        />
        <MultiSelectDropdown
          label="Customer Number"
          options={dropdowns.customer_numbers}
          selected={draftFilters.customer_numbers}
          onChange={(v) => setFilter("customer_numbers", v)}
          placeholder="All Customers"
        />

        <MultiSelectDropdown
          label="Customer Name"
          options={dropdowns.customer_names || []}
          selected={draftFilters.customer_names}
          onChange={(v) => setFilter("customer_names", v)}
          placeholder="All Customer Names"
        />
        <MultiSelectDropdown
          label="Customer Group"
          options={dropdowns.customer_groups || []}
          selected={draftFilters.customer_groups}
          onChange={(v) => setFilter("customer_groups", v)}
          placeholder="All Customer Groups"
        />


        <MultiSelectDropdown
          label="Market"
          options={dropdowns.markets}
          selected={draftFilters.markets}
          onChange={(v) => setFilter("markets", v)}
          placeholder="All Markets"
        />
        <MultiSelectDropdown
          label="Concept Designer (1 or 2)"
          options={dropdowns.designers}
          selected={draftFilters.concept_designers}
          onChange={(v) => setFilter("concept_designers", v)}
          placeholder="All Concept Designers"
        />
        <MultiSelectDropdown
          label="Total Wt Designer (1 or 2)"
          options={dropdowns.designers}
          selected={draftFilters.total_weight_designers}
          onChange={(v) => setFilter("total_weight_designers", v)}
          placeholder="All Total Wt Designers"
        />
        <MultiSelectDropdown
          label="Metal Type"
          options={dropdowns.metals}
          selected={draftFilters.metal_types}
          onChange={(v) => setFilter("metal_types", v)}
          placeholder="All Metals"
        />
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">
            Metal Weight (g)
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="number"
              step="0.01"
              placeholder="Min"
              value={draftFilters.metal_weight_min}
              onChange={(e) => setFilter("metal_weight_min", e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-600"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Max"
              value={draftFilters.metal_weight_max}
              onChange={(e) => setFilter("metal_weight_max", e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-600"
            />
          </div>
        </div>
        <MultiSelectDropdown
          label="Diamond Type"
          options={dropdowns.diamonds}
          selected={draftFilters.diamond_types}
          onChange={(v) => setFilter("diamond_types", v)}
          placeholder="All Diamond Types"
        />
        <div>
          <label className="block text-[10px] font-bold text-slate-600 mb-1">
            Diamond Weight (ct)
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="number"
              step="0.01"
              placeholder="Min"
              value={draftFilters.diamond_weight_min}
              onChange={(e) => setFilter("diamond_weight_min", e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-600"
            />
            <input
              type="number"
              step="0.01"
              placeholder="Max"
              value={draftFilters.diamond_weight_max}
              onChange={(e) => setFilter("diamond_weight_max", e.target.value)}
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none focus:border-blue-600"
            />
          </div>
        </div>
        <MultiSelectDropdown
          label="Setting Type"
          options={dropdowns.setting_types || []}
          selected={draftFilters.setting_types}
          onChange={(v) => setFilter("setting_types", v)}
          placeholder="All Setting Types"
        />
        <MultiSelectDropdown
          label="Shapes"
          options={dropdowns.shapes}
          selected={draftFilters.shapes}
          onChange={(v) => setFilter("shapes", v)}
          placeholder="All Shapes"
        />
        <MultiSelectDropdown
          label="Cuts"
          options={dropdowns.cuts}
          selected={draftFilters.cuts}
          onChange={(v) => setFilter("cuts", v)}
          placeholder="All Cuts"
        />
        <MultiSelectDropdown
          label="Colour Stones"
          options={dropdowns.colour_stones}
          selected={draftFilters.colour_stones}
          onChange={(v) => setFilter("colour_stones", v)}
          placeholder="All Colour Stones"
        />
        <MultiSelectDropdown
          label="Review Status"
          options={REVIEW_STATUS_OPTIONS}
          selected={draftFilters.review_statuses}
          onChange={(v) => setFilter("review_statuses", v)}
          placeholder="All Statuses"
        />
      </div>

      {/* ════════════ RIGHT MAIN AREA: HEADER, AI PANEL & GRID ════════════ */}
      <div className="flex-1 flex flex-col ">
        {/* Top Bar */}
        <div className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Textual Catalog & Sketch Archive
            </h2>
            <p className="text-xs text-slate-500">
              Showing <span className="font-bold text-blue-600">{products.length}</span> of{" "}
              {totalCount} designs
              {aiActiveLabel && (
                <span className="ml-2 inline-flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-700 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  <Sparkles className="w-2.5 h-2.5" /> {aiActiveLabel}
                  <button onClick={clearAiSearch} className="ml-1 hover:text-rose-600">
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAiPanel((s) => !s)}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition shadow-xs ${
              showAiPanel || aiScoreMap
                ? "bg-blue-600 border-blue-600 text-white"
                : "bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {showAiPanel ? "Hide AI Search" : "AI Visual & Text Search"}
          </button>
        </div>

        {/* Collapsible AI Search Panel */}
        {showAiPanel && (
          <div
            onPaste={handleAiPaste}
            className="mx-6 mt-5 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                AI Visual & Natural Language Search (Top 2000)
              </span>
              <button
                type="button"
                onClick={() => setShowAiPanel(false)}
                className="text-xs text-slate-400 hover:text-slate-700 flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> Hide
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* 1. Search by Image */}
              <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  1. Search by Image
                </span>
                <input
                  ref={aiFileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.[0]) runAiImageSearch(e.target.files[0]);
                  }}
                />
                <div
                  onClick={() => aiFileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (e.dataTransfer.files?.[0]) runAiImageSearch(e.dataTransfer.files[0]);
                  }}
                  className="border-2 border-dashed border-slate-200 hover:border-blue-500 rounded-xl p-4 text-center cursor-pointer transition bg-slate-50/60"
                >
                  {aiPreview ? (
                    <img
                      src={aiPreview}
                      alt="AI query"
                      className="h-20 mx-auto object-contain rounded"
                    />
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-slate-700">
                        Click to upload, drag & drop, or press{" "}
                        <kbd className="px-1.5 py-0.5 border border-slate-300 rounded bg-white text-[10px]">
                          Ctrl + V
                        </kbd>{" "}
                        to paste
                      </p>
                      <p className="text-[10px] text-slate-400 mt-1">
                        Works with 3D renders, mobile photos, or hand sketches
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* 2. Search by Natural Language */}
              <div className="border border-slate-200 rounded-xl p-3 flex flex-col justify-between space-y-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 block mb-1">
                    2. Search by Natural Language Description
                  </span>
                  <textarea
                    rows={2}
                    value={aiText}
                    onChange={(e) => setAiText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        runAiTextSearch();
                      }
                    }}
                    placeholder='e.g. "floral cluster halo ring with pear center" or "twisted rope hoop earring"'
                    className="w-full rounded-lg border border-slate-200 p-2 text-xs outline-none focus:border-blue-500 resize-none"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400">
                    Combine with left sidebar filters anytime
                  </span>
                  <button
                    type="button"
                    onClick={runAiTextSearch}
                    disabled={aiLoading || !aiText.trim()}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-white text-xs font-bold transition disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3 h-3" />
                    {aiLoading ? "Searching..." : "Search by Text"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Product Grid */}
        <div className="flex-1  p-6">
          {loading || aiLoading ? (
            <div className="flex items-center justify-center h-64 text-slate-400 text-xs">
              Loading jewelry catalog...
            </div>
          ) : products.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-slate-400 text-xs">
              No products found matching the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
              {products.map((item) => (
                <ProductCard
                  key={item.metadata_id}
                  item={
                    aiScoreMap
                      ? { ...item, similarity_score: aiScoreMap[item.cropped_product_id] }
                      : item
                  }
                  variant="catalog"
                  canReview={canReview}
                  onToggleReview={handleToggleReview}
                  onAction={openEditModal}
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalCount > limit && (
            <div className="mt-8 pt-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                Page {page} of {totalPages} ({totalCount} total)
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setPage((p) => Math.max(p - 1, 1))}
                  disabled={page === 1 || loading}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold disabled:opacity-40"
                >
                  ← Previous
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                  disabled={page >= totalPages || loading}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Edit Modal */}
      {editingProduct && editForm && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center">
                  <img
                    src={getImageUrl(editingProduct.image_url)}
                    alt="Preview"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Edit Details:{" "}
                    <span className="text-blue-600">
                      {editForm.style_number || editForm.sketch_number}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Updating metadata fields in PostgreSQL.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {saveSuccess && (
                  <span className="text-xs bg-emerald-50 border border-emerald-300 text-emerald-700 px-3 py-1 rounded-full font-bold flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Saved!
                  </span>
                )}
                <button
                  onClick={() => setEditingProduct(null)}
                  className="w-8 h-8 rounded-full border border-slate-200 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <MetadataForm
                formData={editForm}
                setFormData={setEditForm}
                dropdowns={dropdowns}
                isEditMode={true}
              />

              {/* Existing Views Gallery */}
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Views & Reference Photos ({productViews.length})
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {productViews.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-xl border border-slate-200 bg-white p-2 flex flex-col gap-1.5"
                    >
                      <div className="h-24 bg-slate-50 rounded-lg flex items-center justify-center overflow-hidden">
                        <img
                          src={getImageUrl(v.image_url)}
                          alt={v.image_name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="text-[10px] leading-tight">
                        <div className="font-bold text-slate-800 truncate">
                          {v.view_types.join(" + ")} {v.is_primary ? "(Primary)" : `v${v.version}`}
                        </div>
                        <div className="text-slate-500 truncate">
                          {v.designer || "—"} • {v.view_date || ""}
                        </div>
                      </div>
                      {!v.is_primary && (
                        <button
                          type="button"
                          onClick={() => handleDeleteView(v)}
                          className="text-[10px] font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg py-0.5 transition"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Add New View / Reference Card */}
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                {/* Header */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <ImagePlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-800">
                      Add New Image View / Reference
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      Upload an extra angle (Top, Side, 3D) or a reference photo for this sketch.
                    </p>
                  </div>
                </div>

                {/* Body */}
                <div className="p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                  {/* Left: Styled File Chooser */}
                  <div className="md:col-span-5">
                    <label className="block text-[10px] font-bold text-slate-700 mb-1.5">
                      1. Choose Image File
                    </label>
                    <input
                      ref={newViewFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => selectNewViewFile(e.target.files?.[0])}
                    />

                    {newViewPreview ? (
                      <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-2.5 flex items-center gap-3">
                        <img
                          src={newViewPreview}
                          alt="Selected preview"
                          className="w-16 h-16 rounded-lg bg-white border border-slate-200 object-contain shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-800 truncate">
                            {newViewFile?.name}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5">
                            {newViewFile ? `${(newViewFile.size / 1024).toFixed(1)} KB` : ""}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <button
                              type="button"
                              onClick={() => newViewFileRef.current?.click()}
                              className="text-[10px] font-bold text-blue-600 hover:underline"
                            >
                              Change file
                            </button>
                            <span className="text-slate-300">•</span>
                            <button
                              type="button"
                              onClick={clearNewViewFile}
                              className="text-[10px] font-bold text-rose-600 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div
                        onClick={() => newViewFileRef.current?.click()}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          selectNewViewFile(e.dataTransfer.files?.[0]);
                        }}
                        className="border-2 border-dashed border-slate-200 hover:border-blue-500 hover:bg-blue-50/30 rounded-xl p-5 text-center cursor-pointer transition bg-slate-50/60"
                      >
                        <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                        <p className="text-xs font-bold text-slate-700">
                          Click to browse or drag & drop
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          PNG, JPG, JPEG image files
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Right: View Type, Designer, Date & Upload Button */}
                  <div className="md:col-span-7 space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-[10px] font-bold text-slate-700">
                          2. Select View Type(s) / Reference
                        </label>
                        {newViewTypes.length === 0 && (
                          <span className="text-[10px] font-medium text-amber-600">
                            Required
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(dropdowns.view_types || ["Front View", "Top View", "Side View", "3D View", "Reference"]).map(
                          (vt) => {
                            const isRef = vt.toLowerCase() === "reference";
                            const active = newViewTypes.includes(vt);
                            return (
                              <button
                                key={vt}
                                type="button"
                                onClick={() => {
                                  if (isRef) return setNewViewTypes(active ? [] : ["Reference"]);
                                  const withoutRef = newViewTypes.filter(
                                    (x) => x.toLowerCase() !== "reference"
                                  );
                                  setNewViewTypes(
                                    withoutRef.includes(vt)
                                      ? withoutRef.filter((x) => x !== vt)
                                      : [...withoutRef, vt]
                                  );
                                }}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                                  active
                                    ? isRef
                                      ? "bg-amber-500 border-amber-500 text-white shadow-xs"
                                      : "bg-blue-600 border-blue-600 text-white shadow-xs"
                                    : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                                }`}
                              >
                                {vt}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <SearchableSelect
                        label="3. Designer"
                        options={dropdowns.active_designers || dropdowns.designers || []}
                        value={newViewDesigner}
                        onChange={setNewViewDesigner}
                        placeholder="Select designer..."
                      />
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">
                          Date
                        </label>
                        <input
                          type="date"
                          value={newViewDate}
                          onChange={(e) => setNewViewDate(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        disabled={uploadingView || !newViewFile || newViewTypes.length === 0}
                        onClick={handleUploadNewView}
                        className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploadingView ? "Uploading..." : "+ Upload View"}
                      </button>
                    </div>
                  </div>
                </div>
              </div>


            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-white flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={isSaving}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-md disabled:opacity-50"
              >
                {isSaving ? "Saving Changes..." : "✓ Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}