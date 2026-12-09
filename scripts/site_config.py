"""The site's day and people (public/js/shared/site-config.js), for the HTML's fixed words.

HTML elements carry templates that say what they show:
  data-site-text="{day}をつくる"   the element's text (an element with no child elements)
  data-site-label="{dayJa}の予定"  its aria-label
  data-site-datetime               its datetime (the day, 2026-12-23)
Placeholders: {year} 2026, {day} 12/23, {dayJa} 12月23日, {dayDots} 12.23, {weekday} 水曜日.
apply_site_config.py writes them in; check_site.py fails while any differs.
"""
from __future__ import annotations

import datetime
import html
import json
import re
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
CONFIG = 'js/shared/site-config.js'
# The pages with fixed words from the config (under public/).
PAGES = ['index.html', 'day/day-builder.html', 'login.html']

_TEXT = re.compile(r'<(?P<tag>[a-zA-Z][\w-]*)(?P<attrs>[^<>]*?\sdata-site-text="(?P<template>[^"]*)"[^<>]*)>(?P<body>[^<]*)</(?P=tag)>')
_LABEL = re.compile(r'(<[a-zA-Z][^<>]*?\sdata-site-label="(?P<template>[^"]*)"[^<>]*>)')
_DATETIME = re.compile(r'(<[a-zA-Z][^<>]*?\sdata-site-datetime(?:="")?[^<>]*>)')


def load(public: Path = PUBLIC) -> dict:
    source = (public / CONFIG).read_text(encoding='utf-8')
    match = re.search(r'export const SITE_CONFIG = (\{.*?\n\});', source, re.S)
    if not match:
        raise ValueError(f'{CONFIG}: SITE_CONFIG = {{...}}; not found')
    config = json.loads(match[1])
    datetime.date(config['year'], config['month'], config['day'])
    if len(config['people']) != 2 or any(not person.get(key) for person in config['people'] for key in ('key', 'name', 'call')):
        raise ValueError(f'{CONFIG}: people needs two entries with key, name and call')
    return config


def values(config: dict) -> dict:
    year, month, day = config['year'], config['month'], config['day']
    return {
        'year': str(year),
        'day': f'{month}/{day}',
        'dayJa': f'{month}月{day}日',
        'dayDots': f'{month}.{day}',
        'weekday': '月火水木金土日'[datetime.date(year, month, day).weekday()] + '曜日',
        'iso': f'{year:04d}-{month:02d}-{day:02d}',
    }


def render(template: str, words: dict) -> str:
    def word(match: re.Match) -> str:
        if match[1] not in words:
            raise ValueError(f'unknown placeholder {{{match[1]}}} in "{template}"')
        return words[match[1]]
    return re.sub(r'\{(\w+)\}', word, html.unescape(template))


def apply(text: str, words: dict) -> str:
    """The HTML with every marked element showing the config's words."""
    def fill_text(match: re.Match) -> str:
        return f'<{match["tag"]}{match["attrs"]}>{html.escape(render(match["template"], words), quote=False)}</{match["tag"]}>'

    def fill_label(match: re.Match) -> str:
        tag = match[1]
        label = html.escape(render(match['template'], words))
        if re.search(r'\saria-label="[^"]*"', tag):
            return re.sub(r'(\saria-label=")[^"]*(")', lambda m: m[1] + label + m[2], tag, count=1)
        return tag.replace(' data-site-label=', f' aria-label="{label}" data-site-label=', 1)

    def fill_datetime(match: re.Match) -> str:
        tag = match[1]
        if re.search(r'\sdatetime="[^"]*"', tag):
            return re.sub(r'(\sdatetime=")[^"]*(")', lambda m: m[1] + words['iso'] + m[2], tag, count=1)
        return tag.replace(' data-site-datetime', f' datetime="{words["iso"]}" data-site-datetime', 1)

    text = _TEXT.sub(fill_text, text)
    text = _LABEL.sub(fill_label, text)
    return _DATETIME.sub(fill_datetime, text)


def stale_pages(public: Path = PUBLIC) -> list[str]:
    """Pages whose marked words differ from the config (empty when all match)."""
    words = values(load(public))
    texts = {page: (public / page).read_bytes().decode('utf-8') for page in PAGES}
    return [page for page, text in texts.items() if apply(text, words) != text]
