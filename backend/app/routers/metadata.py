# backend/app/routers/metadata.py
import os
import re
import threading
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import SessionLocal, get_db
from ..services.embedding_service import extract_vector_from_file_path
from .auth import get_current_user , require_admin , require_merchandiser

router = APIRouter(prefix="/api/metadata", tags=["Metadata & Queue"])

_embedding_lock = threading.Lock()


# --- 1. INPUT CHECKLIST ---

class SketchForm(BaseModel):
    cropped_product_id: int
    is_backlog: bool = False
    sketch_number: Optional[str] = ""
    auto_generate_sketch: bool = True
    sketch_date: Optional[date] = None
    grade: Optional[str] = None

    style_number: Optional[str] = ""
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
    assets: Optional[Dict[str, bool]] = {}


# --- 2. HELPERS ---
def lookup_customer_details(db: Session, customer_number: Optional[str]):
    """Looks up customer_name and customer_group from the Customer master table."""
    clean_num = clean_optional_text(customer_number)
    if not clean_num:
        return None, None, None
    cust = db.query(models.Customer).filter_by(customer_number=clean_num).first()
    if not cust:
        return clean_num, None, None
    return cust.customer_number, cust.customer_name, cust.customer_group


def format_diamond_wt(wt: Optional[float]) -> str:
    """Converts diamond weight (e.g. 0.50 -> '050', 1.25 -> '125')."""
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
    """Builds SM LD [YearChar][ProdCode][5DigitSerial]-[DiaWt][SalesCode]."""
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
    """Extracts the 5-digit serial before '-' (e.g. 'SM LD ZE00006-050HP' -> 6)."""
    match = re.search(r"(\d{5})-", sketch_str or "")
    return int(match.group(1)) if match else fallback


def clean_optional_text(value: Optional[str]) -> Optional[str]:
    stripped = (value or "").strip()
    return stripped if stripped else None


def generate_embedding_background(cropped_product_id: int, image_path: str):
    """Runs SigLIP 2 sequentially in the background with its own DB session."""
    if not image_path or not os.path.exists(image_path):
        return
    with _embedding_lock:
        db = SessionLocal()
        try:
            exists = (
                db.query(models.ProductEmbedding)
                .filter_by(cropped_product_id=cropped_product_id)
                .first()
            )
            if exists:
                return
            vector = extract_vector_from_file_path(image_path)
            db.add(
                models.ProductEmbedding(
                    cropped_product_id=cropped_product_id,
                    embedding_vector=vector.tobytes(),
                    model_version="siglip2-so400m-patch14-384",
                )
            )
            db.commit()
        except Exception as e:
            print(f"Background embedding error for Crop #{cropped_product_id}: {e}")
        finally:
            db.close()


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
        # All designers (used in Textual Search so Inactive designers remain searchable)
        "designers": [des.name for des in all_designers],
        # Detailed list (lets UI show Active/Inactive status)
        "designer_details": [
            {"name": des.name, "is_active": bool(des.is_active)} for des in all_designers
        ],
        # Only Active designers (used on the Ingestion page)
        "active_designers": [des.name for des in all_designers if des.is_active],
        # Full customer objects + convenience lists for Search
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

    # Lock table briefly so simultaneous submissions get unique serial numbers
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
        assets=data.assets,
    )

    db.add(entry)
    cropped.status = "ACTIVE"

    if cropped.cropped_image_path:
        background_tasks.add_task(
            generate_embedding_background, cropped.id, cropped.cropped_image_path
        )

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
    record.assets = data.assets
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
    

class ReviewStatusRequest(BaseModel):
    review_status: str  # "REVIEWED" or "NOT_REVIEWED"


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


