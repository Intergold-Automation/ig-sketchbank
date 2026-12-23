# backend/app/routers/metadata.py
import os
import re
import shutil
import threading
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import SessionLocal, get_db
from ..services.embedding_service import extract_vector_from_file_path
from .auth import get_current_user, require_merchandiser

load_dotenv()

router = APIRouter(prefix="/api/metadata", tags=["Metadata & Queue"])

BASE_STORAGE = os.getenv("STORAGE_DIR", "storage")
CROPPED_DIR = os.path.join(BASE_STORAGE, "cropped_products")
os.makedirs(CROPPED_DIR, exist_ok=True)

_embedding_lock = threading.Lock()


# --- 1. INPUT SCHEMAS ---

class SketchForm(BaseModel):
    cropped_product_id: int
    is_backlog: bool = False
    sketch_number: Optional[str] = ""
    auto_generate_sketch: bool = True
    sketch_date: Optional[date] = None
    grade: Optional[str] = None

    style_number: Optional[str] = ""
    design_brief_name: Optional[str] = None
    reference_sketch_number: Optional[str] = None
    reference_style_number: Optional[str] = None

    initiation_type: Optional[str] = "Internal"
    initiation_trigger: Optional[str] = None
    creative_designer: Optional[str] = None
    concept_designer_1: Optional[str] = None
    concept_designer_2: Optional[str] = None

    main_category: str
    categories: List[str] = []
    subcategory_1: List[str] = []
    subcategory_2: List[str] = []

    metal_type: Optional[str] = None
    metal_weight: Optional[float] = None
    diamond_type: Optional[str] = None
    diamond_weight: Optional[float] = None
    shapes: List[str] = []
    cuts: List[str] = []
    colour_stones: List[str] = []
    setting_type: Optional[str] = None

    total_weight_designer_1: Optional[str] = None
    total_weight_designer_2: Optional[str] = None

    customer_number: Optional[str] = None
    market: Optional[str] = None
    is_exclusive: bool = False

    collection: Optional[str] = ""
    remarks: Optional[str] = ""


    # View type(s) for the initial primary sketch photo
    view_types: List[str] = ["Front View"]


class AttachViewFromQueueForm(BaseModel):
    cropped_product_id: int
    product_metadata_id: int
    view_types: List[str]
    designer: Optional[str] = None
    view_date: Optional[date] = None


class ReviewStatusRequest(BaseModel):
    review_status: str  # "REVIEWED" or "NOT_REVIEWED"


# --- 2. HELPERS ---

def clean_optional_text(value: Optional[str]) -> Optional[str]:
    stripped = (value or "").strip()
    return stripped if stripped else None


def safe_filename(text_val: str) -> str:
    """Removes illegal Windows filename characters."""
    return re.sub(r'[\\/:*?"<>|]+', "_", (text_val or "").strip())


def lookup_customer_details(db: Session, customer_number: Optional[str]):
    clean_num = clean_optional_text(customer_number)
    if not clean_num:
        return None, None, None
    cust = db.query(models.Customer).filter_by(customer_number=clean_num).first()
    if not cust:
        return clean_num, None, None
    return cust.customer_number, cust.customer_name, cust.customer_group


def format_diamond_wt(wt: Optional[float]) -> str:
    if wt is None:
        return "000"
    return f"{int(round(wt * 100)):03d}"


def build_sketch_number(
    db: Session,
    sketch_date: date,
    main_category_name: str,
    first_category_name: Optional[str],
    serial_num: int,
    diamond_weight: Optional[float],
) -> str:
    year_offset = sketch_date.year - 2024
    year_char = chr(max(ord("A"), ord("Z") - year_offset))

    mc = db.query(models.MainCategory).filter_by(name=main_category_name).first()
    prod_code = (mc.short_code or "") if mc else ""

    sales_code = ""
    if first_category_name and mc:
        cat = (
            db.query(models.Category)
            .filter_by(name=first_category_name, main_category_id=mc.id)
            .first()
        )
        sales_code = (cat.short_code or "") if cat else ""

    dia_str = format_diamond_wt(diamond_weight)
    return f"SM LD {year_char}{prod_code}{serial_num:05d}-{dia_str}{sales_code}"


def extract_serial_from_sketch(sketch_str: str, fallback: int) -> int:
    match = re.search(r"(\d{5})-", sketch_str or "")
    return int(match.group(1)) if match else fallback


