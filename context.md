




# Project Context: Jewelry OS — Sketchbank (`ig-sketchbank`)

## 1. What This Project Is
This is an internal full-stack web application for storing, cropping, tagging, searching, and reviewing jewelry sketches.
- Users upload multi-page PDFs or images (PNG/JPG/JPEG).
- OpenCV automatically detects individual sketches on each page, and users can manually draw boxes, delete boxes, rotate pages 90°, or use a circular eraser before confirming crops.
- Confirmed crops go into a user-specific **Pending Queue**, where users fill in jewelry metadata (with Backlog vs. New Sketch modes) and save them to PostgreSQL.
- When a sketch is saved, Google **SigLIP 2** (`models--google--siglip2-so400m-patch14-384`) runs in the background to save an image embedding vector for AI visual and natural-language search.
- Users can search and filter the catalog using multi-select SQL filters **combined** with an integrated collapsible AI Search panel (image upload, drag-and-drop, `Ctrl + V` paste, or text description, returning up to the top 2000 matches).
- Other features include Master Data dropdown management, Productivity Reports, Audit Logs, and Admin User Management.

## 2. Tech Stack & Environment
- **Backend:** Python, FastAPI, SQLAlchemy, PostgreSQL, Pydantic, bcrypt, PyJWT, OpenCV (`cv2`), `pdf2image` (Poppler), Pillow, PyTorch + Transformers (SigLIP 2).
- **Frontend:** React (Vite, plain JavaScript `.jsx`/`.js`), Tailwind CSS, `lucide-react`.
- **Storage:** Images/PDFs are saved on disk in the shared folder configured by `STORAGE_DIR` in `backend/.env` (subfolders: `raw_uploads/`, `temp_pages/`, `cropped_products/`). PostgreSQL stores metadata, paths, and binary embedding vectors.
- **Auth:** JWT Bearer tokens (`Authorization: Bearer <token>`) with `bcrypt` password hashing.
- **Roles:** `"admin"`, `"designer"`, `"merchandiser"` (stored directly as a string column on the `users` table).
- **Local AI Model Path:** `hf_model_cache/models--google--siglip2-so400m-patch14-384/` (set via `SIGLIP2_MODEL_DIR` in `backend/.env`).
- **Database Scripts:** Portable PostgreSQL via `start_db.bat` / `stop_db.bat` (`D:\pgsql`). Note: `backend/.env` holds `DATABASE_URL`, `STORAGE_DIR`, `SIGLIP2_MODEL_DIR`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, and `ACCESS_TOKEN_EXPIRE_MINUTES`.

## 3. Current Directory Structure
```text
ig-sketchbank/
├── start.bat
├── .gitignore
├── backend/
│   ├── .env
│   ├── requirements.txt
│   ├── start_db.bat
│   ├── stop_db.bat
│   ├── db_drop.py                 # Drops & recreates public schema (CASCADE) for clean resets
│   ├── db_create.py               # Creates all tables from models.py
│   ├── db_seed.py                 # Seeds initial users + all master dropdown lookup tables
│   └── app/
│       ├── main.py                # FastAPI entrypoint, CORS, /storage mount, routers, /api/health, frontend dist
│       ├── database/
│       │   ├── database.py        # SQLAlchemy engine, SessionLocal, Base, get_db()
│       │   └── models.py          # All PostgreSQL table definitions
│       ├── routers/
│       │   ├── auth.py            # Combined password/JWT helpers + /api/auth/* + /api/admin/*
│       │   ├── ingestion.py       # /api/ingestion/* (upload, rotate-page, confirm-crops, delete pending)
│       │   ├── metadata.py        # /api/metadata/* (dropdowns, next-serial, queue, submit, update, review-status)
│       │   ├── search.py          # POST /api/search/products (multi-select SQL + AI IDs ranking)
│       │   ├── similarity.py      # /api/similarity/* (search-by-file, search-by-text, by-product, backfill)
│       │   ├── masters.py         # /api/masters/* (CRUD for dropdown lookup tables)
│       │   ├── reports.py         # /api/reports/productivity (KPIs, designer/category/customer stats, timeline)
│       │   └── logs.py            # /api/logs (paginated, filterable audit logs)
│       └── services/
│           ├── vision.py          # OpenCV sketch auto-detection (CLAHE, adaptive threshold, column merging)
│           └── embedding_service.py # Lazy-loaded SigLIP 2 image/text embedding extraction & cosine similarity
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.jsx                # Login gate, session restore, activeTab state, renders active tab
        ├── main.jsx
        ├── services/
        │   └── api.js             # Single fetch wrapper with JWT header, auto-logout on 401/suspended, all API calls
        └── components/
            ├── common/
            │   ├── Navbar.jsx             # Owns tab list & role-based visibility (hides User Management from non-admins)
            │   ├── MetadataForm.jsx       # 7-section metadata form, Backlog/Daily modes, auto sketch# preview, ChipGroup
            │   ├── SearchableSelect.jsx   # Reusable click-to-search single-select dropdown (used for all 5 designer fields)
            │   ├── MultiSelectDropdown.jsx # Reusable searchable checkbox dropdown (used in Textual Search filter sidebar)
            │   ├── ProductCard.jsx        # Card for catalog grid (Review status pill/button + single Edit button)
            │   └── ImageZoomModal.jsx     # Fullscreen scroll-to-zoom & drag-to-pan image preview modal
            └── tabs/
                ├── Tab1Upload.jsx         # Switcher for the 3-step upload workflow
                ├── upload/
                │   ├── Step1Upload.jsx        # PDF/image upload dropzone
                │   ├── Step2ReviewCanvas.jsx  # Cropping canvas with 48px white border, box draw/delete, rotate, circular eraser
                │   └── Step3MetadataQueue.jsx # Pending queue sidebar, localStorage drafts, Backlog/New Sketch toggle, save/delete
                ├── TextualSearch.jsx      # Multi-select filter sidebar + Apply Filters + collapsible AI Search panel + Edit modal
                ├── MasterManager.jsx      # CRUD UI for all master dropdown tables (including Setting Type)
                ├── ProductivityReport.jsx # Time-filtered KPI cards, designer leaderboard, category & customer breakdown
                ├── LogsViewer.jsx         # Searchable/filterable paginated audit log table
                └── AdminUsers.jsx         # Admin-only create user, reset password, suspend/activate, delete user

```

