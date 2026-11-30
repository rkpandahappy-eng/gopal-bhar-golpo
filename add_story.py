"""Adds a new story to the Gopal Bhar (Bengali) story website.

Story file: plain text (UTF-8). First line = title (a leading "# " is fine),
then the story; each paragraph on its own line (blank lines are ignored).

Usage (from this folder):
  python add_story.py bn  path\\to\\story.txt  [path\\to\\picture.jpg]
  python add_story.py en  path\\to\\story.txt  [path\\to\\picture.jpg]
  python add_story.py list
  python add_story.py remove bn 1003

After adding, publish the folder (git push) and the story appears in
everyone's app the next time it opens with internet.
"""
import datetime
import json
import pathlib
import re
import sys


def stop(msg):
    print(msg)
    sys.exit(1)

HERE = pathlib.Path(__file__).resolve().parent
FIRST_ID = 1001  # ids below this belong to stories inside the app


def load(lang):
    f = HERE / 'stories' / f'{lang}.json'
    return f, json.loads(f.read_text(encoding='utf-8'))


def save(f, data):
    f.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


GROUPS = {'fun', 'moral', 'court', 'village'}


def add(lang, story_path, picture=None, tags=()):
    lines = [l.strip() for l in pathlib.Path(story_path).read_text(encoding='utf-8-sig').splitlines()]
    lines = [l for l in lines if l]
    if len(lines) < 2:
        stop('The story file needs a title line and at least one paragraph.')
    title, paras = lines[0].lstrip('#').strip(), lines[1:]
    if lang == 'bn':
        latin = [p for p in paras if re.search(r'[A-Za-z]{3,}', p)]
        if latin:
            print('Warning: English letters found in', len(latin), 'paragraph(s) of a Bengali story.')
    f, data = load(lang)
    stories = data.setdefault('stories', [])
    if any(s['title'] == title for s in stories):
        stop(f'A story called "{title}" is already there.')
    new_id = max([s['id'] for s in stories] + [FIRST_ID - 1]) + 1
    bad = [g for g in tags if g not in GROUPS]
    if bad:
        stop(f'Unknown group(s): {bad}. Use: fun, moral, court, village')
    entry = {'id': new_id, 'title': title, 'added': datetime.date.today().isoformat(),
             'tags': list(tags), 'paras': paras}
    if picture:
        from PIL import Image  # pip install pillow
        name = f'art/{lang}{new_id}.jpg'
        img = Image.open(picture).convert('RGB')
        side = min(img.size)
        left, top = (img.width - side) // 2, (img.height - side) // 2
        img.crop((left, top, left + side, top + side)).resize((512, 512)).save(HERE / name, quality=84)
        entry['art'] = name
    stories.append(entry)
    save(f, data)
    print(f'Added {lang} story {new_id}: {title} ({len(paras)} paragraphs)')


def show():
    for lang in ('bn', 'en'):
        _, data = load(lang)
        print(f'[{lang}] {len(data.get("stories", []))} online stories')
        for s in data.get('stories', []):
            print(f'  {s["id"]}  {s.get("added", "")}  {s["title"]}')


def remove(lang, story_id):
    f, data = load(lang)
    gone = [s for s in data['stories'] if s['id'] == int(story_id)]
    if not gone:
        stop('No story with that id.')
    data['stories'] = [s for s in data['stories'] if s['id'] != int(story_id)]
    if gone[0].get('art'):
        (HERE / gone[0]['art']).unlink(missing_ok=True)
    save(f, data)
    print('Removed', lang, story_id)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    a = sys.argv[1:]
    if a[:1] == ['list']:
        show()
    elif a[:1] == ['remove'] and len(a) == 3:
        remove(a[1], a[2])
    elif a and a[0] in ('bn', 'en'):
        tags = ()
        if '--tags' in a:
            i = a.index('--tags')
            tags = tuple(x.strip() for x in a[i + 1].split(',') if x.strip())
            a = a[:i] + a[i + 2:]
        if len(a) not in (2, 3):
            print(__doc__)
        else:
            add(*a, tags=tags)
    else:
        print(__doc__)
