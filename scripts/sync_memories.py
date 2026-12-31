"""Keep the Memories gallery in sync with the shared Google Drive folder.

Board members add or remove photos in the public Drive folder
"DYC / JSC Memories". No code changes are needed:

  python scripts/sync_memories.py list
      Reads the folder and writes memories.json (the list of photo IDs).
      Each subfolder becomes an album on the Memories page, named after the folder.
      Name it "English name | French name" (for example "CDYLC 2026 | CLJSC 2026")
      to show a French album name too. Photos loose in the main folder go in a
      "More memories" album with the archive photos.
      The GitHub Action commits it when the folder changes, which republishes the site.

  python scripts/sync_memories.py download _site
      During the build, downloads each photo (cached between runs), shrinks it,
      saves it to _site/assets/drive-memories/<id>.jpg and writes _site/memories.json
      with the albums and photos that are ready (memories-albums.js shows them).

The folder must stay shared as "Anyone with the link can view". If GOOGLE_API_KEY is
set (as a repository secret), the official Drive API is used to list the folder;
otherwise the folder's public embedded view is read.

site-images.json lists other site pictures kept in Drive (for example page banners,
in the "DYC / JSC Website Images" folder). Each {"id", "path"} entry is downloaded
the same way and saved to _site/<path>, so large photos never need to live in GitHub.
"""
import html
import io
import json
import os
import re
import shutil
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageOps

FOLDER_ID = os.environ.get('MEMORIES_FOLDER_ID', '1pWCAo0ToohYILA4RQEAhZRW5YjfdMDpT')
LIST_FILE = Path('memories.json')
SITE_IMAGES_FILE = Path('site-images.json')
CACHE_DIR = Path(os.environ.get('MEMORIES_CACHE', '.memories-cache'))
IMAGE_EXTENSIONS = ('.jpg', '.jpeg', '.png', '.webp')
MAX_WIDTH = 1600
JPEG_QUALITY = 82
USER_AGENT = 'Mozilla/5.0 (compatible; dycjsc-site-builder/1.0; +https://dycjsc.ca)'


