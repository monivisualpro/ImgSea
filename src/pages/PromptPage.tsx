import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MessageSquareText, Paperclip, Plus, Search, Send, Settings2, ShieldCheck, Square, Trash2, Zap, X, Download, Sparkles, Power, PanelRight, Star, Play, Cpu, Loader2, ArrowUp, CheckSquare, Square as SquareIcon, ScanText } from 'lucide-react';
import { IconButton } from '../components/chat/IconButton';
import { PromptListView } from '../components/chat/PromptListView';
import { ChevronDown } from 'lucide-react';
import { ModelChooser } from '../components/chat/ModelChooser';
import { SlashMenu, type SlashItem } from '../components/chat/SlashMenu';
import { GalleryPicker } from '../components/chat/GalleryPicker';
import { useStudio } from '../state/StudioContext';
import { studio, imageUrl } from '../services/studio';
import { urlToDataUrl } from '../utils/images';
import { Lightbox } from '../components/Lightbox';
import { PictureViewer } from '../components/chat/PictureViewer';
import { SideResizer, useSideWidth } from '../components/SideResizer';
import { GalleryPanel, DRAG_ITEM, clampW } from '../components/chat/GalleryPanel';
import { GenProgress } from '../components/chat/GenProgress';
import { RatioMenu, type RatioChoice } from '../components/chat/RatioMenu';
import { sizeFor, RATIOS } from '../services/chat/ratio';
import { loadSaved, storeSaved, addSaved, STYLES, QUICK_REFINE, type SavedPrompt } from '../services/chat/savedPrompts';
import { TemplatesButton, PaletteButton, StyleButton, PlusMenu, pillCls } from '../components/chat/StudioMenus';
import { paletteNote, loadMyStyles, storeMyStyles, addMyStyle, enhanceSize, type MyStyle } from '../services/chat/studioKit';
import { CompareView } from '../components/chat/CompareView';
import { collectDropped, isSkillLike } from '../services/chat/skillDrop';
import { Button, Card, Chip, inputCls } from '../components/ui';
import { useChatSetup } from '../state/useChatSetup';
import { ChatEngineCard } from '../components/chat/ChatEngineCard';
import { PromptSettings } from '../components/chat/PromptSettings';
import { StarterTiles } from '../components/chat/StarterTiles';
import { starterRatio, type Starter } from '../services/chat/starters';
import { RefHelper } from '../components/RefHelper';
import { maxRefsFor } from '../editor/refEdit';
import { AreaEditDialog } from '../components/chat/AreaEditDialog';
import { PromptCardView } from '../components/chat/PromptCardView';
import { MessageText } from '../components/chat/MessageText';
import { extractList, askedCount, extractCard } from '../services/chat/card';
import { effectiveParams } from '../utils/modelParams';
import { autoSkillIds, buildSystem, estimateTokens, fitToBudget, friendlyChatError, newId, toApiMessages } from '../services/chat/agent';
import type { ChatMessage, ChatSession, ChatSessionSummary, ChatSkill, PromptCard } from '../types/chat';
import type { GenParams, GalleryItem } from '../types/studio';

const blankSession = (modelId = '', imageModelId = '', skills: string[] = []): ChatSession => ({ id: newId(), title: 'New chat', folder: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), modelId, imageModelId, skills, messages: [] });

/** Shrinks a picture so a chat model can take it in (and the chat file stays small). */
async function shrink(dataUrl: string, max = 1536): Promise<string> {
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('bad picture')); img.src = dataUrl; });
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = c.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.92);
}
const fileToDataUrl = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(f); });

