from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime, timezone

from .database import Base


class Student(Base):
    __tablename__ = "students"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(300))
    department: Mapped[str] = mapped_column(String(200), default="")
    photo_path: Mapped[str | None] = mapped_column(String(1000), nullable=True)


class Template(Base):
    __tablename__ = "templates"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    image_path: Mapped[str] = mapped_column(String(1000))


class GeneratedExport(Base):
    __tablename__ = "generated_exports"

    id: Mapped[int] = mapped_column(primary_key=True)
    pdf_path: Mapped[str] = mapped_column(String(1000))
    total_posters: Mapped[int]
    pages: Mapped[int]
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc), type_=DateTime(timezone=True))