*(Deleted legacy files: `backend/app/security.py`, `backend/app/routers/admin.py`, `backend/seed_users.py`, `backend/init_db.py`, and standalone `ImageSimilarity.jsx` tab since AI Search is now integrated inside `TextualSearch.jsx`.)*

## 4. Database Schema Summary (`models.py`)

We intentionally cleaned up the schema to keep it simple:

* `User`: `id`, `username`, `hashed_password`, `role` (`"admin"`, `"designer"`, `"merchandiser"`), `is_active`, `created_at`. (No separate `roles` table.)
* `UploadedPDF`: `id`, `file_name`, `file_path`, `uploaded_at`, `uploaded_by_user_id`.
* `CroppedProduct`: `id`, `pdf_id`, `page_number`, `cropped_image_path`, `status` (`"PENDING"` or `"ACTIVE"`), `created_at`, `created_by_user_id`. (Removed `debug_image_path`.)
* **Master lookup tables** (one table per dropdown): `MainCategory` (has `short_code`), `Category` (FK `main_category_id`, has `short_code`), `Subcategory1` (FK `category_id`), `Subcategory2` (FK `category_id`), `DiamondType`, `Shape`, `Cut`, `Market`, `MetalType`, `Designer`, `ColourStone`, `CustomerNumber`, `SettingType`.
* `ProductMetadata`:
* Identity: `serial_number`, `sketch_number` (unique, required), `style_number` (optional), `sketch_date`, `grade`, `initiation_type`, `initiation_trigger`, `creative_designer`, `concept_designer_1`, `concept_designer_2`.
* Classifications: `main_category` (required), `categories` (JSON list), `subcategory_1` (JSON list), `subcategory_2` (JSON list).
* Specs: `metal_type`, `metal_weight`, `diamond_type`, `diamond_weight`, `setting_type` (single-select), `shapes` (JSON list), `cuts` (JSON list), `colour_stones` (JSON list).
* Lineage: `total_weight_designer_1`, `total_weight_1`, `total_weight_designer_2`, `total_weight_2`.
* Commercial: `customer_number` (no `customer_name` / `Customer` table), `market`, `is_exclusive`, `is_backlog`, `collection`, `remarks`.
* Status & Future Media: `review_status` (`"NOT_REVIEWED"` default or `"REVIEWED"`), `assets` (JSON flags), `additional_photos` (JSON dict intended to store paths of future photos uploaded against an existing sketch/style number).
* Timestamps: `created_at`, `updated_at` (timezone-aware UTC).


* `AuditLog`: `id`, `user_id`, `username`, `action`, `style_number`, `details`, `created_at`.
* `ProductEmbedding`: `id`, `cropped_product_id` (unique FK, cascade delete), `embedding_vector` (LargeBinary float32), `model_version` (`"siglip2-so400m-patch14-384"`), `created_at`.
*(Removed the 6 unused many-to-many join tables and `product_attachments` table.)*

## 5. Key API Endpoints & Rules

