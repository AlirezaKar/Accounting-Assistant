"""Non-secret bank-card metadata. Shared schema with the web backup format."""
import re
from .jalali import to_english_digits


def normalize_card(data):
    result = dict(data)
    if not str(data.get('name_fa', '')).strip():
        raise ValueError('msg_invalid_title')
    for key in ('card_number', 'iban', 'account_number'):
        result[key] = re.sub(r'[\s-]', '', to_english_digits(str(data.get(key) or ''))).upper()
    for key, pattern in [('card_number', r'\d{16}'), ('iban', r'IR\d{24}'), ('account_number', r'\d{1,34}')]:
        if result[key] and not re.fullmatch(pattern, result[key]):
            raise ValueError('card_invalid')
    return result
