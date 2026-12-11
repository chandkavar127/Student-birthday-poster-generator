import os
import shutil
from pathlib import Path
from uuid import uuid4

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .database import DATA_DIR, Base, engine, get_db
from .models import GeneratedExport, Student, Template
from .services.docx_parser import DocxParseError, parse_docx
from .services.poster_service import generate_pdf, generate_posters

def _cors_origins() -> list[str]:
    origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
    for raw in (os.getenv("FRONTEND_URL", ""), os.getenv("CORS_ORIGINS", "")):
        for item in raw.split(","):
            cleaned = item.strip().rstrip("/")
            if cleaned and cleaned != "*" and cleaned not in origins:
                origins.append(cleaned)
    return origins


Base.metadata.create_all(bind=engine)
app = FastAPI(title="Student Birthday Poster Generator", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_origin_regex=os.getenv("CORS_ORIGIN_REGEX") or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class StudentUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    department: str = Field(default="", max_length=200)


def _student_json(student: Student):
    return {
        "id": student.id,
        "name": student.name,
        "department": student.department,
        "photo_url": f"/api/students/{student.id}/photo" if student.photo_path else None,
    }


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/students")
def list_students(db: Session = Depends(get_db)):
    students = db.query(Student).order_by(Student.id).all()
    return [_student_json(student) for student in students]


@app.post("/api/upload-docx")
async def upload_docx(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename or not file.filename.casefold().endswith(".docx"):
        raise HTTPException(400, "Please upload a .docx file.")
    upload_path = DATA_DIR / "uploads" / f"{uuid4().hex}.docx"
    try:
        size = 0
        with upload_path.open("wb") as target:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > 50 * 1024 * 1024:
                    raise HTTPException(413, "The DOCX exceeds the 50 MB upload limit.")
                target.write(chunk)
        records = parse_docx(upload_path, DATA_DIR / "photos")
    except DocxParseError as exc:
        raise HTTPException(400, str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, "Could not extract records from this DOCX file.") from exc
    finally:
        upload_path.unlink(missing_ok=True)

    if not records:
        raise HTTPException(400, "No student records were found. Existing records were not changed.")

    for old in db.query(Student).all():
        if old.photo_path:
            Path(old.photo_path).unlink(missing_ok=True)
        db.delete(old)
    added = [Student(**record) for record in records]
    db.add_all(added)
    db.commit()
    return {
        "students": [_student_json(student) for student in added],
        "total": len(added),
        "photos": sum(bool(student.photo_path) for student in added),
        "warning": "No student rows were found. Check that the DOCX contains a table with student records."
        if not added else None,
    }


@app.post("/api/students")
def add_student(payload: StudentUpdate, db: Session = Depends(get_db)):
    student = Student(name=payload.name.strip(), department=payload.department.strip())
    db.add(student)
    db.commit()
    db.refresh(student)
    return _student_json(student)


@app.put("/api/students/{student_id}")
def update_student(student_id: int, payload: StudentUpdate, db: Session = Depends(get_db)):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found.")
    student.name = payload.name.strip()
    student.department = payload.department.strip()
    db.commit()
    return _student_json(student)


@app.delete("/api/students/{student_id}")
def delete_student(student_id: int, db: Session = Depends(get_db)):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found.")
    if student.photo_path:
        Path(student.photo_path).unlink(missing_ok=True)
    db.delete(student)
    db.commit()
    return {"deleted": True}


@app.delete("/api/students")
def clear_students(db: Session = Depends(get_db)):
    students = db.query(Student).all()
    for student in students:
        if student.photo_path:
            Path(student.photo_path).unlink(missing_ok=True)
        db.delete(student)
    db.commit()
    return {"deleted": len(students)}


@app.get("/api/students/{student_id}/photo")
def get_photo(student_id: int, db: Session = Depends(get_db)):
    student = db.get(Student, student_id)
    if not student or not student.photo_path or not Path(student.photo_path).is_file():
        raise HTTPException(404, "Student photo is not available.")
    return FileResponse(student.photo_path)


@app.post("/api/students/{student_id}/photo")
async def replace_photo(student_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    student = db.get(Student, student_id)
    if not student:
        raise HTTPException(404, "Student not found.")
    try:
        from PIL import Image, UnidentifiedImageError
        destination = DATA_DIR / "photos" / f"{uuid4().hex}.png"
        contents = await file.read(15 * 1024 * 1024 + 1)
        if len(contents) > 15 * 1024 * 1024:
            raise HTTPException(413, "Photo exceeds the 15 MB limit.")
        with Image.open(__import__("io").BytesIO(contents)) as image:
            image.convert("RGB").save(destination, "PNG")
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ImportError) as exc:
        raise HTTPException(400, "Please upload a valid PNG, JPG, or JPEG image.") from exc
    if student.photo_path:
        Path(student.photo_path).unlink(missing_ok=True)
    student.photo_path = str(destination)
    db.commit()
    return _student_json(student)


@app.get("/api/templates")
def list_templates(db: Session = Depends(get_db)):
    return [{"id": template.id, "name": template.name, "preview_url": f"/api/templates/{template.id}/image"}
            for template in db.query(Template).order_by(Template.id)]


@app.post("/api/templates")
async def add_template(name: str = Form(...), file: UploadFile = File(...), db: Session = Depends(get_db)):
    from io import BytesIO
    from PIL import Image, UnidentifiedImageError
    if not name.strip():
        raise HTTPException(400, "Template name is required.")
    destination = DATA_DIR / "templates" / f"{uuid4().hex}.png"
    contents = await file.read(20 * 1024 * 1024 + 1)
    if len(contents) > 20 * 1024 * 1024:
        raise HTTPException(413, "Template image exceeds the 20 MB limit.")
    try:
        with Image.open(BytesIO(contents)) as image:
            image.convert("RGB").save(destination, "PNG")
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(400, "Please upload a valid PNG, JPG, or JPEG template.") from exc
    template = Template(name=name.strip(), image_path=str(destination))
    db.add(template)
    db.commit()
    db.refresh(template)
    return {"id": template.id, "name": template.name, "preview_url": f"/api/templates/{template.id}/image"}


@app.put("/api/templates/{template_id}")
async def replace_template(template_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    from io import BytesIO
    from PIL import Image, UnidentifiedImageError
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(404, "Template not found.")
    contents = await file.read(20 * 1024 * 1024 + 1)
    if len(contents) > 20 * 1024 * 1024:
        raise HTTPException(413, "Template image exceeds the 20 MB limit.")
    destination = DATA_DIR / "templates" / f"{uuid4().hex}.png"
    try:
        with Image.open(BytesIO(contents)) as image:
            image.convert("RGB").save(destination, "PNG")
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(400, "Please upload a valid PNG, JPG, or JPEG template.") from exc
    Path(template.image_path).unlink(missing_ok=True)
    template.image_path = str(destination)
    db.commit()
    return {"id": template.id, "name": template.name, "preview_url": f"/api/templates/{template.id}/image"}


@app.get("/api/templates/{template_id}/image")
def get_template_image(template_id: int, db: Session = Depends(get_db)):
    template = db.get(Template, template_id)
    if not template or not Path(template.image_path).is_file():
        raise HTTPException(404, "Template not found.")
    return FileResponse(template.image_path)


@app.delete("/api/templates/{template_id}")
def delete_template(template_id: int, db: Session = Depends(get_db)):
    template = db.get(Template, template_id)
    if not template:
        raise HTTPException(404, "Template not found.")
    Path(template.image_path).unlink(missing_ok=True)
    db.delete(template)
    db.commit()
    return {"deleted": True}


@app.post("/api/generate")
def generate(style: str = Form("lavender"), template_id: int | None = Form(None),
             db: Session = Depends(get_db)):
    students = db.query(Student).order_by(Student.id).all()
    if not students:
        raise HTTPException(400, "Upload a DOCX or add students before generating posters.")
    if any(not student.name.strip() for student in students):
        raise HTTPException(400, "Every student must have a name before generating posters.")
    background = None
    if template_id is not None:
        template = db.get(Template, template_id)
        if not template:
            raise HTTPException(404, "Selected template was not found.")
        background = template.image_path
    run_id = uuid4().hex
    posters_dir = DATA_DIR / "posters" / run_id
    try:
        poster_paths = generate_posters(students, posters_dir, style, background)
        pdf_path = DATA_DIR / "pdfs" / f"birthday-posters-{run_id}.pdf"
        pages = generate_pdf(poster_paths, pdf_path)
        db.add(GeneratedExport(
            pdf_path=str(pdf_path),
            total_posters=len(poster_paths),
            pages=pages,
        ))
        db.commit()
    except Exception as exc:
        shutil.rmtree(posters_dir, ignore_errors=True)
        raise HTTPException(500, "Poster or PDF generation failed. Please check the selected images.") from exc
    return {
        "total_students": len(students),
        "total_posters": len(poster_paths),
        "pages": pages,
        "pdf_url": f"/api/download/{pdf_path.name}",
        "posters": [f"/api/download/{run_id}/{path.name}" for path in poster_paths],
    }


@app.get("/api/download/{filename}")
def download_pdf(filename: str):
    path = (DATA_DIR / "pdfs" / filename).resolve()
    if path.parent != (DATA_DIR / "pdfs").resolve() or not path.is_file() or path.suffix != ".pdf":
        raise HTTPException(404, "PDF not found.")
    return FileResponse(path, filename=filename, media_type="application/pdf")


@app.get("/api/download/{run_id}/{filename}")
def download_poster(run_id: str, filename: str):
    path = (DATA_DIR / "posters" / run_id / filename).resolve()
    if path.parent != (DATA_DIR / "posters" / run_id).resolve() or not path.is_file() or path.suffix != ".png":
        raise HTTPException(404, "Poster not found.")
    return FileResponse(path, filename=filename, media_type="image/png")


@app.get("/api/stats")
def stats(db: Session = Depends(get_db)):
    students = db.query(Student).all()
    exports = db.query(GeneratedExport).all()
    return {
        "students": len(students),
        "photos": sum(bool(student.photo_path and Path(student.photo_path).is_file()) for student in students),
        "departments": len({student.department for student in students if student.department.strip()}),
        "posters": sum(item.total_posters for item in exports),
        "pdf_pages": sum(item.pages for item in exports),
    }


@app.get("/api/history")
def history(db: Session = Depends(get_db)):
    exports = db.query(GeneratedExport).order_by(GeneratedExport.created_at.desc()).all()
    return [{
        "id": item.id,
        "total_posters": item.total_posters,
        "pages": item.pages,
        "created_at": item.created_at.isoformat(),
        "pdf_url": f"/api/download/{Path(item.pdf_path).name}",
        "available": Path(item.pdf_path).is_file(),
    } for item in exports]
