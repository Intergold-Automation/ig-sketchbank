// frontend/src/components/tabs/Tab1Upload.jsx
import React, { useState, useEffect } from "react";
import { api } from "../../services/api";
import Step1Upload from "./upload/Step1Upload";
import Step2ReviewCanvas from "./upload/Step2ReviewCanvas";
import Step3MetadataQueue from "./upload/Step3MetadataQueue";

export default function Tab1Upload({ userId }) {
  const sessionKey = `sketchbank_upload_session_${userId || "anon"}`;
  const savedSession = (() => {
    try {
      return JSON.parse(localStorage.getItem(sessionKey) || "{}");
    } catch {
      return {};
    }
  })();

  const [mode, setMode] = useState(savedSession.mode || "backlog");
  const [subView, setSubView] = useState(savedSession.subView || "upload"); // "upload" | "review" | "metadata"
  const [uploadData, setUploadData] = useState(null);
  const [pendingQueue, setPendingQueue] = useState([]);
  const [submitMessage, setSubmitMessage] = useState("");

  const loadPendingQueue = async () => {
    try {
      const data = await api.getPendingProducts();
      setPendingQueue(data);
    } catch (e) {
      console.error("Could not load pending queue", e);
    }
  };

  useEffect(() => {
    loadPendingQueue();
  }, []);

  useEffect(() => {
    localStorage.setItem(
      sessionKey,
      JSON.stringify({ subView, mode, selectedCropId: savedSession.selectedCropId || null })
    );
  }, [subView, mode]);

  const handleUploadComplete = (data) => {
    setUploadData(data);
    setSubView("review");
  };

  const handleReviewComplete = async () => {
    await loadPendingQueue();
    setUploadData(null);
    setSubView("metadata");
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

      {subView === "upload" && (
        <Step1Upload mode={mode} onUploaded={handleUploadComplete} />
      )}

      {subView === "review" && uploadData && (
        <Step2ReviewCanvas
          uploadData={uploadData}
          setUploadData={setUploadData}
          onPageConfirmed={loadPendingQueue}
          onAllConfirmed={handleReviewComplete}
        />
      )}

      {subView === "metadata" && (
        <Step3MetadataQueue
          userId={userId}
          mode={mode}
          setMode={setMode}
          pendingQueue={pendingQueue}
          setPendingQueue={setPendingQueue}
          onSavedMessage={setSubmitMessage}
        />
      )}
    </div>
  );
}