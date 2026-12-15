import React, { useState, useEffect, useRef } from "react";
import { api, getImageUrl } from "../../services/api";
import MetadataForm, { getInitialMetadataForm } from "../common/MetadataForm";
import ImageZoomModal from "../common/ImageZoomModal";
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

export default function Tab1Upload({ userId, username }) {
  const draftStorageKey = `sketchbank_metadata_drafts_${userId || "anon"}`;
  const sessionStorageKey = `sketchbank_upload_session_${userId || "anon"}`;

  const savedSession = (() => {
    try {
      return JSON.parse(localStorage.getItem(sessionStorageKey) || "{}");
    } catch {
      return {};
    }
  })();

  const [mode, setMode] = useState(savedSession.mode || "backlog"); // Change "backlog" -> "daily" later
  const [subView, setSubView] = useState(savedSession.subView || "upload"); // "upload" | "review" | "metadata"
  const [imgDimensions, setImgDimensions] = useState(null);

  // Upload & Review state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadData, setUploadData] = useState(null);
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [currentBoxes, setCurrentBoxes] = useState([]);

  // Manual Canvas Drawing state
  const imageRef = useRef(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState(null);
  const [tempBox, setTempBox] = useState(null);

  // Review Tool Mode: "box" | "erase"
  const [reviewTool, setReviewTool] = useState("box");
  const [brushRadius, setBrushRadius] = useState(18); // radius in original image pixels
  const [pageErases, setPageErases] = useState({}); // { [pageIdx]: Array<Array<{x, y, r}>> }
  const [currentStroke, setCurrentStroke] = useState([]);
  const [cursorPos, setCursorPos] = useState(null);
  const [isRotating, setIsRotating] = useState(false);

  // Metadata & Queue state
  const [pendingQueue, setPendingQueue] = useState([]);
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
    customers: [],
  });

  const [formData, setFormData] = useState(getInitialMetadataForm());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [nextSerial, setNextSerial] = useState(1);
  const [zoomImageUrl, setZoomImageUrl] = useState(null);

  useEffect(() => {
    loadDropdowns();
    loadPendingQueue();
    loadNextSerial();

  }, []);

  const loadDropdowns = async () => {
    try {
      const data = await api.getMasterDropdowns();
      setDropdowns(data);
      if (data.main_categories?.length > 0) {
setFormData((prev) => ({ ...prev, main_category: prev.main_category || data.main_categories[0] }));      }
    } catch (e) {
      console.error("Could not load dropdown options", e);
    }
  };

  const loadPendingQueue = async () => {
    try {
      const data = await api.getPendingProducts();
      setPendingQueue(data);
      if (data.length > 0) {
        const preferredId = savedSession.selectedCropId;
        const matched = data.find((item) => item.id === preferredId) || data[0];
        setSelectedQueueItem(matched);

        const drafts = readDrafts(draftStorageKey);
        if (drafts[matched.id]) {
          setFormData(drafts[matched.id].formData);
          if (drafts[matched.id].mode) setMode(drafts[matched.id].mode);
        }
      }
    } catch (e) {
      console.error("Could not load pending queue", e);
    }
  };

  // Auto-save active tab step & selected crop ID
  useEffect(() => {
    localStorage.setItem(
      sessionStorageKey,
      JSON.stringify({
        subView,
        mode,
        selectedCropId: selectedQueueItem?.id || null,
      })
    );
  }, [subView, mode, selectedQueueItem]);

  // Auto-save current crop's form entries to localStorage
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



  // --- SUB-VIEW 1: FILE UPLOAD ---
  const handleFileUpload = async (e) => {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;

  setIsUploading(true);
  try {
    const data = await api.uploadSketchFile(files);
    setUploadData(data);
    setCurrentPageIdx(0);
    setCurrentBoxes(data.pages[0]?.boxes || []);
    setImgDimensions(null);
    setSubView("review");
  } catch (err) {
    alert("Error uploading files: " + err.message);
  } finally {
    setIsUploading(false);
    e.target.value = "";
  }
};

  // --- SUB-VIEW 2: REVIEW CANVAS & MANUAL BOX DRAWING ---
  const activePage = uploadData?.pages[currentPageIdx];

  const getScaleFactors = () => {
    if (!imgDimensions || !activePage) return { scaleX: 1, scaleY: 1 };
    return {
      scaleX: imgDimensions.width / activePage.original_width,
      scaleY: imgDimensions.height / activePage.original_height,
    };
  };

  const activeStrokes = pageErases[currentPageIdx] || [];

