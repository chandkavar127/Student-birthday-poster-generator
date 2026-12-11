import re
from pathlib import Path
from types import SimpleNamespace

from docx import Document
from docx.shared import Inches
from PIL import Image

from app.services.docx_parser import parse_docx
from app.services.poster_service import generate_pdf, generate_posters


def test_docx_table_rows_preserve_order_and_match_cell_images(tmp_path: Path):
    photo = tmp_path / "portrait.png"
    Image.new("RGB", (30, 40), "plum").save(photo)
    document = Document()
    table = document.add_table(rows=1, cols=3)
    for cell, text in zip(table.rows[0].cells, ("Department", "Student Name", "Student Photo")):
        cell.text = text
    first = table.add_row().cells
    first[0].text, first[1].text = "B.C.A.", "Asha Student"
    first[2].paragraphs[0].add_run().add_picture(str(photo), width=Inches(.3))
    second = table.add_row().cells
    second[0].text, second[1].text = "M.C.A.", "Dev Student"
    second[2].paragraphs[0].add_run().add_picture(str(photo), width=Inches(.3))
    document_path = tmp_path / "students.docx"
    document.save(document_path)

    records = parse_docx(document_path, tmp_path / "extracted")

    assert [(record["name"], record["department"]) for record in records] == [
        ("Asha Student", "B.C.A."),
        ("Dev Student", "M.C.A."),
    ]
    assert all(record["photo_path"] and Path(record["photo_path"]).is_file() for record in records)


def test_pdf_page_count_for_required_batch_sizes(tmp_path: Path):
    poster = tmp_path / "poster.png"
    Image.new("RGB", (24, 34), "lavender").save(poster)
    for total, expected in ((4, 1), (10, 3), (33, 9), (50, 13), (100, 25)):
        pdf_path = tmp_path / f"{total}.pdf"
        count = generate_pdf([poster] * total, pdf_path)
        assert count == expected
        data = pdf_path.read_bytes()
        assert data.startswith(b"%PDF-")
        assert len(re.findall(rb"/Type\s*/Page\b", data)) == expected


def test_generates_one_poster_per_student_and_nine_pages_for_33(tmp_path: Path):
    students = [
        SimpleNamespace(id=index, name=f"Student {index}", department="B.C.A.", photo_path=None)
        for index in range(1, 34)
    ]

    posters = generate_posters(students, tmp_path / "posters")
    page_count = generate_pdf(posters, tmp_path / "birthday-posters.pdf")

    assert len(posters) == 33
    assert all(path.is_file() for path in posters)
    assert page_count == 9


def test_clear_students_keeps_generated_exports(tmp_path: Path):
    from fastapi.testclient import TestClient
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from app.database import Base, get_db
    from app.main import app
    from app.models import GeneratedExport, Student

    engine = create_engine(
        f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine, expire_on_commit=False)

    def override_get_db():
        with test_session() as db:
            yield db

    photo_path = tmp_path / "student.png"
    photo_path.write_bytes(b"photo")
    pdf_path = tmp_path / "existing.pdf"
    pdf_path.write_bytes(b"%PDF-")
    with test_session() as db:
        db.add(Student(name="Asha Student", department="B.C.A.", photo_path=str(photo_path)))
        db.add(GeneratedExport(pdf_path=str(pdf_path), total_posters=1, pages=1))
        db.commit()

    app.dependency_overrides[get_db] = override_get_db
    try:
        client = TestClient(app)
        response = client.delete("/api/students")

        assert response.status_code == 200
        assert response.json() == {"deleted": 1}
        assert client.get("/api/students").json() == []
        assert not photo_path.exists()
        assert len(client.get("/api/history").json()) == 1
        assert client.get("/api/stats").json()["pdf_pages"] == 1
        assert client.delete("/api/students").json() == {"deleted": 0}
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()
