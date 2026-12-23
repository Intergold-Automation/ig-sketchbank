from datetime import date, datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    LargeBinary,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from .database import Base


def utc_now():
    return datetime.now(timezone.utc)


# --- 1. USERS ---

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    role = Column(String(30), default="designer", nullable=False)  # "admin" or "designer"
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=utc_now)


# --- 2. INGESTION & CROPPING PIPELINE ---

class UploadedPDF(Base):
    __tablename__ = "uploaded_pdfs"

    id = Column(Integer, primary_key=True, index=True)
    file_name = Column(String, nullable=False)
    file_path = Column(String, nullable=False)
    uploaded_at = Column(DateTime, default=utc_now)
    uploaded_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)


class CroppedProduct(Base):
    __tablename__ = "cropped_products"

    id = Column(Integer, primary_key=True, index=True)
    pdf_id = Column(Integer, ForeignKey("uploaded_pdfs.id"))
    page_number = Column(Integer)
    cropped_image_path = Column(String, nullable=False)
    status = Column(String, default="PENDING")  # PENDING or ACTIVE
    created_at = Column(DateTime, default=utc_now)
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    product_metadata = relationship(
        "ProductMetadata", back_populates="cropped_product", uselist=False
    )


# --- 3. MASTER DROPDOWN TABLES ---

class MainCategory(Base):
    __tablename__ = "main_categories"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)
    short_code = Column(String(20), nullable=True)  # e.g., Ring -> R, Earring -> E


class Category(Base):
    __tablename__ = "categories"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    main_category_id = Column(Integer, ForeignKey("main_categories.id"))
    short_code = Column(String(20), nullable=True)  # e.g., HP


class Subcategory1(Base):
    __tablename__ = "subcategories_1"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    category_id = Column(Integer, ForeignKey("categories.id"))


class Subcategory2(Base):
    __tablename__ = "subcategories_2"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    category_id = Column(Integer, ForeignKey("categories.id"))


class DiamondType(Base):
    __tablename__ = "diamond_types"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)


class Shape(Base):
    __tablename__ = "shapes"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)


class Cut(Base):
    __tablename__ = "cuts"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)


class Market(Base):
    __tablename__ = "markets"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)


class MetalType(Base):
    __tablename__ = "metal_types"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)


class Designer(Base):
    __tablename__ = "designers"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)
    is_active = Column(Boolean, default=True, nullable=False)


class ColourStone(Base):
    __tablename__ = "colour_stones"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)

class Customer(Base):
    __tablename__ = "customers"
    id = Column(Integer, primary_key=True, index=True)
    customer_number = Column(String(100), unique=True, nullable=False, index=True)
    customer_name = Column(String(200), nullable=True)
    customer_group = Column(String(200), nullable=True)
    
class SettingType(Base):
    __tablename__ = "setting_types"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    
class ViewType(Base):
    __tablename__ = "view_types"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    short_code = Column(String(20), nullable=True)  # e.g., Front View -> fv, Top View -> tv


class DesignBrief(Base):
    __tablename__ = "design_briefs"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), unique=True, nullable=False)
    
    

# --- 4. PRODUCT METADATA ---

