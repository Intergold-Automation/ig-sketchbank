# backend/app/routers/search.py
import os
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import String, cast, or_
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import get_db

router = APIRouter(prefix="/api/search", tags=["Catalog & Textual Search"])


class SearchFilters(BaseModel):
    q: Optional[str] = None
    date_from: Optional[date] = None
    date_to: Optional[date] = None

    main_categories: List[str] = []
    categories: List[str] = []
    subcategories_1: List[str] = []
    subcategories_2: List[str] = []
    grades: List[str] = []
    initiation_triggers: List[str] = []
    customer_numbers: List[str] = []
    customer_names: List[str] = []
    customer_groups: List[str] = []
    markets: List[str] = []
    concept_designers: List[str] = []
    total_weight_designers: List[str] = []
    metal_types: List[str] = []
    metal_weight_min: Optional[float] = None
    metal_weight_max: Optional[float] = None
    diamond_types: List[str] = []
    diamond_weight_min: Optional[float] = None
    diamond_weight_max: Optional[float] = None
    shapes: List[str] = []
    cuts: List[str] = []
    colour_stones: List[str] = []
    setting_types: List[str] = []
    review_statuses: List[str] = []
    is_exclusive: Optional[bool] = None

    # Optional AI search match IDs (ranked in similarity order)
    ai_product_ids: Optional[List[int]] = None

    page: int = 1
    limit: int = 24


def filter_json_any(column, values: List[str]):
    """Matches rows where a JSON list column contains ANY of the selected values (OR)."""
    return or_(*[cast(column, String).ilike(f'%"{v}"%') for v in values])


