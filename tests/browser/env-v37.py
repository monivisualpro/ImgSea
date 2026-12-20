# v37: Environment page: health check, workspace folder (preview/copy/switch), engine versions (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('../a11y/mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    pg.get_by_role('tab',name='Settings',exact=True).first.click(); pg.wait_for_timeout(1200); pg.get_by_role('tab',name='Environment').first.click()
    pg.wait_for_timeout(900)
    ok('the Environment page opens with a Health check section', pg.get_by_test_id('health-card').count()==1)
    pg.get_by_test_id('health-run').click(); pg.wait_for_timeout(400)
    items=pg.get_by_test_id('health-item')
    ok('the check lists every item with its level', items.count()==2 and items.nth(1).get_attribute('data-level')=='bad')
    ok('the summary says something needs fixing', 'needs fixing' in pg.get_by_test_id('health-summary').inner_text())
    ok('the card says it is read-only', 'Read-only' in pg.get_by_test_id('health-card').inner_text())
    # workspace
    ok('the workspace card shows where each folder currently is', 'Models' in pg.get_by_test_id('workspace-paths').inner_text())
    pg.get_by_test_id('workspace-choose').click(); pg.wait_for_timeout(500)
    pv=pg.get_by_test_id('workspace-preview')
    ok('choosing a folder shows what would be copied, with sizes', pv.count()==1 and 'Models' in pv.inner_text() and 'GB' in pv.inner_text(), pv.inner_text() if pv.count() else '')
    ok('the originals-stay promise is shown', 'originals stay' in pv.inner_text())
    pg.get_by_test_id('workspace-copy').click(); pg.wait_for_timeout(500)
    ap=pg.evaluate('window.__wsApply')
    ok('Copy then switch sends copy=true', ap and ap['copy']==True, ap)
    ok('the card shows the new workspace afterwards', 'Workspace:' in pg.get_by_test_id('workspace-paths').inner_text())
    # versions
    v=pg.get_by_test_id('engine-versions-image')
    ok('two installed engine builds are listed', v.count()==1 and v.get_by_test_id('engine-version-row').count()==2)
    ok('the active one is marked and has no Use button', 'In use' in v.inner_text() and v.get_by_test_id('engine-version-use').count()==1)
    v.get_by_test_id('engine-version-use').click(); pg.wait_for_timeout(300)
    act=pg.evaluate('window.__activated')
    ok('Use this switches to the older build (rollback)', act and act['which']=='image' and 'vulkan-master-1' in act['dir'], act)
    ok('no script errors', not errs, errs)
    b.close()
report()