class ProductMetadata(Base):
    __tablename__ = "product_metadata"

    id = Column(Integer, primary_key=True, index=True)
    cropped_product_id = Column(Integer, ForeignKey("cropped_products.id"), unique=True)

    # 1. Identity, Initiation & Designers
    serial_number = Column(Integer, nullable=True, index=True)
    sketch_number = Column(String(100), unique=True, index=True, nullable=False)
    style_number = Column(String(100), index=True, nullable=True)
    sketch_date = Column(Date, default=date.today, nullable=False)
    grade = Column(String(20), nullable=True)  # Easy, Medium, Hard
    initiation_type = Column(String(50), default="Internal")  # Internal / Customer
    initiation_trigger = Column(String(100), nullable=True)   # Merchandiser, BDM, etc.
    creative_designer = Column(String(100), nullable=True)
    concept_designer_1 = Column(String(100), nullable=True)
    concept_designer_2 = Column(String(100), nullable=True)
    design_brief_name = Column(String(200), nullable=True)
    reference_sketch_number = Column(String(100), nullable=True)
    reference_style_number = Column(String(100), nullable=True)

    # 2. Hierarchical Classifications
    main_category = Column(String(100), nullable=False, default="Ring")
    categories = Column(JSON, default=list)       # Up to 3
    subcategory_1 = Column(JSON, default=list)    # Up to 3
    subcategory_2 = Column(JSON, default=list)    # Up to 3

    # 3. Metal, Diamond & Gemstones
    metal_type = Column(String(100), nullable=True, default="Yellow gold")
    metal_weight = Column(Float, nullable=True)
    diamond_type = Column(String(100), nullable=True, default="LGD")
    diamond_weight = Column(Float, nullable=True)
    shapes = Column(JSON, default=list)
    cuts = Column(JSON, default=list)
    colour_stones = Column(JSON, default=list)
    setting_type = Column(String(100), nullable=True)
    review_status = Column(String(30), default="NOT_REVIEWED", nullable=False)  # "NOT_REVIEWED" or "REVIEWED"
    

    # 4. Designer Total Weight Lineage
    total_weight_designer_1 = Column(String(100), nullable=True)
    total_weight_designer_2 = Column(String(100), nullable=True)

    # 5. Commercial Scope & Exclusivity
    customer_number = Column(String(100), nullable=True, index=True)
    customer_name = Column(String(200), nullable=True)
    customer_group = Column(String(200), nullable=True)
    market = Column(String(50), nullable=True)
    is_exclusive = Column(Boolean, default=False)
    is_backlog = Column(Boolean, default=False)

    # 6. Collection Context & Team Notes
    collection = Column(String(200), nullable=True)
    remarks = Column(Text, nullable=True)

    created_at = Column(DateTime, default=utc_now)
    updated_at = Column(DateTime, default=utc_now, onupdate=utc_now)

    cropped_product = relationship("CroppedProduct", back_populates="product_metadata")
    views = relationship(
        "ProductView",
        back_populates="product_metadata",
        cascade="all, delete-orphan",
    )


# --- 4B. PRODUCT VIEWS (Multi-View, Reference & Versioning) ---

class ProductView(Base):
    __tablename__ = "product_views"

    id = Column(Integer, primary_key=True, index=True)
    product_metadata_id = Column(
        Integer, ForeignKey("product_metadata.id", ondelete="CASCADE"), nullable=False, index=True
    )
    cropped_product_id = Column(Integer, ForeignKey("cropped_products.id"), nullable=True)

    image_path = Column(String, nullable=False)
    view_types = Column(JSON, default=list, nullable=False)  # e.g. ["Front View", "Top View"] or ["Reference"]
    version = Column(Integer, default=1, nullable=False)
    designer = Column(String(100), nullable=True, index=True)
    view_date = Column(Date, default=date.today, nullable=False, index=True)
    is_primary = Column(Boolean, default=False, nullable=False)

    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=utc_now)

    product_metadata = relationship("ProductMetadata", back_populates="views")
    embedding = relationship(
        "ProductEmbedding",
        back_populates="product_view",
        uselist=False,
        cascade="all, delete-orphan",
    )
    
    

# --- 5. AUDIT LOGS ---

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    username = Column(String(100), nullable=True, index=True)
    action = Column(String(100), nullable=False, index=True)
    style_number = Column(String(100), nullable=True, index=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=utc_now, index=True)



# --- 6. AI IMAGE EMBEDDINGS ---

class ProductEmbedding(Base):
    __tablename__ = "product_embeddings"

    id = Column(Integer, primary_key=True, index=True)
    product_view_id = Column(
        Integer, ForeignKey("product_views.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    embedding_vector = Column(LargeBinary, nullable=False)
    model_version = Column(String(50), default="siglip2-so400m-patch14-384")
    created_at = Column(DateTime, default=utc_now)

    product_view = relationship("ProductView", back_populates="embedding")