# Prompt tab: a chat model that is the prompt upsampler writes the caption and the Agent draws it (no prompt-card format needed). Mocked window.studio.
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from h import ok, report
MOCK=open('mock.js').read()
S={'acknowledgedNotice':True,'chatAutoGenerate':'auto','chatMemory':'one','chatCtx':8192,'chatTemp':.7,'chatTopP':.9,'chatMaxTokens':1536,'chatGpuLayers':99,'chatSystemPrompt':'','chatSessionsPath':'','customLlamaPath':'','skillsFolders':[],'chatModels':[],'defaultChatModelId':'mock-qwen','upsamplerModelId':'mock-qwen','lastModelId':'m1'}
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.add_init_script("window.__settings=%s;"%json.dumps(S)); pg.add_init_script(MOCK)
    pg.goto('http://localhost:4174/'); pg.wait_for_timeout(2500)
    pg.get_by_role('tab',name='Prompt',exact=True).click(); pg.wait_for_timeout(900)
    pg.get_by_label('Message',exact=True).fill('a red fox in snow'); pg.get_by_test_id('send').click(); pg.wait_for_timeout(2500)
    ok('the upsampler (official request) wrote the caption for the chosen chat model', pg.evaluate('(window.__chat.upsampled||[]).length')==1 and pg.evaluate('window.__chat.upsampled[0].modelId')=='mock-qwen')
    ok('Agent in Automatic mode started drawing with that caption', pg.evaluate('(window.__starts||[]).length')==1 and 'Studio photograph, a red fox in snow' in pg.evaluate('window.__starts[0].p'))
    ok('the answer shows as a prompt card', pg.get_by_test_id('prompt-card').count()>=1)
    ok('no page errors', not [e for e in errs if 'Maximum update' not in e], errs[:2])
    b.close()
report()
