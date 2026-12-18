'use strict';
/** A tiny stand-in for llama-server used by tests. Args: -m file --port N [--mmproj f]. Not a real model. */
const http = require('http');
const a = process.argv.slice(2);
const val = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : ''; };
const port = Number(val('--port'));
const hasVision = Boolean(val('--mmproj'));
if (/FAIL/.test(val('-m'))) { console.error('error: failed to load model'); process.exit(1); }
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"status":"ok"}'); }
  if (req.method === 'POST' && req.url === '/v1/chat/completions') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const j = JSON.parse(body || '{}');
      const last = [...(j.messages || [])].reverse().find((m) => m.role === 'user');
      const text = typeof last?.content === 'string' ? last.content : (last?.content || []).map((p) => p.text || (p.image_url ? '[image]' : '')).join(' ');
      const reply = j.response_format ? JSON.stringify({ prompts: ['one', 'two', 'three'] }) : `Echo${hasVision ? '(vision)' : ''}: ${text}`;
      if (!j.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply }, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: 4 } })); }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const parts = reply.match(/.{1,6}/gs) || [''];
      let i = 0;
      const t = setInterval(() => {
        if (i < parts.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parts[i++] } }] })}\n\n`);
        else { clearInterval(t); res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 3, completion_tokens: parts.length } })}\n\n`); res.end('data: [DONE]\n\n'); }
      }, 5);
      res.on('close', () => clearInterval(t));
    });
    return;
  }
  res.writeHead(404); res.end();
});
server.listen(port, '127.0.0.1');
process.on('SIGTERM', () => process.exit(0));
