# backend/app/routers/ingestion.py
import os
import shutil
import uuid
from typing import List

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pdf2image import convert_from_path
from PIL import Image, ImageDraw
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import get_db
from ..services.vision import detect_sketches
from .auth import get_current_user

load_dotenv()

router = APIRouter(prefix="/api/ingestion", tags=["Upload & Cropping"])

BASE_STORAGE = os.getenv("STORAGE_DIR", "storage")
CROPPED_DIR = os.path.join(BASE_STORAGE, "cropped_products")
POPPLER_BIN = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../../../poppler/Library/bin")
)

os.makedirs(CROPPED_DIR, exist_ok=True)


# --- 1. REQUEST SCHEMAS ---

class BoundingBox(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int


class ErasePoint(BaseModel):
    x: int
    y: int
    r: int


class ConfirmCropsRequest(BaseModel):
    file_id: int
    page_number: int = 1
    boxes: List[BoundingBox]
    erase_points: List[ErasePoint] = []


class RotatePageRequest(BaseModel):
    file_id: int
    page_number: int = 1


# --- 2. HELPER ---

def get_temp_page_path(file_id: int, page_number: int, db: Session, user: models.User) -> str:
    """Checks ownership and builds the safe path to a temp page image inside cropped_products."""
    upload = db.query(models.UploadedPDF).filter_by(id=file_id).first()
    if not upload:
        raise HTTPException(status_code=404, detail="Uploaded file not found.")
    if upload.uploaded_by_user_id not in (None, user.id):
        raise HTTPException(status_code=403, detail="You can only edit your own uploaded pages.")

    file_name = f"_tmp_{file_id}_page_{page_number}.png"
    page_path = os.path.normpath(os.path.join(CROPPED_DIR, file_name))
    if not os.path.exists(page_path):
        raise HTTPException(status_code=404, detail="Page image not found on server.")
    return page_path


# --- 3. ROUTES ---

@router.post("/upload")
async def upload_file(
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if not files:
        raise HTTPException(status_code=400, detail="No files provided.")

    page_results = []
    first_file_id = None

    for file in files:
        ext = file.filename.rsplit(".", 1)[-1].lower() if "." in file.filename else ""
        if ext not in {"pdf", "png", "jpg", "jpeg"}:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file '{file.filename}'. Only PDF, PNG, JPG, and JPEG are allowed.",
            )

        unique_name = f"_tmp_raw_{uuid.uuid4().hex[:8]}_{file.filename}"
        saved_path = os.path.normpath(os.path.join(CROPPED_DIR, unique_name))
        with open(saved_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        upload_record = models.UploadedPDF(
            file_name=file.filename,
            file_path=saved_path,
            uploaded_by_user_id=current_user.id,
        )
        db.add(upload_record)
        db.commit()
        db.refresh(upload_record)

        if first_file_id is None:
            first_file_id = upload_record.id

        if ext == "pdf":
            pages = convert_from_path(
                saved_path,
                dpi=150,
                poppler_path=POPPLER_BIN if os.path.exists(POPPLER_BIN) else None,
            )
        else:
            with Image.open(saved_path) as raw_img:
                pages = [raw_img.convert("RGB")]

        for page_num, page_image in enumerate(pages, start=1):
            temp_name = f"_tmp_{upload_record.id}_page_{page_num}.png"
            temp_path = os.path.normpath(os.path.join(CROPPED_DIR, temp_name))
            page_image.save(temp_path, "PNG")

            detected_boxes = detect_sketches(page_image)
            page_results.append({
                "file_id": upload_record.id,
                "source_filename": file.filename,
                "page_number": page_num,
                "page_image_url": f"/storage/cropped_products/{temp_name}",
                "original_width": page_image.width,
                "original_height": page_image.height,
                "boxes": detected_boxes,
            })
        # Clean up the temporary raw upload now that pages are saved
        if os.path.exists(saved_path):
            try:
                os.remove(saved_path)
            except OSError:
                pass

    return {
        "file_id": first_file_id,
        "total_pages": len(page_results),
        "pages": page_results,
    }


@router.post("/rotate-page")
def rotate_page(
    data: RotatePageRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    page_path = get_temp_page_path(data.file_id, data.page_number, db, current_user)

    with Image.open(page_path) as img:
        rotated = img.rotate(-90, expand=True)  # 90° clockwise
        rotated.save(page_path, "PNG")
        boxes = detect_sketches(rotated)
        w, h = rotated.size

    return {
        "original_width": w,
        "original_height": h,
        "boxes": boxes,
    }


@router.post("/confirm-crops")
def confirm_crops(
    data: ConfirmCropsRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    page_path = get_temp_page_path(data.file_id, data.page_number, db, current_user)
    full_page = Image.open(page_path).convert("RGB")

    if data.erase_points:
        draw = ImageDraw.Draw(full_page)
        for pt in data.erase_points:
            draw.ellipse((pt.x - pt.r, pt.y - pt.r, pt.x + pt.r, pt.y + pt.r), fill=(255, 255, 255))
        full_page.save(page_path, "PNG")

    created_crops = []
    for box in data.boxes:
        cropped = full_page.crop((box.x1, box.y1, box.x2, box.y2))
        crop_name = f"crop_{uuid.uuid4().hex[:8]}.png"
        crop_path = os.path.normpath(os.path.join(CROPPED_DIR, crop_name))
        cropped.save(crop_path, "PNG")

        crop_entry = models.CroppedProduct(
            pdf_id=data.file_id,
            page_number=data.page_number,
            cropped_image_path=crop_path,
            status="PENDING",
            created_by_user_id=current_user.id,
        )
        db.add(crop_entry)
        db.flush()

        created_crops.append({
            "id": crop_entry.id,
            "image_url": f"/storage/cropped_products/{crop_name}",
            "status": crop_entry.status,
        })

    db.commit()
    # Close image handle (important on Windows) and delete the temp page image
    full_page.close()
    if os.path.exists(page_path):
        try:
            os.remove(page_path)
        except OSError:
            pass
    return {
        "message": f"Successfully cropped {len(created_crops)} items.",
        "crops": created_crops,
    }


@router.delete("/pending-crops/{crop_id}")
def delete_pending_crop(
    crop_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    crop = (
        db.query(models.CroppedProduct)
        .filter(
            models.CroppedProduct.id == crop_id,
            models.CroppedProduct.created_by_user_id == current_user.id,
        )
        .first()
    )
    if not crop:
        raise HTTPException(status_code=404, detail="Pending crop not found.")
    if crop.status != "PENDING":
        raise HTTPException(status_code=400, detail="Only pending crops can be deleted.")

    if crop.cropped_image_path and os.path.exists(crop.cropped_image_path):
        try:
            os.remove(crop.cropped_image_path)
        except OSError:
            pass

    db.delete(crop)
    db.commit()
    return {"message": f"Deleted pending crop #{crop_id}"}