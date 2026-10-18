"""
Jalali (Solar Hijri / Shamsi) calendar utilities, Persian digit helpers,
and Toman number-to-words (حروفی) converters.
Zero external dependencies for reliable Windows .exe packaging.
"""

from datetime import date, datetime
from typing import Tuple

PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
ENGLISH_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")

JALALI_MONTHS_FA = [
    "",
    "فروردین",
    "اردیبهشت",
    "خرداد",
    "تیر",
    "مرداد",
    "شهریور",
    "مهر",
    "آبان",
    "آذر",
    "دی",
    "بهمن",
    "اسفند",
]

JALALI_MONTHS_EN = [
    "",
    "Farvardin",
    "Ordibehesht",
    "Khordad",
    "Tir",
    "Mordad",
    "Shahrivar",
    "Mehr",
    "Aban",
    "Azar",
    "Dey",
    "Bahman",
    "Esfand",
]

# Python date.weekday(): Monday is 0 ... Sunday is 6
JALALI_WEEKDAYS_FA = [
    "دوشنبه",
    "سه‌شنبه",
    "چهارشنبه",
    "پنج‌شنبه",
    "جمعه",
    "شنبه",
    "یک‌شنبه",
]

GREGORIAN_WEEKDAYS_EN = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
]



def to_persian_digits(value: str | int | float) -> str:
    """Convert ASCII digits in string to Persian digits."""
    return str(value).translate(PERSIAN_DIGITS)


def to_english_digits(value: str | int | float) -> str:
    """Convert Persian or Arabic digits in string to ASCII digits."""
    return str(value).translate(ENGLISH_DIGITS)


def gregorian_to_jalali(gy: int, gm: int, gd: int) -> Tuple[int, int, int]:
    """Convert Gregorian (year, month, day) to Jalali / Shamsi (jy, jm, jd)."""
    g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    if gy > 1600:
        jy = 979
        gy -= 1600
    else:
        jy = 0
        gy -= 621

    gy2 = gy + 1 if gm > 2 else gy
    days = (
        (365 * gy)
        + int((gy2 + 3) / 4)
        - int((gy2 + 99) / 100)
        + int((gy2 + 399) / 400)
        - 80
        + gd
        + g_d_m[gm - 1]
    )
    jy += 33 * int(days / 12053)
    days %= 12053
    jy += 4 * int(days / 1461)
    days %= 1461
    if days > 365:
        jy += int((days - 1) / 365)
        days = (days - 1) % 365
    if days < 186:
        jm = 1 + int(days / 31)
        jd = 1 + (days % 31)
    else:
        jm = 7 + int((days - 186) / 30)
        jd = 1 + ((days - 186) % 30)
    return jy, jm, jd


