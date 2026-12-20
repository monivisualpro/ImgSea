# v41: "Build a model from parts" window (mocked window.studio).
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
G=1024**3
Q="window.__link={ok:true,source:'huggingface',title:'Qwen Image Edit 2511 GGUF',page:'https://huggingface.co/unsloth/Qwen-Image-Edit-2511-GGUF',repo:'unsloth/Qwen-Image-Edit-2511-GGUF',files:[{path:'qwen-Q4_K_M.gguf',size:13958643712,part:'diffusion'},{path:'qwen-Q8_0.gguf',size:23400000000,part:'diffusion'},{path:'qwen_vae.safetensors',size:250000000,part:'vae'}]};"
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':1000}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script(MOCK); pg.add_init_script(Q); pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2000)
    pg.get_by_role('tab',name='Settings',exact=True).first.click(); pg.wait_for_timeout(600)
    pg.get_by_test_id('open-builder').click(); pg.wait_for_timeout(400)
    ok('the window opens with a required Diffusion model part', pg.get_by_test_id('part-diffusion').count()==1 and 'required' in pg.get_by_test_id('part-diffusion').inner_text())
    ok('Add is off until a main file is ticked', pg.get_by_test_id('builder-add').is_disabled())
    pg.get_by_test_id('part-diffusion').get_by_test_id('part-url').fill('https://huggingface.co/unsloth/Qwen-Image-Edit-2511-GGUF')
    pg.get_by_test_id('part-diffusion').get_by_test_id('part-lookup').click(); pg.wait_for_timeout(400)
    picks=pg.get_by_test_id('part-diffusion').get_by_test_id('part-pick')
    ok('the repo files are listed and the first diffusion file is ticked', picks.count()==3 and picks.nth(0).is_checked() and not picks.nth(1).is_checked())
    ok('name and page were filled from the link', pg.get_by_test_id('b-name').input_value()=='Qwen Image Edit 2511 GGUF' and 'huggingface.co/unsloth' in pg.get_by_test_id('b-page').input_value())
    picks.nth(1).check(); pg.wait_for_timeout(200)
    ok('two files ticked gives a default choice', pg.get_by_test_id('part-diffusion').get_by_test_id('part-default').count()==2)
    # a second part from another "repo"
    pg.get_by_test_id('part-add').select_option('vae'); pg.wait_for_timeout(200)
    pg.evaluate("window.__link={ok:true,source:'huggingface',title:'VAE',page:'https://huggingface.co/o/vae',repo:'o/vae',files:[{path:'split_files/vae/qwen_image_vae.safetensors',size:254000000,part:'vae'}]}")
    pg.get_by_test_id('part-vae').get_by_test_id('part-url').fill('https://huggingface.co/o/vae')
    pg.get_by_test_id('part-vae').get_by_test_id('part-lookup').click(); pg.wait_for_timeout(400)
    ok('a part from another repository is ticked on its own', pg.get_by_test_id('part-vae').get_by_test_id('part-pick').first.is_checked())
    ok('a used part is no longer offered again', 'VAE' not in ''.join(pg.get_by_test_id('part-add').locator('option').all_inner_texts()))
    pg.get_by_test_id('b-licname').fill('Apache-2.0'); pg.get_by_test_id('b-licurl').fill('https://www.apache.org/licenses/LICENSE-2.0')
    pg.get_by_test_id('b-comm-yes').check(); pg.get_by_test_id('b-edit').check(); pg.get_by_test_id('b-tags').fill('Qwen, Poster'); pg.get_by_test_id('b-steps').fill('25'); pg.get_by_test_id('b-cfg').fill('2.5')
    ok('the total line counts the biggest offered file per part', 'up to' in pg.get_by_test_id('builder-total').inner_text() and '2 parts' in pg.get_by_test_id('builder-total').inner_text(), pg.get_by_test_id('builder-total').inner_text())
    pg.get_by_test_id('part-diffusion').get_by_test_id('part-default').nth(1).check()
    pg.get_by_test_id('builder-add').click(); pg.wait_for_timeout(500)
    r=pg.evaluate('window.__built')
    d=[x for x in r['parts'] if x['part']=='diffusion'][0]; v=[x for x in r['parts'] if x['part']=='vae'][0]
    ok('the request has both repos, both quality files and the chosen default', d['repo']=='unsloth/Qwen-Image-Edit-2511-GGUF' and [c['path'] for c in d['choices']]==['qwen-Q4_K_M.gguf','qwen-Q8_0.gguf'] and d['defaultIndex']==1 and v['repo']=='o/vae' and len(v['choices'])==1, r)
    ok('licence, commercial tag, edit, steps, cfg and tags are sent', r['license']=={'name':'Apache-2.0','url':'https://www.apache.org/licenses/LICENSE-2.0','commercial':True} and r['edit'] is True and str(r['steps'])=='25' and str(r['cfg'])=='2.5' and r['tags']==['Qwen','Poster'], r)
    ok('the window closes after adding', pg.get_by_test_id('builder').count()==0)
    # not-sure licence and a failed lookup
    pg.get_by_test_id('open-builder').click(); pg.wait_for_timeout(300)
    pg.evaluate('window.__link=null'); pg.get_by_test_id('part-url').fill('not a link'); pg.get_by_test_id('part-lookup').click(); pg.wait_for_timeout(300)
    ok('a bad link shows a plain error', 'does not look like' in pg.get_by_test_id('part-error').inner_text())
    ok('"not sure" is the default licence tag', pg.get_by_test_id('b-comm-unsure').is_checked())
    ok('no script errors', not errs, errs)
    b.close()
report()