def build_view_filename_and_version(
    db: Session,
    product_metadata_id: int,
    sketch_number: str,
    view_types: List[str],
    ext: str,
    is_primary: bool = False,
):
    """Returns (final_filename, version_number)."""
    clean_ext = ext.lower().lstrip(".") or "png"
    base = safe_filename(sketch_number)

    if is_primary:
        candidate = f"{base}.{clean_ext}"
        full_path = os.path.join(CROPPED_DIR, candidate)
        if not os.path.exists(full_path):
            return candidate, 1
        # Rare fallback if file already exists on disk
        return f"{base}-v1.{clean_ext}", 1

    # Look up short codes from ViewType master
    vt_rows = db.query(models.ViewType).all()
    code_map = {r.name: (r.short_code or r.name.lower().replace(" ", "")) for r in vt_rows}

    clean_views = [v.strip() for v in (view_types or []) if v.strip()]
    if not clean_views:
        raise HTTPException(status_code=400, detail="Please select at least one view type.")

    # Reference image naming: <sketch>-ref1.ext, <sketch>-ref2.ext
    is_ref = len(clean_views) == 1 and clean_views[0].lower() == "reference"
    existing_views = (
        db.query(models.ProductView)
        .filter_by(product_metadata_id=product_metadata_id)
        .all()
    )

    if is_ref:
        ref_count = sum(
            1
            for ev in existing_views
            if [x.lower() for x in (ev.view_types or [])] == ["reference"]
        )
        next_ver = ref_count + 1
        filename = f"{base}-ref{next_ver}.{clean_ext}"
        return filename, next_ver

    codes = [code_map.get(v, safe_filename(v).lower()) for v in clean_views]
    combo_key = sorted(clean_views)
    same_combo_versions = [
        ev.version
        for ev in existing_views
        if sorted(ev.view_types or []) == combo_key
    ]
    next_ver = (max(same_combo_versions) + 1) if same_combo_versions else 1

    code_slug = "-".join(codes)
    filename = f"{base}-{code_slug}-v{next_ver}.{clean_ext}"
    return filename, next_ver


def rename_into_cropped_dir(source_path: str, target_filename: str) -> str:
    target_path = os.path.normpath(os.path.join(CROPPED_DIR, target_filename))
    if os.path.normpath(source_path) != target_path and os.path.exists(source_path):
        shutil.move(source_path, target_path)
    return target_path


def generate_embedding_background(product_view_id: int, image_path: str):
    """Runs SigLIP 2 sequentially in the background for a ProductView."""
    if not image_path or not os.path.exists(image_path):
        return
    with _embedding_lock:
        db = SessionLocal()
        try:
            exists = (
                db.query(models.ProductEmbedding)
                .filter_by(product_view_id=product_view_id)
                .first()
            )
            if exists:
                return
            vector = extract_vector_from_file_path(image_path)
            db.add(
                models.ProductEmbedding(
                    product_view_id=product_view_id,
                    embedding_vector=vector.tobytes(),
                    model_version="siglip2-so400m-patch14-384",
                )
            )
            db.commit()
        except Exception as e:
            print(f"Background embedding error for View #{product_view_id}: {e}")
        finally:
            db.close()


def serialize_view(v: models.ProductView) -> dict:
    return {
        "id": v.id,
        "product_metadata_id": v.product_metadata_id,
        "cropped_product_id": v.cropped_product_id,
        "view_types": v.view_types or [],
        "version": v.version,
        "designer": v.designer or "",
        "view_date": v.view_date.isoformat() if v.view_date else None,
        "is_primary": bool(v.is_primary),
        "image_name": os.path.basename(v.image_path) if v.image_path else "",
        "image_url": f"/storage/cropped_products/{os.path.basename(v.image_path)}" if v.image_path else "",
    }


# --- 3. ROUTES ---

@router.get("/next-serial")
def get_next_serial(db: Session = Depends(get_db)):
    last_serial = db.query(func.max(models.ProductMetadata.serial_number)).scalar() or 0
    return {"next_serial": last_serial + 1}