def jalali_to_gregorian(jy: int, jm: int, jd: int) -> Tuple[int, int, int]:
    """Convert Jalali / Shamsi (jy, jm, jd) to Gregorian (gy, gm, gd)."""
    jy += 1595
    days = (
        -355668
        + (365 * jy)
        + (int(jy / 33) * 8)
        + int(((jy % 33) + 3) / 4)
        + jd
        + ((jm - 1) * 31 if jm < 7 else ((jm - 7) * 30) + 186)
    )
    gy = 400 * int(days / 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * int(days / 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * int(days / 1461)
    days %= 1461
    if days > 365:
        gy += int((days - 1) / 365)
        days = (days - 1) % 365
    gd = days + 1
    sal_a = [
        0,
        31,
        29 if ((gy % 4 == 0 and gy % 100 != 0) or (gy % 400 == 0)) else 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ]
    gm = 0
    while gm < 13 and gd > sal_a[gm]:
        gd -= sal_a[gm]
        gm += 1
    return gy, gm, gd


def jalali_days_in_month(year: int, month: int) -> int:
    """Month length based on the same conversion engine used for saved dates."""
    if not 1 <= month <= 12:
        raise ValueError("Invalid Jalali month")
    if month <= 6:
        return 31
    if month <= 11:
        return 30
    return (date(*jalali_to_gregorian(year + 1, 1, 1)) - date(*jalali_to_gregorian(year, 1, 1))).days - 336


def today_jalali_str() -> str:
    """Return today's Jalali date formatted as YYYY/MM/DD in ASCII digits."""
    today = date.today()
    jy, jm, jd = gregorian_to_jalali(today.year, today.month, today.day)
    return f"{jy:04d}/{jm:02d}/{jd:02d}"


def today_iso_str() -> str:
    """Return today's Gregorian ISO date formatted as YYYY-MM-DD."""
    return date.today().isoformat()


def get_dynamic_today_banner(lang: str = "fa", include_time: bool = True) -> str:
    """Return a formatted dynamic date (and optional live clock) string for today."""
    now = datetime.now()
    today = now.date()
    jy, jm, jd = gregorian_to_jalali(today.year, today.month, today.day)
    jal_numeric = f"{jy:04d}/{jm:02d}/{jd:02d}"
    iso_numeric = today.isoformat()
    time_str = now.strftime("%H:%M")

    if lang == "fa":
        weekday = JALALI_WEEKDAYS_FA[today.weekday()]
        month_name = JALALI_MONTHS_FA[jm] if 1 <= jm <= 12 else str(jm)
        base = to_persian_digits(f"📅 امروز: {weekday} {jd} {month_name} {jy} ({jal_numeric})  •  میلادی: {iso_numeric}")
        if include_time:
            base += to_persian_digits(f"  •  🕒 ساعت {time_str}")
        return base
    else:
        weekday = GREGORIAN_WEEKDAYS_EN[today.weekday()]
        month_name = JALALI_MONTHS_EN[jm] if 1 <= jm <= 12 else str(jm)
        base = f"📅 Today: {weekday}, {iso_numeric} ({jd} {month_name} {jy} — {jal_numeric})"
        if include_time:
            base += f"  •  🕒 {time_str}"
        return base



def iso_to_jalali_str(iso_date: str) -> str:
    """Convert YYYY-MM-DD to YYYY/MM/DD (Jalali)."""
    try:
        clean = to_english_digits(iso_date.strip()).replace("/", "-")
        parts = clean.split("T")[0].split("-")
        if len(parts) == 3:
            y, m, d = int(parts[0]), int(parts[1]), int(parts[2])
            if y < 1700:
                return f"{y:04d}/{m:02d}/{d:02d}"
            jy, jm, jd = gregorian_to_jalali(y, m, d)
            return f"{jy:04d}/{jm:02d}/{jd:02d}"
    except Exception:
        pass
    return today_jalali_str()


def jalali_or_iso_to_iso(date_str: str) -> Tuple[str, str]:
    """
    Accept either a Jalali date (e.g. 1405/07/23) or Gregorian date (2026-10-15)
    and return (iso_date 'YYYY-MM-DD', jalali_date 'YYYY/MM/DD').
    """
    try:
        clean = to_english_digits(date_str.strip()).replace("-", "/")
        parts = [int(p) for p in clean.split("/") if p]
        if len(parts) == 3:
            y, m, d = parts
            if 1300 <= y <= 1550:
                gy, gm, gd = jalali_to_gregorian(y, m, d)
                return f"{gy:04d}-{gm:02d}-{gd:02d}", f"{y:04d}/{m:02d}/{d:02d}"
            elif 1900 <= y <= 2200:
                jy, jm, jd = gregorian_to_jalali(y, m, d)
                return f"{y:04d}-{m:02d}-{d:02d}", f"{jy:04d}/{jm:02d}/{jd:02d}"
    except Exception:
        pass
    today = date.today()
    jy, jm, jd = gregorian_to_jalali(today.year, today.month, today.day)
    return today.isoformat(), f"{jy:04d}/{jm:02d}/{jd:02d}"


def format_date_display(iso_date: str, jalali_date: str, lang: str = "fa") -> str:
    """Format a transaction date nicely for Persian or English UI."""
    if not jalali_date:
        jalali_date = iso_to_jalali_str(iso_date)
    if lang == "fa":
        try:
            parts = [int(p) for p in to_english_digits(jalali_date).split("/")]
            if len(parts) == 3:
                jy, jm, jd = parts
                month_name = JALALI_MONTHS_FA[jm] if 1 <= jm <= 12 else str(jm)
                return to_persian_digits(f"{jd} {month_name} {jy}")
        except Exception:
            pass
        return to_persian_digits(jalali_date)
    else:
        return f"{iso_date} ({jalali_date})"


def format_number(amount: float | int, lang: str = "fa", decimals: int = 0) -> str:
    """Format numeric value with thousand separators and language-appropriate digits."""
    if decimals > 0:
        formatted = f"{float(amount):,.{decimals}f}"
        if "." in formatted:
            formatted = formatted.rstrip("0").rstrip(".")
    else:
        formatted = f"{int(round(float(amount))):,}"
    return to_persian_digits(formatted) if lang == "fa" else formatted


def format_toman(amount: float | int, lang: str = "fa", include_unit: bool = True) -> str:
    """Format an amount in Toman with comma separators and unit label."""
    num_str = format_number(amount, lang=lang, decimals=0)
    if not include_unit:
        return num_str
    unit = "تومان" if lang == "fa" else "Toman"
    return f"{num_str} {unit}"


# --- Persian & English Number to Words for Toman ---

_FA_ONES = ["", "یک", "دو", "سه", "چهار", "پنج", "شش", "هفت", "هشت", "نه"]
_FA_TEENS = ["ده", "یازده", "دوازده", "سیزده", "چهارده", "پانزده", "شانزده", "هفده", "هجده", "نوزده"]
_FA_TENS = ["", "ده", "بیست", "سی", "چهل", "پنجاه", "شصت", "هفتاد", "هشتاد", "نود"]
_FA_HUNDREDS = ["", "صد", "دویست", "سیصد", "چهارصد", "پانصد", "ششصد", "هفتصد", "هشتصد", "نهصد"]
_FA_SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"]


def _three_digits_to_fa(n: int) -> str:
    if n == 0:
        return ""
    parts = []
    h = n // 100
    rem = n % 100
    if h > 0:
        parts.append(_FA_HUNDREDS[h])
    if 10 <= rem <= 19:
        parts.append(_FA_TEENS[rem - 10])
    else:
        t = rem // 10
        o = rem % 10
        if t > 0:
            parts.append(_FA_TENS[t])
        if o > 0:
            parts.append(_FA_ONES[o])
    return " و ".join(parts)


def toman_to_words_fa(amount: float | int) -> str:
    """Convert a Toman integer into natural Persian words (حروفی)."""
    try:
        n = int(round(abs(float(amount))))
    except (ValueError, TypeError):
        return ""
    if n == 0:
        return "صفر تومان"

    chunks = []
    scale_idx = 0
    temp = n
    while temp > 0 and scale_idx < len(_FA_SCALES):
        chunk = temp % 1000
        if chunk > 0:
            chunk_words = _three_digits_to_fa(chunk)
            scale = _FA_SCALES[scale_idx]
            chunks.append(f"{chunk_words} {scale}".strip())
        temp //= 1000
        scale_idx += 1

    words = " و ".join(reversed(chunks))
    return f"{words} تومان"


def toman_to_words_en(amount: float | int) -> str:
    """Convert a Toman integer into concise English scale breakdown."""
    try:
        n = int(round(abs(float(amount))))
    except (ValueError, TypeError):
        return ""
    if n == 0:
        return "0 Toman"

    scales = [
        (1_000_000_000_000, "Trillion"),
        (1_000_000_000, "Billion"),
        (1_000_000, "Million"),
        (1_000, "Thousand"),
        (1, ""),
    ]
    parts = []
    rem = n
    for value, label in scales:
        if rem >= value:
            count = rem // value
            rem %= value
            parts.append(f"{count:,} {label}".strip())
    words = ", ".join(parts)
    return f"{words} Toman"


def toman_to_words(amount: float | int, lang: str = "fa") -> str:
    """Return Toman amount in words based on selected UI language."""
    return toman_to_words_fa(amount) if lang == "fa" else toman_to_words_en(amount)