* **Auth (`routers/auth.py`):**
* `POST /api/auth/login`, `GET /api/auth/me`
* Admin-only (`require_admin`): `GET /api/admin/users`, `POST /api/admin/users`, `PUT /api/admin/users/{id}/password`, `PATCH /api/admin/users/{id}/status`, `DELETE /api/admin/users/{id}` (preserves historical logs/uploads by setting FKs to `NULL`).
* `require_merchandiser` restricts review-status toggling strictly to users with `role == "merchandiser"`.


* **Upload & Cropping (`routers/ingestion.py`):**
* `POST /api/ingestion/upload`, `POST /api/ingestion/rotate-page`, `POST /api/ingestion/confirm-crops`, `DELETE /api/ingestion/pending-crops/{crop_id}`.
* Looks up temp page images safely by `(file_id, page_number)` and verifies ownership (does NOT trust raw server file paths or `user_id` from the frontend).


* **Metadata (`routers/metadata.py`):**
* Uses Pydantic schema `SketchForm` (variable name `data`) instead of the old `SubmitCockpitMetadata`.
* Auto-generates sketch numbers as `SM LD [YearChar][ProdCode][5DigitSerial]-[DiaWt][SalesCode]` using `LOCK TABLE product_metadata IN SHARE ROW EXCLUSIVE MODE` + `MAX(serial_number) + 1` to prevent collisions across concurrent users. Blocks duplicate `sketch_number` on both create and edit.
* `PATCH /api/metadata/products/{metadata_id}/review-status` (merchandiser only) toggles `REVIEWED` / `NOT_REVIEWED` and writes to `AuditLog`.


* **Search (`routers/search.py`):**
* `POST /api/search/products` accepts `SearchFilters` JSON body (switched from GET so up to 2000 `ai_product_ids` can be sent cleanly).
* Uses **OR** logic within each multi-select field and **AND** logic across different fields.
* Combined designer filters: `concept_designers` matches `concept_designer_1 OR concept_designer_2`; `total_weight_designers` matches `total_weight_designer_1 OR total_weight_designer_2`.
* Supports `q`, `date_from`/`date_to`, `main_categories`, `categories`, `subcategories_1`, `subcategories_2`, `grades`, `initiation_triggers`, `customer_numbers`, `markets`, `metal_types`, `metal_weight_min`/`max`, `diamond_types`, `diamond_weight_min`/`max`, `setting_types`, `shapes`, `cuts`, `colour_stones`, `review_statuses`, `is_exclusive`, and `ai_product_ids` (preserves similarity rank order).


* **Similarity (`routers/similarity.py`):**
* `POST /api/similarity/search-by-file` and `GET /api/similarity/search-by-text` support `limit` up to `2000` using a shared `run_similarity_search` helper.



## 6. Key Frontend Behaviors Recently Implemented

* **Navbar tabs:** `Sketch Upload`, `Textual Search`, `Master Data`, `Productivity Report`, `Logs`, `User Management` (admin only), `My Profile`.
* **Step2ReviewCanvas.jsx:** Has 48px white border padding (`p-12`) around the scan image with edge-clamped dragging so sketches near the page border can be cropped easily.
* **MetadataForm.jsx:**
* Uses `SearchableSelect` for all 5 designer fields (`creative_designer`, `concept_designer_1`, `concept_designer_2`, `total_weight_designer_1`, `total_weight_designer_2`).
* **Concept Designer 1** is shown in Backlog mode too.
* **Setting Type** (single-select) is shown in both Backlog and New Sketch modes.
* All single-select and multi-select fields are deselectable by clicking again (or clicking `×` on dropdowns).


* **TextualSearch.jsx:**
* Multi-select filter sidebar with an **Apply Filters** button (shows a yellow dot when draft filters differ from applied filters) and **Reset All**.
* Collapsible **AI Visual & Natural Language Search** panel at the top of the grid area (image upload, drag-and-drop, `Ctrl + V` paste, text prompt; fetches top 2000 matches and combines them with sidebar filters).
* Edit modal loads all saved fields properly (including `sketch_date`, `grade`, `is_backlog`, `initiation_type`, `initiation_trigger`, `setting_type`, `customer_number`).


* **ProductCard.jsx:** Shows `style_number || sketch_number || "Untitled"`, `customer_number` on the Exclusive badge, `Reviewed / Not Reviewed` pill (clickable only when `canReview` is true for merchandisers), and one `Edit` button.

## 7. Default Seed Users (`db_seed.py`)

* `admin` / `admin123` (role: `admin`)
* `designer1` / `pass123` (role: `designer`)
* `merchandiser1` / `pass123` (role: `merchandiser`)

## 8. How I Like to Work in This Chat

* Keep everything **simple, readable, and explained in plain words**.
* Think **step by step**: discuss the design/trade-offs first and wait for my go-ahead before generating code.
* If a change is small, give targeted snippets; if a change is big, give the entire updated function or file cleanly.
* Keep naming simple and consistent (e.g. `SketchForm`, `data`, `get_current_user` from `routers/auth.py`).



