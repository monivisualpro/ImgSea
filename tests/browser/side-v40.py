# v40: every side panel (Chats, Create, Thumbnail Designer, Batch) can be dragged wider/narrower like the Prompt gallery.
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
def go(pg, *names):
    for n in names: pg.get_by_role('tab',name=n,exact=True).click(); pg.wait_for_timeout(800)
def width(pg, sel): return pg.locator(sel).first.bounding_box()['width']
def drag(pg, handle, dx):
    bb=pg.locator(handle).first.bounding_box(); x=bb['x']+bb['width']/2; y=bb['y']+bb['height']/2
    pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x+dx,y,steps=6); pg.mouse.up(); pg.wait_for_timeout(250)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    for label,tabs,panel,handle in [('Create',('Create','Text to Image'),'[data-page=create] [data-testid=side-panel]','[data-page=create] [data-testid=side-resize]'),
                                    ('Thumbnail Designer',('Create','Thumbnail Designer'),'[data-page=design] [data-testid=side-panel]','[data-page=design] [data-testid=side-resize]'),
                                    ('Batch',('Create','Batch Prompt'),'[data-page=batch] [data-testid=side-panel]','[data-page=batch] [data-testid=side-resize]')]:
        go(pg,*tabs)
        if pg.locator(panel).count()==0: ok(label+' has a resizable side panel', False, panel); continue
        w0=width(pg,panel); ok(label+' panel starts at 410px', abs(w0-410)<2, w0)
        drag(pg,handle,200); w1=width(pg,panel); ok(label+': dragging the edge makes it wider', w1>w0+150, (w0,w1))
        drag(pg,handle,3000); w2=width(pg,panel); ok(label+': there is a maximum width', w2<=761, w2)
        drag(pg,handle,-3000); w3=width(pg,panel); ok(label+': there is a minimum width', w3>=299, w3)
        pg.locator(handle).first.focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(150); w4=width(pg,panel); ok(label+': arrow keys resize too', w4>w3, (w3,w4))
        drag(pg,handle,150); w5=width(pg,panel)
        pg.reload(); pg.wait_for_timeout(2200); go(pg,*tabs)
        ok(label+': the width is remembered after a restart', abs(width(pg,panel)-w5)<2, (w5,width(pg,panel)))
        pg.locator(handle).first.dblclick(); pg.wait_for_timeout(200); ok(label+': double-click resets to 410px', abs(width(pg,panel)-410)<2, width(pg,panel))
    go(pg,'Prompt'); pg.wait_for_timeout(600)
    if pg.get_by_test_id('chats-panel').count()==0:
        for t in ['Show chats','Chats']:
            if pg.get_by_role('button',name=t).count(): pg.get_by_role('button',name=t).first.click(); pg.wait_for_timeout(400); break
    ok('Prompt tab chat list is resizable', pg.get_by_test_id('chats-panel').count()==1)
    if pg.get_by_test_id('chats-panel').count():
        c0=width(pg,'[data-testid=chats-panel]'); drag(pg,'[data-testid=chats-resize]',120); c1=width(pg,'[data-testid=chats-panel]')
        ok('chat list: dragging makes it wider (250 -> wider)', abs(c0-250)<2 and c1>c0+80, (c0,c1))
    ok('no script errors', not errs, errs)
    b.close()
report()
