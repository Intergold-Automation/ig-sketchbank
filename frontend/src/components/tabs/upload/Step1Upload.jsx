// frontend/src/components/tabs/upload/Step1Upload.jsx
import React, { useState } from "react";
import { api } from "../../../services/api";

export default function Step1Upload({ mode, onUploaded }) {
  const [isUploading, setIsUploading] = useState(false);

  const handleFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      const data = await api.uploadSketchFile(files);
      onUploaded(data);
    } catch (err) {
      alert("Error uploading files: " + err.message);
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  return (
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
  );
}