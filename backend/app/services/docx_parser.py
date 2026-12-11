from io import BytesIO
from pathlib import Path
from typing import Any
from uuid import uuid4

from docx import Document
from docx.oxml.ns import qn
from PIL import Image, UnidentifiedImageError


class DocxParseError(ValueError):
    pass


def _cell_images(cell: Any) -> list[bytes]:
    images: list[bytes] = []
    seen: set[str] = set()
    for blip in cell._tc.iter(qn("a:blip")):
        relationship_id = blip.get(qn("r:embed"))
        if not relationship_id or relationship_id in seen:
            continue
        seen.add(relationship_id)
        related = cell.part.related_parts.get(relationship_id)
        if related is None:
            continue
        try:
            with Image.open(BytesIO(related.blob)) as image:
                image.verify()
            images.append(related.blob)
        except (UnidentifiedImageError, OSError):
            continue
    return images


def _is_header(cells: list[str]) -> bool:
    return any(
        word in " ".join(cells).casefold()
        for word in ("student name", "student photo", "department", "photo")
    )


def parse_docx(path: Path, photo_dir: Path) -> list[dict[str, Any]]:
    try:
        document = Document(str(path))
    except Exception as exc:
        raise DocxParseError("The uploaded file is not a readable DOCX document.") from exc

    records: list[dict[str, Any]] = []
    current_department = ""
    photo_dir.mkdir(parents=True, exist_ok=True)
    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells]
            if not any(cells) and not any(_cell_images(cell) for cell in row.cells):
                continue
            if _is_header(cells):
                continue

            images_by_cell = [_cell_images(cell) for cell in row.cells]
            nonempty = [(index, value) for index, value in enumerate(cells) if value]
            if not nonempty:
                continue

            # A department-only row starts a section; the following names inherit it.
            if len(nonempty) == 1 and not any(images_by_cell):
                value = nonempty[0][1]
                if len(value) <= 100 and not value.casefold().startswith(("http", "www.")):
                    current_department = value
                continue

            department = cells[0] if len(cells) > 0 else ""
            name = cells[1] if len(cells) > 1 else ""
            if len(cells) == 2 and not department:
                name = cells[0]
            elif len(cells) == 2 and department and not name:
                name = cells[0]
                department = ""
            elif len(cells) > 2 and not name:
                candidates = [value for index, value in nonempty if index != 0]
                name = candidates[0] if candidates else ""

            # For nonstandard two-column layouts, preserve a likely name and inherited department.
            if not department:
                department = current_department
            if department and not current_department:
                current_department = department

            if not name or _is_header([name]):
                if any(images_by_cell):
                    raise DocxParseError(
                        f"Found an embedded photo in table row {len(records) + 1} without a student name. "
                        "Correct the DOCX row and upload it again."
                    )
                continue

            image_blobs = []
            if len(images_by_cell) > 2:
                image_blobs.extend(images_by_cell[2])
            if not image_blobs:
                for images in images_by_cell:
                    image_blobs.extend(images)
            photo_path = None
            if image_blobs:
                photo_path = photo_dir / f"{uuid4().hex}.png"
                try:
                    with Image.open(BytesIO(image_blobs[0])) as image:
                        image.convert("RGB").save(photo_path, format="PNG")
                except (UnidentifiedImageError, OSError):
                    photo_path = None

            records.append({
                "name": name,
                "department": department,
                "photo_path": str(photo_path) if photo_path else None,
            })

    return records
