// frontend/src/components/tabs/upload/Step3MetadataQueue.jsx
import React, { useState, useEffect } from "react";
import { api, getImageUrl } from "../../../services/api";
import MetadataForm, { getInitialMetadataForm } from "../../common/MetadataForm";
import ImageZoomModal from "../../common/ImageZoomModal";

const REQUIRED_FIELDS = [
  { key: "sketch_number", label: "Sketch Number" },
  { key: "main_category", label: "Main Category" },
];

function readDrafts(storageKey) {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "{}");
  } catch {
    return {};
  }
}

export default function Step3MetadataQueue({
  userId,
  mode,
  setMode,
  pendingQueue,
  setPendingQueue,
  onSavedMessage,
}) {
  const draftStorageKey = `sketchbank_metadata_drafts_${userId || "anon"}`;

  const [selectedQueueItem, setSelectedQueueItem] = useState(null);
  const [dropdowns, setDropdowns] = useState({
    cascade: {},
    main_categories: [],
    metals: [],
    diamonds: [],
    shapes: [],
    cuts: [],
    colour_stones: [],
    markets: [],
    designers: [],
    customer_numbers: [],
  });

  const [formData, setFormData] = useState(getInitialMetadataForm());
  const [nextSerial, setNextSerial] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState(null);

  useEffect(() => {
    api.getMasterDropdowns()
      .then((data) => {
        setDropdowns(data);
        if (data.main_categories?.length > 0) {
          setFormData((prev) => ({
            ...prev,
            main_category: prev.main_category || data.main_categories[0],
          }));
        }
      })
      .catch((e) => console.error("Could not load dropdown options", e));

    loadNextSerial();
  }, []);

  // Auto-select first queue item when queue loads or changes
  useEffect(() => {
    if (pendingQueue.length === 0) {
      setSelectedQueueItem(null);
      return;
    }
    if (selectedQueueItem && pendingQueue.some((item) => item.id === selectedQueueItem.id)) {
      return;
    }
    selectItem(pendingQueue[0]);
  }, [pendingQueue]);

  // Auto-save form drafts locally per user and crop
  useEffect(() => {
    if (!selectedQueueItem?.id) return;
    const drafts = readDrafts(draftStorageKey);
    drafts[selectedQueueItem.id] = { formData, mode };
    localStorage.setItem(draftStorageKey, JSON.stringify(drafts));
  }, [formData, mode, selectedQueueItem]);

  const loadNextSerial = async () => {
    try {
      const res = await api.getNextSerial();
      setNextSerial(res.next_serial || 1);
    } catch (e) {
      console.error("Could not load next serial", e);
    }
  };

  const selectItem = (item) => {
    setSelectedQueueItem(item);
    const drafts = readDrafts(draftStorageKey);
    if (drafts[item.id]) {
      setFormData(drafts[item.id].formData);
      if (drafts[item.id].mode) setMode(drafts[item.id].mode);
    } else {
      setFormData(getInitialMetadataForm(dropdowns.main_categories?.[0] || ""));
    }
  };

  const handleMetadataSubmit = async () => {
    if (!selectedQueueItem) return;

    const missing = REQUIRED_FIELDS.filter(
      (f) => !String(formData[f.key] ?? "").trim()
    ).map((f) => f.label);

    if (missing.length > 0) {
      alert(`Please fill all compulsory fields before saving:\n• ${missing.join("\n• ")}`);
      return;
    }

    setIsSubmitting(true);
    onSavedMessage("");

    try {
      const result = await api.submitMetadata({
        cropped_product_id: selectedQueueItem.id,
        is_backlog: mode === "backlog",
        ...formData,
        metal_weight: formData.metal_weight ? parseFloat(formData.metal_weight) : null,
        diamond_weight: formData.diamond_weight ? parseFloat(formData.diamond_weight) : null,
        total_weight_1: formData.total_weight_1 ? parseFloat(formData.total_weight_1) : null,
        total_weight_2: formData.total_weight_2 ? parseFloat(formData.total_weight_2) : null,
      });

      onSavedMessage(
        `Saved: ${result.sketch_number}${result.style_number ? ` (${result.style_number})` : ""}`
      );

      const drafts = readDrafts(draftStorageKey);
      delete drafts[selectedQueueItem.id];
      localStorage.setItem(draftStorageKey, JSON.stringify(drafts));

      const updatedQueue = pendingQueue.filter((item) => item.id !== selectedQueueItem.id);
      setPendingQueue(updatedQueue);
      if (updatedQueue.length > 0) {
        selectItem(updatedQueue[0]);
      } else {
        setSelectedQueueItem(null);
        setFormData(getInitialMetadataForm(dropdowns.main_categories?.[0] || ""));
      }
      loadNextSerial();
    } catch (err) {
      alert("Error saving metadata: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePendingCrop = async (cropToDelete, e) => {
    if (e) e.stopPropagation();
    if (!cropToDelete) return;
    if (
      !window.confirm(
        `Delete Crop #${cropToDelete.id} (Page ${cropToDelete.page_number}) permanently?`
      )
    ) {
      return;
    }

    try {
      await api.deletePendingCrop(cropToDelete.id);

      const drafts = readDrafts(draftStorageKey);
      delete drafts[cropToDelete.id];
      localStorage.setItem(draftStorageKey, JSON.stringify(drafts));

      const updatedQueue = pendingQueue.filter((item) => item.id !== cropToDelete.id);
      setPendingQueue(updatedQueue);

      if (selectedQueueItem?.id === cropToDelete.id) {
        if (updatedQueue.length > 0) selectItem(updatedQueue[0]);
        else {
          setSelectedQueueItem(null);
          setFormData(getInitialMetadataForm(dropdowns.main_categories?.[0] || ""));
        }
      }
    } catch (err) {
      alert("Error deleting crop: " + err.message);
    }
  };

  return (
    <>
      <div className="flex h-[840px] bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {/* LEFT SIDEBAR: Queue & Preview */}
        <div className="w-72 border-r border-slate-200 bg-slate-50/50 p-4 flex flex-col shrink-0">
          {selectedQueueItem ? (
            <div
              onClick={() => setZoomImageUrl(getImageUrl(selectedQueueItem.image_url))}
              title="Click to zoom"
              className="relative group h-44 bg-white border border-slate-200 rounded-xl flex flex-col items-center justify-center p-2 mb-3 shadow-inner cursor-zoom-in overflow-hidden"
            >
              <img
                src={getImageUrl(selectedQueueItem.image_url)}
                alt="Preview"
                className="h-full w-full object-contain group-hover:scale-105 transition-transform"
              />
              <span className="absolute bottom-2 right-2 bg-slate-900/75 text-white text-[10px] font-semibold px-2 py-0.5 rounded-md opacity-0 group-hover:opacity-100 transition">
                🔍 Click to Zoom
              </span>
            </div>
          ) : (
            <div className="h-44 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs mb-3">
              No Sketch Selected
            </div>
          )}

          <div className="flex justify-between items-center mb-2 px-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Pending Queue
            </span>
            <span className="bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-bold text-blue-600 rounded">
              {pendingQueue.length} Remaining
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {pendingQueue.map((item) => {
              const isCurrent = selectedQueueItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => selectItem(item)}
                  className={`w-full rounded-xl border p-2 flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                    isCurrent
                      ? "border-rose-300 bg-rose-50 shadow-sm"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      <img
                        src={getImageUrl(item.image_url)}
                        alt="Thumb"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="truncate">
                      <p className={`text-xs font-bold ${isCurrent ? "text-rose-600" : "text-slate-800"}`}>
                        Crop #{item.id}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Page {item.page_number} • {item.status}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleDeletePendingCrop(item, e)}
                    title="Delete wrongly cropped sketch"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-100/70 transition shrink-0"
                  >
                    🗑️
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT MAIN PANEL */}
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white">
          {selectedQueueItem ? (
            <div className="flex-1 overflow-y-auto p-4 pb-24 space-y-3">
              <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {mode === "backlog"
                      ? "Backlog Metadata Entry (Optional Fields)"
                      : "New Sketch Metadata Entry (Compulsory Fields)"}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Drafts auto-save locally. Switch type anytime without losing entered fields.
                  </p>
                </div>

                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMode("backlog")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      mode === "backlog"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Backlog Sketch
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("daily")}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                      mode === "daily"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    New Sketch
                  </button>
                </div>
              </div>

              <MetadataForm
                formData={formData}
                setFormData={setFormData}
                dropdowns={dropdowns}
                nextSerial={nextSerial}
                mode={mode}
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs">
              No items waiting in the pending queue.
            </div>
          )}

          {selectedQueueItem && (
            <div className="p-3 border-t border-slate-200 bg-white flex justify-between items-center px-6">
              <span className="text-xs text-slate-500">
                Editing Crop <strong>#{selectedQueueItem.id}</strong> (Page {selectedQueueItem.page_number})
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleDeletePendingCrop(selectedQueueItem)}
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 font-bold text-xs rounded-xl transition disabled:opacity-50"
                >
                  🗑️ Delete Sketch
                </button>
                <button
                  onClick={handleMetadataSubmit}
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md transition disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : "✓ Save Metadata & Next Queue Item →"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <ImageZoomModal
        imageUrl={zoomImageUrl}
        title={
          selectedQueueItem
            ? `Crop #${selectedQueueItem.id} (Page ${selectedQueueItem.page_number})`
            : "Sketch Preview"
        }
        onClose={() => setZoomImageUrl(null)}
      />
    </>
  );
}