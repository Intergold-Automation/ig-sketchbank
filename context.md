
# Project Context: Jewelry OS — Sketchbank (`ig-sketchbank`)

## 1. What This Project Is
This is an internal full-stack web application for storing, cropping, tagging, searching, reviewing, and managing multi-view jewelry sketches.
- Users upload multi-page PDFs or images (PNG/JPG/JPEG).
- OpenCV automatically detects individual sketches on each page, and users can manually draw boxes, delete boxes, rotate pages 90°, or use a circular eraser before confirming crops.
- Confirmed crops go into a user-specific **Pending Queue** with **3 modes**:
  1. **Backlog Sketch** (simplified optional fields + `CON1` designer picker)
  2. **New Sketch** (full metadata fields + `CR`/`CON1`/`CON2`/`TWT1`/`TWT2` designer picker + `Design Brief Name`)
  3. **Attach View / Ref** (attach a cropped photo directly to an existing sketch/style number as a single view, multi-view combo, or `Reference` image, with designer and date)
- When a sketch or view is saved, Google **SigLIP 2** (`models--google--siglip2-so400m-patch14-384`) runs in the background to store an embedding vector per **view** (`product_views`). AI search compares against **all** views (Front, Top, Side, 3D, Reference) and deduplicates results by `product_metadata_id`, showing the single base/primary product card once ranked by best score.
- Users can search and filter the catalog using multi-select SQL filters **combined** with an integrated collapsible AI Search panel (image upload, drag-and-drop, `Ctrl + V` paste, or text description, returning up to the top 2000 matches).
- Other features include Master Data dropdown management, multi-view photo gallery/upload/delete inside the Edit Details modal, Productivity Reports, Audit Logs, and Admin User Management.

## 2. Tech Stack & Environment
- **Backend:** Python, FastAPI, SQLAlchemy, PostgreSQL, Pydantic, bcrypt, PyJWT, OpenCV (`cv2`), `pdf2image` (Poppler), Pillow, PyTorch + Transformers (SigLIP 2).
- **Frontend:** React (Vite, plain JavaScript `.jsx`/`.js`), Tailwind CSS, `lucide-react`.
- **Storage:** **Single folder only:** `STORAGE_DIR/cropped_products/` (removed `raw_uploads/` and `temp_pages/`).
  - Temporary uploaded PDFs/images and rendered page PNGs use `_tmp_` prefixes inside `cropped_products/` and are automatically deleted right after page extraction / confirming crops.
  - Final saved filenames:
    - Base/primary sketch: `<sketch_number>.<ext>` (fallback `-v1`)
    - Secondary single or combined views: `<sketch_number>-<codes>-v<N>.<ext>` (e.g., `SM LD ZE00001-050HP-fv-tv-v1.png`)
    - Reference images: `<sketch_number>-ref<N>.<ext>`