const handleMouseDown = (e) => {
  if (!imageRef.current) return;
  const rect = imageRef.current.getBoundingClientRect();
  const { scaleX, scaleY } = getScaleFactors();

  const origX = (e.clientX - rect.left) / scaleX;
  const origY = (e.clientY - rect.top) / scaleY;

  setIsDrawing(true);
  if (reviewTool === "erase") {
    setCurrentStroke([{ x: origX, y: origY, r: brushRadius }]);
  } else {
    setStartPos({ x: origX, y: origY });
    setTempBox({ x1: origX, y1: origY, x2: origX, y2: origY });
  }
};

const handleMouseMove = (e) => {
  if (!imageRef.current) return;
  const rect = imageRef.current.getBoundingClientRect();
  const { scaleX, scaleY } = getScaleFactors();

  const currentX = (e.clientX - rect.left) / scaleX;
  const currentY = (e.clientY - rect.top) / scaleY;

  if (reviewTool === "erase") {
    setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    if (!isDrawing) return;
    setCurrentStroke((prev) => {
      const last = prev[prev.length - 1];
      // Sample points smoothly every few pixels for continuous circular strokes
      if (last && Math.hypot(currentX - last.x, currentY - last.y) < brushRadius * 0.35) {
        return prev;
      }
      return [...prev, { x: currentX, y: currentY, r: brushRadius }];
    });
    return;
  }

  if (!isDrawing || !startPos) return;
  setTempBox({
    x1: Math.min(startPos.x, currentX),
    y1: Math.min(startPos.y, currentY),
    x2: Math.max(startPos.x, currentX),
    y2: Math.max(startPos.y, currentY),
  });
};

const handleMouseUp = () => {
  if (isDrawing) {
    if (reviewTool === "erase" && currentStroke.length > 0) {
      setPageErases((prev) => ({
        ...prev,
        [currentPageIdx]: [...(prev[currentPageIdx] || []), currentStroke],
      }));
    } else if (reviewTool === "box" && tempBox) {
      if (tempBox.x2 - tempBox.x1 > 20 && tempBox.y2 - tempBox.y1 > 20) {
        setCurrentBoxes((prev) => [
          ...prev,
          {
            x1: Math.round(tempBox.x1),
            y1: Math.round(tempBox.y1),
            x2: Math.round(tempBox.x2),
            y2: Math.round(tempBox.y2),
          },
        ]);
      }
    }
  }
  setIsDrawing(false);
  setStartPos(null);
  setTempBox(null);
  setCurrentStroke([]);
};

const undoLastErase = () => {
  setPageErases((prev) => {
    const list = prev[currentPageIdx] || [];
    if (list.length === 0) return prev;
    return { ...prev, [currentPageIdx]: list.slice(0, -1) };
  });
};

const handleRotatePage = async () => {
  if (!activePage || isRotating) return;
  setIsRotating(true);
  try {
    const res = await api.rotatePage({
      page_image_path: activePage.page_image_path,
    });

    const cacheBuster = `?t=${Date.now()}`;
    const baseImgUrl = activePage.page_image_url.split("?")[0];

    setUploadData((prev) => {
      const updatedPages = [...prev.pages];
      updatedPages[currentPageIdx] = {
        ...updatedPages[currentPageIdx],
        original_width: res.original_width,
        original_height: res.original_height,
        boxes: res.boxes,
        page_image_url: `${baseImgUrl}${cacheBuster}`,
      };
      return { ...prev, pages: updatedPages };
    });

    setCurrentBoxes(res.boxes || []);
    setPageErases((prev) => ({ ...prev, [currentPageIdx]: [] }));
    setImgDimensions(null);
  } catch (err) {
    alert("Error rotating page: " + err.message);
  } finally {
    setIsRotating(false);
  }
};

const deleteBox = (idxToDelete) => {
  setCurrentBoxes((prev) => prev.filter((_, idx) => idx !== idxToDelete));
};

const goToPage = (newIdx) => {
  if (!uploadData || newIdx < 0 || newIdx >= uploadData.total_pages) return;
  setCurrentPageIdx(newIdx);
  setCurrentBoxes(uploadData.pages[newIdx]?.boxes || []);
  setImgDimensions(null);
};

