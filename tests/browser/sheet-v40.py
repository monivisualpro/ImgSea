# v40: every skill has Remove (bundled ones are hidden and can be restored); Character sheet helper in Create (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog',lambda d:d.accept())
    pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2200)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(500)
    pg.get_by_role('button',name='Prompt settings').click(); pg.wait_for_timeout(500)
    pg.get_by_role('tab',name='Skills',exact=True).click(); pg.wait_for_timeout(300)
    n=pg.locator('[role=dialog] li').filter(has_text='Mock model skill').count()
    ok('Remove appears on a bundled skill', pg.get_by_role('button',name='Remove skill Mock model skill').count()==1 and pg.get_by_role('button',name='Remove skill Thumbnail brief').count()==1)
    pg.get_by_role('button',name='Remove skill Thumbnail brief').click(); pg.wait_for_timeout(500)
    ok('the removed skill is gone from the list', pg.get_by_text('Thumbnail brief',exact=True).count()==0 and pg.get_by_text('Mock model skill').count()>=1)
    ok('a Restore row says how many are hidden', '1 removed skill' in pg.get_by_test_id('skills-removed').inner_text())
    pg.get_by_test_id('skills-restore').click(); pg.wait_for_timeout(500)
    ok('Restore brings it back', pg.get_by_text('Thumbnail brief',exact=True).count()==1 and pg.get_by_test_id('skills-removed').count()==0)
    # a skill of mine is deleted for real
    pg.evaluate("""()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([80,75,3,4])],'character-sheet-pack.skill'));const z=document.querySelector('[data-testid=skill-dropzone]');z.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));}"""); pg.wait_for_timeout(700)
    ok('a skill of mine has Remove too', pg.get_by_role('button',name='Remove skill Character sheet pack').count()==1)
    pg.get_by_role('button',name='Remove skill Character sheet pack').click(); pg.wait_for_timeout(500)
    ok('removing it deletes it', pg.evaluate('window.__chat.removed')==['character-sheet-pack'] and pg.get_by_role('button',name='Remove skill Character sheet pack').count()==0)
    ok('no script errors', not errs, errs)
    b.close()
LORA="window.__loras=[{name:'flux-krea-character-sheet-v1.safetensors',path:'M:\\\\\\\\models\\\\\\\\loras\\\\\\\\flux-krea-character-sheet-v1.safetensors'},{name:'ink-style.safetensors',path:'M:\\\\\\\\models\\\\\\\\loras\\\\\\\\ink-style.safetensors'}];window.__tasks=['txt2img','img2img','edit'];"
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(LORA); pg.add_init_script(MOCK); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2400)
    pg.get_by_role('tab',name='Create',exact=True).click(); pg.wait_for_timeout(800)
    ok('Text to Image has the Character sheet box', pg.get_by_test_id('sheet-box').count()==1)
    pg.get_by_test_id('sheet-box').evaluate('e=>e.open=true')
    ok('it finds the character-sheet LoRA in the folder', 'flux-krea-character-sheet-v1' in pg.get_by_test_id('sheet-lora-status').inner_text())
    ta=pg.locator('[data-page=create] textarea').first; ta.fill('a red-haired knight in silver armour')
    pg.get_by_test_id('sheet-trigger').fill('chsheet'); pg.get_by_test_id('sheet-style').select_option('anime')
    pg.get_by_test_id('sheet-view-palette').check()
    pg.get_by_test_id('sheet-write').click(); pg.wait_for_timeout(600)
    v=ta.input_value()
    ok('the prompt becomes a full character-sheet prompt that keeps the idea and the trigger word first', v.startswith('chsheet, Character reference sheet of a red-haired knight in silver armour') and 'turnaround' in v and 'palette' in v and 'anime' in v, v[:200])
    ok('a wide 3:2 canvas was chosen', pg.locator('[data-page=create]').inner_text().find('3:2')>=0 and pg.get_by_role('button',name='3:2',exact=True).first.evaluate("e=>/accent/.test(e.className)"))
    ok('the character-sheet LoRA is on at 0.90 and the other one is off', 'character-sheet' in pg.get_by_test_id('lora-select').first.input_value() and pg.get_by_test_id('lora-use').first.is_checked() and '0.90' in pg.get_by_test_id('lora-slot').first.inner_text() and sum(pg.get_by_test_id('lora-use').nth(i).is_checked() for i in range(4))==1)
    pg.get_by_test_id('sheet-write').click(); pg.wait_for_timeout(300)
    ok('pressing again rewrites from the same idea (no nesting)', ta.input_value().count('Character reference sheet')==1)
    ta.fill('a fox girl pilot'); pg.get_by_test_id('sheet-write').click(); pg.wait_for_timeout(300)
    ok('new words become the new character', 'a fox girl pilot' in ta.input_value() and 'knight' not in ta.input_value())
    pg.get_by_role('tab',name='Image to Image',exact=True).click(); pg.wait_for_timeout(500)
    ok('Image to Image Restyle has no sheet box (only Edit by instruction)', pg.get_by_test_id('sheet-box').count()==0)
    ok('no script errors', not errs, errs)
    b.close()
report()