- **Auth:** JWT Bearer tokens (`Authorization: Bearer <token>`) with `bcrypt` password hashing.
- **Roles:** `"admin"`, `"designer"`, `"merchandiser"` (stored directly as a string column on the `users` table).
- **Local AI Model Path:** `hf_model_cache/models--google--siglip2-so400m-patch14-384/` (set via `SIGLIP2_MODEL_DIR` in `backend/.env`).
- **Database Scripts:** Portable PostgreSQL via `start_db.bat` / `stop_db.bat` (`D:\pgsql`). `backend/.env` holds `DATABASE_URL`, `STORAGE_DIR`, `SIGLIP2_MODEL_DIR`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, and `ACCESS_TOKEN_EXPIRE_MINUTES`.
- **GitHub Remote:** `https://github.com/Intergold-Automation/IG_Sketchbank.git`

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
│   ├── db_seed.py                 # Seeds users, 66 designer codes, 105 customers, view types, master dropdowns
│   └── app/
│       ├── main.py                # FastAPI entrypoint, CORS, /storage mount, routers, /api/health, frontend dist
│       ├── database/
│       │   ├── database.py        # SQLAlchemy engine, SessionLocal, Base, get_db()
│       │   └── models.py          # All PostgreSQL table definitions
│       ├── routers/
│       │   ├── auth.py            # Combined password/JWT helpers + /api/auth/* + /api/admin/*
│       │   ├── ingestion.py       # /api/ingestion/* (upload, rotate-page, confirm-crops, delete pending + tmp cleanup)
│       │   ├── metadata.py        # /api/metadata/* (dropdowns, next-serial, queue, submit, update, review-status, views CRUD)
│       │   ├── search.py          # POST /api/search/products (multi-select SQL + customer name/group + AI IDs ranking)
│       │   ├── similarity.py      # /api/similarity/* (multi-view SigLIP 2 search deduplicated per product)
│       │   ├── masters.py         # /api/masters/* (CRUD for all lookups including customers, designers status, view_types, design_briefs)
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
        │   └── api.js             # Single fetch wrapper with JWT header, auto-logout on 401/suspended, all API calls (+ views helpers)
        └── components/
            ├── common/
            │   ├── Navbar.jsx             # Owns tab list & role-based visibility (hides User Management from non-admins)
            │   ├── MetadataForm.jsx       # Reusable form: Backlog/Daily/Edit layouts, DesignerRolePicker, ChipGroup, auto sketch#, customer preview
            │   ├── SearchableSelect.jsx   # Reusable click-to-search single-select dropdown
            │   ├── MultiSelectDropdown.jsx # Reusable searchable checkbox dropdown (used in Textual Search filter sidebar)
            │   ├── ProductCard.jsx        # Card for catalog grid (Review status pill/button + single Edit button)
            │   └── ImageZoomModal.jsx     # Fullscreen scroll-to-zoom & drag-to-pan image preview modal
            └── tabs/
                ├── Tab1Upload.jsx         # Switcher for the 3-step upload workflow
                ├── upload/
                │   ├── Step1Upload.jsx        # PDF/image upload dropzone
                │   ├── Step2ReviewCanvas.jsx  # Cropping canvas with 48px white border, box draw/delete, rotate, circular eraser
                │   └── Step3MetadataQueue.jsx # Pending queue sidebar (matches right panel height), empty state, drafts, Backlog/New/Attach modes
                ├── TextualSearch.jsx      # Multi-select filter sidebar + Apply Filters + collapsible AI Search panel + Edit modal with Views gallery
                ├── MasterManager.jsx      # CRUD UI for all master tables (3-field Customers, Designer Active/Inactive toggle, View Types w/ short codes, Design Briefs)
                ├── ProductivityReport.jsx # Time-filtered KPI cards, designer leaderboard, category & customer breakdown
                ├── LogsViewer.jsx         # Searchable/filterable paginated audit log table
                └── AdminUsers.jsx         # Admin-only create user, reset password, suspend/activate, delete user

