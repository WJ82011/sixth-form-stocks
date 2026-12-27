"""Run from a clean repository root at the audited SHA. CSV goes to stdout."""
import csv, functools, json, os, subprocess, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = '47b1519a7f34359430b3965385340406386ad29e'
HEAD = 'e4bd1d61ec81c6f611a06c3de75867d040194524'
script = Path(__file__).with_name('compare.js').read_text()
if subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip() != HEAD:
    sys.exit('Use a checkout at ' + HEAD)
if subprocess.check_output(['git','status','--porcelain','--','site']):
    sys.exit('The site directory must be clean')
css = subprocess.check_output(['git','show',BASE+':site/desk-edition.css'],text=True)
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

server = ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory='site'))
threading.Thread(target=server.serve_forever,daemon=True).start()
root = 'http://127.0.0.1:%d/' % server.server_port
out = csv.writer(sys.stdout)
out.writerow(['mode','theme','section','width','height','copies','rendered','diffs'])
checked = failures = 0
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE') or None)
    print('Chromium',browser.version,file=sys.stderr)
    for mode in ('standard','professional','legacy'):
        legacy = mode == 'legacy'
        for theme in ('light','dark'):
            page = browser.new_page(viewport={'width':1280,'height':850},color_scheme=theme,reduced_motion='reduce')
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(root) else r.abort())
            page.goto(root+'index.html?demo=1&company=AAPL'+('' if legacy else '&workspace=1'),wait_until='domcontentloaded')
            page.wait_for_function('!!document.body.dataset.deskMode')
            if not legacy:
                page.wait_for_selector('#research-nav button[data-section=overview]:enabled')
                page.wait_for_function('!!history.state?.workspaceCompany')
            if mode=='professional':
                page.evaluate("document.querySelector('[data-v43-edition=professional]').click()")
                page.wait_for_function("document.body.dataset.edition==='professional'")
            page.add_style_tag(content='*{transition:none!important;animation:none!important}')
            views = ('stock','briefing','advanced') if legacy else ('overview','company','news','portfolio','research','comparison')
            for view in views:
                page.set_viewport_size({'width':1280,'height':850})
                if legacy:
                    page.evaluate('view=>Desk.setMode(view)',view)
                    page.wait_for_function('view=>document.body.dataset.deskMode===view',arg=view)
                else:
                    page.click('#research-nav [data-section='+view+']')
                    page.wait_for_selector('#view-'+view+'.active')
                for w in (1280,768,390,320):
                    page.set_viewport_size({'width':w,'height':850})
                    page.wait_for_timeout(120)
                    if page.locator('html').get_attribute('data-theme') != theme:
                        raise RuntimeError('Theme mismatch')
                    if not legacy and (page.locator('body').get_attribute('data-edition')=='professional') != (mode=='professional'):
                        raise RuntimeError('Edition mismatch')
                    result = page.evaluate(script,css)
                    if not checked and not page.evaluate(script,css+'\nbody{display:none!important}')['diffs']:
                        raise RuntimeError('Negative control failed')
                    checked += 1
                    failures += bool(result['diffs'])
                    out.writerow([mode,theme,view,w,850,result['copies'],result['rendered'],json.dumps(result['diffs'])])
                    sys.stdout.flush()
            page.close()
    browser.close()
server.shutdown()
print(checked,'cases,',failures,'differences',file=sys.stderr)
sys.exit(int(checked != 120 or failures != 0))