@router.get("/dropdowns/master")
def get_master_dropdowns(db: Session = Depends(get_db)):
    cascade_tree = {}
    main_category_codes = {}
    category_codes = {}

    main_cats = db.query(models.MainCategory).order_by(models.MainCategory.id.asc()).all()
    for mc in main_cats:
        cascade_tree[mc.name] = {}
        main_category_codes[mc.name] = mc.short_code or ""
        category_codes[mc.name] = {}

        categories = (
            db.query(models.Category)
            .filter(models.Category.main_category_id == mc.id)
            .order_by(models.Category.id.asc())
            .all()
        )
        for cat in categories:
            category_codes[mc.name][cat.name] = cat.short_code or ""
            sub1 = [
                s.name
                for s in db.query(models.Subcategory1)
                .filter(models.Subcategory1.category_id == cat.id)
                .all()
            ]
            sub2 = [
                s.name
                for s in db.query(models.Subcategory2)
                .filter(models.Subcategory2.category_id == cat.id)
                .all()
            ]
            cascade_tree[mc.name][cat.name] = {"sub1": sub1, "sub2": sub2}

    all_designers = db.query(models.Designer).order_by(models.Designer.name.asc()).all()
    all_customers = db.query(models.Customer).order_by(models.Customer.customer_number.asc()).all()
    all_view_types = db.query(models.ViewType).order_by(models.ViewType.id.asc()).all()
    all_briefs = db.query(models.DesignBrief).order_by(models.DesignBrief.name.asc()).all()
    existing_rows = (
        db.query(
            models.ProductMetadata.id,
            models.ProductMetadata.sketch_number,
            models.ProductMetadata.style_number,
        )
        .order_by(models.ProductMetadata.id.desc())
        .all()
    )

    return {
        "cascade": cascade_tree,
        "main_categories": [mc.name for mc in main_cats],
        "main_category_codes": main_category_codes,
        "category_codes": category_codes,
        "metals": [m.name for m in db.query(models.MetalType).all()],
        "diamonds": [d.name for d in db.query(models.DiamondType).all()],
        "shapes": [s.name for s in db.query(models.Shape).all()],
        "cuts": [c.name for c in db.query(models.Cut).all()],
        "colour_stones": [cs.name for cs in db.query(models.ColourStone).all()],
        "markets": [mkt.name for mkt in db.query(models.Market).all()],
        "designers": [des.name for des in all_designers],
        "designer_details": [
            {"name": des.name, "is_active": bool(des.is_active)} for des in all_designers
        ],
        "active_designers": [des.name for des in all_designers if des.is_active],
        "customers": [
            {
                "customer_number": c.customer_number,
                "customer_name": c.customer_name or "",
                "customer_group": c.customer_group or "",
            }
            for c in all_customers
        ],
        "customer_numbers": [c.customer_number for c in all_customers],
        "customer_names": sorted({c.customer_name for c in all_customers if c.customer_name}),
        "customer_groups": sorted({c.customer_group for c in all_customers if c.customer_group}),
        "setting_types": [
            st.name for st in db.query(models.SettingType).order_by(models.SettingType.name.asc()).all()
        ],
        "view_types": [vt.name for vt in all_view_types],
        "view_type_details": [
            {"name": vt.name, "short_code": vt.short_code or ""} for vt in all_view_types
        ],
        "design_briefs": [b.name for b in all_briefs],
        "existing_sketches": [
            {
                "id": row.id,
                "sketch_number": row.sketch_number,
                "style_number": row.style_number or "",
            }
            for row in existing_rows
        ],
        "existing_sketch_numbers": [row.sketch_number for row in existing_rows if row.sketch_number],
        "existing_style_numbers": sorted({row.style_number for row in existing_rows if row.style_number}),
    }