@router.post("/products")
def search_products(filters: SearchFilters, db: Session = Depends(get_db)):
    meta_model = models.ProductMetadata
    crop_model = models.CroppedProduct

    query = (
        db.query(meta_model, crop_model)
        .join(crop_model, meta_model.cropped_product_id == crop_model.id)
        .filter(crop_model.status == "ACTIVE")
    )

    # 1. Universal Keyword Search
    if filters.q and filters.q.strip():
        term = f"%{filters.q.strip()}%"
        query = query.filter(
            or_(
                meta_model.style_number.ilike(term),
                meta_model.sketch_number.ilike(term),
                meta_model.collection.ilike(term),
                meta_model.remarks.ilike(term),
                meta_model.customer_number.ilike(term),
                meta_model.customer_name.ilike(term),
                meta_model.customer_group.ilike(term),
                meta_model.design_brief_name.ilike(term),
                meta_model.reference_sketch_number.ilike(term),
                meta_model.reference_style_number.ilike(term),
            )
        )

    # 2. Date Range (on sketch_date)
    if filters.date_from:
        query = query.filter(meta_model.sketch_date >= filters.date_from)
    if filters.date_to:
        query = query.filter(meta_model.sketch_date <= filters.date_to)

    # 3. Multi-select simple columns (OR within field, AND across fields)
    if filters.main_categories:
        query = query.filter(meta_model.main_category.in_(filters.main_categories))
    if filters.grades:
        query = query.filter(meta_model.grade.in_(filters.grades))
    if filters.initiation_triggers:
        query = query.filter(meta_model.initiation_trigger.in_(filters.initiation_triggers))
    if filters.customer_numbers:
        query = query.filter(meta_model.customer_number.in_(filters.customer_numbers))
    if filters.customer_names:
        query = query.filter(meta_model.customer_name.in_(filters.customer_names))
    if filters.customer_groups:
        query = query.filter(meta_model.customer_group.in_(filters.customer_groups))
    if filters.markets:
        query = query.filter(meta_model.market.in_(filters.markets))
    if filters.metal_types:
        query = query.filter(meta_model.metal_type.in_(filters.metal_types))
    if filters.diamond_types:
        query = query.filter(meta_model.diamond_type.in_(filters.diamond_types))
    if filters.setting_types:
        query = query.filter(meta_model.setting_type.in_(filters.setting_types))
    if filters.review_statuses:
        query = query.filter(meta_model.review_status.in_(filters.review_statuses))
    if filters.is_exclusive is not None:
        query = query.filter(meta_model.is_exclusive == filters.is_exclusive)

    # 4. Combined Designer Filters (matches Designer 1 OR Designer 2)
    if filters.concept_designers:
        query = query.filter(
            or_(
                meta_model.concept_designer_1.in_(filters.concept_designers),
                meta_model.concept_designer_2.in_(filters.concept_designers),
            )
        )
    if filters.total_weight_designers:
        query = query.filter(
            or_(
                meta_model.total_weight_designer_1.in_(filters.total_weight_designers),
                meta_model.total_weight_designer_2.in_(filters.total_weight_designers),
            )
        )

    # 5. Weight Ranges
    if filters.metal_weight_min is not None:
        query = query.filter(meta_model.metal_weight >= filters.metal_weight_min)
    if filters.metal_weight_max is not None:
        query = query.filter(meta_model.metal_weight <= filters.metal_weight_max)
    if filters.diamond_weight_min is not None:
        query = query.filter(meta_model.diamond_weight >= filters.diamond_weight_min)
    if filters.diamond_weight_max is not None:
        query = query.filter(meta_model.diamond_weight <= filters.diamond_weight_max)

    # 6. JSON Multi-select Columns (OR within field)
    if filters.categories:
        query = query.filter(filter_json_any(meta_model.categories, filters.categories))
    if filters.subcategories_1:
        query = query.filter(filter_json_any(meta_model.subcategory_1, filters.subcategories_1))
    if filters.subcategories_2:
        query = query.filter(filter_json_any(meta_model.subcategory_2, filters.subcategories_2))
    if filters.shapes:
        query = query.filter(filter_json_any(meta_model.shapes, filters.shapes))
    if filters.cuts:
        query = query.filter(filter_json_any(meta_model.cuts, filters.cuts))
    if filters.colour_stones:
        query = query.filter(filter_json_any(meta_model.colour_stones, filters.colour_stones))

    # 7. Combine with AI search results (keep similarity ranking order)
    if filters.ai_product_ids is not None:
        if len(filters.ai_product_ids) == 0:
            return {"total": 0, "page": filters.page, "limit": filters.limit, "products": []}
        query = query.filter(crop_model.id.in_(filters.ai_product_ids))
        all_matches = query.all()
        rank_map = {pid: idx for idx, pid in enumerate(filters.ai_product_ids)}
        all_matches.sort(key=lambda pair: rank_map.get(pair[1].id, 999999))
        total_count = len(all_matches)
        start = (filters.page - 1) * filters.limit
        results = all_matches[start : start + filters.limit]
    else:
        total_count = query.count()
        results = (
            query.order_by(meta_model.updated_at.desc())
            .offset((filters.page - 1) * filters.limit)
            .limit(filters.limit)
            .all()
        )

    items = []
    for meta, cropped in results:
        items.append({
            "metadata_id": meta.id,
            "cropped_product_id": cropped.id,
            "sketch_number": meta.sketch_number,
            "style_number": meta.style_number,
            "sketch_date": meta.sketch_date.isoformat() if meta.sketch_date else None,
            "grade": meta.grade,
            "is_backlog": meta.is_backlog,
            "initiation_type": meta.initiation_type,
            "initiation_trigger": meta.initiation_trigger,
            "main_category": meta.main_category,
            "categories": meta.categories or [],
            "subcategory_1": meta.subcategory_1 or [],
            "subcategory_2": meta.subcategory_2 or [],
            "metal_type": meta.metal_type,
            "metal_weight": meta.metal_weight,
            "diamond_type": meta.diamond_type,
            "diamond_weight": meta.diamond_weight,
            "setting_type": meta.setting_type,
            "shapes": meta.shapes or [],
            "cuts": meta.cuts or [],
            "colour_stones": meta.colour_stones or [],
            "creative_designer": meta.creative_designer,
            "concept_designer_1": meta.concept_designer_1,
            "concept_designer_2": meta.concept_designer_2,
            "total_weight_designer_1": meta.total_weight_designer_1,
            "total_weight_designer_2": meta.total_weight_designer_2,
            "customer_number": meta.customer_number,
            "customer_name": meta.customer_name,
            "customer_group": meta.customer_group,
            "market": meta.market,
            "is_exclusive": meta.is_exclusive,
            "collection": meta.collection,
            "remarks": meta.remarks,
            "design_brief_name": meta.design_brief_name,
            "reference_sketch_number": meta.reference_sketch_number,
            "reference_style_number": meta.reference_style_number,
            "views_count": len(meta.views) if meta.views else 1,
            "review_status": meta.review_status or "NOT_REVIEWED",
            "image_url": f"/storage/cropped_products/{os.path.basename(cropped.cropped_image_path)}",
            "updated_at": meta.updated_at.isoformat() if meta.updated_at else None,
        })

    return {
        "total": total_count,
        "page": filters.page,
        "limit": filters.limit,
        "products": items,
    }