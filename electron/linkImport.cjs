'use strict';
/**
 * Add a model from a web link: Hugging Face repo/file, GitHub repo/release, or a direct file link.
 * `lookup` lists the model files behind the link; `buildModel` turns the chosen files into a model description
 * (same format as catalog.d) with download addresses, so the normal Download button, progress bar and fast
 * multi-connection downloader do the rest.
 */
const path = require('path');
const hf = require('./hf.cjs');

const WEIGHT = /\.(safetensors|gguf|sft|ckpt|pt|pth|bin)$/i;
const SMALL_OK = /(tokenizer(\.model|\.json)?|spiece\.model|vocab\.json|merges\.txt)$/i;
const UA = 'local-ai-image-studio';

/** @returns {{kind:'hf'|'github'|'direct', repo?:string, owner?:string, name?:string, ref?:string, path?:string, url?:string, tag?:string}|null} */
function parseLink(input) {
  let s = String(input || '').trim().replace(/^<|>$/g, '');
  if (!s) return null;
  if (/^hf:/i.test(s)) s = 'https://huggingface.co/' + s.slice(3).replace(/^\/+/, '');
  if (/^(huggingface\.co|hf\.co|github\.com)\//i.test(s)) s = 'https://' + s;
  if (/^[\w.-]+\/[\w.-]+$/.test(s) && !/\.\w{2,5}$/.test(s)) s = 'https://huggingface.co/' + s;   // bare "owner/name" means Hugging Face
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\./, '').toLowerCase();
  const seg = u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (host === 'huggingface.co' || host === 'hf.co') {
    if (seg.length < 2 || ['api', 'docs', 'spaces', 'datasets', 'models', 'blog', 'settings'].includes(seg[0])) return null;
    const out = { kind: 'hf', repo: `${seg[0]}/${seg[1]}`, ref: 'main' };
    if (['blob', 'resolve', 'tree'].includes(seg[2]) && seg[3]) { out.ref = seg[3]; if (seg.length > 4) out.path = seg.slice(4).join('/'); }
    return out;
  }
  if (host === 'github.com') {
    if (seg.length < 2) return null;
    const out = { kind: 'github', owner: seg[0], name: seg[1].replace(/\.git$/, '') };
    if (seg[2] === 'releases' && seg[3] === 'download' && seg.length >= 6) return { kind: 'direct', url: s, name: seg[seg.length - 1], owner: out.owner, repoName: out.name };
    if (seg[2] === 'releases' && seg[3] === 'tag' && seg[4]) out.tag = seg[4];
    if (['blob', 'tree', 'raw'].includes(seg[2]) && seg[3]) { out.ref = seg[3]; if (seg.length > 4) out.path = seg.slice(4).join('/'); }
    return out;
  }
  if (WEIGHT.test(u.pathname)) return { kind: 'direct', url: s, name: decodeURIComponent(u.pathname.split('/').pop()) };
  return null;
}

/** Best guess which job a file does, from its name. The person can change it before adding. */
function guessPart(file) {
  const f = file.toLowerCase(); const b = path.posix.basename(f);
  if (/mmproj|vision[-_]?(tower|encoder)|clip[-_]?vision/.test(f)) return 'llm_vision';
  if (/tokenizer|spiece|vocab|merges/.test(b)) return 'tokenizer';
  if (/(^|[-_./])(vae|ae)([-_.]|$)/.test(f)) return 'vae';
  if (/clip[-_]?g/.test(f)) return 'clip_g';
  if (/clip[-_]?l|clip_l/.test(f)) return 'clip_l';
  if (/t5[-_]?xxl|umt5|t5xxl/.test(f)) return 't5xxl';
  if (/text[-_]?encoder|qwen\d(\.\d)?[-_]?(vl|instruct|\d+b)|gemma|mistral|llama|umt5/.test(f) && !/image|edit|diffusion|unet|transformer|flux|sd3|sdxl|dit/.test(b)) return 'llm';
  if (/lora|lycoris|loha/.test(f)) return 'lora';
  if (/diffusion[-_]?model|unet|transformer|dit|flux|qwen[-_]?image|z[-_]?image|wan|sd3|hidream/.test(f)) return 'diffusion';
  return 'model';
}

async function fetchJson(fetchImpl, url, headers = {}) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, redirect: 'follow' });
  if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
  return res.json();
}

const nice = (n) => String(n).replace(/[-_]+/g, ' ').replace(/\b(gguf|safetensors)\b/gi, '').replace(/\s+/g, ' ').trim();

/**
 * @param {string} input the pasted link
 * @param {{token?:string, fetchImpl?:Function}} opt
 * @returns {Promise<{ok:true, source:string, title:string, page:string, files:object[], note?:string}|{ok:false, error:string}>}
 */