```

## 4. Database Schema Summary (`models.py`)

* `User`: `id`, `username`, `hashed_password`, `role` (`"admin"`, `"designer"`, `"merchandiser"`), `is_active`, `created_at`.
* `UploadedPDF`: `id`, `file_name`, `file_path`, `uploaded_at`, `uploaded_by_user_id`.
* `CroppedProduct`: `id`, `pdf_id`, `page_number`, `cropped_image_path`, `status` (`"PENDING"` or `"ACTIVE"`), `created_at`, `created_by_user_id`.
* **Master lookup tables:**
* `MainCategory` (`name`, `short_code`)
* `Category` (`name`, FK `main_category_id`, `short_code`)
* `Subcategory1` (`name`, FK `category_id`)
* `Subcategory2` (`name`, FK `category_id`)
* `DiamondType`, `Shape`, `Cut`, `Market`, `MetalType`, `ColourStone`, `SettingType`
* `Designer`: `id`, `name` (unique short code), `is_active` (`Boolean, default=True, nullable=False`)
* `Customer` (`customers` table, renamed from `CustomerNumber`): `id`, `customer_number` (unique, required, indexed), `customer_name` (nullable, duplicates allowed), `customer_group` (nullable, duplicates allowed)
* `ViewType` (`view_types`): `id`, `name` (unique), `short_code` (`fv`, `tv`, `sv`, `3d`, `ref`)
* `DesignBrief` (`design_briefs`): `id`, `name` (unique)


* `ProductMetadata`:
* Identity: `serial_number`, `sketch_number` (unique, required), `style_number` (optional), `sketch_date`, `grade`, `design_brief_name`, `reference_sketch_number`, `reference_style_number`, `initiation_type`, `initiation_trigger`, `creative_designer`, `concept_designer_1`, `concept_designer_2`.
* Classifications: `main_category` (required), `categories` (JSON list), `subcategory_1` (JSON list), `subcategory_2` (JSON list).
* Specs: `metal_type`, `metal_weight`, `diamond_type`, `diamond_weight`, `setting_type` (single-select), `shapes` (JSON list), `cuts` (JSON list), `colour_stones` (JSON list).
* Designer Lineage: `total_weight_designer_1`, `total_weight_designer_2`. *(Removed `total_weight_1` and `total_weight_2`.)*
* Commercial: `customer_number` (indexed), `customer_name` (auto-filled from `customers`), `customer_group` (auto-filled from `customers`), `market`, `is_exclusive`, `is_backlog`, `collection`, `remarks`.
* Status & Relations: `review_status` (`"NOT_REVIEWED"` default or `"REVIEWED"`), `assets` (UI section removed; column still optional/legacy in backend and can be dropped later), `views` relationship (`cascade="all, delete-orphan"`). *(Removed `additional_photos` JSON column.)*
* Timestamps: `created_at`, `updated_at` (timezone-aware UTC).


* `ProductView` (`product_views`):
* `id`, `product_metadata_id` (FK CASCADE), `cropped_product_id` (nullable FK for direct uploads)
* `image_path`, `view_types` (JSON list, e.g., `["Front View", "Top View"]` or `["Reference"]`), `version` (int, auto-incremented per sketch + view combo / reference count)
* `designer`, `view_date` (default today, indexed), `is_primary` (`Boolean`), `created_by_user_id`, `created_at`
* `embedding` relationship (`cascade="all, delete-orphan"`).


* `AuditLog`: `id`, `user_id`, `username`, `action`, `style_number`, `details`, `created_at`.
* `ProductEmbedding`: `id`, `product_view_id` (unique FK to `product_views.id`, cascade delete — changed from `cropped_product_id`), `embedding_vector` (LargeBinary float32), `model_version` (`"siglip2-so400m-patch14-384"`), `created_at`.

## 5. Key API Endpoints & Rules

* **Auth (`routers/auth.py`):**
* `POST /api/auth/login`, `GET /api/auth/me`
* Admin-only (`require_admin`): `GET/POST /api/admin/users`, `PUT /api/admin/users/{id}/password`, `PATCH /api/admin/users/{id}/status`, `DELETE /api/admin/users/{id}`.
* `require_merchandiser` restricts review-status toggling strictly to `role == "merchandiser"`.


* **Upload & Cropping (`routers/ingestion.py`):**
* `POST /api/ingestion/upload`, `POST /api/ingestion/rotate-page`, `POST /api/ingestion/confirm-crops`, `DELETE /api/ingestion/pending-crops/{crop_id}`.
* Uses only `STORAGE_DIR/cropped_products/`. Temp raw uploads use `_tmp_raw_*` and are deleted right after splitting into pages (releasing PIL handle on Windows). Temp pages use `_tmp_<id>_page_<num>.png` and are deleted right after `confirm-crops`.


* **Masters (`routers/masters.py`):**
* Supports `designers` (with `is_active` toggle), `customers` (3 fields: `customer_number` unique, `customer_name`, `customer_group`), `view_types` (with `short_code`), `design_briefs`, plus all existing lookup tables.
* Renaming a master option does NOT auto-cascade to historical `product_metadata` rows (can be updated via SQL if ever needed).


* **Metadata & Views (`routers/metadata.py`):**
* `GET /api/metadata/dropdowns/master` returns `designers` (all, for Search), `designer_details`, `active_designers` (active only, for Ingestion / Attach / Upload), `customers` (full objects), `customer_numbers`, `customer_names`, `customer_groups`, `view_types`, `view_type_details`, `design_briefs`, `existing_sketches`, `existing_sketch_numbers`, `existing_style_numbers`.
* `POST /api/metadata/submit` uses `LOCK TABLE product_metadata IN SHARE ROW EXCLUSIVE MODE` + `MAX(serial_number) + 1`, auto-fills `customer_name`/`customer_group` via `lookup_customer_details`, renames base image to `<sketch_number>.<ext>`, creates the primary `ProductView` (`is_primary=True`), and queues SigLIP 2 embedding in background.
* `POST /api/metadata/views/attach-crop` attaches a pending queue crop to an existing sketch as a new view/reference, renames file, marks crop `ACTIVE`, creates `ProductView`, queues embedding, logs `ADD_VIEW`.
* `POST /api/metadata/views/upload` uploads an image directly from Edit Details (`FormData`), saves with naming convention, creates `ProductView`, queues embedding, logs `ADD_VIEW`.
* `GET /api/metadata/products/{metadata_id}/views` returns all views for a sketch.
* `DELETE /api/metadata/views/{view_id}` blocks deleting `is_primary` views, deletes file from disk, deletes DB row (cascades embedding), logs `DELETE_VIEW`, does not renumber remaining versions.
* `PATCH /api/metadata/products/{metadata_id}/review-status` (merchandiser only).


* **Search (`routers/search.py`):**
* `POST /api/search/products` accepts `SearchFilters` JSON body (OR within each multi-select field, AND across fields).
* Includes `customer_names`, `customer_groups`, universal search `q` across `design_brief_name`, `reference_sketch_number`, `reference_style_number`, `customer_name`, `customer_group`, plus `views_count` per item.
* Preserves `ai_product_ids` similarity ranking order.


* **Similarity (`routers/similarity.py`):**
* `POST /api/similarity/search-by-file`, `GET /api/similarity/search-by-text`, `GET /api/similarity/by-product/{cropped_product_id}`, `POST /api/similarity/backfill` (now iterates `ProductView`).
* Scores all `ProductView` embeddings and deduplicates by `product_metadata_id` (keeps highest score, returns single base/primary product image once with `matched_view_types`).



## 6. Key Frontend Behaviors Recently Implemented

* **Navbar tabs:** `Sketch Upload`, `Textual Search`, `Master Data`, `Productivity Report`, `Logs`, `User Management` (admin only), `My Profile`.
* **MetadataForm.jsx:**
* `DesignerRolePicker` (Option A): top bar of clickable role pills (`CR`, `CON1`, `CON2`, `TWT1`, `TWT2`) + wrapping grid of active designer short codes with tiny role badges inside assigned chips. Backlog shows `CON1` only. Edit mode keeps any already-assigned `Inactive` designer visible.
* **Backlog layout:** Left column = Section 1 (`Sketch Number` & `Sketch Date` side by side, `Photo View Type(s)`, `Reference Sketch #` & `Reference Style #`, `CON1` picker). Right column = Section 2 (`Hierarchical Classifications`) above Section 3 (`Metal, Diamond, Setting & Gemstones`).
* **New Sketch / Edit layout:** Left column = Section 1 (+ `Design Brief Name`), Section 4 (`Commercial Scope` with `Customer Number` searchable select + read-only `Name`/`Group` preview chips), Section 5 (`Collection Context & Team Notes`). Right column = Section 2 above Section 3.
* Removed `total_weight_1`/`2`, Section 4 (`Designer Total Weight Lineage`), `assets` / Production File Attachments (CAD/Coral/etc.), and all inner `maxHeight`/`overflow-y-auto` chip scrollbars.