const confirmCrops = async () => {
    if (!activePage) return;
    setIsUploading(true);

    const erasePoints = (pageErases[currentPageIdx] || [])
      .flat()
      .map((pt) => ({
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        r: Math.round(pt.r),
      }));

    try {
      await api.confirmCrops({
     file_id: activePage.file_id ?? uploadData?.file_id,
     page_number: activePage.page_number,
     page_image_path: activePage.page_image_path,
     boxes: currentBoxes,
     erase_points: erasePoints,
     user_id: userId,
   });

      await loadPendingQueue();

      // Remove the confirmed page from review pages & shift eraser state
      const remainingPages = (uploadData?.pages || []).filter(
        (_, idx) => idx !== currentPageIdx
      );

      setPageErases((prev) => {
        const updated = {};
        Object.keys(prev).forEach((k) => {
          const idx = Number(k);
          if (idx < currentPageIdx) updated[idx] = prev[idx];
          else if (idx > currentPageIdx) updated[idx - 1] = prev[idx];
        });
        return updated;
      });

      if (remainingPages.length > 0) {
        const nextIdx = Math.min(currentPageIdx, remainingPages.length - 1);
        setUploadData((prev) => ({
          ...prev,
          pages: remainingPages,
          total_pages: remainingPages.length,
        }));
        setCurrentPageIdx(nextIdx);
        setCurrentBoxes(remainingPages[nextIdx]?.boxes || []);
        setImgDimensions(null);
      } else {
        setUploadData(null);
        setCurrentPageIdx(0);
        setCurrentBoxes([]);
        setImgDimensions(null);
        setSubView("metadata");
      }
    } catch (err) {
      alert("Error cropping sketches: " + err.message);
    } finally {
      setIsUploading(false);
    }
  };

  // --- SUB-VIEW 3: METADATA SUBMISSION ---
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
    setSubmitMessage("");

    try {
      const result = await api.submitMetadata({
        cropped_product_id: selectedQueueItem.id,
        user_id: userId,
        username: username,
        is_backlog: mode === "backlog",
        ...formData,
        metal_weight: formData.metal_weight ? parseFloat(formData.metal_weight) : null,
        diamond_weight: formData.diamond_weight ? parseFloat(formData.diamond_weight) : null,
        total_weight_1: formData.total_weight_1 ? parseFloat(formData.total_weight_1) : null,
        total_weight_2: formData.total_weight_2 ? parseFloat(formData.total_weight_2) : null,
      });

        setSubmitMessage(
          `Saved: ${result.sketch_number}${result.style_number ? ` (${result.style_number})` : ""}`
        );

      // Remove saved crop from localStorage drafts
      const drafts = readDrafts(draftStorageKey);
      delete drafts[selectedQueueItem.id];
      localStorage.setItem(draftStorageKey, JSON.stringify(drafts));

      const updatedQueue = pendingQueue.filter((item) => item.id !== selectedQueueItem.id);
      const nextItem = updatedQueue.length > 0 ? updatedQueue[0] : null;
      setPendingQueue(updatedQueue);
      setSelectedQueueItem(nextItem);

      if (nextItem && drafts[nextItem.id]) {
        setFormData(drafts[nextItem.id].formData);
        if (drafts[nextItem.id].mode) setMode(drafts[nextItem.id].mode);
      } else {
        setFormData(getInitialMetadataForm(dropdowns.main_categories?.[0] || ""));
      }
      loadNextSerial();
    } catch (err) {
      alert("Error saving metadata: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const { scaleX, scaleY } = getScaleFactors();
const handleDeletePendingCrop = async (cropToDelete, e) => {
    if (e) e.stopPropagation();
    if (!cropToDelete) return;
    if (!window.confirm(`Delete Crop #${cropToDelete.id} (Page ${cropToDelete.page_number}) permanently?`)) {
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
        const nextItem = updatedQueue.length > 0 ? updatedQueue[0] : null;
        setSelectedQueueItem(nextItem);
        if (nextItem && drafts[nextItem.id]) {
          setFormData(drafts[nextItem.id].formData);
          if (drafts[nextItem.id].mode) setMode(drafts[nextItem.id].mode);
        } else {
          setFormData(getInitialMetadataForm(dropdowns.main_categories?.[0] || ""));
        }
      }
    } catch (err) {
      alert("Error deleting crop: " + err.message);
    }
  };


  return (
    <div className="flex flex-col gap-6">
      {/* Sub-navigation Header */}
      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl px-6 py-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-slate-900">Workflow Step:</span>
          <div className="flex gap-2">
            <button
              onClick={() => setSubView("upload")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                subView === "upload"
                  ? "bg-rose-50 text-rose-600 border border-rose-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              1. Upload File
            </button>
            <button
              onClick={() => uploadData && setSubView("review")}
              disabled={!uploadData}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-40 ${
                subView === "review"
                  ? "bg-rose-50 text-rose-600 border border-rose-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              2. Review Boxes
            </button>
            <button
              onClick={() => setSubView("metadata")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                subView === "metadata"
                  ? "bg-rose-50 text-rose-600 border border-rose-300"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              3. Pending Queue ({pendingQueue.length})
            </button>
          </div>
        </div>

        {submitMessage && (
          <span className="text-xs bg-emerald-50 border border-emerald-300 text-emerald-700 px-3 py-1 rounded-full font-medium">
            ✓ {submitMessage}
          </span>
        )}
      </div>

      {/* --- SUBVIEW 1: UPLOAD DROPZONE --- */}
      {subView === "upload" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 shadow-sm flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center text-2xl mb-4 shadow-sm">
            📁
          </div>
          <h3 className="text-xl font-bold text-slate-900 mb-1">
            {mode === "backlog" ? "Upload Backlog Sketches" : "Upload Daily Sketches"}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mb-6">
            Supports multi-page PDFs, high-res PNGs, and JPGs. OpenCV will scan and auto-detect individual jewelry sketches.
          </p>

          <label className="cursor-pointer">
            <span className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition flex items-center gap-2">
              {isUploading ? "Processing & Detecting..." : "Select PDF / Images"}
            </span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              multiple
              onChange={handleFileUpload}
              disabled={isUploading}
              className="hidden"
            />
          </label>
        </div>
      )}

      {/* --- SUBVIEW 2: REVIEW CANVAS & BOX EDITOR --- */}
    {subView === "review" && activePage && (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Review Detections — {activePage.source_filename || "Document"} (Page {activePage.page_number} • {uploadData?.total_pages} unconfirmed left)
              </h3>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => goToPage(currentPageIdx - 1)}
                  disabled={currentPageIdx === 0}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded disabled:opacity-30"
                >
                  ← Prev
                </button>
                <button
                  onClick={() => goToPage(currentPageIdx + 1)}
                  disabled={!uploadData || currentPageIdx >= uploadData.total_pages - 1}
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded disabled:opacity-30"
                >
                  Next →
                </button>
                <button
                  type="button"
                  onClick={handleRotatePage}
                  disabled={isRotating}
                  title="Rotate page 90° clockwise"
                  className="ml-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-xs font-bold rounded transition disabled:opacity-40"
                >
                  {isRotating ? "Rotating..." : "↻ Rotate 90°"}
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {reviewTool === "box"
                ? "Click ✕ on any red box to remove it, or drag on the page to draw a new box."
                : "Click or drag the circular brush to whiten stray pencil lines or smudges."}
            </p>
          </div>

          {/* Tool Switcher: Draw Box vs Circular Eraser */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
            <div className="flex rounded-lg bg-slate-200/70 p-0.5">
              <button
                type="button"
                onClick={() => setReviewTool("box")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                  reviewTool === "box"
                    ? "bg-white text-blue-600 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ▭ Draw Box
              </button>
              <button
                type="button"
                onClick={() => setReviewTool("erase")}
                className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                  reviewTool === "erase"
                    ? "bg-white text-rose-600 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                ⚪ Circular Eraser
              </button>
            </div>

            {reviewTool === "erase" && (
              <div className="flex items-center gap-2 pl-1">
                <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                  Size:
                  <input
                    type="range"
                    min={6}
                    max={60}
                    value={brushRadius}
                    onChange={(e) => setBrushRadius(Number(e.target.value))}
                    className="w-20 accent-rose-600 cursor-pointer"
                  />
                  <span className="font-mono text-[10px] w-7">{brushRadius}px</span>
                </label>
                <button
                  type="button"
                  onClick={undoLastErase}
                  disabled={activeStrokes.length === 0}
                  className="px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-[11px] font-bold rounded-md disabled:opacity-35"
                >
                  ↩ Undo
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-slate-600">
              {currentBoxes.length} Sketches Found
            </span>
            <button
              onClick={confirmCrops}
              disabled={isUploading}
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition disabled:opacity-50"
            >
              {isUploading
                ? "Cropping..."
                : uploadData && currentPageIdx < uploadData.total_pages - 1
                ? "Confirm & Next Page →"
                : "Confirm & Send to Queue →"}
            </button>
          </div>
        </div>

        <div
          className={`relative border border-slate-300 rounded-xl overflow-hidden self-center select-none bg-slate-50 ${
            reviewTool === "erase" ? "cursor-none" : "cursor-crosshair"
          }`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            setCursorPos(null);
            if (isDrawing) handleMouseUp();
          }}
        >
          <img
            ref={imageRef}
            src={getImageUrl(activePage.page_image_url)}
            alt="Page Scan"
            onLoad={(e) => {
              const target = e.currentTarget;
              setImgDimensions({ width: target.clientWidth, height: target.clientHeight });
            }}
            className="max-h-[680px] w-auto object-contain block pointer-events-none"
          />

          {/* Rendered White Circular Eraser Strokes */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ width: imgDimensions?.width || "100%", height: imgDimensions?.height || "100%" }}
          >
            {[...activeStrokes, ...(currentStroke.length ? [currentStroke] : [])].map(
              (stroke, sIdx) =>
                stroke.map((pt, pIdx) => (
                  <circle
                    key={`${sIdx}-${pIdx}`}
                    cx={pt.x * scaleX}
                    cy={pt.y * scaleY}
                    r={pt.r * scaleX}
                    fill="#ffffff"
                  />
                ))
            )}
          </svg>

          {/* Live Circular Brush Cursor Preview */}
          {reviewTool === "erase" && cursorPos && (
            <div
              style={{
                left: cursorPos.x - brushRadius * scaleX,
                top: cursorPos.y - brushRadius * scaleX,
                width: brushRadius * 2 * scaleX,
                height: brushRadius * 2 * scaleX,
              }}
              className="absolute rounded-full border-2 border-rose-500 bg-white/70 pointer-events-none"
            />
          )}

          {currentBoxes.map((box, idx) => {
            const left = box.x1 * scaleX;
            const top = box.y1 * scaleY;
            const width = (box.x2 - box.x1) * scaleX;
            const height = (box.y2 - box.y1) * scaleY;

            return (
              <div
                key={idx}
                style={{ left, top, width, height }}
                className={`absolute border-2 border-rose-500 bg-rose-500/10 group flex items-start justify-end p-1 transition ${
                  reviewTool === "erase" ? "pointer-events-none opacity-60" : "hover:bg-rose-500/25"
                }`}
              >
                {reviewTool === "box" && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteBox(idx);
                    }}
                    title="Delete Box"
                    className="w-5 h-5 bg-rose-600 text-white rounded-full text-[10px] flex items-center justify-center font-bold shadow hover:bg-rose-700"
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}

          {tempBox && reviewTool === "box" && (
            <div
              style={{
                left: tempBox.x1 * scaleX,
                top: tempBox.y1 * scaleY,
                width: (tempBox.x2 - tempBox.x1) * scaleX,
                height: (tempBox.y2 - tempBox.y1) * scaleY,
              }}
              className="absolute border-2 border-blue-500 bg-blue-500/20 pointer-events-none"
            />
          )}
        </div>
      </div>
    )}

      {/* --- SUBVIEW 3: PENDING QUEUE & METADATA FORM --- */}
      {subView === "metadata" && (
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
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pending Queue</span>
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
                    onClick={() => {
                      setSelectedQueueItem(item);
                      const drafts = readDrafts(draftStorageKey);
                      if (drafts[item.id]) {
                        setFormData(drafts[item.id].formData);
                        if (drafts[item.id].mode) setMode(drafts[item.id].mode);
                      } else {
                        setFormData(getInitialMetadataForm(dropdowns.main_categories?.[0] || ""));
                      }
                    }}
                    className={`w-full rounded-xl border p-2 flex items-center justify-between gap-2 text-left cursor-pointer transition ${
                      isCurrent ? "border-rose-300 bg-rose-50 shadow-sm" : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                        <img src={getImageUrl(item.image_url)} alt="Thumb" className="h-full w-full object-contain" />
                      </div>
                      <div className="truncate">
                        <p className={`text-xs font-bold ${isCurrent ? "text-rose-600" : "text-slate-800"}`}>
                          Crop #{item.id}
                        </p>
                        <p className="text-[10px] text-slate-400">Page {item.page_number} • {item.status}</p>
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

                  {/* Backlog vs New Sketch Toggle */}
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
      )}

      <ImageZoomModal
        imageUrl={zoomImageUrl}
        title={selectedQueueItem ? `Crop #${selectedQueueItem.id} (Page ${selectedQueueItem.page_number})` : "Sketch Preview"}
        onClose={() => setZoomImageUrl(null)}
      />
    </div>
  );
}