async function lookup(input, opt = {}) {
  const f = opt.fetchImpl || ((...a) => fetch(...a));
  const p = parseLink(input);
  if (!p) return { ok: false, error: 'This does not look like a Hugging Face, GitHub or direct model file link. Example: https://huggingface.co/owner/model' };
  try {
    if (p.kind === 'direct') {
      let size = 0;
      try { const r = await f(p.url, { method: 'HEAD', headers: { 'User-Agent': UA }, redirect: 'follow' }); size = Number(r.headers.get('content-length')) || 0; } catch { /* size learned while downloading */ }
      return { ok: true, source: 'web', title: nice(p.name.replace(WEIGHT, '')), page: p.url, files: [{ path: p.name, size, url: p.url, part: guessPart(p.name) }] };
    }
    if (p.kind === 'hf') {
      const tree = await (opt.listHf || hf.fetchTree)(p.repo, opt.token);
      let files = tree.filter((x) => WEIGHT.test(x.path) || SMALL_OK.test(x.path));
      if (p.path) files = files.filter((x) => x.path === p.path || x.path.startsWith(p.path.replace(/\/?$/, '/')));
      files = files.filter((x) => x.size > 0 || SMALL_OK.test(x.path));
      if (!files.length) return { ok: false, error: `No model files (.safetensors, .gguf …) were found in ${p.repo}${p.path ? '/' + p.path : ''}.` };
      return { ok: true, source: 'huggingface', title: nice(p.repo.split('/')[1]), page: `https://huggingface.co/${p.repo}`, repo: p.repo,
        note: p.ref !== 'main' ? `Only the "main" version can be downloaded; this link points to "${p.ref}".` : undefined,
        files: files.map((x) => ({ path: x.path, size: x.size || 0, part: guessPart(x.path) })) };
    }
    // GitHub: repository files (including Git LFS) plus release downloads
    const base = `https://api.github.com/repos/${p.owner}/${p.name}`;
    const info = await fetchJson(f, base);
    const ref = p.ref || info.default_branch || 'main';
    const out = [];
    try {
      const t = await fetchJson(f, `${base}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
      for (const x of t.tree || []) {
        if (x.type !== 'blob' || !(WEIGHT.test(x.path) || SMALL_OK.test(x.path))) continue;
        if (p.path && !(x.path === p.path || x.path.startsWith(p.path.replace(/\/?$/, '/')))) continue;
        // Git LFS files show up as tiny pointer files: the real size is learned when the download starts
        out.push({ path: x.path, size: x.size > 2048 ? x.size : 0, url: `https://github.com/${p.owner}/${p.name}/raw/${encodeURIComponent(ref)}/${x.path.split('/').map(encodeURIComponent).join('/')}`, part: guessPart(x.path) });
      }
    } catch { /* an empty repository or a missing branch: releases may still have files */ }
    try {
      const rel = p.tag ? [await fetchJson(f, `${base}/releases/tags/${encodeURIComponent(p.tag)}`)] : await fetchJson(f, `${base}/releases?per_page=5`);
      for (const r of rel) for (const a of r.assets || []) if (WEIGHT.test(a.name)) out.push({ path: `release ${r.tag_name}/${a.name}`, size: a.size || 0, url: a.browser_download_url, part: guessPart(a.name) });
    } catch { /* no releases */ }
    if (!out.length) return { ok: false, error: `No model files were found in github.com/${p.owner}/${p.name}. Many projects keep their weights on Hugging Face: look for a link to it in the README and paste that instead.` };
    return { ok: true, source: 'github', title: nice(info.name || p.name), page: info.html_url || `https://github.com/${p.owner}/${p.name}`, files: out };
  } catch (e) {
    const code = e && e.status;
    if (code === 404) return { ok: false, error: 'That page was not found. Check the link, and note that private repositories cannot be read.' };
    if (code === 401 || code === 403) return { ok: false, error: p.kind === 'hf' ? 'This model needs permission. Open its page on Hugging Face, accept the licence, then add a free access token in Settings.' : 'GitHub refused the request (too many requests, or a private repository). Try again in a few minutes.' };
    return { ok: false, error: `Could not read that link: ${e && e.message ? e.message : e}` };
  }
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'model';

/**
 * Model description for the catalog.d folder. `files`: [{ path, size, url?, part }], one per job (a part may appear once).
 * Throws with a plain message when the choice cannot work.
 */
function buildModel({ id, name, source, page, repo, files, edit, maxRefs, steps, cfg }) {
  const chosen = (files || []).filter((x) => x.part && x.part !== 'skip');
  if (!chosen.length) throw new Error('Tick at least one file.');
  const seen = new Set();
  for (const x of chosen) { if (x.part === 'lora') throw new Error('LoRA files are not models. Put them in the loras folder (Create > LoRA).'); if (seen.has(x.part)) throw new Error(`Two files are set to "${x.part}". Each part can only have one file.`); seen.add(x.part); }
  if (!seen.has('diffusion') && !seen.has('model')) throw new Error('One file must be the main model (set it to "Diffusion model" or "Checkpoint").');
  const components = {};
  for (const x of chosen) {
    const gb = Math.round((x.size / 1024 ** 3) * 100) / 100;
    components[x.part] = x.url
      ? { kind: x.part, label: x.part, url: x.url, file: path.posix.basename(x.path), bytes: x.size || 0, gb }
      : { kind: x.part, label: x.part, repo, file: x.path, gb };
  }
  const total = chosen.reduce((n, x) => n + (x.size || 0), 0) / 1024 ** 3;
  return {
    id: id || `link-${slug(name)}`, name: String(name).slice(0, 80), tagline: `Added from a link (${source}). Check the licence on its page before commercial use.`,
    vendor: source === 'huggingface' ? 'Hugging Face' : source === 'github' ? 'GitHub' : 'Web', family: 'custom',
    tasks: edit ? ['txt2img', 'img2img', 'edit'] : ['txt2img', 'img2img'], ...(edit ? { maxRefs: Math.max(1, Math.min(10, Number(maxRefs) || 3)) } : {}),
    license: { name: 'Unknown: check the model page', commercial: false, source: page, summary: 'This model was added from a link. Read its licence on the page it came from before selling images.', conditions: [] },
    badges: edit ? ['From a link', 'Editing'] : ['From a link'],
    hardware: { minVramGB: Math.max(4, Math.min(24, Math.ceil(total * 0.8))), recVramGB: Math.max(6, Math.min(24, Math.ceil(total))), minRamGB: 12 },
    defaults: { steps: steps || 20, cfg: cfg || 5, sampler: 'euler', width: 1024, height: 1024, strength: 0.7, negativePrompt: true },
    flags: /qwen/i.test(name) ? ['--diffusion-fa', '--flow-shift', '3'] : ['--diffusion-fa'],
    components,
  };
}

const PART_KINDS = ['diffusion', 'model', 'vae', 'llm', 'llm_vision', 'clip_l', 'clip_g', 't5xxl', 'tokenizer'];
const escRe = (t) => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const QUANT = /(IQ\d[A-Z0-9_]*|Q\d(?:_[A-Z0-9]+)*|BF16|F16|F32|FP8[A-Za-z0-9_]*|fp8[A-Za-z0-9_]*|fp16|fp32|bf16)(?=\.[a-z]+$|[-_.])/;
const isHttps = (u) => { try { return new URL(String(u)).protocol === 'https:'; } catch { return false; } };

/**
 * "Build a model from parts": every part (diffusion model, VAE, text encoder...) has its own link, and a part can offer several
 * files of one Hugging Face repo (for example Q4 and Q8) so the choice is made on the download screen.
 * spec: { name, page, vendor?, license:{name,url,commercial:boolean|null}, tags[], edit, maxRefs, steps, cfg, blurb,
 *         parts:[{ part, source, repo?, choices:[{path,size,url?}], defaultIndex? }] }
 * Throws a plain-language Error when the choice cannot work.
 */
function buildFromParts(spec) {
  const name = String((spec && spec.name) || '').trim();
  if (!name) throw new Error('Give the model a name.');
  const parts = (spec.parts || []).filter((p) => p && p.part && p.part !== 'skip');
  if (!parts.length) throw new Error('Add at least one part.');
  const seen = new Set();
  for (const p of parts) {
    if (!PART_KINDS.includes(p.part)) throw new Error(`"${p.part}" is not a part a model can have.`);
    if (seen.has(p.part)) throw new Error(`The part "${p.part}" is there twice. Each part can only appear once.`);
    seen.add(p.part);
    if (!Array.isArray(p.choices) || !p.choices.length) throw new Error(`Part "${p.part}" has no file ticked.`);
  }
  if (!seen.has('diffusion') && !seen.has('model')) throw new Error('One part must be the main model: "Diffusion model" or "Checkpoint".');
  if (seen.has('diffusion') && seen.has('model')) throw new Error('Use either a "Diffusion model" (with separate parts) or a "Checkpoint" (all in one), not both.');
  const lic = spec.license || {};
  if (lic.url && !isHttps(lic.url)) throw new Error('The licence link must start with https://');
  if (spec.page && !isHttps(spec.page)) throw new Error('The model page link must start with https://');
  const components = {};
  let total = 0;
  for (const p of parts) {
    const choices = p.choices;
    const label = p.part;
    const biggest = Math.max(...choices.map((c) => c.size || 0));
    total += biggest;
    const gbOf = (c) => Math.round(((c.size || 0) / 1024 ** 3) * 100) / 100;
    if (choices.length === 1) {
      const c = choices[0];
      components[p.part] = c.url || p.source !== 'huggingface'
        ? { kind: p.part, label, url: c.url, file: path.posix.basename(c.path), bytes: c.size || 0, gb: gbOf(c) }
        : { kind: p.part, label, repo: p.repo, file: c.path, gb: gbOf(c) };
      if (components[p.part].url && !isHttps(components[p.part].url)) throw new Error(`The link for "${p.part}" must start with https://`);
      continue;
    }
    if (p.source !== 'huggingface' || !p.repo) throw new Error(`Several files for "${p.part}" can only be offered from one Hugging Face repository. Tick one file instead.`);
    const quants = []; const ids = new Set();
    for (const c of choices) {
      if (!(c.size > 0)) throw new Error(`The size of ${c.path} is unknown, so it cannot be offered as a choice.`);
      let id = (QUANT.exec(path.posix.basename(c.path)) || [])[1] || path.posix.basename(c.path).replace(/\.[^.]+$/, '');
      if (ids.has(id)) id = path.posix.basename(c.path).replace(/\.[^.]+$/, '');
      if (ids.has(id)) throw new Error(`Two of the ticked files for "${p.part}" have the same name.`);
      ids.add(id);
      quants.push({ id, match: `^${escRe(c.path)}$`, gb: gbOf(c), note: '' });
    }
    const di = Number.isInteger(p.defaultIndex) && p.defaultIndex >= 0 && p.defaultIndex < quants.length ? p.defaultIndex : 0;
    components[p.part] = { kind: p.part, label, repo: p.repo, default: quants[di].id, quants };
  }
  total /= 1024 ** 3;
  const commercial = lic.commercial === true;
  const edit = Boolean(spec.edit);
  const tags = [...new Set((spec.tags || []).map((t) => String(t).trim().slice(0, 24)).filter(Boolean))].slice(0, 6);
  const source = (parts.find((p) => p.source) || {}).source || 'web';
  return {
    id: spec.id || `parts-${slug(name)}`, name: name.slice(0, 80),
    tagline: String(spec.blurb || '').trim().slice(0, 160) || 'Built from parts you chose. Check the licence before commercial use.',
    vendor: String(spec.vendor || '').trim().slice(0, 60) || (source === 'huggingface' ? 'Hugging Face' : source === 'github' ? 'GitHub' : 'Web'), family: 'custom',
    tasks: edit ? ['txt2img', 'img2img', 'edit'] : ['txt2img', 'img2img'], ...(edit ? { maxRefs: Math.max(1, Math.min(10, Number(spec.maxRefs) || 3)) } : {}),
    license: {
      name: String(lic.name || '').trim().slice(0, 80) || (commercial ? 'Commercial use allowed' : 'Not stated: check the model page'), commercial,
      ...(lic.url ? { url: String(lic.url) } : {}), ...(spec.page ? { source: String(spec.page) } : {}),
      summary: commercial ? 'You said this model may be used commercially. Read the licence on its page for the exact conditions.' : lic.commercial === false ? 'You marked this model as non-commercial: do not sell images made with it.' : 'The licence was not confirmed. Treat it as non-commercial until you have read it on the model page.',
      conditions: [],
    },
    badges: [...new Set(['Built from parts', commercial ? 'Commercial OK' : 'Non-commercial', ...(edit ? ['Editing'] : []), ...tags])],
    hardware: { minVramGB: Math.max(4, Math.min(24, Math.ceil(total * 0.8))), recVramGB: Math.max(6, Math.min(24, Math.ceil(total))), minRamGB: 12 },
    defaults: { steps: Number(spec.steps) > 0 ? Math.min(150, Math.round(Number(spec.steps))) : 20, cfg: Number(spec.cfg) >= 0 && spec.cfg !== '' && spec.cfg != null ? Math.min(30, Number(spec.cfg)) : 5, sampler: 'euler', width: 1024, height: 1024, strength: 0.7, negativePrompt: true },
    flags: /qwen/i.test(name) ? ['--diffusion-fa', '--flow-shift', '3'] : ['--diffusion-fa'],
    components,
  };
}

module.exports = { parseLink, guessPart, lookup, buildModel, buildFromParts, slug };