* **Step3MetadataQueue.jsx:**
* 3-mode toggle: **Backlog Sketch**, **New Sketch**, **Attach View / Ref**.
* Left Pending Queue sidebar uses `relative` + `absolute inset-0 p-4 flex flex-col` so it matches the right panel height exactly with no bottom whitespace (removed `min-h-[520px]`).
* Clean centered empty-state card when `pendingQueue.length === 0`.
* Calls `refreshDropdowns()` after saving a new sketch so it appears immediately in `Attach View / Ref` for the next crop in the same queue.


* **TextualSearch.jsx:**
* Added `Customer Name` and `Customer Group` multi-select filters; `Concept Designer` and `Total Wt Designer` filters include **all** designers (`Active` and `Inactive`).
* Edit modal includes `design_brief_name`, `reference_sketch_number`, `reference_style_number`, plus a **Views & Reference Photos** gallery with `+ Upload View` form and `Delete` button on non-primary views.


* **MasterManager.jsx:**
* `Customers` tab with 3-column Add/Edit/Delete (`customer_number`, `customer_name`, `customer_group`).
* `Designers` tab with clickable `Active` / `Inactive` status toggle.
* `View Types` tab (with `short_code`) and `Design Brief Name` tab.



## 7. Default Seed Users (`db_seed.py`)

* `admin` / `pass123` (role: `"admin"`)
* `design` / `pass123` (role: `"designer"`)
* `merchandiser` / `pass123` (role: `"merchandiser"`)

*(Also seeds 66 active designer short codes, 105 unique customers from the sales report Excel, and 5 view types: Front View/`fv`, Top View/`tv`, Side View/`sv`, 3D View/`3d`, Reference/`ref`.)*

## 8. Potential Next Tasks (Not Done Yet)

* Update `reports.py` and `ProductivityReport.jsx` to query `product_views` joined with `product_metadata` (count views per designer/date/view type/market/customer, and optionally add a `points` column to `view_types`).
* Optionally show a `views_count` badge on `ProductCard.jsx` or *"Matched via [View]"* badge during AI search.

## 9. How I Like to Work in This Chat

* Keep everything **simple, readable, and explained in plain words**.
* Think **step by step**: discuss the design/trade-offs first and wait for my go-ahead before generating code.
* Follow the order **Database → Backend → Frontend** in clean batches.
* If a change is small, give targeted snippets; if a change is big, give the entire updated function or file cleanly.
* Keep naming simple and consistent (e.g., `SketchForm`, `data`, `get_current_user` from `routers/auth.py`).