def fetch(url, timeout=60):
    request = urllib.request.Request(url, headers={'User-Agent': USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def natural_key(name):
    """Sort 'Day2-9' before 'Day2-10', the way people number photos."""
    return [int(part) if part.isdigit() else part for part in re.split(r'(\d+)', name.lower())]


def list_with_api(key, folder_id):
    """Return (photos, subfolders) directly inside one folder, using the Drive API."""
    photos, folders, token = [], [], None
    while True:
        params = {
            'q': f"'{folder_id}' in parents and trashed = false and "
                 "(mimeType contains 'image/' or mimeType = 'application/vnd.google-apps.folder')",
            'fields': 'nextPageToken, files(id, name, mimeType)',
            'orderBy': 'name',
            'pageSize': '1000',
            'key': key,
        }
        if token:
            params['pageToken'] = token
        data = json.loads(fetch('https://www.googleapis.com/drive/v3/files?' + urllib.parse.urlencode(params)))
        for f in data.get('files', []):
            entry = {'id': f['id'], 'name': f['name']}
            (folders if f.get('mimeType') == 'application/vnd.google-apps.folder' else photos).append(entry)
        token = data.get('nextPageToken')
        if not token:
            photos.sort(key=lambda p: natural_key(p['name']))
            return photos, folders


def list_with_embedded_view(folder_id):
    """Return (photos, subfolders) directly inside one folder, from its public embedded view."""
    page = fetch(f'https://drive.google.com/embeddedfolderview?id={folder_id}').decode('utf-8', 'replace')
    pattern = re.compile(r'<div class="flip-entry" id="entry-([^"]+)"(.*?)<div class="flip-entry-title">([^<]*)</div>', re.S)
    photos, folders = [], []
    for file_id, body, name in pattern.findall(page):
        name = html.unescape(name.strip())
        if '/drive/folders/' in body:
            folders.append({'id': file_id, 'name': name})
        elif name.lower().endswith(IMAGE_EXTENSIONS):
            photos.append({'id': file_id, 'name': name})
    photos.sort(key=lambda p: natural_key(p['name']))
    return photos, folders


def command_list():
    key = os.environ.get('GOOGLE_API_KEY', '').strip()
    lister = (lambda folder: list_with_api(key, folder)) if key else list_with_embedded_view
    photos, folders = lister(FOLDER_ID)
    albums = []
    for folder in folders:
        album_photos, _ = lister(folder['id'])  # one level of albums; deeper folders are ignored
        if album_photos:
            albums.append({'id': folder['id'], 'name': folder['name'], 'photos': [{'id': p['id']} for p in album_photos]})
    # Newest first when folders are named like "CDYLC 2026 | CLJSC 2026".
    albums.sort(key=lambda a: (-max([int(y) for y in re.findall(r'(?:19|20)\d\d', a['name'])] or [0]), a['name'].lower()))
    previous = json.loads(LIST_FILE.read_text()) if LIST_FILE.exists() else {'photos': []}
    total = len(photos) + sum(len(a['photos']) for a in albums)
    previous_total = len(previous.get('photos', [])) + sum(len(a.get('photos', [])) for a in previous.get('albums', []))
    if not total and previous_total:
        # An empty answer usually means Google did not respond as expected. Keep the last list.
        raise SystemExit('No photos found in the Drive folder; keeping the previous memories.json.')
    data = {'folder': FOLDER_ID, 'photos': [{'id': p['id']} for p in photos], 'albums': albums}
    if data != previous:
        LIST_FILE.write_text(json.dumps(data, ensure_ascii=False) + '\n')
        print(f'memories.json updated: {total} photos, {len(albums)} albums')
    else:
        print(f'memories.json unchanged: {total} photos, {len(albums)} albums')


def download_photo(file_id):
    target = CACHE_DIR / f'{file_id}.jpg'
    if target.exists() and target.stat().st_size > 0:
        return target
    urls = (
        f'https://drive.usercontent.google.com/download?id={file_id}&export=download',
        f'https://drive.google.com/thumbnail?id={file_id}&sz=w{MAX_WIDTH}',
    )
    for url in urls:
        try:
            with Image.open(io.BytesIO(fetch(url))) as source:
                image = ImageOps.exif_transpose(source).convert('RGB')
        except Exception as error:  # not an image (for example a Google warning page) or a network error
            print(f'  {file_id}: {url.split("?")[0]} failed ({error.__class__.__name__})')
            continue
        if image.width > MAX_WIDTH:
            image = image.resize((MAX_WIDTH, round(image.height * MAX_WIDTH / image.width)), Image.LANCZOS)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        image.save(target, 'JPEG', quality=JPEG_QUALITY, optimize=True, progressive=True)
        return target
    return None


def ready_photos(photos, output_dir):
    ready = []
    for photo in photos:
        file_id = photo.get('id', '')
        if not re.fullmatch(r'[A-Za-z0-9_-]+', file_id):
            continue
        cached = download_photo(file_id)
        if cached:
            shutil.copyfile(cached, output_dir / cached.name)
            with Image.open(cached) as image:
                ready.append({'src': f'assets/drive-memories/{cached.name}', 'width': image.width, 'height': image.height})
    return ready


def command_download(site):
    site = Path(site)
    output_dir = site / 'assets' / 'drive-memories'
    output_dir.mkdir(parents=True, exist_ok=True)
    try:
        data = json.loads(LIST_FILE.read_text()) if LIST_FILE.exists() else {}
    except ValueError:
        data = {}
    ready = ready_photos(data.get('photos', []), output_dir)
    albums = []
    for album in data.get('albums', []):
        album_ready = ready_photos(album.get('photos', []), output_dir)
        if album_ready:
            albums.append({'id': album.get('id', ''), 'name': album.get('name', ''), 'photos': album_ready})
    (site / 'memories.json').write_text(json.dumps({'photos': [], 'loose': ready, 'albums': albums}, ensure_ascii=False) + '\n')
    print(f'Memories: {len(ready)} loose photos and {len(albums)} albums '
          f'({sum(len(a["photos"]) for a in albums)} photos) ready')
    download_site_images(site)


def download_site_images(site):
    try:
        images = json.loads(SITE_IMAGES_FILE.read_text()).get('images', []) if SITE_IMAGES_FILE.exists() else []
    except ValueError:
        images = []
    for entry in images:
        file_id, path = entry.get('id', ''), entry.get('path', '')
        if not re.fullmatch(r'[A-Za-z0-9_-]+', file_id) or not re.fullmatch(r'assets/[A-Za-z0-9_/-]+\.jpe?g', path):
            continue
        cached = download_photo(file_id)
        if cached:
            target = site / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(cached, target)
            print(f'Site image ready: {path}')
        else:
            print(f'Site image missing: {path}')


if __name__ == '__main__':
    if len(sys.argv) >= 2 and sys.argv[1] == 'list':
        command_list()
    elif len(sys.argv) >= 3 and sys.argv[1] == 'download':
        command_download(sys.argv[2])
    else:
        raise SystemExit(__doc__)
