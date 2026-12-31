"""Render a streak card from the same public daily counts shown on GitHub."""
import argparse
from datetime import date, datetime, timedelta, timezone
from html import escape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

INDIA = timezone(timedelta(hours=5, minutes=30), 'Asia/Kolkata')
DAY = timedelta(days=1)


def get(url, token=None):
    headers = {'Accept-Language': 'en-US', 'User-Agent': 'portfolio-streak-card/1.0'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    request = Request(url, headers=headers)
    for attempt in range(3):
        try:
            with urlopen(request, timeout=30) as response:
                return response.read().decode('utf-8')
        except HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504) or attempt == 2:
                raise
        except (URLError, TimeoutError):
            if attempt == 2:
                raise
        sleep(2 ** (attempt + 1))


class Calendar(HTMLParser):
    """Match each dated cell to its explicit accessible count and the yearly total."""
    def __init__(self):
        super().__init__()
        self.cells = {}
        self.tips = {}
        self.heading = ''
        self.field = None
        self.chunks = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'td' and 'data-date' in a:
            self.cells[a['id']] = date.fromisoformat(a['data-date'])
        elif tag == 'h2' and a.get('id') == 'js-contribution-activity-description':
            self.field = ('h2', None)
            self.chunks = []
        elif tag == 'tool-tip' and 'for' in a:
            self.field = ('tool-tip', a['for'])
            self.chunks = []

    def handle_data(self, text):
        if self.field:
            self.chunks.append(text)

    def handle_endtag(self, tag):
        if not self.field or tag != self.field[0]:
            return
        content = ' '.join(''.join(self.chunks).split())
        if tag == 'h2':
            self.heading = content
        else:
            self.tips[self.field[1]] = content
        self.field = None
        self.chunks = []

    def validated_days(self, year, through):
        heading = re.fullmatch(r'(No|[\d,]+) contributions? in (\d{4})', self.heading)
        if not heading or int(heading[2]) != year:
            raise ValueError(f'Unrecognized contribution calendar for {year}')
        counts = {}
        for key, day in self.cells.items():
            if day.year != year:
                continue
            tip = self.tips.get(key, '')
            count = re.match(r'^(No|[\d,]+) contributions? on ', tip)
            if not count or day in counts:
                raise ValueError(f'Missing or duplicate contribution count for {day}')
            counts[day] = 0 if count[1] == 'No' else int(count[1].replace(',', ''))
        first = date(year, 1, 1)
        expected = {first + DAY*i for i in range((through-first).days+1)}
        if not expected.issubset(counts):
            raise ValueError(f'Incomplete contribution calendar for {year}')
        total = 0 if heading[1] == 'No' else int(heading[1].replace(',', ''))
        if sum(counts.values()) != total:
            raise ValueError(f'Calendar total disagrees with daily counts for {year}')
        return {day: counts[day] for day in sorted(expected)}


def contributions(user, today):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9-]{0,38}', user):
        raise ValueError('Invalid GitHub username')
    # A workflow token may increase the REST rate limit. Calendar requests are
    # always anonymous so the card can display only publicly visible activity.
    info = json.loads(get('https://api.github.com/users/'+user, os.getenv('GITHUB_TOKEN')))
    created = date.fromisoformat(info['created_at'][:10])
    if created > today:
        raise ValueError('Account creation is later than the requested calendar')
    days = {}
    for year in range(created.year, today.year+1):
        through = min(today, date(year, 12, 31))
        source = f'https://github.com/users/{user}/contributions?from={year}-01-01&to={through}'
        calendar = Calendar()
        calendar.feed(get(source))
        calendar.close()
        days.update(calendar.validated_days(year, through))
    return created, days


def streaks(days, today):
    last = None
    longest = current = (None, None, 0)
    for day, count in sorted(days.items()):
        if day > today or not count:
            continue
        length = current[2]+1 if last and day-last == DAY else 1
        current = (day - (length-1)*DAY, day, length)
        if length > longest[2]:
            longest = current
        last = day
    if last is None or today-last > DAY:
        current = (None, None, 0)
    return current, longest


def render(user, created, days, today):
    current, longest = streaks(days, today)
    first = today - DAY * 364
    origin = first - DAY * first.weekday()
    palette = ["#252638", "#4d426c", "#80609b", "#c190c0", "#ffcab8"]
    elements = []

    def label(x, y, text, size=13, color="#ccc9db", weight=400):
        elements.append(f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-weight="{weight}">{escape(str(text))}</text>')

    label(24, 32, "Contribution calendar", 21, "#fff2e6", 600)
    label(24, 57, f"{first:%d %b %Y} – {today:%d %b %Y}")
    stats = [(24, sum(n for d, n in days.items() if first <= d <= today), "Contributions · 365 days"),
             (270, current[2], "Current streak · days"), (498, longest[2], "Longest streak · days")]
    for x, value, name in stats:
        label(x, 99, f"{value:,}", 32, "#ffe2cf", 650)
        label(x, 122, name)
    for offset in range(365):
        day = first + DAY * offset
        week, row = divmod((day-origin).days, 7)
        x, y = 28 + week*13, 164 + row*13
        if day.day == 1 and day <= today - DAY*12:
            label(x, 154, day.strftime("%b"), 12)
        count = days.get(day, 0)
        level = sum(count >= threshold for threshold in [1, 3, 6, 10])
        elements.append(f'<rect x="{x}" y="{y}" width="10" height="10" rx="3" fill="{palette[level]}"><title>{day}: {count} contributions</title></rect>')
    label(24, 281, "Daily contributions")
    for i, color in enumerate(palette):
        x = 365 + i*70
        elements.append(f'<rect x="{x}" y="271" width="10" height="10" rx="3" fill="{color}"/>')
        label(x+15, 281, ["0", "1–2", "3–5", "6–9", "10+"][i], 12)
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 740 302" width="740" height="302" role="img" aria-labelledby="title desc" font-family="Segoe UI, sans-serif">'
            f'<title id="title">{escape(user)}’s contribution calendar</title>'
            f'<desc id="desc">{stats[0][1]} contributions over 365 days. Current streak {current[2]} days. Longest streak {longest[2]} days.</desc>'
            '<rect width="740" height="302" rx="16" fill="#151523"/>'
            + "\n".join(elements) + '</svg>\n')


def update(user, output, today):
    created, days = contributions(user, today)
    data = render(user, created, days, today).encode('utf-8')
    if output.exists() and output.read_bytes() == data:
        return
    output.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=output.parent, delete=False) as temp:
        temp.write(data)
    try:
        Path(temp.name).replace(output)
    finally:
        Path(temp.name).unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--user', required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    update(args.user, args.output, datetime.now(INDIA).date())
