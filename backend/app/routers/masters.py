# backend/app/routers/masters.py
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import get_db

router = APIRouter(prefix="/api/masters", tags=["Master Dropdowns"])

ENTITY_MAP = {
    "designers": models.Designer,
    "main_categories": models.MainCategory,
    "categories": models.Category,
    "subcategories_1": models.Subcategory1,
    "subcategories_2": models.Subcategory2,
    "metal_types": models.MetalType,
    "diamond_types": models.DiamondType,
    "shapes": models.Shape,
    "cuts": models.Cut,
    "colour_stones": models.ColourStone,
    "customers": models.Customer,
    "markets": models.Market,
    "setting_types": models.SettingType,
    "view_types": models.ViewType,
    "design_briefs": models.DesignBrief,
}


class MasterItemForm(BaseModel):
    name: Optional[str] = None
    short_code: Optional[str] = None
    main_category_id: Optional[int] = None
    category_id: Optional[int] = None
    is_active: Optional[bool] = None
    # Customer fields
    customer_number: Optional[str] = None
    customer_name: Optional[str] = None
    customer_group: Optional[str] = None


def get_model(entity: str):
    model = ENTITY_MAP.get(entity)
    if not model:
        raise HTTPException(status_code=404, detail=f"Unknown master entity: {entity}")
    return model


@router.get("/{entity}")
def list_items(entity: str, db: Session = Depends(get_db)):
    model = get_model(entity)
    rows = db.query(model).order_by(model.id.asc()).all()

    if entity == "customers":
        return [
            {
                "id": r.id,
                "customer_number": r.customer_number,
                "customer_name": r.customer_name or "",
                "customer_group": r.customer_group or "",
            }
            for r in rows
        ]

    result = []
    for r in rows:
        item = {"id": r.id, "name": r.name}
        if hasattr(r, "short_code"):
            item["short_code"] = r.short_code or ""
        if hasattr(r, "main_category_id"):
            item["main_category_id"] = r.main_category_id
        if hasattr(r, "category_id"):
            item["category_id"] = r.category_id
        if hasattr(r, "is_active"):
            item["is_active"] = bool(r.is_active)
        result.append(item)
    return result


@router.post("/{entity}")
def create_item(entity: str, data: MasterItemForm, db: Session = Depends(get_db)):
    model = get_model(entity)

    if entity == "customers":
        cust_num = (data.customer_number or "").strip()
        if not cust_num:
            raise HTTPException(status_code=400, detail="Customer Number cannot be empty.")
        exists = db.query(model).filter(model.customer_number == cust_num).first()
        if exists:
            raise HTTPException(status_code=400, detail=f"Customer Number '{cust_num}' already exists.")
        obj = model(
            customer_number=cust_num,
            customer_name=(data.customer_name or "").strip() or None,
            customer_group=(data.customer_group or "").strip() or None,
        )
        db.add(obj)
        db.commit()
        db.refresh(obj)
        return {
            "id": obj.id,
            "customer_number": obj.customer_number,
            "customer_name": obj.customer_name or "",
            "customer_group": obj.customer_group or "",
        }

    clean_name = (data.name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty.")

    kwargs = {"name": clean_name}
    if hasattr(model, "short_code"):
        kwargs["short_code"] = (data.short_code or "").strip().upper() or None
    if hasattr(model, "main_category_id") and data.main_category_id:
        kwargs["main_category_id"] = data.main_category_id
    if hasattr(model, "category_id") and data.category_id:
        kwargs["category_id"] = data.category_id
    if hasattr(model, "is_active"):
        kwargs["is_active"] = True if data.is_active is None else bool(data.is_active)

    obj = model(**kwargs)
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return {"id": obj.id, "name": obj.name}


@router.put("/{entity}/{item_id}")
def update_item(entity: str, item_id: int, data: MasterItemForm, db: Session = Depends(get_db)):
    model = get_model(entity)
    obj = db.query(model).filter(model.id == item_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Item not found.")

    if entity == "customers":
        cust_num = (data.customer_number or "").strip()
        if not cust_num:
            raise HTTPException(status_code=400, detail="Customer Number cannot be empty.")
        dup = (
            db.query(model)
            .filter(model.customer_number == cust_num, model.id != item_id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=400, detail=f"Customer Number '{cust_num}' already exists.")
        obj.customer_number = cust_num
        obj.customer_name = (data.customer_name or "").strip() or None
        obj.customer_group = (data.customer_group or "").strip() or None
        db.commit()
        return {"message": "Updated", "id": obj.id}

    clean_name = (data.name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Name cannot be empty.")

    obj.name = clean_name
    if hasattr(obj, "short_code"):
        obj.short_code = (data.short_code or "").strip().upper() or None
    if hasattr(obj, "main_category_id") and data.main_category_id is not None:
        obj.main_category_id = data.main_category_id
    if hasattr(obj, "category_id") and data.category_id is not None:
        obj.category_id = data.category_id
    if hasattr(obj, "is_active") and data.is_active is not None:
        obj.is_active = bool(data.is_active)

    db.commit()
    return {"message": "Updated", "id": obj.id}


@router.delete("/{entity}/{item_id}")
def delete_item(entity: str, item_id: int, db: Session = Depends(get_db)):
    model = get_model(entity)
    obj = db.query(model).filter(model.id == item_id).first()
    if not obj:
        raise HTTPException(status_code=404, detail="Item not found.")
    db.delete(obj)
    db.commit()
    return {"message": "Deleted"}