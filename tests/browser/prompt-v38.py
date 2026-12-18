# Prompt tab v38: compact chatbox icons, no border while typing, Plan mode long prompt list (mocked window.studio).
import os, sys, io, base64, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
exec(open('prompt-v34.py').read().split("with sync_playwright() as p:")[0].split("MOCK=open")[0])
MOCK=open('mock.js').read()
LINES=''.join('%d. prompt number %d about a lighthouse at dusk\n'%(i,i) for i in range(1,121))
REPLY='Here are 120 prompts.\n```prompt-list\n'+LINES+'```'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__tasks=['txt2img','img2img','edit'];"); pg.add_init_script(MOCK)
    pg.add_init_script("window.__chat={sessions:{},reply:%s};"%json.dumps(REPLY)) if False else None
    pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(900)
    pg.get_by_test_id('mode-plan').click(); pg.wait_for_timeout(200)
    # compact icons
    bk=pg.get_by_test_id('keep-seed').bounding_box(); sd=pg.get_by_test_id('send').bounding_box(); tg=pg.get_by_test_id('mode-toggle').bounding_box()
    ok('toolbar icon buttons are compact (24px, was 36px)', bk and bk['width']<=24.5 and bk['height']<=24.5, bk)
    ok('the Plan/Agent switch is compact (24px high, was 40px)', tg and tg['height']<=24.5, tg)
    ok('the send button is smaller (28px, was 44px)', sd and sd['width']<=28.5, sd)
    ic=pg.evaluate("document.querySelector('[data-testid=keep-seed] svg').getBoundingClientRect().width")
    ok('icons inside are about half size (11px, was 17px)', ic<=11.5, ic)
    # no border while typing
    ta=pg.locator('textarea.composer-input'); ta.click(); ta.type('hello'); pg.wait_for_timeout(150)
    ol=pg.evaluate("(()=>{const s=getComputedStyle(document.querySelector('textarea.composer-input'));return s.outlineStyle+'|'+s.outlineWidth+'|'+s.boxShadow})()")
    ok('typing in the message box shows no outline or border', ol.startswith('none') or ol.split('|')[1]=='0px', ol)
    # long list
    pg.evaluate("window.__chat.reply=%s"%json.dumps(REPLY))
    ta.fill('write 120 prompts about a lighthouse'); pg.keyboard.press('Enter'); pg.get_by_test_id('prompt-list').wait_for(timeout=60000)
    req=pg.evaluate("window.__chat.sent[window.__chat.sent.length-1]")
    ok('the request gives the answer more room for 120 prompts', req.get('maxTokens',0)>=3000, req.get('maxTokens'))
    ok('the system message teaches the prompt-list format', 'prompt-list' in req['messages'][0]['content'])
    pl=pg.get_by_test_id('prompt-list')
    ok('the answer shows as a prompt list with 120 prompts', pl.count()==1 and '120 prompts' in pg.get_by_test_id('prompt-list-count').inner_text())
    ok('the sentence before the list is kept as normal text', 'Here are 120 prompts' in pg.get_by_test_id('msg-assistant').inner_text())
    pl.get_by_label('Search these prompts').fill('number 77'); pg.wait_for_timeout(200)
    ok('search narrows the list', pl.locator('li').count()==1)
    pl.get_by_label('Search these prompts').fill('')
    pl.get_by_label('Use prompt 5 in the message box').click(); pg.wait_for_timeout(200)
    ok('Use puts one prompt into the message box', 'prompt number 5 ' in ta.input_value())
    ok('a complete answer has no Keep writing button', pg.get_by_test_id('prompt-list-cut').count()==0)
    cut='Part one.\n```prompt-list\n'+''.join('%d. cut prompt %d\n'%(i,i) for i in range(1,31))+'31. unfinis'
    pg.evaluate("window.__chat.reply=%s"%json.dumps(cut))
    ta.fill('write 60 prompts about boats'); pg.keyboard.press('Enter'); pg.get_by_test_id('prompt-list-more').wait_for(timeout=60000)
    ok('a cut-off answer keeps 30 whole prompts and offers Keep writing', '30 prompts' in pg.get_by_test_id('prompt-list-count').last.inner_text())
    pg.evaluate("window.__chat.reply=%s"%json.dumps('More.\n```prompt-list\n31. boat thirty-one\n```'))
    pg.get_by_test_id('prompt-list-more').click(); pg.wait_for_timeout(2500)
    last=pg.evaluate("window.__chat.sent[window.__chat.sent.length-1].messages.at(-1).content")
    ok('Keep writing asks to continue from number 31', 'from number 31' in last, last)
    ok('no script errors', not errs, errs)
    b.close()
report()
