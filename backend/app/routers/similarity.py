# backend/app/routers/similarity.py
import os
from typing import Optional

import numpy as np
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import get_db
from ..services.embedding_service import (
    compute_cosine_similarity,
    extract_vector_from_file_path,
    extract_vector_from_image,
    extract_vector_from_text,
)

router = APIRouter(prefix="/api/similarity", tags=["Image Similarity"])

MODEL_VERSION = "siglip2-so400m-patch14-384"


def run_similarity_search(
    query_vec: np.ndarray,
    db: Session,
    main_category: Optional[str] = None,
    min_similarity: float = 0.0,
    limit: int = 2000,
    exclude_metadata_id: Optional[int] = None,
):
    """Scores every view embedding and returns each matching sketch once (best score)."""
    query = (
        db.query(models.ProductEmbedding, models.ProductView, models.ProductMetadata, models.CroppedProduct)
        .join(models.ProductView, models.ProductEmbedding.product_view_id == models.ProductView.id)
        .join(models.ProductMetadata, models.ProductView.product_metadata_id == models.ProductMetadata.id)
        .join(models.CroppedProduct, models.ProductMetadata.cropped_product_id == models.CroppedProduct.id)
        .filter(models.CroppedProduct.status == "ACTIVE")
    )

    if main_category and main_category.strip():
        query = query.filter(models.ProductMetadata.main_category == main_category.strip())
    if exclude_metadata_id is not None:
        query = query.filter(models.ProductMetadata.id != exclude_metadata_id)

    records = query.all()
    if not records:
        return {"total_matches": 0, "results": []}

    catalog_matrix = np.vstack(
        [np.frombuffer(r[0].embedding_vector, dtype=np.float32) for r in records]
    )
    scores = compute_cosine_similarity(query_vec, catalog_matrix)

    # Keep the single best-scoring view per product_metadata_id
    best_by_product = {}
    for idx, score in enumerate(scores):
        match_score = float(score)
        if match_score < min_similarity:
            continue
        _, view, meta, cropped = records[idx]
        pct = round(match_score * 100, 1)
        prev = best_by_product.get(meta.id)
        if prev is None or pct > prev["similarity_score"]:
            best_by_product[meta.id] = {
                "similarity_score": pct,
                "cropped_product_id": cropped.id,
                "metadata_id": meta.id,
                "style_number": meta.style_number,
                "sketch_number": meta.sketch_number,
                "main_category": meta.main_category,
                "metal_type": meta.metal_type or "",
                "diamond_type": meta.diamond_type or "",
                "creative_designer": meta.creative_designer or "",
                "customer_number": meta.customer_number or "",
                "matched_view_types": view.view_types or [],
                "image_url": f"/storage/cropped_products/{os.path.basename(cropped.cropped_image_path)}",
            }

    results = sorted(best_by_product.values(), key=lambda x: x["similarity_score"], reverse=True)
    return {
        "total_matches": len(results),
        "results": results[:limit],
    }


@router.post("/search-by-file")
async def search_by_uploaded_image(
    file: UploadFile = File(...),
    main_category: Optional[str] = Query(None),
    min_similarity: float = Query(0.60, ge=0.0, le=1.0),
    limit: int = Query(20, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    file_bytes = await file.read()
    try:
        query_vec = extract_vector_from_image(file_bytes)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid image format: {str(e)}")

    return run_similarity_search(query_vec, db, main_category, min_similarity, limit)


@router.get("/search-by-text")
def search_by_text_prompt(
    q: str = Query(..., min_length=2),
    main_category: Optional[str] = Query(None),
    min_similarity: float = Query(0.10, ge=0.0, le=1.0),
    limit: int = Query(24, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    query_vec = extract_vector_from_text(q)
    return run_similarity_search(query_vec, db, main_category, min_similarity, limit)


@router.get("/by-product/{cropped_product_id}")
def find_similar_to_existing_product(
    cropped_product_id: int,
    limit: int = Query(10, ge=1, le=2000),
    db: Session = Depends(get_db),
):
    meta = db.query(models.ProductMetadata).filter_by(cropped_product_id=cropped_product_id).first()
    if not meta:
        raise HTTPException(status_code=404, detail="Product metadata not found.")

    primary_view = (
        db.query(models.ProductView)
        .filter_by(product_metadata_id=meta.id)
        .order_by(models.ProductView.is_primary.desc(), models.ProductView.id.asc())
        .first()
    )
    if not primary_view:
        raise HTTPException(status_code=404, detail="No view found for this product.")

    target_emb = db.query(models.ProductEmbedding).filter_by(product_view_id=primary_view.id).first()
    if not target_emb:
        raise HTTPException(status_code=404, detail="Embedding not found for this product.")

    query_vec = np.frombuffer(target_emb.embedding_vector, dtype=np.float32)
    return run_similarity_search(
        query_vec, db, min_similarity=-1.0, limit=limit, exclude_metadata_id=meta.id
    )


@router.post("/backfill")
def backfill_missing_embeddings(db: Session = Depends(get_db)):
    all_views = db.query(models.ProductView).all()
    existing_ids = {row[0] for row in db.query(models.ProductEmbedding.product_view_id).all()}

    generated_count = 0
    errors = []

    for view in all_views:
        if view.id in existing_ids:
            continue
        if not view.image_path or not os.path.exists(view.image_path):
            errors.append(f"Image not found on disk for View #{view.id}")
            continue
        try:
            vector = extract_vector_from_file_path(view.image_path)
            db.add(
                models.ProductEmbedding(
                    product_view_id=view.id,
                    embedding_vector=vector.tobytes(),
                    model_version=MODEL_VERSION,
                )
            )
            generated_count += 1
        except Exception as e:
            errors.append(f"Error embedding View #{view.id}: {str(e)}")

    db.commit()
    return {
        "message": f"Successfully backfilled embeddings for {generated_count} views.",
        "generated_count": generated_count,
        "errors": errors,
    }