export const PromptPage: React.FC = () => {
  const { models, settings, patchSettings, setPage, setCreateTab, sendToCreate, sendToDesign, gen, lastResults, generate, cancelGeneration, engine: imgEngine, toast } = useStudio();
  const setup = useChatSetup();
  const [session, setSession] = useState<ChatSession>(() => blankSession());
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [query, setQuery] = useState('');
  const [skills, setSkills] = useState<ChatSkill[]>([]);
  const [input, setInput] = useState('');
  const [pics, setPics] = useState<string[]>([]);
  const [stream, setStream] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showSkills, setShowSkills] = useState(false);
  const [sideOpen, setSideOpen] = useState(true);
  const [saved, setSaved] = useState<SavedPrompt[]>(() => loadSaved());
  const [showSaved, setShowSaved] = useState(false);
  const [showMode, setShowMode] = useState(false);
  const [mode, setModeState] = useState<'plan' | 'agent'>(() => { try { return localStorage.getItem('prompt-mode-v1') === 'plan' ? 'plan' : 'agent'; } catch { return 'agent'; } });
  const [editKind, setEditKind] = useState<'edit' | 'restyle' | 'area' | 'expand'>('edit');
  const [restyleStrength, setRestyleStrength] = useState(0.6);
  const setMode = (m: 'plan' | 'agent') => { setModeState(m); try { localStorage.setItem('prompt-mode-v1', m); } catch { /* storage unavailable */ } };
  const [chooserOpen, setChooserOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const chatsW = useSideWidth('side-w-chats', 250, 200, 520);
  const [galleryW, setGalleryW] = useState<number>(() => { try { return clampW(Number(localStorage.getItem('prompt-gallery-w') || 300)); } catch { return 300; } });
  const changeGalleryW = (w: number) => { setGalleryW(w); try { localStorage.setItem('prompt-gallery-w', String(w)); } catch { /* storage unavailable */ } };
  const [slashIdx, setSlashIdx] = useState(0);
  const [slashOff, setSlashOff] = useState(false);
  const savedBox = useRef<HTMLDivElement>(null);
  const modeBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showSaved && !showMode) return undefined;
    const away = (e: MouseEvent) => { if (showSaved && savedBox.current && !savedBox.current.contains(e.target as Node)) setShowSaved(false); if (showMode && modeBox.current && !modeBox.current.contains(e.target as Node)) setShowMode(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setShowSaved(false); setShowMode(false); } };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [showSaved, showMode]);
  const [style, setStyle] = useState('');
  const [palette, setPalette] = useState<string[]>([]);
  const [myStyles, setMyStyles] = useState<MyStyle[]>(() => loadMyStyles());
  const [keepSeed, setKeepSeed] = useState(false);
  const [favs, setFavs] = useState<Record<string, boolean>>({});
  const lastSeed = useRef(-1);
  const [galleryOpen, setGalleryOpen] = useState(true);
  const [shape, setShape] = useState<RatioChoice>({ ratio: 'auto', scale: 'standard', count: 1 });
  const [viewer, setViewer] = useState<{ items: GalleryItem[]; index: number } | null>(null);
  const dims = useRef<Map<string, { width: number; height: number }>>(new Map());
  const [, bump] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const known = useRef<Map<string, GalleryItem>>(new Map());
  const [cmp, setCmp] = useState<[string, string] | null>(null);
  const [bigPic, setBigPic] = useState<string | null>(null);
  const [areaPic, setAreaPic] = useState<string | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const reqRef = useRef<string>('');
  const genFor = useRef<string>('');
  const endRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const imageModels = useMemo(() => models.filter((m) => m.state === 'installed'), [models]);
  const imageModel = imageModels.find((m) => m.id === session.imageModelId) || null;
  const ready = setup.ready;
  const chatModel = ready.find((m) => m.id === session.modelId) || ready.find((m) => m.id === settings?.defaultChatModelId) || ready[0] || null;
  const autoMode = settings?.chatAutoGenerate === 'auto';
  const needsSetup = !setup.engine?.hasEngine || ready.length === 0;
  /** Agent mode can draw straight from your words, so the message box also works before any chat model is set up. */
  const directOk = mode === 'agent' && Boolean(imageModel);

  const refreshSessions = useCallback(async (q = '') => { if (studio) { const l = await studio.chat.sessionsList(q); if (Array.isArray(l)) setSessions(l); } }, []);
  useEffect(() => { void refreshSessions(); if (studio) void studio.chat.skillsList().then((s) => Array.isArray(s) && setSkills(s)); }, [refreshSessions]);
  useEffect(() => { const t = setTimeout(() => void refreshSessions(query), 200); return () => clearTimeout(t); }, [query, refreshSessions]);
  useEffect(() => { if (!studio) return undefined; return studio.chat.onDelta((p) => { if (p.reqId === reqRef.current) setStream((s) => s + p.text); }); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [session.messages.length, stream]);

  // A fresh chat starts with an image model, and the skills written for that model are switched on.
  useEffect(() => {
    if (session.messages.length) return;
    const m = imageModel || imageModels.find((x) => x.id === settings?.lastModelId) || imageModels[0] || null;
    if (!m) return;
    const want = autoSkillIds(skills, m);
    if (session.imageModelId === m.id && want.every((id) => session.skills.includes(id))) return;
    setSession((s) => ({ ...s, imageModelId: m.id, skills: [...new Set([...s.skills, ...want])] }));
  }, [imageModels, imageModel, skills, session.imageModelId, session.skills, session.messages.length, settings?.lastModelId]);

  const persist = useCallback(async (s: ChatSession) => {
    if (!studio || !s.messages.length) return;
    const r = await studio.chat.sessionsSave(s);
    if (r && 'ok' in r && r.ok === false) toast(r.error, 'error');
    void refreshSessions(query);
  }, [refreshSessions, query, toast]);

  const update = (fn: (s: ChatSession) => ChatSession, save = true) => { const next = fn(sessionRef.current); sessionRef.current = next; setSession(next); if (save) void persist(next); return next; };

  const chooseImageModel = (id: string) => {
    const m = imageModels.find((x) => x.id === id) || null;
    const modelSkillIds = new Set(skills.filter((s) => s.kind === 'model').map((s) => s.id));
    update((s) => ({ ...s, imageModelId: id, skills: [...new Set([...s.skills.filter((x) => !modelSkillIds.has(x)), ...autoSkillIds(skills, m)])] }), false);
  };
  const toggleSkill = (id: string) => update((s) => ({ ...s, skills: s.skills.includes(id) ? s.skills.filter((x) => x !== id) : [...s.skills, id] }), false);

  const openSession = async (id: string) => {
    if (!studio || busy) return;
    const s = await studio.chat.sessionsGet(id);
    if (s) { setSession(s); setError(''); setStream(''); }
  };
  const newChat = () => { if (busy) return; setSession(blankSession('', session.imageModelId, session.skills)); setError(''); setStream(''); setPics([]); };
  const deleteSession = async (id: string) => {
    if (!studio || !window.confirm('Delete this chat?')) return;
    await studio.chat.sessionsRemove(id);
    if (session.id === id) newChat();
    void refreshSessions(query);
  };

  /* ------------------------------ attach pictures ------------------------------ */
  const addPictures = async (files: (File | string)[]) => {
    const out: string[] = [];
    for (const f of files.slice(0, 6 - pics.length)) {
      try { out.push(await shrink(typeof f === 'string' ? f : await fileToDataUrl(f))); } catch { toast('One picture could not be read.', 'error'); }
    }
    if (out.length) setPics((p) => [...p, ...out].slice(0, 6));
  };
  const pickPictures = async () => { if (!studio) return; const r = await studio.app.selectImages(); if (Array.isArray(r) && r.length) await addPictures(r.map((x) => x.dataUrl)); };
  const onPaste = (e: React.ClipboardEvent) => { const f = [...e.clipboardData.files].filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); void addPictures(f); } };
  const attachItem = async (it: GalleryItem | string) => {
    const id = typeof it === 'string' ? it : it.id;
    try { await addPictures([await urlToDataUrl(imageUrl(id, 'image'))]); composer.current?.focus(); toast('Picture attached. Tell me what to change.', 'ok'); } catch { toast('That picture could not be attached.', 'error'); }
  };
  const importSkillFiles = async (dt: DataTransfer) => {
    if (!studio) return;
    const items = await collectDropped(dt);
    if (!items.length) return;
    const r = await studio.chat.skillsImport(items);
    if (r && 'imported' in r && r.imported.length) { const l = await studio.chat.skillsList(); if (Array.isArray(l)) setSkills(l); toast(`Skill added: ${r.imported.map((x) => x.name).join(', ')}`, 'ok'); } else toast('That file is not a skill.', 'error');
  };
  const onDrop = (e: React.DragEvent) => {
    setDragOver(false);
    const internal = e.dataTransfer.getData(DRAG_ITEM);
    if (internal) { e.preventDefault(); void attachItem(internal); return; }
    const f = [...e.dataTransfer.files].filter((x) => x.type.startsWith('image/'));
    if (f.length) { e.preventDefault(); void addPictures(f); return; }
    if ([...e.dataTransfer.files].some((x) => isSkillLike(x.name))) { e.preventDefault(); void importSkillFiles(e.dataTransfer); }
  };
  const importSkillDialog = async () => {
    if (!studio) return;
    const r = await studio.chat.skillsImportDialog();
    if (r && 'imported' in r && r.imported.length) { const l = await studio.chat.skillsList(); if (Array.isArray(l)) setSkills(l); toast(`Skill added: ${r.imported.map((x) => x.name).join(', ')}`, 'ok'); setShowSkills(true); }
    else if (r && 'skipped' in r && r.skipped.length) toast(String(r.skipped[0]) || 'That file is not a skill.', 'error');
  };
  const openItems = async (ids: string[], index: number) => {
    if (!studio) return;
    lastResults.forEach((r) => known.current.set(r.id, r));
    if (ids.some((id) => !known.current.has(id))) { const r = await studio.gallery.list({ limit: 200 }); if (r && Array.isArray(r.items)) r.items.forEach((x) => known.current.set(x.id, x)); }
    const items = ids.map((id) => known.current.get(id)).filter((x): x is GalleryItem => Boolean(x));
    if (!items.length) { toast('That picture is no longer in the gallery.', 'info'); return; }
    setViewer({ items, index: Math.min(index, items.length - 1) });
  };
  const onPanelItems = useCallback((items: GalleryItem[]) => { items.forEach((x) => known.current.set(x.id, x)); }, []);

  /* ---------------------------------- sending ---------------------------------- */
  const stop = () => { if (reqRef.current && studio) void studio.chat.cancel(reqRef.current); };

  const send = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!studio || busy || (!text && !pics.length)) return;
    // Agent mode without a prompt model still works: your words go straight to the image model.
    const direct = mode === 'agent' && !chatModel;
    if (!chatModel && !direct) { setError('Choose or download a prompt (chat) model first.'); return; }
    if (direct && !imageModel) { setError('Choose an image model first (the model button in the message box).'); return; }
    setError('');
    const mine = myStyles.find((x) => x.name === style);
    const canEdit = Boolean(imageModel?.tasks.includes('edit'));
    const prev = sessionRef.current;
    const lastAssist = [...prev.messages].reverse().find((m) => m.role === 'assistant' && m.card);
    const prevResult = lastAssist?.results?.length ? lastAssist.results[lastAssist.results.length - 1] : '';
    const canRestyle = Boolean(imageModel?.tasks.includes('img2img'));
    // What to do with an attached picture: edit by instruction, restyle (image to image), or hand over to Create for area / expand.
    if (pics.length && (editKind === 'area' || editKind === 'expand')) {
      sendToCreate({ mode: 'img2img', kind: editKind, initImage: pics[0], params: { prompt: text } });
      setPage('create'); setPics([]); setInput('');
      toast(editKind === 'area' ? 'Opened Change an area in Create: paint the part to change, then press the button there.' : 'Opened Expand picture in Create: pick a side and how much to add.', 'info');
      return;
    }
    const kindNow: 'edit' | 'restyle' = editKind === 'restyle' || !canEdit ? 'restyle' : 'edit';
    const restyleNow = Boolean(pics.length && kindNow === 'restyle' && canRestyle);
    const editing: 'attached' | 'previous' | null = canEdit && kindNow === 'edit' && pics.length ? 'attached' : canEdit && !restyleNow && lastAssist?.card?.target === 'edit' && prevResult ? 'previous' : null;
    const notes = [style ? `(Style: ${mine ? mine.text : style})` : '', editing ? '' : paletteNote(palette)].filter(Boolean).join(' ');
    const styled = notes && text ? `${text}\n\n${notes}` : text;
    const userMsg: ChatMessage = { id: newId(), role: 'user', content: styled, createdAt: new Date().toISOString(), images: pics };
    const first = sessionRef.current.messages.length === 0;
    let cur = update((s) => ({ ...s, modelId: chatModel?.id || s.modelId, title: first ? (text || 'Picture').slice(0, 60) : s.title, messages: [...s.messages, userMsg] }));
    setInput(''); setPics([]); setStream('');
    if (direct) {
      const target: PromptCard['target'] = pics.length && editing === 'attached' ? 'edit' : 'create';
      const card: PromptCard = { title: (text || 'Picture').slice(0, 40), prompt: text || 'Improve this picture', negative: '', target, ...(restyleNow ? { restyle: restyleStrength } : {}) };
      const msg: ChatMessage = { id: newId(), role: 'assistant', content: pics.length && !editing && !restyleNow ? 'This image model can neither edit nor restyle pictures, so a new picture is drawn from your words.' : '', createdAt: new Date().toISOString(), images: [], card, ...(target === 'edit' || restyleNow ? { editFrom: 'attached' } : {}) };
      cur = update((s) => ({ ...s, messages: [...s.messages, msg] }));
      const why = blockReason(card, cur);
      if (why) toast(why, 'error'); else void runGenerate(card, msg.id, cur);
      return;
    }
    setBusy(true);
    if (!chatModel) return;
    // A prompt-upsampler model (e.g. the FLUX Klein "pup") only writes the finished caption and cannot follow the card format,
    // so it goes through the official upsampler request and the caption becomes the card that is drawn.
    const isUpsampler = chatModel.id === settings?.upsamplerModelId || Object.values(settings?.upsamplerByModel || {}).includes(chatModel.id);
    if (isUpsampler) {
      const reqUp = newId(); reqRef.current = reqUp;
      setLoadingModel(setup.runtime.state !== 'ready' || setup.runtime.modelId !== chatModel.id);
      try {
        const sz = shapeSize(cur);
        const pictures = editing === 'attached' ? userMsg.images : [];
        const r = await studio.chat.upsample({ reqId: reqUp, modelId: chatModel.id, prompt: text || 'Improve this picture', images: pictures, ...(sz ? { width: sz.width, height: sz.height } : {}) });
        setLoadingModel(false);
        if (!r.ok || !r.text) {
          if (r.aborted) return;
          const why = friendlyChatError(r.error || 'The prompt upsampler did not answer.');
          setError(why);
          update((x) => ({ ...x, messages: [...x.messages, { id: newId(), role: 'assistant', content: '', createdAt: new Date().toISOString(), images: [], error: why }] }));
          return;
        }
        const card: PromptCard = { title: (text || 'Picture').slice(0, 40), prompt: r.text, negative: '', target: editing ? 'edit' : 'create', ...(sz && !editing ? { width: sz.width, height: sz.height } : {}), ...(restyleNow ? { restyle: restyleStrength } : {}) };
        const msg: ChatMessage = { id: newId(), role: 'assistant', content: r.text, createdAt: new Date().toISOString(), images: [], card, ...(editing ? { editFrom: editing === 'attached' ? 'attached' : prevResult } : {}) };
        cur = update((x) => ({ ...x, messages: [...x.messages, msg] }));
        if (mode === 'agent' && autoMode && !blockReason(card, cur)) void runGenerate(card, msg.id, cur);
      } catch (e) {
        setLoadingModel(false);
        setError(friendlyChatError(e instanceof Error ? e.message : String(e)));
      } finally { setBusy(false); setStream(''); reqRef.current = ''; void setup.refresh(); }
      return;
    }
    const reqId = newId();
    reqRef.current = reqId;
    const canSee = chatModel.vision;
    const shapeNow = shapeSize(cur) ? { ratio: shape.ratio === 'auto' ? '' : shape.ratio, ...shapeSize(cur)!, count: shape.count } : null;
    const hasPics = cur.messages.some((m) => m.images.length > 0);
    const system = buildSystem({ model: imageModel, skills, chosen: cur.skills, extra: settings?.chatSystemPrompt, canSeePictures: canSee, hasPictures: hasPics, editing, ...(shapeNow ? { shape: shapeNow } : {}) });
    setLoadingModel(setup.runtime.state !== 'ready' || setup.runtime.modelId !== chatModel.id);
    try {
      const ctxTokens = settings?.chatCtx || 8192;
      const fit = fitToBudget(toApiMessages(system, cur.messages, canSee), Math.max(512, ctxTokens - (settings?.chatMaxTokens || 1024) - 128));
      if (fit.trimmed) toast(fit.fits ? 'Older messages and pictures were left out so the chat fits its memory.' : 'This message is bigger than the chat\'s memory. Raise "Context size" in the Prompt settings.', 'info');
      // Long lists need a long answer: give it the room the chat's memory allows (up to 16384 tokens).
      const want = askedCount(text);
      const wantTok = want >= 2 ? want * 95 + 400 : 0;
      const maxTok = wantTok ? Math.max(settings?.chatMaxTokens || 1536, Math.min(wantTok, Math.max(512, ctxTokens - estimateTokens(fit.messages) - 128), 16384)) : undefined;
      if (wantTok && maxTok && maxTok < wantTok) toast(`The chat has room for about ${Math.max(1, Math.floor((maxTok - 400) / 95))} prompts in one answer. Press "Keep writing" for the rest, or raise Context size in Prompt settings.`, 'info');
      const r = await studio.chat.complete({ reqId, modelId: chatModel.id, messages: fit.messages, ...(maxTok ? { maxTokens: maxTok } : {}) });
      setLoadingModel(false);
      if (r.aborted) {
        const partial = extractCard(extractList(streamRef.current).text).text;
        if (partial) cur = update((s) => ({ ...s, messages: [...s.messages, { id: newId(), role: 'assistant', content: `${partial}\n\n(stopped)`, createdAt: new Date().toISOString(), images: [] }] }));
      } else if (!r.ok) {
        const why = friendlyChatError(r.error || 'The chat model did not answer.');
        setError(why);
        cur = update((s) => ({ ...s, messages: [...s.messages, { id: newId(), role: 'assistant', content: '', createdAt: new Date().toISOString(), images: [], error: why }] }));
      } else {
        const L = extractList(r.text || '');
        const parsed = extractCard(L.text);
        const body = parsed.text;
        const card = parsed.card && editing ? { ...parsed.card, target: 'edit' as const, width: undefined, height: undefined } : parsed.card && restyleNow ? { ...parsed.card, target: 'create' as const, restyle: restyleStrength, width: undefined, height: undefined } : parsed.card;
        const msg: ChatMessage = { id: newId(), role: 'assistant', content: body, createdAt: new Date().toISOString(), images: [], ...(card ? { card } : {}), ...(L.list.length ? { list: L.list, listStart: L.start, listCut: L.open || r.finishReason === 'length' } : {}), ...(card && editing ? { editFrom: editing === 'attached' ? 'attached' : prevResult } : {}), ...(card && restyleNow && !editing ? { editFrom: 'attached' } : {}) };
        cur = update((s) => ({ ...s, messages: [...s.messages, msg] }));
        if (card && mode === 'agent' && autoMode && !blockReason(card, cur)) void runGenerate(card, msg.id, cur);
      }
    } catch (e) {
      setLoadingModel(false);
      setError(friendlyChatError(e instanceof Error ? e.message : String(e)));
    } finally { setBusy(false); setStream(''); reqRef.current = ''; void setup.refresh(); }
  };
  const dimOf = (u?: string) => (u ? dims.current.get(u) || null : null);
  const allPics = [...pics, ...session.messages.flatMap((m) => m.images)];
  useEffect(() => {
    let alive = true;
    allPics.slice(-8).forEach((u) => { if (dims.current.has(u)) return; const im = new Image(); im.onload = () => { if (!alive) return; dims.current.set(u, { width: im.naturalWidth, height: im.naturalHeight }); bump((n) => n + 1); }; im.src = u; });
    return () => { alive = false; };
  }, [pics, session.messages]); // eslint-disable-line react-hooks/exhaustive-deps
  const matchSize = dimOf(pics[0]);
  const shapeSize = (s: ChatSession): { width: number; height: number } | null => {
    const d = imageModel?.defaults; if (!d || shape.ratio === 'auto') return null;
    if (shape.ratio === 'match') { const m = dimOf(pics[0] || latestPics(s)[0]); return m ? sizeFor(m.width, m.height, d, shape.scale) : null; }
    const r = RATIOS.find((x) => x.id === shape.ratio); return r ? sizeFor(r.w, r.h, d, shape.scale) : null;
  };
  const streamRef = useRef('');
  streamRef.current = stream;

  /* ------------------------------ prompt card actions ------------------------------ */
  const latestPics = (s: ChatSession): string[] => { for (let i = s.messages.length - 1; i >= 0; i--) if (s.messages[i].role === 'user' && s.messages[i].images.length) return s.messages[i].images; return []; };

  const blockReason = (card: PromptCard, s: ChatSession): string => {
    if (!imageModel) return 'Choose an image model in the bar above.';
    if (!imgEngine?.hasEngine) return 'Install the image engine in Settings ▸ Environment first.';
    if (card.target === 'edit') {
      if (!imageModel.tasks.includes('edit')) return 'This image model cannot edit pictures. Choose an Edit model (for example Qwen-Image Edit).';
      if (!latestPics(s).length && !s.messages.some((m) => m.results?.length)) return 'Attach the picture to edit in your message first.';
    } else if (card.restyle != null) {
      if (!imageModel.tasks.includes('img2img')) return 'This image model has no image-to-image mode, so it cannot restyle a picture. Choose one that has it (see Models).';
      if (!latestPics(s).length && !s.messages.some((m) => m.results?.length)) return 'Attach the picture to restyle in your message first.';
    } else if (!imageModel.tasks.includes('txt2img')) return 'This image model cannot create pictures from text. Choose another one.';
    if (gen.running) return 'An image is already being drawn.';
    return '';
  };

  const paramsFor = (card: PromptCard, s: ChatSession, src: { urls: string[]; dim: { width: number; height: number } | null } = { urls: [], dim: null }): GenParams | null => {
    if (!imageModel) return null;
    const d = imageModel.defaults;
    const mine = effectiveParams(imageModel.id, d);   // the model's own Create-tab settings; the chat model's numbers are not used
    const edit = card.target === 'edit';
    const restyle = !edit && card.restyle != null && src.urls.length > 0;
    const pics2 = edit ? src.urls : [];
    // An edit keeps the shape of the picture being changed (unless a shape was chosen in the menu).
    const sz = shapeSize(s) || ((edit || restyle) && src.dim ? sizeFor(src.dim.width, src.dim.height, d, shape.scale) : null);
    return {
      mode: edit ? 'edit' : restyle ? 'img2img' : 'txt2img', prompt: card.prompt, negative: d.negativePrompt ? card.negative : '',
      width: sz?.width || (edit || restyle ? 0 : card.width) || d.width, height: sz?.height || (edit || restyle ? 0 : card.height) || d.height, steps: mine.steps, cfg: mine.cfg, sampler: mine.sampler, seed: keepSeed && lastSeed.current >= 0 ? lastSeed.current : -1, count: shape.count,
      ...(edit ? { refImages: pics2.slice(0, maxRefsFor(imageModel)) } : {}),
      ...(restyle ? { initImage: src.urls[0], strength: card.restyle } : {}),
    };
  };

  /** The picture(s) an edit works on: the one attached to the owner's message, or the earlier result being changed. */
  const editSource = async (msgId: string, s: ChatSession): Promise<{ urls: string[]; dim: { width: number; height: number } | null }> => {
    const idx = s.messages.findIndex((m) => m.id === msgId);
    const msg = s.messages[idx];
    let urls: string[] = [];
    if (msg?.editFrom && msg.editFrom !== 'attached') {
      try { urls = [await shrink(await urlToDataUrl(imageUrl(msg.editFrom, 'image')), 1536)]; } catch { urls = []; }
      const it = known.current.get(msg.editFrom);
      if (urls.length) return { urls, dim: it ? { width: it.width, height: it.height } : null };
    }
    for (let i = idx - 1; i >= 0 && !urls.length; i--) if (s.messages[i].role === 'user' && s.messages[i].images.length) urls = s.messages[i].images;
    if (!urls.length) {
      for (let i = idx - 1; i >= 0 && !urls.length; i--) { const r = s.messages[i].results; if (r?.length) { try { urls = [await shrink(await urlToDataUrl(imageUrl(r[r.length - 1], 'image')), 1536)]; } catch { urls = []; } } }
    }
    return { urls, dim: dimOf(urls[0]) };
  };

  const runGenerate = async (card: PromptCard, msgId: string, s: ChatSession = sessionRef.current) => {
    if (!imageModel) return;
    const needsPic = card.target === 'edit' || card.restyle != null;
    const src = needsPic ? await editSource(msgId, s) : undefined;
    if (needsPic && !src?.urls.length) { toast('There is no picture to work on. Attach one to your message.', 'error'); return; }
    const p = paramsFor(card, s, src);
    if (!p) return;
    genFor.current = msgId;
    await generate(imageModel.id, p);
  };
  // When the image finishes, attach it to the message that asked for it.
  useEffect(() => {
    if (!genFor.current || gen.running) return;
    if (lastResults.length) { const id = genFor.current; lastSeed.current = typeof lastResults[0].seed === 'number' ? lastResults[0].seed : -1; lastResults.forEach((r) => known.current.set(r.id, r)); genFor.current = ''; update((s) => ({ ...s, messages: s.messages.map((m) => (m.id === id ? { ...m, results: [...(m.results || []), ...lastResults.map((r) => r.id)] } : m)) })); }
    else if (gen.error) { genFor.current = ''; toast(gen.error, 'error'); }
  }, [gen.running, gen.error, lastResults]); // eslint-disable-line react-hooks/exhaustive-deps

  const varyBlocked = (): string => {
    if (!imageModel) return 'Choose an image model in the bar above.';
    if (!imgEngine?.hasEngine) return 'Install the image engine in Settings ▸ Environment first.';
    if (!imageModel.tasks.includes('img2img')) return 'This image model has no image-to-image mode. Choose one that has it (see Models).';
    if (gen.running) return 'An image is already being drawn.';
    return '';
  };
  const vary = async (card: PromptCard, msgId: string, results: string[], kind: 'subtle' | 'strong' | 'enhance') => {
    if (!imageModel) return;
    const id = results[results.length - 1];
    try {
      const init = await shrink(await urlToDataUrl(imageUrl(id, 'image')), 2048);
      const item = known.current.get(id);
      const w = item?.width || card.width || imageModel.defaults.width, h = item?.height || card.height || imageModel.defaults.height;
      const size = kind === 'enhance' ? enhanceSize(w, h) : { width: w, height: h };
      const d = imageModel.defaults;
      genFor.current = msgId;
      await generate(imageModel.id, { mode: 'img2img', prompt: kind === 'enhance' ? `${card.prompt}, highly detailed, sharp focus` : card.prompt, negative: d.negativePrompt ? card.negative : '', ...size, ...effectiveParams(imageModel.id, d), seed: -1, count: 1, strength: kind === 'subtle' ? 0.35 : kind === 'strong' ? 0.65 : 0.3, initImage: init });
    } catch { genFor.current = ''; toast('That picture could not be read for a new version.', 'error'); }
  };
  const downloadAll = async (ids: string[]) => {
    for (const id of ids) { try { const u = await urlToDataUrl(imageUrl(id, 'image')); const a = document.createElement('a'); a.href = u; a.download = `${id}.png`; a.click(); await new Promise((r) => setTimeout(r, 200)); } catch { toast('One picture could not be saved.', 'error'); } }
  };
  const toggleFav = async (id: string) => {
    if (!studio) return;
    const now = favs[id] ?? known.current.get(id)?.favorite ?? false;
    const ok = await studio.gallery.favorite({ id, value: !now });
    if (ok) setFavs((f) => ({ ...f, [id]: !now }));
  };
  const sendTo = (card: PromptCard, where: 'create' | 'thumbnail' | 'edit') => {
    const s = sessionRef.current;
    const d = imageModel?.defaults;
    if (where === 'thumbnail') { sendToDesign({ brief: card.prompt }); return; }
    const pics2 = latestPics(s);
    const sz = shapeSize(s);
    const edit = where === 'edit';
    if (edit && !pics2.length) { toast('Attach a picture to your message first, then send the prompt to Edit.', 'info'); }
    setCreateTab(edit ? 'i2i' : 't2i');
    sendToCreate({
      mode: edit ? 'edit' : 'txt2img', modelId: imageModel?.id,
      params: { prompt: card.prompt, negative: card.negative, width: sz?.width || card.width || d?.width, height: sz?.height || card.height || d?.height, ...(imageModel && d ? (({ steps, cfg }) => ({ steps, cfg }))(effectiveParams(imageModel.id, d)) : {}) },
      ...(edit && pics2.length ? { initImage: pics2[0], refImages: pics2.slice(1) } : {}),
    });
  };
  const editCard = (msgId: string, card: PromptCard) => update((s) => ({ ...s, messages: s.messages.map((m) => (m.id === msgId ? { ...m, card } : m)) }));

  /* ---------------------------------- runtime ---------------------------------- */
  const loadNow = async () => { if (!studio || !chatModel) return; setLoadingModel(true); const r = await studio.chat.load(chatModel.id); setLoadingModel(false); if (!r.ok && r.error) setError(r.error); await setup.refresh(); };
  const unloadNow = async () => { if (!studio) return; await studio.chat.unload(); await setup.refresh(); };
  const freeVram = async () => { if (!studio) return; const r = await studio.chat.freeVram(); if (!r.ok && r.error) toast(r.error, 'error'); else toast('Both models were unloaded. GPU memory is free.', 'ok'); await setup.refresh(); };

  if (!studio) {
    return <div className="h-full flex items-center justify-center p-6 text-sm text-dim" data-testid="prompt-page">The Prompt chat runs in the desktop app (it needs the local chat engine). Start it with "npm run electron:dev".</div>;
  }

  const slashMatch = /(^|\s)\/([^\s]*)$/.exec(input);
  const slashQuery = slashMatch ? slashMatch[2] : null;
  const stripSlash = () => setInput((v) => v.replace(/(^|\s)\/[^\s]*$/, '$1'));
  const slashAll: SlashItem[] = [
    { id: 'pictures', group: 'Add', label: 'Add pictures or files…', hint: 'png, jpg, webp', run: () => { stripSlash(); void pickPictures(); } },
    { id: 'gallery', group: 'Add', label: 'Add from gallery…', run: () => { stripSlash(); setPickerOpen(true); } },
    { id: 'skillfile', group: 'Add', label: 'Add a skill file…', hint: '.skill, SKILL.md', run: () => { stripSlash(); void importSkillDialog(); } },
    ...skills.map((sk): SlashItem => ({ id: `skill-${sk.id}`, group: 'Skills', label: sk.name, checked: session.skills.includes(sk.id), run: () => { stripSlash(); toggleSkill(sk.id); } })),
    ...saved.slice(0, 8).map((sp): SlashItem => ({ id: `saved-${sp.id}`, group: 'Saved prompts', label: sp.prompt.slice(0, 70), run: () => setInput(sp.prompt) })),
  ];
  const slashItems = slashQuery === null || slashOff ? [] : slashAll.filter((it) => it.label.toLowerCase().includes(slashQuery.toLowerCase()));
  const slashOpen = slashQuery !== null && !slashOff;
  const runSlash = (it: SlashItem) => { it.run(); setSlashOff(false); setSlashIdx(0); composer.current?.focus(); };
  const lastMsg = session.messages[session.messages.length - 1];
  const lastCardMsg = lastMsg && lastMsg.role === 'assistant' && lastMsg.card ? lastMsg : null;
  const rt = setup.runtime;
  const loadedHere = rt.state === 'ready' && chatModel && rt.modelId === chatModel.id;
  const skillCount = session.skills.filter((id) => skills.some((s) => s.id === id)).length;
  const useStarter = (st: Starter) => {
    setInput(st.text);
    const r = starterRatio(st); if (r) setShape((v) => ({ ...v, ratio: r }));
    if (st.pictures) { toast(st.pictures === 2 ? 'Add two pictures: they are image 1 and image 2.' : 'Add the picture to change.', 'info'); if (pics.length < st.pictures) void pickPictures(); }
    composer.current?.focus();
  };
  const examples = ['A YouTube thumbnail about learning Python in 30 days', 'A poster for a school science fair with the exact title "Science Fair 2027"', 'Make my picture look like a watercolor painting'];

  return (
    <div className="h-full flex" data-testid="prompt-page" onDragOver={(e) => { e.preventDefault(); if (!dragOver) setDragOver(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDragOver(false); }} onDrop={onDrop}>
      {sideOpen && (
        <aside className="relative shrink-0 border-r border-(color:--border-subtle) bg-[var(--bg-panel)] flex flex-col" style={{ width: chatsW.width }} aria-label="Chats" data-testid="chats-panel">
          <SideResizer w={chatsW} label="the chat list" testId="chats-resize" />
          <div className="p-3 space-y-2">
            <Button variant="primary" className="w-full" onClick={newChat} data-testid="new-chat"><Plus size={14} aria-hidden />New chat</Button>
            <div className="relative"><Search size={13} className="absolute left-2.5 top-2.5 text-faint" aria-hidden /><input className={`${inputCls} pl-8`} placeholder="Search chats" aria-label="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          </div>
          <ul className="grow overflow-auto px-2 pb-2 space-y-1" data-testid="chat-list">
            {sessions.map((s) => (
              <li key={s.id} className={`group rounded-[10px] px-2.5 py-2 text-xs cursor-pointer ${s.id === session.id ? 'bg-raised' : 'hover:bg-raised/60'}`}>
                <div className="flex items-center gap-1">
                  <button className="grow text-left min-w-0" onClick={() => void openSession(s.id)}><div className="font-semibold text-ink truncate">{s.title}</div><div className="text-faint truncate">{s.preview || `${s.count} messages`}</div></button>
                  <button aria-label={`Export ${s.title}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-faint hover:text-ink" onClick={() => void studio!.chat.sessionsExport(s.id)}><Download size={13} /></button>
                  <button aria-label={`Delete ${s.title}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-faint hover:text-[#FF5C70]" onClick={() => void deleteSession(s.id)}><Trash2 size={13} /></button>
                </div>
              </li>
            ))}
            {sessions.length === 0 && <li className="text-xs text-faint px-2 py-3">No saved chats yet.</li>}
          </ul>
        </aside>
      )}

      <div className="grow min-w-0 flex flex-col">
        {/* top bar */}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-(color:--border-subtle)">
          <button className="text-faint hover:text-ink" aria-label={sideOpen ? 'Hide chats' : 'Show chats'} aria-pressed={sideOpen} onClick={() => setSideOpen((v) => !v)}><MessageSquareText size={16} /></button>
          {chatModel && (loadedHere
            ? <IconButton label="Chat model loaded. Press to unload it and free memory" tone="good" onClick={() => void unloadNow()} disabled={busy} testId="unload-chat"><Power size={16} aria-hidden /></IconButton>
            : rt.state === 'loading' || loadingModel ? <IconButton label="Loading the chat model…" disabled><Loader2 size={16} className="animate-spin" aria-hidden /></IconButton>
              : <IconButton label="Load the chat model" onClick={() => void loadNow()} disabled={busy || !setup.engine?.hasEngine} testId="load-chat"><Play size={16} aria-hidden /></IconButton>)}
          <IconButton label="Free VRAM: unload the chat model and the image model" onClick={() => void freeVram()} disabled={busy || gen.running} testId="free-vram"><Cpu size={16} aria-hidden /></IconButton>
          <span className="grow" />
          <IconButton label={`Skills (${skillCount} on)`} onClick={() => setShowSkills((v) => !v)} expanded={showSkills} active={showSkills} badge={skillCount} testId="skills-button"><Sparkles size={16} aria-hidden /></IconButton>
          <div className="relative" ref={savedBox}>
            <IconButton label={`Saved prompts (${saved.length})`} onClick={() => setShowSaved((v) => !v)} expanded={showSaved} active={showSaved} badge={saved.length} testId="saved-button"><Star size={16} aria-hidden /></IconButton>
            {showSaved && (
              <div className="absolute right-0 top-full mt-1 z-30 w-[340px] max-h-[360px] overflow-auto rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-2 shadow-xl" data-testid="saved-list" role="dialog" aria-label="Saved prompts">
                {!saved.length && <div className="text-xs text-faint p-3">No saved prompts yet. Press "Save prompt" on any prompt card.</div>}
                {saved.map((sp) => (
                  <div key={sp.id} className="flex items-start gap-1 rounded-[10px] hover:bg-raised p-2">
                    <button className="grow text-left text-xs text-ink line-clamp-3" onClick={() => { setInput(sp.prompt); setShowSaved(false); composer.current?.focus(); }} title="Put this prompt in the message box">{sp.prompt}</button>
                    <button aria-label="Remove saved prompt" className="text-faint hover:text-[#FF5C70]" onClick={() => { const n = saved.filter((x) => x.id !== sp.id); setSaved(n); storeSaved(n); }}><X size={13} /></button>
                  </div>))}
              </div>)}
          </div>
          <IconButton label="Prompt settings" onClick={() => setShowSettings(true)} testId="settings-button"><Settings2 size={16} aria-hidden /></IconButton>
          <IconButton label={galleryOpen ? 'Hide gallery' : 'Show gallery'} onClick={() => setGalleryOpen((v) => !v)} pressed={galleryOpen} active={galleryOpen} testId="gallery-toggle"><PanelRight size={16} aria-hidden /></IconButton>
        </div>

        {showSkills && (
          <div className="px-4 py-2 border-b border-(color:--border-subtle) bg-[var(--bg-panel)] flex flex-wrap gap-1.5" data-testid="skills-bar" aria-label="Skills used in this chat">
            {skills.map((s) => { const on = session.skills.includes(s.id); return (
              <button key={s.id} aria-pressed={on} title={s.description} onClick={() => toggleSkill(s.id)} className={`px-2.5 py-1 rounded-full text-[11px] border ${on ? 'bg-brand/25 border-(color:--primary-blue) text-ink' : 'border-(color:--border-subtle) text-dim hover:text-ink'}`}>{s.name}</button>); })}
            {!skills.length && <span className="text-xs text-faint">No skills found. Add some in Settings ▸ Skills.</span>}
          </div>
        )}

        {/* body */}
        <div className="grow overflow-auto px-4 py-5" aria-live="polite">
          <div className="max-w-[820px] mx-auto space-y-5">
            {needsSetup && (
              <Card className="p-5 space-y-4" >
                <div><h2 className="text-base font-semibold text-ink">Set up the chat</h2><p className="text-xs text-dim mt-1">The chat needs two things on your computer: a small engine (llama.cpp) and a language model. Everything runs locally and offline after the downloads.</p></div>
                <div><div className="text-xs font-semibold text-ink mb-1.5">1. Chat engine</div><ChatEngineCard engine={setup.engine} progress={setup.engineProgress} refresh={setup.refresh} /></div>
                <div><div className="text-xs font-semibold text-ink mb-1.5">2. Chat model</div><p className="text-xs text-dim mb-2">{setup.ready.length ? 'A chat model is ready. Install the engine above, then start chatting.' : 'No chat model yet. Download a recommended one, or locate a .gguf file you already have, in Models ▸ Chat models.'}</p><Button size="sm" variant="primary" onClick={() => setPage('models')} data-testid="goto-chat-models">Open Models ▸ Chat models</Button></div>
              {imageModel && <div className="pt-1"><button type="button" data-testid="setup-use-agent" onClick={() => setMode('agent')} className="rounded-full border border-(color:--primary-blue)/70 px-4 h-9 text-xs font-semibold text-ink hover:bg-[#1B2A42]">Or draw without a chat model (Agent mode)</button></div>}
              </Card>
            )}
            {(!needsSetup || directOk) && !session.messages.length && (
              <div className="text-center py-10 space-y-3">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-brand/20 ring-1 ring-brand/50 flex items-center justify-center text-accent" aria-hidden><MessageSquareText size={22} /></div>
                <h2 className="text-lg font-semibold text-ink">What do you want to create?</h2>
                <p className="text-xs text-dim">Describe an idea, attach a picture, or paste a rough prompt. I write the prompt for {imageModel ? imageModel.name : 'your image model'} and you decide what to draw.</p>
                <StarterTiles tasks={imageModel?.tasks} hasImageModel={Boolean(imageModel)} onUse={useStarter} />
                <div className="flex flex-wrap justify-center gap-2">{examples.map((e) => <button key={e} className="px-3 py-1.5 rounded-full text-xs border border-(color:--border-subtle) text-dim hover:text-ink hover:bg-raised" onClick={() => setInput(e)}>{e}</button>)}</div>
              </div>
            )}
            {session.messages.map((m) => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : ''} data-testid={`msg-${m.role}`}>
                <div className={m.role === 'user' ? 'max-w-[85%] rounded-[16px] bg-raised px-4 py-2.5 space-y-2' : 'w-full space-y-2.5'}>
                  {m.images.length > 0 && <div className="flex flex-wrap gap-2">{m.images.map((u, i) => <button key={i} onClick={() => setBigPic(u)} aria-label="Open attached picture large" data-testid="attached-thumb"><img src={u} alt="Attached picture" className="h-24 rounded-[10px] hover:ring-2 hover:ring-(color:--primary-blue)" /></button>)}</div>}
                  {m.error ? <div className="text-sm text-[#FF5C70]" role="alert">{m.error}</div> : m.content && <MessageText text={m.content} />}
                  {m.list && m.list.length > 0 && <PromptListView prompts={m.list} start={m.listStart || 1} cut={Boolean(m.listCut)} disabled={busy}
                    onKeepWriting={() => void send(`Continue the prompt list from number ${(m.listStart || 1) + m.list!.length}. Same format, in a new prompt-list block. Do not repeat earlier prompts.`)}
                    onUse={(t) => { setInput(t); composer.current?.focus(); }} />}
                  {m.card && <PromptCardView card={m.card} results={m.results} autoMode={autoMode}
                    actions={{ plan: mode === 'plan', onAreaResult: (id) => setAreaPic(id), onUseAgent: () => { setMode('agent'); toast('Agent mode is on. Press Generate on the card.', 'ok'); }, canGenerate: blockReason(m.card, session), generating: gen.running && genFor.current === m.id, onGenerate: (c) => void runGenerate(c, m.id), onSend: sendTo, onChange: (c) => editCard(m.id, c), onVary: (c, k) => void vary(c, m.id, m.results || [], k), varyBlocked: varyBlocked(), onCompare: (a, b) => setCmp([a, b]), onDownloadAll: (ids) => void downloadAll(ids), onFavorite: (id) => void toggleFav(id), isFavorite: (id) => Boolean(favs[id] ?? known.current.get(id)?.favorite), onRedraw: (c) => void runGenerate(c, m.id), onSave: (c) => { const next = addSaved(saved, c.prompt, c.negative); if (next === saved) toast('Already saved.', 'info'); else { setSaved(next); storeSaved(next); toast('Prompt saved.', 'ok'); } }, onOpenResult: (ids, i) => void openItems(ids, i), onAskResult: (id) => void attachItem(id) }} />}
                  {gen.running && genFor.current === m.id && <div className="rounded-[12px] border border-(color:--border-subtle) p-3"><GenProgress gen={gen} onCancel={cancelGeneration} /></div>}
                </div>
              </div>
            ))}
            {busy && (
              <div className="space-y-2" data-testid="streaming">
                {loadingModel && !stream && <div className="text-xs text-dim">Loading the chat model{chatModel ? <> <b data-testid="chat-model-name">{chatModel.name}</b></> : ''} into memory… this can take a minute the first time.</div>}
                {stream && <MessageText text={extractCard(extractList(stream).text).text} />}
                {stream && extractList(stream).list.length > 0 && <div className="text-xs text-accent" role="status" data-testid="list-progress">Writing prompts… {extractList(stream).list.length} so far</div>}
                {!stream && !loadingModel && <div className="text-xs text-dim">{chatModel ? <><b data-testid="chat-model-name">{chatModel.name}</b> is </> : ''}thinking…</div>}
              </div>
            )}
            {error && !busy && <div className="text-xs text-[#FF5C70] rounded-[10px] border border-(color:--error)/30 p-3" role="alert">{error}</div>}
            <div ref={endRef} />
          </div>
        </div>

        {/* composer */}
        {(!needsSetup || directOk) && (
          <div className="px-4 pb-4 pt-2">
            <div className="max-w-[820px] mx-auto rounded-[28px] border border-(color:--border-subtle) bg-[var(--bg-panel)] px-4 pt-3 pb-3 space-y-2.5 shadow-lg" data-testid="composer">
              {lastCardMsg && !busy && (
                <div className="flex flex-wrap gap-1.5" data-testid="quick-refine" aria-label="Quick changes to the last prompt">
                  {QUICK_REFINE.map((q) => <button key={q.label} className="px-2.5 py-1 rounded-full text-[11px] border border-(color:--border-subtle) text-dim hover:text-ink hover:bg-raised" onClick={() => void send(q.text)}>{q.label}</button>)}
                </div>)}
              {pics.length > 0 && <div className="flex flex-wrap gap-2">{pics.map((u, i) => (
                <div key={i} className="relative"><button onClick={() => setBigPic(u)} aria-label={`Open attachment ${i + 1} large`}><img src={u} alt={`Attachment ${i + 1}`} className="h-16 rounded-[10px]" /></button>{pics.length > 1 && <span className="absolute left-1 bottom-1 rounded-full bg-black/75 px-1.5 text-[10px] font-semibold text-white pointer-events-none" data-testid="pic-number">Image {i + 1}</span>}<button className="absolute -top-1.5 -right-1.5 bg-[var(--bg-main)] rounded-full p-0.5 border border-(color:--border-subtle)" aria-label={`Remove attachment ${i + 1}`} onClick={() => setPics((p) => p.filter((_, j) => j !== i))}><X size={12} /></button></div>))}</div>}
              {pics.length > 1 && imageModel?.tasks.includes('edit') && editKind === 'edit' && maxRefsFor(imageModel) > 1 && <RefHelper count={pics.length} max={maxRefsFor(imageModel)} prompt={input} onPrompt={setInput} modelName={imageModel.name} />}
              {pics.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="What to do with the picture" data-testid="edit-kinds">
                  {([['edit', 'Edit by instruction', Boolean(imageModel?.tasks.includes('edit')), 'Change the picture by describing the change.'], ['restyle', 'Restyle', Boolean(imageModel?.tasks.includes('img2img')), 'Redraw the picture in a new look (image to image).'], ['area', 'Change an area', true, 'Opens Create: paint the part to change.'], ['expand', 'Expand picture', true, 'Opens Create: add more picture around the edges.']] as const).map(([id, label, ok, tip]) => {
                    const on = (editKind === id) || (id === 'restyle' && editKind === 'edit' && !imageModel?.tasks.includes('edit') && ok);
                    return <button key={id} type="button" role="radio" aria-checked={on} disabled={!ok} title={ok ? tip : 'This image model cannot do that.'} data-testid={`kind-${id}`} onClick={() => setEditKind(id)}
                      className={`h-8 rounded-full border px-3 text-xs font-semibold disabled:opacity-40 ${on ? 'border-[#36C8FF] bg-[#36C8FF]/15 text-[#36C8FF]' : 'border-line text-dim hover:text-ink'}`}>{label}</button>;
                  })}
                  {(editKind === 'restyle' || !imageModel?.tasks.includes('edit')) && imageModel?.tasks.includes('img2img') && (
                    <label className="flex items-center gap-2 text-[11px] text-dim">How much may change
                      <input type="range" min={0.2} max={0.95} step={0.05} value={restyleStrength} onChange={(e) => setRestyleStrength(Number(e.target.value))} className="w-28 accent-accent" data-testid="restyle-strength" aria-label="How much the picture may change" />
                      <span className="tabular-nums w-8">{Math.round(restyleStrength * 100)}%</span>
                    </label>
                  )}
                </div>
              )}
              {pics.length > 0 && chatModel?.vision && setup.runtime.state === 'ready' && setup.runtime.modelId === chatModel.id && !setup.runtime.vision && <div className="text-[11px] text-[#FFB547]" data-testid="vision-restart-note">The loaded chat engine was started without its picture reader. It restarts with the reader when you send this message (a few seconds).</div>}
              {pics.length > 0 && chatModel && !chatModel.vision && <div className="text-[11px] text-[#FFB547]">This chat model cannot read pictures. The picture is kept for the image model (Edit), but the assistant will not see it. Choose a model marked "sees pictures" to have it described.</div>}
              {pics.length > 0 && imageModel && !imageModel.tasks.includes('edit') && !imageModel.tasks.includes('img2img') && <div className="text-[11px] text-[#FFB547]">The image model "{imageModel.name}" cannot edit pictures, so a new picture would be drawn. Choose an Edit model (for example FLUX.2 klein or Qwen-Image Edit) in the top bar to change this picture.</div>}
              <div className="relative">
                {slashOpen && <SlashMenu items={slashItems} active={Math.min(slashIdx, Math.max(0, slashItems.length - 1))} query={slashQuery || ''} onPick={(it) => runSlash(it)} onHover={setSlashIdx} />}
                <textarea ref={composer} className="composer-input w-full bg-transparent outline-none resize-none text-[15px] text-ink placeholder:text-faint px-1 py-1 min-h-[52px] max-h-[220px]" placeholder={pics.length ? 'Tell me what to change in the picture…  (Enter to send · type / for more · drop pictures or skills here)' : 'Describe an idea or add a picture to edit it…  (Enter to send · type / for more · drop pictures or skills here)'} aria-label="Message" rows={2} dir="auto"
                  aria-controls={slashOpen ? 'slash-list' : undefined} aria-describedby={slashOpen ? 'slash-list' : undefined}
                  value={input} onChange={(e) => { setInput(e.target.value); setSlashIdx(0); setSlashOff(false); }} onPaste={onPaste}
                  onKeyDown={(e) => {
                    if (slashOpen && slashItems.length) {
                      if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIdx((i) => (i + 1) % slashItems.length); return; }
                      if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIdx((i) => (i - 1 + slashItems.length) % slashItems.length); return; }
                      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); runSlash(slashItems[Math.min(slashIdx, slashItems.length - 1)]); return; }
                    }
                    if (slashOpen && e.key === 'Escape') { e.preventDefault(); setSlashOff(true); return; }
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); }
                  }} />
              </div>
              <div className="composer-bar flex flex-wrap items-center gap-1.5">
                <PlusMenu disabled={busy} picsFull={pics.length >= 6} skillCount={skillCount}
                  onPictures={() => void pickPictures()} onSkillFiles={() => void importSkillDialog()} onChooseSkills={() => setShowSkills(true)} />
                <RatioMenu value={shape} onChange={setShape} modelName={imageModel?.name || 'no image model'} base={imageModel ? { width: imageModel.defaults.width, height: imageModel.defaults.height } : null} matchSize={matchSize} disabled={busy} />
                <StyleButton style={style} onStyle={setStyle} mine={myStyles} disabled={busy} onAdd={(n, t) => { const next = addMyStyle(myStyles, n, t); if (next === myStyles) { toast('Could not add that style (empty or the name already exists).', 'info'); return false; } setMyStyles(next); storeMyStyles(next); setStyle(n.trim().slice(0, 24)); return true; }} />
                <PaletteButton value={palette} onChange={setPalette} disabled={busy} />
                <TemplatesButton onUse={(t) => { setInput(t); composer.current?.focus(); }} disabled={busy} />
                <IconButton side="above" label={keepSeed ? 'Keep seed: on (same seed as the last picture)' : 'Keep seed: off'} onClick={() => setKeepSeed((v) => !v)} pressed={keepSeed} tone={keepSeed ? 'cyan' : 'plain'} testId="keep-seed">{keepSeed ? <CheckSquare size={17} aria-hidden /> : <SquareIcon size={17} aria-hidden />}</IconButton>
          <div className="relative" ref={modeBox}>
            <IconButton side="above" label={autoMode ? 'Generate: Automatic' : 'Generate: Ask first'} onClick={() => setShowMode((v) => !v)} expanded={showMode} tone={autoMode ? 'cyan' : 'plain'} testId="mode-button">{autoMode ? <Zap size={17} aria-hidden /> : <ShieldCheck size={17} aria-hidden />}</IconButton>
            {showMode && (
              <div className="absolute left-0 bottom-full mb-2 z-30 w-[300px] rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-2 shadow-xl space-y-1" role="radiogroup" aria-label="Generate from chat" data-testid="mode-menu">
                <button role="radio" aria-checked={!autoMode} className={`w-full text-left rounded-[10px] px-3 py-2 ${!autoMode ? 'bg-raised' : 'hover:bg-raised/60'}`} onClick={() => { void patchSettings({ chatAutoGenerate: 'ask' }); setShowMode(false); }} data-testid="mode-ask"><div className="text-xs font-semibold text-ink flex items-center gap-1.5"><ShieldCheck size={13} aria-hidden />Ask first</div><div className="text-[11px] text-faint">Nothing is drawn until you press Generate on the prompt card.</div></button>
                <button role="radio" aria-checked={autoMode} className={`w-full text-left rounded-[10px] px-3 py-2 ${autoMode ? 'bg-[#36C8FF]/15' : 'hover:bg-raised/60'}`} onClick={() => { void patchSettings({ chatAutoGenerate: 'auto' }); setShowMode(false); }} data-testid="mode-auto"><div className="text-xs font-semibold text-[#36C8FF] flex items-center gap-1.5"><Zap size={13} aria-hidden />Automatic (allow all)</div><div className="text-[11px] text-faint">Draws as soon as a prompt card is written.</div></button>
              </div>)}
          </div>
                {pics.length > 0 && chatModel?.vision && mode === 'plan' && <IconButton side="above" label="Describe the picture as a prompt" onClick={() => void send('Describe this picture, then write a prompt that would recreate it.')} disabled={busy} testId="describe-picture"><ScanText size={17} aria-hidden /></IconButton>}
                <span className="grow" />
                <button type="button" onClick={() => setChooserOpen(true)} data-testid="model-pill" aria-haspopup="dialog" title="Choose models"
                  aria-label={`Models. Prompt model: ${chatModel?.name || 'none'}. Image model: ${imageModel?.name || 'none'}. Press to change`}
                  className="inline-flex items-center gap-1.5 h-10 max-w-[240px] rounded-full border border-(color:--primary-blue)/70 bg-transparent px-4 text-xs font-semibold text-ink hover:bg-[#247BFF]/15"><span className="truncate">{mode === 'plan' ? (chatModel?.name || 'No prompt model') : (imageModel?.name || 'No image model')}</span><ChevronDown size={13} aria-hidden /></button>
                <div role="radiogroup" aria-label="Mode" className="inline-flex h-10 rounded-full border border-(color:--primary-blue)/70 overflow-hidden text-xs font-semibold" data-testid="mode-toggle">
                  <button role="radio" aria-checked={mode === 'plan'} onClick={() => setMode('plan')} className={`px-4 ${mode === 'plan' ? 'bg-[#36C8FF] text-[#080F1C]' : 'text-dim hover:text-ink'}`} data-testid="mode-plan" title="Plan: chat and write prompts only">Plan</button>
                  <button role="radio" aria-checked={mode === 'agent'} onClick={() => setMode('agent')} className={`px-4 ${mode === 'agent' ? 'bg-[#36C8FF] text-[#080F1C]' : 'text-dim hover:text-ink'}`} data-testid="mode-agent" title="Agent: write the instruction, then draw or edit the picture">Agent</button>
                </div>
                {busy ? <button type="button" onClick={stop} data-testid="stop" aria-label="Stop" title="Stop" className="w-11 h-11 rounded-full bg-[#FFB547] text-black inline-flex items-center justify-center"><Square size={16} aria-hidden /></button>
                  : <button type="button" onClick={() => void send()} disabled={!input.trim() && !pics.length} data-testid="send" aria-label="Send" title="Send" className="w-11 h-11 rounded-full bg-[#36C8FF] text-[#080F1C] inline-flex items-center justify-center disabled:opacity-35 hover:brightness-110"><ArrowUp size={20} aria-hidden /></button>}
              </div>
            </div>
            <div className="max-w-[820px] mx-auto text-[11px] text-faint mt-1.5 px-1">One model at a time: the chat model is unloaded while an image is drawn and loads again on your next message.</div>
          </div>
        )}
      </div>

      {galleryOpen && <GalleryPanel onOpen={(items, i) => setViewer({ items, index: i })} onAttach={(it) => void attachItem(it)} onItems={onPanelItems} width={galleryW} onWidth={changeGalleryW} />}
      {dragOver && <div className="pointer-events-none fixed inset-0 z-40 border-4 border-dashed border-(color:--primary-blue)/70 bg-[#247BFF]/10 flex items-center justify-center text-ink text-sm font-semibold" aria-hidden>Drop pictures to ask for changes · drop a skill file to add it</div>}
      <ModelChooser open={chooserOpen} onClose={() => setChooserOpen(false)} chat={ready.map((m) => ({ id: m.id, name: m.name, note: m.vision ? 'reads pictures' : undefined }))} image={imageModels.map((m) => ({ id: m.id, name: m.name }))} chatId={chatModel?.id || ''} imageId={imageModel?.id || ''}
        onSave={(c, i) => { if (c) update((s) => ({ ...s, modelId: c }), false); if (i && i !== session.imageModelId) chooseImageModel(i); }} />
      <GalleryPicker open={pickerOpen} onClose={() => setPickerOpen(false)} limit={Math.max(1, 6 - pics.length)} onPick={(items) => { void (async () => { for (const it of items) await attachItem(it); })(); }} />
      {viewer && <Lightbox items={viewer.items} index={viewer.index} onIndex={(i) => setViewer({ ...viewer, index: i })} onClose={() => setViewer(null)} onAskChat={(it) => void attachItem(it)} />}
      {cmp && <CompareView a={cmp[0]} b={cmp[1]} onClose={() => setCmp(null)} />}
      {bigPic && <PictureViewer src={bigPic} onClose={() => setBigPic(null)} onAsk={() => { void addPictures([bigPic]); composer.current?.focus(); }} onEdit={() => { setCreateTab('i2i'); sendToCreate({ mode: 'edit', modelId: imageModel?.id, initImage: bigPic, params: {} }); }} />}
      <AreaEditDialog pictureId={areaPic} onClose={() => setAreaPic(null)} model={imageModel || undefined} blocker={areaPic ? (!imageModel ? 'Choose an image model in the message box.' : !imgEngine?.hasEngine ? 'Install the image engine in Settings ▸ Environment first.' : !imageModel.tasks.includes('img2img') ? 'This image model cannot redraw part of a picture. Choose one with Image to Image.' : '') : ''} />
      <PromptSettings open={showSettings} onClose={() => setShowSettings(false)} setup={setup} skills={skills} setSkills={setSkills} />
    </div>
  );
};
