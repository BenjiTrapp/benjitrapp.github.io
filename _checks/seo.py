"""Check rendered blog metadata using only the Python standard library."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree
import json
import sys


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = {}
        self.reading = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'meta':
            key = a.get('property') or a.get('name')
            if key:
                self.values.setdefault(key, []).append(a.get('content'))
        elif tag == 'link' and a.get('rel') == 'canonical':
            self.values.setdefault('canonical', []).append(a.get('href'))
        elif tag == 'title' or (tag == 'script' and a.get('type') == 'application/ld+json'):
            self.reading = tag
            self.values.setdefault(tag, []).append('')

    def handle_data(self, text):
        if self.reading:
            self.values[self.reading][-1] += text

    def handle_endtag(self, tag):
        if tag == self.reading:
            self.reading = None


def check(directory, base):
    root = Path(directory)
    sitemap = ElementTree.parse(root / 'sitemap.xml')
    urls = [e.text for e in sitemap.findall('.//{*}loc')]
    if len(set(urls)) != len(urls) or not all(url.startswith(base) for url in urls):
        raise ValueError('Duplicate or foreign URL in sitemap')
    if base + 'sitemap.xml' not in (root / 'robots.txt').read_text():
        raise ValueError('Missing sitemap directive')
    seen = {'title': {}, 'description': {}}
    for path in root.rglob('index.html'):
        if path == root / 'search/index.html':  # Jekyll search redirect
            continue
        head = Head()
        head.feed(path.read_text(encoding='utf-8').split('</head>', 1)[0])
        data = head.values
        for key in ('title', 'description', 'canonical', 'og:title', 'og:description',
                    'og:url', 'og:image', 'twitter:card', 'script'):
            if len(data.get(key, [])) != 1 or not data[key][0]:
                raise ValueError(f'{path}: missing or duplicate {key}')
        for key, items in seen.items():
            value = data[key][0]
            if value in items:
                raise ValueError(f'{path} and {items[value]} share {key}')
            items[value] = path
        url = data['canonical'][0]
        if url not in urls or data['og:url'][0] != url or unquote(url[len(base):]) != path.relative_to(root).as_posix()[:-10]:
            raise ValueError(f'{path}: invalid canonical or missing sitemap entry {url}')
        image = data['og:image'][0]
        if not image.startswith('https://') or (image.startswith(base) and
                not (root / unquote(urlsplit(image).path.lstrip('/'))).is_file()):
            raise ValueError(f'{path}: missing social image {image}')
        graph = json.loads(data['script'][0])['@graph']
        if not any(node.get('url') == url for node in graph):
            raise ValueError(f'{path}: structured data has no matching URL')
    if not seen['title']:
        raise ValueError('No pages to check')
    print(f"Checked {len(seen['title'])} pages and {len(urls)} sitemap entries")


if __name__ == '__main__':
    check(sys.argv[1], sys.argv[2])