@router.get("/pending-products")
def get_pending_products(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    pending = (
        db.query(models.CroppedProduct)
        .filter(
            models.CroppedProduct.status == "PENDING",
            models.CroppedProduct.created_by_user_id == current_user.id,
        )
        .order_by(models.CroppedProduct.id.asc())
        .all()
    )
    return [
        {
            "id": p.id,
            "pdf_id": p.pdf_id,
            "page_number": p.page_number,
            "image_url": f"/storage/cropped_products/{os.path.basename(p.cropped_image_path)}",
            "status": p.status,
        }
        for p in pending
    ]


@router.post("/submit")
def submit_metadata(
    data: SketchForm,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    cropped = (
        db.query(models.CroppedProduct)
        .filter(
            models.CroppedProduct.id == data.cropped_product_id,
            models.CroppedProduct.created_by_user_id == current_user.id,
        )
        .first()
    )
    if not cropped:
        raise HTTPException(status_code=404, detail="Cropped sketch not found in your queue.")
    if not data.main_category.strip():
        raise HTTPException(status_code=400, detail="Main Category is compulsory.")

    db.execute(text("LOCK TABLE product_metadata IN SHARE ROW EXCLUSIVE MODE"))
    last_serial = db.query(func.max(models.ProductMetadata.serial_number)).scalar() or 0
    next_serial = last_serial + 1

    effective_date = data.sketch_date or date.today()
    first_cat = data.categories[0] if data.categories else None

    if data.auto_generate_sketch or not (data.sketch_number or "").strip():
        final_sketch = build_sketch_number(
            db=db,
            sketch_date=effective_date,
            main_category_name=data.main_category,
            first_category_name=first_cat,
            serial_num=next_serial,
            diamond_weight=data.diamond_weight,
        )
        saved_serial = next_serial
    else:
        final_sketch = data.sketch_number.strip()
        saved_serial = extract_serial_from_sketch(final_sketch, next_serial)

    duplicate = db.query(models.ProductMetadata).filter_by(sketch_number=final_sketch).first()
    if duplicate:
        raise HTTPException(status_code=400, detail=f"Sketch number '{final_sketch}' already exists.")

    final_style = clean_optional_text(data.style_number)
    cust_num, cust_name, cust_group = lookup_customer_details(db, data.customer_number)

    entry = models.ProductMetadata(
        cropped_product_id=data.cropped_product_id,
        serial_number=saved_serial,
        sketch_number=final_sketch,
        sketch_date=effective_date,
        grade=data.grade,
        is_backlog=data.is_backlog,
        style_number=final_style,
        design_brief_name=clean_optional_text(data.design_brief_name),
        reference_sketch_number=clean_optional_text(data.reference_sketch_number),
        reference_style_number=clean_optional_text(data.reference_style_number),
        initiation_type=data.initiation_type,
        initiation_trigger=data.initiation_trigger,
        creative_designer=data.creative_designer,
        concept_designer_1=data.concept_designer_1,
        concept_designer_2=data.concept_designer_2,
        main_category=data.main_category,
        categories=data.categories,
        subcategory_1=data.subcategory_1,
        subcategory_2=data.subcategory_2,
        metal_type=data.metal_type,
        metal_weight=data.metal_weight,
        diamond_type=data.diamond_type,
        diamond_weight=data.diamond_weight,
        shapes=data.shapes,
        cuts=data.cuts,
        colour_stones=data.colour_stones,
        setting_type=data.setting_type,
        total_weight_designer_1=data.total_weight_designer_1,
        total_weight_designer_2=data.total_weight_designer_2,
        customer_number=cust_num,
        customer_name=cust_name,
        customer_group=cust_group,
        market=data.market,
        is_exclusive=data.is_exclusive,
        collection=data.collection,
        remarks=data.remarks,

    )
    db.add(entry)
    db.flush()

    # Rename base file photo to <sketch_number>.<ext>
    ext = cropped.cropped_image_path.rsplit(".", 1)[-1].lower() if "." in cropped.cropped_image_path else "png"
    target_filename, version = build_view_filename_and_version(
        db=db,
        product_metadata_id=entry.id,
        sketch_number=final_sketch,
        view_types=data.view_types or ["Front View"],
        ext=ext,
        is_primary=True,
    )
    final_path = rename_into_cropped_dir(cropped.cropped_image_path, target_filename)
    cropped.cropped_image_path = final_path
    cropped.status = "ACTIVE"

    primary_designer = data.concept_designer_1 or data.creative_designer or None
    primary_view = models.ProductView(
        product_metadata_id=entry.id,
        cropped_product_id=cropped.id,
        image_path=final_path,
        view_types=data.view_types if data.view_types else ["Front View"],
        version=version,
        designer=primary_designer,
        view_date=effective_date,
        is_primary=True,
        created_by_user_id=current_user.id,
    )
    db.add(primary_view)
    db.flush()

    background_tasks.add_task(generate_embedding_background, primary_view.id, final_path)

    db.add(
        models.AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="ACTIVATE_SKETCH",
            style_number=final_style,
            details=f"Tagged {data.main_category} sketch #{cropped.id} ({final_sketch})",
        )
    )

    db.commit()
    return {
        "message": "Success",
        "sketch_number": final_sketch,
        "style_number": final_style,
        "id": entry.id,
    }


@router.post("/views/attach-crop")
def attach_view_from_queue(
    data: AttachViewFromQueueForm,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Attaches a pending cropped photo to an existing sketch as a new view or reference."""
    cropped = (
        db.query(models.CroppedProduct)
        .filter(
            models.CroppedProduct.id == data.cropped_product_id,
            models.CroppedProduct.created_by_user_id == current_user.id,
            models.CroppedProduct.status == "PENDING",
        )
        .first()
    )
    if not cropped:
        raise HTTPException(status_code=404, detail="Pending crop not found in your queue.")

    meta = db.query(models.ProductMetadata).filter_by(id=data.product_metadata_id).first()
    if not meta:
        raise HTTPException(status_code=404, detail="Target sketch not found.")

    clean_views = [v.strip() for v in (data.view_types or []) if v.strip()]
    if not clean_views:
        raise HTTPException(status_code=400, detail="Select at least one view type.")

    ext = cropped.cropped_image_path.rsplit(".", 1)[-1].lower() if "." in cropped.cropped_image_path else "png"
    target_filename, version = build_view_filename_and_version(
        db=db,
        product_metadata_id=meta.id,
        sketch_number=meta.sketch_number,
        view_types=clean_views,
        ext=ext,
        is_primary=False,
    )
    final_path = rename_into_cropped_dir(cropped.cropped_image_path, target_filename)
    cropped.cropped_image_path = final_path
    cropped.status = "ACTIVE"

    view_row = models.ProductView(
        product_metadata_id=meta.id,
        cropped_product_id=cropped.id,
        image_path=final_path,
        view_types=clean_views,
        version=version,
        designer=clean_optional_text(data.designer),
        view_date=data.view_date or date.today(),
        is_primary=False,
        created_by_user_id=current_user.id,
    )
    db.add(view_row)
    db.flush()

    background_tasks.add_task(generate_embedding_background, view_row.id, final_path)

    db.add(
        models.AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="ADD_VIEW",
            style_number=meta.style_number,
            details=f"Attached {', '.join(clean_views)} (v{version}) to {meta.sketch_number} as {target_filename}",
        )
    )

    db.commit()
    return {
        "message": f"Attached to {meta.sketch_number} as {target_filename}",
        "view": serialize_view(view_row),
    }


@router.post("/views/upload")
async def upload_view_direct(
    background_tasks: BackgroundTasks,
    product_metadata_id: int = Form(...),
    view_types: str = Form(...),  # Comma-separated, e.g. "Front View,Side View" or "Reference"
    designer: str = Form(""),
    view_date: Optional[str] = Form(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Uploads a new view or reference photo directly from Edit Details."""
    meta = db.query(models.ProductMetadata).filter_by(id=product_metadata_id).first()
    if not meta:
        raise HTTPException(status_code=404, detail="Product metadata not found.")

    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in {"png", "jpg", "jpeg", "webp"}:
        raise HTTPException(status_code=400, detail="Only PNG, JPG, JPEG, and WEBP images are allowed.")

    parsed_views = [v.strip() for v in view_types.split(",") if v.strip()]
    if not parsed_views:
        raise HTTPException(status_code=400, detail="Select at least one view type.")

    parsed_date = date.today()
    if view_date:
        try:
            parsed_date = date.fromisoformat(view_date)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid view_date format (expected YYYY-MM-DD).")

    target_filename, version = build_view_filename_and_version(
        db=db,
        product_metadata_id=meta.id,
        sketch_number=meta.sketch_number,
        view_types=parsed_views,
        ext=ext,
        is_primary=False,
    )
    final_path = os.path.normpath(os.path.join(CROPPED_DIR, target_filename))
    with open(final_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    view_row = models.ProductView(
        product_metadata_id=meta.id,
        cropped_product_id=None,
        image_path=final_path,
        view_types=parsed_views,
        version=version,
        designer=clean_optional_text(designer),
        view_date=parsed_date,
        is_primary=False,
        created_by_user_id=current_user.id,
    )
    db.add(view_row)
    db.flush()

    background_tasks.add_task(generate_embedding_background, view_row.id, final_path)

    db.add(
        models.AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="ADD_VIEW",
            style_number=meta.style_number,
            details=f"Uploaded {', '.join(parsed_views)} (v{version}) to {meta.sketch_number} as {target_filename}",
        )
    )

    db.commit()
    return {
        "message": f"Uploaded {target_filename}",
        "view": serialize_view(view_row),
    }


@router.get("/products/{metadata_id}/views")
def list_product_views(metadata_id: int, db: Session = Depends(get_db)):
    views = (
        db.query(models.ProductView)
        .filter_by(product_metadata_id=metadata_id)
        .order_by(models.ProductView.is_primary.desc(), models.ProductView.id.asc())
        .all()
    )
    return [serialize_view(v) for v in views]


@router.delete("/views/{view_id}")
def delete_product_view(
    view_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    view_row = db.query(models.ProductView).filter_by(id=view_id).first()
    if not view_row:
        raise HTTPException(status_code=404, detail="View not found.")
    if view_row.is_primary:
        raise HTTPException(status_code=400, detail="Cannot delete the primary sketch image.")

    meta = db.query(models.ProductMetadata).filter_by(id=view_row.product_metadata_id).first()
    if view_row.image_path and os.path.exists(view_row.image_path):
        try:
            os.remove(view_row.image_path)
        except OSError:
            pass

    db.add(
        models.AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="DELETE_VIEW",
            style_number=meta.style_number if meta else None,
            details=f"Deleted {', '.join(view_row.view_types or [])} (v{view_row.version}) from {meta.sketch_number if meta else ''}",
        )
    )
    db.delete(view_row)
    db.commit()
    return {"message": "View deleted"}


@router.put("/products/{metadata_id}")
def update_product_metadata(
    metadata_id: int,
    data: SketchForm,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    record = db.query(models.ProductMetadata).filter_by(id=metadata_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Product metadata not found.")

    clean_sketch = (data.sketch_number or "").strip()
    if not clean_sketch:
        raise HTTPException(status_code=400, detail="Sketch Number is compulsory.")
    if not data.main_category.strip():
        raise HTTPException(status_code=400, detail="Main Category is compulsory.")

    duplicate = (
        db.query(models.ProductMetadata)
        .filter(
            models.ProductMetadata.sketch_number == clean_sketch,
            models.ProductMetadata.id != metadata_id,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(status_code=400, detail=f"Sketch number '{clean_sketch}' already exists.")

    record.sketch_number = clean_sketch
    if data.sketch_date:
        record.sketch_date = data.sketch_date
    record.grade = data.grade
    record.is_backlog = data.is_backlog
    record.style_number = clean_optional_text(data.style_number)
    record.design_brief_name = clean_optional_text(data.design_brief_name)
    record.reference_sketch_number = clean_optional_text(data.reference_sketch_number)
    record.reference_style_number = clean_optional_text(data.reference_style_number)
    record.initiation_type = data.initiation_type
    record.initiation_trigger = data.initiation_trigger
    record.creative_designer = data.creative_designer
    record.concept_designer_1 = data.concept_designer_1
    record.concept_designer_2 = data.concept_designer_2
    record.main_category = data.main_category
    record.categories = data.categories
    record.subcategory_1 = data.subcategory_1
    record.subcategory_2 = data.subcategory_2
    record.metal_type = data.metal_type
    record.metal_weight = data.metal_weight
    record.diamond_type = data.diamond_type
    record.diamond_weight = data.diamond_weight
    record.shapes = data.shapes
    record.cuts = data.cuts
    record.colour_stones = data.colour_stones
    record.setting_type = data.setting_type
    record.total_weight_designer_1 = data.total_weight_designer_1
    record.total_weight_designer_2 = data.total_weight_designer_2
    cust_num, cust_name, cust_group = lookup_customer_details(db, data.customer_number)
    record.customer_number = cust_num
    record.customer_name = cust_name
    record.customer_group = cust_group
    record.market = data.market
    record.is_exclusive = data.is_exclusive
    record.collection = data.collection
    record.remarks = data.remarks
    record.updated_at = datetime.now(timezone.utc)

    db.add(
        models.AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="UPDATE_METADATA",
            style_number=record.style_number,
            details=f"Updated metadata for {record.sketch_number}",
        )
    )

    db.commit()
    db.refresh(record)
    return {
        "message": "Updated successfully",
        "sketch_number": record.sketch_number,
        "style_number": record.style_number,
    }


@router.patch("/products/{metadata_id}/review-status")
def toggle_review_status(
    metadata_id: int,
    data: ReviewStatusRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_merchandiser),
):
    new_status = data.review_status.strip().upper()
    if new_status not in {"REVIEWED", "NOT_REVIEWED"}:
        raise HTTPException(status_code=400, detail="review_status must be 'REVIEWED' or 'NOT_REVIEWED'.")

    record = db.query(models.ProductMetadata).filter_by(id=metadata_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Product metadata not found.")

    record.review_status = new_status
    record.updated_at = datetime.now(timezone.utc)

    db.add(
        models.AuditLog(
            user_id=current_user.id,
            username=current_user.username,
            action="REVIEW_STATUS_CHANGE",
            style_number=record.style_number,
            details=f"Marked {record.sketch_number} as {new_status}",
        )
    )
    db.commit()
    return {"message": f"Marked as {new_status}", "review_status": record.review_status}