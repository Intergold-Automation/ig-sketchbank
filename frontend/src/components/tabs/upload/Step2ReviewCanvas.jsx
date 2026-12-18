// frontend/src/components/tabs/upload/Step2ReviewCanvas.jsx
import React, { useState, useRef } from "react";
import { api, getImageUrl } from "../../../services/api";

export default function Step2ReviewCanvas({
  uploadData,
  setUploadData,
  onPageConfirmed,
  onAllConfirmed,
}) {
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [currentBoxes, setCurrentBoxes] = useState(uploadData.pages[0]?.boxes || []);
  const [imgDimensions, setImgDimensions] = useState(null);

  // Drawing & eraser state
  const imageRef = useRef(null);
  const [reviewTool, setReviewTool] = useState("box"); // "box" | "erase"
  const [brushRadius, setBrushRadius] = useState(18);
  const [pageErases, setPageErases] = useState({});
  const [currentStroke, setCurrentStroke] = useState([]);
  const [cursorPos, setCursorPos] = useState(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState(null);
  const [tempBox, setTempBox] = useState(null);
  const [isRotating, setIsRotating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const activePage = uploadData.pages[currentPageIdx];
  if (!activePage) return null;

  const scaleX = imgDimensions ? imgDimensions.width / activePage.original_width : 1;
  const scaleY = imgDimensions ? imgDimensions.height / activePage.original_height : 1;
  const activeStrokes = pageErases[currentPageIdx] || [];

  const clampPoint = (x, y) => ({
    x: Math.max(0, Math.min(activePage.original_width, x)),
    y: Math.max(0, Math.min(activePage.original_height, y)),
  });

  const handleMouseDown = (e) => {
    if (!imageRef.current) return;
    const rect = imageRef.current.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / scaleX;
    const rawY = (e.clientY - rect.top) / scaleY;
    const { x: origX, y: origY } = clampPoint(rawX, rawY);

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
    const rawX = (e.clientX - rect.left) / scaleX;
    const rawY = (e.clientY - rect.top) / scaleY;
    const { x: currentX, y: currentY } = clampPoint(rawX, rawY);

    if (reviewTool === "erase") {
      setCursorPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (!isDrawing) return;
      setCurrentStroke((prev) => {
        const last = prev[prev.length - 1];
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
    if (isRotating) return;
    setIsRotating(true);
    try {
      const res = await api.rotatePage({
        file_id: activePage.file_id ?? uploadData.file_id,
        page_number: activePage.page_number,
      });

      const baseImgUrl = activePage.page_image_url.split("?")[0];
      setUploadData((prev) => {
        const updatedPages = [...prev.pages];
        updatedPages[currentPageIdx] = {
          ...updatedPages[currentPageIdx],
          original_width: res.original_width,
          original_height: res.original_height,
          boxes: res.boxes,
          page_image_url: `${baseImgUrl}?t=${Date.now()}`,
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

  const goToPage = (newIdx) => {
    if (newIdx < 0 || newIdx >= uploadData.total_pages) return;
    setCurrentPageIdx(newIdx);
    setCurrentBoxes(uploadData.pages[newIdx]?.boxes || []);
    setImgDimensions(null);
  };

  const confirmCrops = async () => {
    setIsSaving(true);
    const erasePoints = (pageErases[currentPageIdx] || [])
      .flat()
      .map((pt) => ({
        x: Math.round(pt.x),
        y: Math.round(pt.y),
        r: Math.round(pt.r),
      }));

    try {
      await api.confirmCrops({
        file_id: activePage.file_id ?? uploadData.file_id,
        page_number: activePage.page_number,
        boxes: currentBoxes,
        erase_points: erasePoints,
      });

      await onPageConfirmed();

      const remainingPages = uploadData.pages.filter((_, idx) => idx !== currentPageIdx);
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
        await onAllConfirmed();
      }
    } catch (err) {
      alert("Error cropping sketches: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Review Detections — {activePage.source_filename || "Document"} (Page {activePage.page_number} • {uploadData.total_pages} unconfirmed left)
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
                disabled={currentPageIdx >= uploadData.total_pages - 1}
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

        {/* Tool Switcher */}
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
            disabled={isSaving}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/20 transition disabled:opacity-50"
          >
            {isSaving
              ? "Cropping..."
              : currentPageIdx < uploadData.total_pages - 1
              ? "Confirm & Next Page →"
              : "Confirm & Send to Queue →"}
          </button>
        </div>
      </div>

      {/* Whiteboard Margin Container (lets you crop sketches right on the page border) */}
      <div
        className={`w-full overflow-auto border border-slate-300 rounded-xl bg-white p-12 flex justify-center select-none ${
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
        <div className="relative inline-block border border-dashed border-slate-300 bg-slate-50">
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

          {currentBoxes.map((box, idx) => (
            <div
              key={idx}
              style={{
                left: box.x1 * scaleX,
                top: box.y1 * scaleY,
                width: (box.x2 - box.x1) * scaleX,
                height: (box.y2 - box.y1) * scaleY,
              }}
              className={`absolute border-2 border-rose-500 bg-rose-500/10 group flex items-start justify-end p-1 transition ${
                reviewTool === "erase" ? "pointer-events-none opacity-60" : "hover:bg-rose-500/25"
              }`}
            >
              {reviewTool === "box" && (
                <button
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setCurrentBoxes((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  title="Delete Box"
                  className="w-5 h-5 bg-rose-600 text-white rounded-full text-[10px] flex items-center justify-center font-bold shadow hover:bg-rose-700"
                >
                  ✕
                </button>
              )}
            </div>
          ))}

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
      </div>
  );
}