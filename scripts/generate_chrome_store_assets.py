from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "store-listing" / "chrome-web-store" / "assets"
ICON_PATH = ROOT / "extension" / "icon-128.png"

BG_TOP = "#F7FBF6"
BG_BOTTOM = "#DCEBDD"
CARD = (255, 255, 255, 236)
INK = "#214339"
MUTED = "#5C6D63"
TEAL = "#5E958E"
ACCENT = "#89D2C6"
ACCENT_2 = "#B3E5C9"
PALE = "#EEF7F1"
LINE = "#D8E7DA"
PILL = "#D2F0E6"
BUTTON = "#224E41"


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/Inter_24pt-SemiBold.ttf" if bold else "C:/Windows/Fonts/Inter_24pt-Regular.ttf",
        "C:/Windows/Fonts/seguisb.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf",
    ]
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default()


def gradient(size: tuple[int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGBA", size)
    draw = ImageDraw.Draw(image)
    top = tuple(int(BG_TOP[i : i + 2], 16) for i in (1, 3, 5))
    bottom = tuple(int(BG_BOTTOM[i : i + 2], 16) for i in (1, 3, 5))
    for y in range(height):
      ratio = y / max(height - 1, 1)
      color = tuple(int(top[i] + (bottom[i] - top[i]) * ratio) for i in range(3))
      draw.line((0, y, width, y), fill=color)
    return image


def rounded_card(base: Image.Image, box: tuple[int, int, int, int], radius: int = 28) -> None:
    shadow = Image.new("RGBA", base.size, (0, 0, 0, 0))
    shadow_draw = ImageDraw.Draw(shadow)
    shadow_box = (box[0] + 8, box[1] + 12, box[2] + 8, box[3] + 12)
    shadow_draw.rounded_rectangle(shadow_box, radius=radius, fill=(39, 69, 58, 34))
    shadow = shadow.filter(ImageFilter.GaussianBlur(14))
    base.alpha_composite(shadow)

    card = Image.new("RGBA", base.size, (0, 0, 0, 0))
    card_draw = ImageDraw.Draw(card)
    card_draw.rounded_rectangle(box, radius=radius, fill=CARD, outline=LINE, width=2)
    base.alpha_composite(card)


def draw_icon(base: Image.Image, position: tuple[int, int], size: int) -> None:
    icon = Image.open(ICON_PATH).convert("RGBA").resize((size, size))
    base.alpha_composite(icon, position)


def draw_text(draw: ImageDraw.ImageDraw, xy: tuple[int, int], text: str, size: int, fill: str = INK, bold: bool = False):
    draw.text(xy, text, font=font(size, bold=bold), fill=fill)


def text_block(draw: ImageDraw.ImageDraw, box: tuple[int, int], text: str, size: int, fill: str = MUTED, line_gap: int = 10, bold: bool = False) -> int:
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = word if not current else f"{current} {word}"
        width = draw.textbbox((0, 0), candidate, font=font(size, bold=bold))[2]
        if width <= box[2] - box[0]:
            current = candidate
        else:
            lines.append(current)
            current = word
    if current:
        lines.append(current)

    y = box[1]
    for line in lines:
        draw.text((box[0], y), line, font=font(size, bold=bold), fill=fill)
        y += size + line_gap
    return y


def pill(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], label: str, fill: str = PILL, text_fill: str = TEAL):
    draw.rounded_rectangle(box, radius=999, fill=fill)
    bbox = draw.textbbox((0, 0), label, font=font(20, bold=True))
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = box[0] + ((box[2] - box[0]) - tw) / 2
    y = box[1] + ((box[3] - box[1]) - th) / 2 - 2
    draw.text((x, y), label, font=font(20, bold=True), fill=text_fill)


def button(draw: ImageDraw.ImageDraw, box: tuple[int, int, int, int], label: str, primary: bool = True):
    fill = BUTTON if primary else PILL
    text_fill = "#F8FAF7" if primary else "#18473B"
    draw.rounded_rectangle(box, radius=999, fill=fill)
    bbox = draw.textbbox((0, 0), label, font=font(20, bold=True))
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    x = box[0] + ((box[2] - box[0]) - tw) / 2
    y = box[1] + ((box[3] - box[1]) - th) / 2 - 2
    draw.text((x, y), label, font=font(20, bold=True), fill=text_fill)


def make_screenshot_pairing():
    size = (1280, 800)
    image = gradient(size)
    draw = ImageDraw.Draw(image)

    rounded_card(image, (52, 48, 1228, 752), radius=34)
    draw_icon(image, (92, 90), 64)
    draw_text(draw, (176, 98), "Digital Carbon Footprint Score", 28, bold=True)
    draw_text(draw, (92, 176), "Sync devices", 20, fill=TEAL, bold=True)
    draw_text(draw, (92, 214), "Connect this desktop with the mobile app.", 46, bold=True)
    text_block(
        draw,
        (92, 282, 650, 430),
        "Scan the QR code or copy the desktop code to pair your browser and keep desktop-only telemetry flowing after the sync page is closed.",
        23,
    )
    pill(draw, (92, 418, 566, 470), "Desktop pairing is active")

    draw.rounded_rectangle((736, 124, 1140, 658), radius=28, fill=(248, 250, 247, 255), outline=LINE, width=2)
    draw_text(draw, (780, 162), "Desktop sync code", 18, fill=MUTED, bold=True)
    draw_text(draw, (780, 198), "CO2-6F72Q9A", 40, bold=True)
    draw.rounded_rectangle((824, 268, 1096, 540), radius=22, fill="#F8FAF7", outline=LINE, width=3)
    for x in range(836, 1088, 24):
        for y in range(280, 532, 24):
            if (x // 24 + y // 24) % 2 == 0:
                draw.rounded_rectangle((x, y, x + 14, y + 14), radius=3, fill=TEAL)
    button(draw, (780, 576, 942, 628), "Copy code", primary=True)
    button(draw, (960, 576, 1118, 628), "Open app", primary=False)

    draw_text(draw, (92, 532), "Why this matters", 22, fill=TEAL, bold=True)
    info_boxes = [
        ("Pair once", "Connect phone and desktop with a visible one-time code."),
        ("Close the page", "The extension keeps collecting while Chrome stays open."),
        ("See desktop metrics", "Browsing time, video streaming, page loads, and transfer volume."),
    ]
    x = 92
    for title, body in info_boxes:
        draw.rounded_rectangle((x, 570, x + 186, 690), radius=24, fill=(255, 255, 255, 210), outline=LINE, width=2)
        draw_text(draw, (x + 18, 592), title, 22, bold=True)
        text_block(draw, (x + 18, 626, x + 166, 680), body, 16)
        x += 204

    path = OUTPUT_DIR / "screenshot-01-pairing.png"
    image.save(path)


def make_screenshot_popup():
    size = (1280, 800)
    image = gradient(size)
    draw = ImageDraw.Draw(image)

    draw_text(draw, (88, 86), "Browser extension", 20, fill=TEAL, bold=True)
    draw_text(draw, (88, 122), "Keep desktop telemetry synced after pairing.", 44, bold=True)
    text_block(
        draw,
        (88, 186, 600, 330),
        "The popup stores the desktop code, shows pairing status, and surfaces the same metrics the extension is collecting in the background.",
        23,
    )

    rounded_card(image, (712, 66, 1128, 730), radius=32)
    draw_text(draw, (752, 106), "Desktop extension", 16, fill=TEAL, bold=True)
    draw_text(draw, (752, 136), "Digital Carbon Footprint Score", 26, bold=True)
    text_block(draw, (752, 182, 1088, 252), "Open co2-score.sasmaz.digital/web to get a desktop code.", 18)

    draw_text(draw, (752, 280), "Desktop code", 16, fill=MUTED, bold=True)
    draw.rounded_rectangle((752, 312, 1088, 368), radius=16, fill="#FFFFFF", outline=LINE, width=2)
    draw_text(draw, (774, 328), "CO2-6F72Q9A", 24, bold=True)
    button(draw, (752, 386, 914, 436), "Connect", primary=True)
    button(draw, (928, 386, 1088, 436), "Clear", primary=False)

    stat_y = 472
    stats = [
        ("Pairing status", "Paired", True),
        ("Last sync", "2 min ago", False),
        ("Page loads", "184", False),
        ("Browsing time", "96 min", False),
        ("Video streaming", "28 min", False),
        ("Data transfer", "412.80 MB", False),
    ]
    for label, value, is_pill in stats:
        draw_text(draw, (752, stat_y), label.upper(), 13, fill=MUTED, bold=True)
        if is_pill:
            pill(draw, (968, stat_y - 4, 1088, stat_y + 28), value)
        else:
            bbox = draw.textbbox((0, 0), value, font=font(20, bold=True))
            draw.text((1088 - (bbox[2] - bbox[0]), stat_y - 2), value, font=font(20, bold=True), fill=INK)
        stat_y += 48

    button(draw, (752, 660, 1088, 710), "Sync now", primary=False)

    draw.rounded_rectangle((88, 384, 612, 690), radius=30, fill=(255, 255, 255, 205), outline=LINE, width=2)
    draw_text(draw, (126, 424), "Collected desktop signals", 26, fill=TEAL, bold=True)
    metric_bars = [
        ("Browsing time", 0.84),
        ("Video streaming", 0.48),
        ("Page loads", 0.74),
        ("Transfer estimate", 0.66),
    ]
    y = 486
    for label, fill_ratio in metric_bars:
        draw_text(draw, (126, y), label, 19, bold=True)
        draw.rounded_rectangle((126, y + 30, 540, y + 52), radius=999, fill=PALE)
        draw.rounded_rectangle((126, y + 30, int(126 + 414 * fill_ratio), y + 52), radius=999, fill=ACCENT)
        y += 82

    path = OUTPUT_DIR / "screenshot-02-extension-popup.png"
    image.save(path)


def make_screenshot_insights():
    size = (1280, 800)
    image = gradient(size)
    draw = ImageDraw.Draw(image)

    rounded_card(image, (44, 44, 1238, 756), radius=34)
    draw_icon(image, (82, 82), 56)
    draw_text(draw, (156, 88), "Desktop insights", 18, fill=TEAL, bold=True)
    draw_text(draw, (156, 120), "See desktop-only activity at a glance.", 40, bold=True)
    text_block(
        draw,
        (82, 184, 1180, 244),
        "The paired web experience summarizes browsing time, video streaming, page loads, transfer volume, and category-level activity separately from the mobile app.",
        22,
    )

    card_boxes = [
        (82, 286, 338, 436, "Web browsing time", "96 min"),
        (364, 286, 620, 436, "Video streaming", "28 min"),
        (646, 286, 902, 436, "Page loads", "184"),
        (928, 286, 1184, 436, "Data transfer", "412.80 MB"),
    ]
    for left, top, right, bottom, label, value in card_boxes:
        draw.rounded_rectangle((left, top, right, bottom), radius=26, fill=(248, 250, 247, 255), outline=LINE, width=2)
        draw_text(draw, (left + 24, top + 28), label, 19, fill=MUTED, bold=True)
        draw_text(draw, (left + 24, top + 72), value, 34, bold=True)

    draw.rounded_rectangle((82, 480, 690, 708), radius=28, fill=(255, 255, 255, 220), outline=LINE, width=2)
    draw_text(draw, (114, 516), "Category score input", 24, fill=TEAL, bold=True)
    categories = [
        ("Work & productivity", 72),
        ("Streaming & media", 46),
        ("Learning", 31),
        ("Shopping", 18),
    ]
    y = 566
    for label, minutes in categories:
        draw_text(draw, (114, y), label, 18, bold=True)
        draw.text((630, y), f"{minutes} min", font=font(18, bold=True), fill=INK, anchor="ra")
        draw.rounded_rectangle((114, y + 28, 630, y + 46), radius=999, fill=PALE)
        draw.rounded_rectangle((114, y + 28, 114 + minutes * 6, y + 46), radius=999, fill=ACCENT_2)
        y += 48

    draw.rounded_rectangle((728, 480, 1184, 708), radius=28, fill=(255, 255, 255, 220), outline=LINE, width=2)
    draw_text(draw, (760, 516), "Sync status", 24, fill=TEAL, bold=True)
    pill(draw, (760, 558, 1034, 608), "Telemetry saved recently")
    text_block(
        draw,
        (760, 632, 1128, 694),
        "Desktop pairing stays linked to the same profile and keeps syncing while Chrome remains open.",
        18,
    )

    path = OUTPUT_DIR / "screenshot-03-desktop-insights.png"
    image.save(path)


def make_small_promo():
    size = (440, 280)
    image = gradient(size)
    draw = ImageDraw.Draw(image)
    rounded_card(image, (18, 18, 422, 262), radius=30)
    draw_icon(image, (42, 58), 84)
    draw_text(draw, (146, 62), "Digital Carbon", 30, bold=True)
    draw_text(draw, (146, 98), "Footprint Score", 30, fill=TEAL, bold=True)
    text_block(draw, (146, 142, 392, 210), "Track activity. Measure impact. Stay synced across desktop and mobile.", 16)
    pill(draw, (146, 218, 310, 250), "Chrome extension")
    image.save(OUTPUT_DIR / "small-promo-440x280.png")


def make_marquee():
    size = (1400, 560)
    image = gradient(size)
    draw = ImageDraw.Draw(image)
    rounded_card(image, (36, 34, 1364, 524), radius=38)
    draw_icon(image, (84, 94), 108)
    draw_text(draw, (220, 96), "Measure your digital carbon footprint", 56, bold=True)
    text_block(
        draw,
        (220, 182, 740, 318),
        "Pair mobile with desktop, keep browser telemetry flowing, and understand your CO2 score with clearer daily insights.",
        26,
    )
    pill(draw, (220, 344, 446, 390), "Desktop sync")
    pill(draw, (462, 344, 704, 390), "Background telemetry")

    draw.rounded_rectangle((900, 82, 1260, 460), radius=32, fill=(248, 250, 247, 255), outline=LINE, width=2)
    draw_text(draw, (938, 118), "Digital Carbon Footprint Score", 24, bold=True)
    draw_text(draw, (938, 154), "Paired desktop metrics", 16, fill=TEAL, bold=True)
    metric_rows = [
        ("Browsing time", "96 min"),
        ("Video streaming", "28 min"),
        ("Page loads", "184"),
        ("Data transfer", "412.80 MB"),
    ]
    y = 212
    for label, value in metric_rows:
        draw_text(draw, (938, y), label, 18, bold=True)
        draw.text((1224, y), value, font=font(18, bold=True), fill=INK, anchor="ra")
        y += 56
    button(draw, (938, 390, 1218, 440), "Connected", primary=True)

    image.save(OUTPUT_DIR / "marquee-promo-1400x560.png")


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    make_screenshot_pairing()
    make_screenshot_popup()
    make_screenshot_insights()
    make_small_promo()
    make_marquee()
    print(f"Generated assets in {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
