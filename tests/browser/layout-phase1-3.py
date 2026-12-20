# Phases 1-3 of the Prompt Studio plan: renamed tabs, Thumbnail Designer and Batch inside Create, new header.
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    tabs=lambda sel: pg.locator(sel).all_inner_texts()
    top=[t.strip() for t in pg.locator('[data-testid=app-header] [role=tab]').all_inner_texts()]
    ok('header is Prompt | Create | Edit | Gallery | Settings, in that order', top==['Prompt','Create','Edit','Gallery','Settings'], top)
    ok('old names are not in the header', pg.locator('[data-testid=app-header]').get_by_text('Thumbnail Creator').count()==0 and pg.locator('[data-testid=app-header]').get_by_text('AI Editor').count()==0)
    sub=[t.strip() for t in pg.locator('[role=tablist][aria-label="Create modes"] [role=tab]').all_inner_texts()]
    ok('Create row is Text to Image | Image to Image | Thumbnail Designer | Batch Prompt', sub==['Text to Image','Image to Image','Thumbnail Designer','Batch Prompt'], sub)
    pg.get_by_role('tab',name='Thumbnail Designer',exact=True).click(); pg.wait_for_timeout(1000)
    ok('Thumbnail Designer opens inside Create (the Create tab stays selected, sub-row visible)', pg.get_by_role('tab',name='Create',exact=True).first.get_attribute('aria-selected')=='true' and pg.locator('[role=tablist][aria-label="Create modes"]').count()==1)
    ok('Thumbnail Designer sub-tab is selected and its page is shown', pg.locator('[role=tablist][aria-label="Create modes"] [role=tab][aria-selected=true]').inner_text().strip()=='Thumbnail Designer' and pg.locator('[data-page=design][data-active=true]').count()==1)
    pg.get_by_role('tab',name='Batch Prompt',exact=True).click(); pg.wait_for_timeout(800)
    ok('Batch Prompt still works from the Create row', pg.locator('[data-page=batch][data-active=true]').count()==1)
    pg.get_by_role('tab',name='Edit',exact=True).click(); pg.wait_for_timeout(1200)
    ok('Edit opens the editor and hides the Create row', pg.locator('[data-page=editor][data-active=true]').count()==1 and pg.locator('[role=tablist][aria-label="Create modes"]').count()==0)
    ok('page heading uses the new name', pg.locator('h1.sr-only').inner_text()=='Edit')
    pg.get_by_role('tab',name='Create',exact=True).first.click(); pg.get_by_role('tab',name='Thumbnail Designer',exact=True).click(); pg.wait_for_timeout(500)
    ok('tabs stay alive: Edit page is still mounted after switching away', pg.locator('[data-page=editor]').count()==1)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(500)
    ok('Prompt tab opens the chat page (message box and New chat button)', pg.get_by_test_id('prompt-page').is_visible() and pg.get_by_test_id('new-chat').is_visible() and pg.get_by_label('Message',exact=True).count()==1)
    pg.get_by_role('tab',name='Settings',exact=True).click(); pg.wait_for_timeout(500)
    sub2=[t.strip() for t in pg.locator('[role=tablist][aria-label="Settings sections"] [role=tab]').all_inner_texts()]
    ok('Settings has its Models | Environment | About row', sub2==['Models','Environment','About'], sub2)
    ok('no page errors', not errs, errs[:2])
    b.close()
report()
