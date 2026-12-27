"""Run alongside Market-Desk-e4bd1d6.zip with Python 3. No dependencies."""
import csv, hashlib, io, itertools, json, zipfile
from pathlib import Path
from collections import Counter

archive = Path(__file__).with_name('Market-Desk-e4bd1d6.zip')
def check(condition, message):
    if not condition:
        raise ValueError(message)

digest = hashlib.sha256(archive.read_bytes()).hexdigest()
check(digest == '28b886732722a0893f3b926aca2a9777f81c8e8b7465afc19935015a40756f5c', 'Unexpected SHA-256')
print('SHA-256', digest)
with zipfile.ZipFile(archive) as bundle:
    check(len(bundle.namelist()) == len(set(bundle.namelist())) == 13 and bundle.testzip() is None, 'Archive integrity')
    def read(name):
        return bundle.read('layout-evidence/' + name).decode('utf-8')
    check('e4bd1d61ec81c6f611a06c3de75867d040194524' in read('run.py'), 'Runner revision')
    rows = list(csv.DictReader(io.StringIO(read('results.csv'))))
    expected = set()
    for mode, source in [('standard','std5'),('professional','pro5'),('legacy','leg6')]:
        views = 'stock briefing advanced' if mode=='legacy' else 'overview company news portfolio research comparison'
        cases = set(itertools.product(['light','dark'], views.split(), ['320','390','768','1280']))
        expected.update((mode,*case) for case in cases)
        for line in read('original/'+source).splitlines():
            theme, section, width, result = line.split(' ', 3)
            cases.remove((theme, section, width))
            check(json.loads(result) == [2,{}], 'Historical mismatch')
        check(not cases, 'Missing historical rows')
    check(len(rows)==len(expected)==120, 'Row count')
    for row in rows:
        expected.remove(tuple(row[k] for k in ('mode','theme','section','width')))
        check(row['height']=='850' and row['copies']=='2' and int(row['rendered'])>0 and json.loads(row['diffs'])=={}, 'Invalid row')
    check(not expected,'Missing cases')
    print('Verified',dict(Counter(r['mode'] for r in rows)), '120 distinct cases, 0 recorded differences')
