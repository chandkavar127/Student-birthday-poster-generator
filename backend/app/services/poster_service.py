from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw, ImageFont, ImageOps
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


POSTER_WIDTH, POSTER_HEIGHT = 1200, 1697
COLORS = {
    "lavender": ((247, 243, 255), (151, 129, 210), (74, 67, 117)),
    "sky": ((239, 249, 255), (112, 184, 225), (48, 87, 118)),
    "sunshine": ((255, 250, 231), (236, 190, 94), (112, 82, 39)),
}


def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = (
        [
            "C:/Windows/Fonts/arialbd.ttf",
            "C:/Windows/Fonts/arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
        if bold
        else [
            "C:/Windows/Fonts/arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
        ]
    )
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default(size=size)


def _fit_text(draw: ImageDraw.ImageDraw, text: str, max_width: int, start_size: int, bold: bool):
    size = start_size
    while size > 22:
        font = _font(size, bold)
        if draw.textbbox((0, 0), text, font=font)[2] <= max_width:
            return font
        size -= 2
    return _font(size, bold)


def _make_poster(student, photo_path: str | None, background_path: str | None, style: str) -> Image.Image:
    fallback, accent, ink = COLORS.get(style, COLORS["lavender"])
    if background_path:
        with Image.open(background_path) as background:
            poster = ImageOps.fit(background.convert("RGB"), (POSTER_WIDTH, POSTER_HEIGHT))
    else:
        poster = Image.new("RGB", (POSTER_WIDTH, POSTER_HEIGHT), fallback)
        draw = ImageDraw.Draw(poster)
        draw.ellipse((-130, -110, 430, 450), fill=(*accent, 80))
        draw.ellipse((870, 70, 1310, 510), fill=(250, 221, 130))
        draw.ellipse((970, 95, 1210, 335), fill=(190, 224, 245))
        draw.ellipse((55, 950, 265, 1160), fill=(229, 211, 250))
        for x, y, color in [(95, 560, accent), (1080, 720, (247, 199, 110)), (175, 1300, (146, 202, 228))]:
            draw.ellipse((x, y, x + 24, y + 24), fill=color)
        draw.rounded_rectangle((76, 80, 1124, 1617), radius=60, outline=(255, 255, 255), width=12)

    draw = ImageDraw.Draw(poster)
    title = "HAPPY BIRTHDAY"
    title_font = _fit_text(draw, title, 1030, 92, True)
    title_box = draw.textbbox((0, 0), title, font=title_font)
    draw.text(((POSTER_WIDTH - (title_box[2] - title_box[0])) / 2, 185), title, font=title_font, fill=ink)
    subtitle = "Wishing you a wonderful year ahead!"
    subtitle_font = _font(34)
    subtitle_box = draw.textbbox((0, 0), subtitle, font=subtitle_font)
    draw.text(((POSTER_WIDTH - subtitle_box[2]) / 2, 315), subtitle, font=subtitle_font, fill=ink)

    center_x, center_y, diameter = POSTER_WIDTH // 2, 790, 660
    draw.ellipse((center_x - diameter // 2 - 20, center_y - diameter // 2 - 20,
                  center_x + diameter // 2 + 20, center_y + diameter // 2 + 20),
                 fill=(255, 255, 255), outline=accent, width=20)
    if photo_path and Path(photo_path).is_file():
        with Image.open(photo_path) as source:
            portrait = ImageOps.fit(source.convert("RGB"), (diameter, diameter), centering=(0.5, 0.35))
        mask = Image.new("L", (diameter, diameter), 0)
        ImageDraw.Draw(mask).ellipse((0, 0, diameter - 1, diameter - 1), fill=255)
        poster.paste(portrait, (center_x - diameter // 2, center_y - diameter // 2), mask)
    else:
        draw.ellipse((center_x - diameter // 2, center_y - diameter // 2,
                      center_x + diameter // 2, center_y + diameter // 2), fill=(231, 236, 245))
        text = "PHOTO NEEDED"
        font = _font(42, True)
        box = draw.textbbox((0, 0), text, font=font)
        draw.text((center_x - (box[2] - box[0]) / 2, center_y - 20), text, font=font, fill=(90, 98, 117))

    name = student.name.strip()
    name_font = _fit_text(draw, name, 1040, 70, True)
    name_box = draw.textbbox((0, 0), name, font=name_font)
    draw.text(((POSTER_WIDTH - name_box[2]) / 2, 1240), name, font=name_font, fill=ink)
    department = student.department.strip() or "Department"
    department_font = _fit_text(draw, department, 1000, 42, False)
    department_box = draw.textbbox((0, 0), department, font=department_font)
    draw.rounded_rectangle((POSTER_WIDTH / 2 - department_box[2] / 2 - 42, 1370,
                            POSTER_WIDTH / 2 + department_box[2] / 2 + 42, 1455),
                           radius=35, fill=accent)
    draw.text(((POSTER_WIDTH - department_box[2]) / 2, 1388), department,
              font=department_font, fill=(255, 255, 255))
    return poster


def generate_posters(students, output_dir: Path, style: str = "lavender",
                     background_path: str | None = None) -> list[Path]:
    output_dir.mkdir(parents=True, exist_ok=True)
    paths = []
    for student in students:
        path = output_dir / f"student-{student.id}-{uuid4().hex[:8]}.png"
        _make_poster(student, student.photo_path, background_path, style).save(path, "PNG", optimize=True)
        paths.append(path)
    return paths


def generate_pdf(poster_paths: list[Path], pdf_path: Path) -> int:
    pdf_path.parent.mkdir(parents=True, exist_ok=True)
    page_width, page_height = A4
    margin, gutter = 24, 12
    card_width = (page_width - 2 * margin - gutter) / 2
    card_height = (page_height - 2 * margin - gutter) / 2
    pdf = canvas.Canvas(str(pdf_path), pagesize=A4, pageCompression=1)
    for index, image_path in enumerate(poster_paths):
        position = index % 4
        col, row = position % 2, position // 2
        x = margin + col * (card_width + gutter)
        y = page_height - margin - card_height - row * (card_height + gutter)
        pdf.drawImage(ImageReader(str(image_path)), x, y, width=card_width, height=card_height,
                      preserveAspectRatio=False, mask="auto")
        if position == 3 or index == len(poster_paths) - 1:
            pdf.showPage()
    pdf.save()
    return (len(poster_paths) + 3) // 4
