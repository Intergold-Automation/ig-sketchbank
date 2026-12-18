# backend/app/routers/auth.py
import os
from datetime import datetime, timedelta, timezone
import bcrypt
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import models
from ..database.database import get_db

load_dotenv()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is missing in your .env file.")

JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "720"))
ALLOWED_ROLES = {"admin", "designer", "merchandiser"}

bearer_scheme = HTTPBearer(auto_error=False)

# Two routers in one file so URLs stay organized: /api/auth/* and /api/admin/*
router = APIRouter(prefix="/api/auth", tags=["Authentication"])
admin_router = APIRouter(prefix="/api/admin", tags=["Admin: User Management"])


# --- 1. PASSWORD & TOKEN HELPERS ---

def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        return False


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> models.User:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token",
        )

    try:
        payload = jwt.decode(
            credentials.credentials, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM]
        )
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload",
            )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )

    user = db.query(models.User).filter(models.User.id == int(user_id)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Contact an administrator.",
        )
    return user


def require_admin(current_user: models.User = Depends(get_current_user)) -> models.User:
    if current_user.role.lower() != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required.",
        )
    return current_user

def require_merchandiser(current_user: models.User = Depends(get_current_user)) -> models.User:
    if current_user.role.lower() != "merchandiser":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only users with the Merchandiser role can change review status.",
        )
    return current_user



# --- 2. REQUEST SCHEMAS ---

class LoginRequest(BaseModel):
    username: str
    password: str


class CreateUserRequest(BaseModel):
    username: str
    password: str
    role: str = "designer"  # "admin" or "designer"


class ResetPasswordRequest(BaseModel):
    new_password: str


class ToggleStatusRequest(BaseModel):
    is_active: bool


# --- 3. LOGIN & PROFILE ROUTES (/api/auth) ---

@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = (
        db.query(models.User)
        .filter(models.User.username == payload.username.strip())
        .first()
    )

    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended. Please contact an administrator.",
        )

    access_token = create_access_token(
        data={
            "sub": str(user.id),
            "username": user.username,
            "role": user.role,
        }
    )

    return {
        "success": True,
        "access_token": access_token,
        "token_type": "bearer",
        "user_id": user.id,
        "username": user.username,
        "role": user.role,
    }


@router.get("/me")
def get_me(current_user: models.User = Depends(get_current_user)):
    return {
        "user_id": current_user.id,
        "username": current_user.username,
        "role": current_user.role,
        "is_active": current_user.is_active,
    }


# --- 4. ADMIN USER MANAGEMENT ROUTES (/api/admin) ---

@admin_router.get("/users", dependencies=[Depends(require_admin)])
def list_users(db: Session = Depends(get_db)):
    users = db.query(models.User).order_by(models.User.id.asc()).all()
    return [
        {
            "id": u.id,
            "username": u.username,
            "role": u.role,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@admin_router.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    db: Session = Depends(get_db),
    admin_user: models.User = Depends(require_admin),
):
    clean_username = payload.username.strip()
    clean_role = payload.role.strip().lower()

    if not clean_username:
        raise HTTPException(status_code=400, detail="Username cannot be empty.")
    if len(payload.password) < 4:
        raise HTTPException(
            status_code=400, detail="Password must be at least 4 characters."
        )
    if clean_role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid role. Allowed roles: {', '.join(sorted(ALLOWED_ROLES))}.",
        )
    if db.query(models.User).filter(models.User.username == clean_username).first():
        raise HTTPException(status_code=400, detail="Username already exists.")

    new_user = models.User(
        username=clean_username,
        hashed_password=hash_password(payload.password),
        role=clean_role,
        is_active=True,
    )
    db.add(new_user)
    db.flush()

    db.add(
        models.AuditLog(
            user_id=admin_user.id,
            username=admin_user.username,
            action="ADMIN_CREATE_USER",
            details=f"Created user '{clean_username}' with role '{clean_role}'",
        )
    )
    db.commit()
    db.refresh(new_user)

    return {
        "message": "User created successfully",
        "user": {
            "id": new_user.id,
            "username": new_user.username,
            "role": new_user.role,
            "is_active": new_user.is_active,
            "created_at": new_user.created_at.isoformat() if new_user.created_at else None,
        },
    }


@admin_router.put("/users/{user_id}/password")
def change_user_password(
    user_id: int,
    payload: ResetPasswordRequest,
    db: Session = Depends(get_db),
    admin_user: models.User = Depends(require_admin),
):
    if len(payload.new_password) < 4:
        raise HTTPException(
            status_code=400, detail="New password must be at least 4 characters."
        )

    target_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    target_user.hashed_password = hash_password(payload.new_password)

    db.add(
        models.AuditLog(
            user_id=admin_user.id,
            username=admin_user.username,
            action="ADMIN_RESET_PASSWORD",
            details=f"Changed password for user '{target_user.username}'",
        )
    )
    db.commit()
    return {"message": f"Password updated for '{target_user.username}'."}


@admin_router.patch("/users/{user_id}/status")
def toggle_user_status(
    user_id: int,
    payload: ToggleStatusRequest,
    db: Session = Depends(get_db),
    admin_user: models.User = Depends(require_admin),
):
    if user_id == admin_user.id:
        raise HTTPException(
            status_code=400, detail="You cannot suspend your own account."
        )

    target_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    target_user.is_active = payload.is_active
    status_label = "activated" if payload.is_active else "suspended"

    db.add(
        models.AuditLog(
            user_id=admin_user.id,
            username=admin_user.username,
            action="ADMIN_TOGGLE_USER_STATUS",
            details=f"User '{target_user.username}' {status_label}",
        )
    )
    db.commit()
    return {
        "message": f"User '{target_user.username}' {status_label}.",
        "is_active": target_user.is_active,
    }


@admin_router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin_user: models.User = Depends(require_admin),
):
    if user_id == admin_user.id:
        raise HTTPException(
            status_code=400, detail="You cannot delete your own account."
        )

    target_user = db.query(models.User).filter(models.User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found.")

    deleted_username = target_user.username

    # Preserve historical uploads, crops, and logs by detaching foreign keys
    db.query(models.UploadedPDF).filter_by(uploaded_by_user_id=user_id).update(
        {"uploaded_by_user_id": None}
    )
    db.query(models.CroppedProduct).filter_by(created_by_user_id=user_id).update(
        {"created_by_user_id": None}
    )
    db.query(models.AuditLog).filter_by(user_id=user_id).update({"user_id": None})

    db.delete(target_user)
    db.add(
        models.AuditLog(
            user_id=admin_user.id,
            username=admin_user.username,
            action="ADMIN_DELETE_USER",
            details=f"Deleted user '{deleted_username}'",
        )
    )
    db.commit()
    return {"message": f"User '{deleted_username}' deleted."}