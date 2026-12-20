import React, { useState } from 'react';
import { studio } from '../../services/studio';
import { useStudio } from '../../state/StudioContext';
import { Button, Chip, Field, Modal, inputCls } from '../ui';
import { collectDropped } from '../../services/chat/skillDrop';
import type { useChatSetup } from '../../state/useChatSetup';
import type { ChatSkill } from '../../types/chat';

type Setup = ReturnType<typeof useChatSetup>;
const TABS = [['general', 'General'], ['skills', 'Skills']] as const;

export const PromptSettings: React.FC<{ open: boolean; onClose: () => void; setup: Setup; skills: ChatSkill[]; setSkills: (s: ChatSkill[]) => void }> = ({ open, onClose, setup, skills, setSkills }) => {
  const { settings, patchSettings, toast } = useStudio();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('general');
  const [dragOver, setDragOver] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [draft, setDraft] = useState<{ id?: string; name: string; description: string; families: string; body: string } | null>(null);
  if (!studio || !settings) return null;
  const api = studio.chat;
  const num = (k: 'chatCtx' | 'chatMaxTokens' | 'chatGpuLayers' | 'chatTemp' | 'chatTopP', label: string, hint: string, step = 1) => (
    <Field label={label} hint={hint}><input type="number" step={step} className={inputCls} value={settings[k]} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) void patchSettings({ [k]: v }); }} /></Field>
  );
  const showImport = (r: { ok: boolean; imported?: { name: string }[]; skipped?: string[]; skills?: ChatSkill[]; error?: string; canceled?: boolean }) => {
    if (r.canceled) return;
    if (r.skills) setSkills(r.skills);
    const n = r.imported?.length || 0;
    const lines = [n ? `Added ${n} skill${n > 1 ? 's' : ''}: ${(r.imported || []).map((x) => x.name).join(', ')}.` : 'Nothing was added.', ...(r.skipped || []).slice(0, 4)];
    setImportMsg(r.error || lines.join(' '));
    if (n) toast(`Added ${n} skill${n > 1 ? 's' : ''}.`, 'ok');
  };
  const onDropSkills = async (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    try { const items = await collectDropped(e.dataTransfer); if (!items.length) { setImportMsg('Drop .skill or .zip packages, SKILL.md files, or a folder of skills.'); return; } showImport(await api.skillsImport(items)); }
    catch (err) { setImportMsg(err instanceof Error ? err.message : String(err)); }
  };
  const saveSkill = async () => {
    if (!draft) return;
    const r = await api.skillsSave({ id: draft.id, name: draft.name, description: draft.description, families: draft.families.split(',').map((x) => x.trim()).filter(Boolean), body: draft.body });
    if (r && 'error' in r && r.error) { toast(r.error, 'error'); return; }
    setSkills(await api.skillsList()); setDraft(null); toast('Skill saved.', 'ok');
  };
  return (
    <Modal open={open} onClose={onClose} title="Prompt settings" wide>
      <div className="flex gap-1 mb-4" role="tablist" aria-label="Prompt settings sections">
        {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold ${tab === id ? 'bg-raised text-accent' : 'text-faint hover:text-ink'}`}>{label}</button>)}
      </div>

      {tab === 'general' && (
        <div className="space-y-4">
          <Field label="Generate from chat" hint="Ask first is the safeguard: nothing is drawn until you press Generate here. Automatic draws as soon as the assistant writes a prompt card.">
            <div className="flex gap-2">
              {(['ask', 'auto'] as const).map((m) => <Button key={m} size="sm" variant={settings.chatAutoGenerate === m ? 'primary' : 'ghost'} aria-pressed={settings.chatAutoGenerate === m} onClick={() => void patchSettings({ chatAutoGenerate: m })}>{m === 'ask' ? 'Ask first (recommended)' : 'Automatic'}</Button>)}
            </div>
          </Field>
          <Field label="Memory" hint="One model at a time unloads the chat model while an image is drawn, and the image model while you chat (like ComfyUI). Choose both only if you have plenty of GPU memory.">
            <div className="flex gap-2">
              {(['one', 'both'] as const).map((m) => <Button key={m} size="sm" variant={settings.chatMemory === m ? 'primary' : 'ghost'} aria-pressed={settings.chatMemory === m} onClick={() => void patchSettings({ chatMemory: m })}>{m === 'one' ? 'One model at a time (recommended)' : 'Keep both loaded'}</Button>)}
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {num('chatCtx', 'Context size', 'Tokens the chat remembers. Bigger needs more memory. 8192 is a good start.', 1024)}
            {num('chatMaxTokens', 'Longest answer', 'Maximum tokens in one answer.', 128)}
            {num('chatTemp', 'Creativity (temperature)', '0 = focused, 1+ = more varied.', 0.1)}
            {num('chatTopP', 'Top-p', 'Usually leave at 0.9.', 0.05)}
            {num('chatGpuLayers', 'GPU layers', '99 = everything on the GPU. Lower it if memory runs out; 0 = CPU only.', 1)}
          </div>
          <Field label="Your standing instructions" hint="Added to every chat (for example: always write prompts in English, brand colours, preferred style).">
            <textarea className={`${inputCls} min-h-[80px]`} defaultValue={settings.chatSystemPrompt} onBlur={(e) => void patchSettings({ chatSystemPrompt: e.target.value })} maxLength={4000} />
          </Field>
          <Field label="Chat sessions folder" hint={settings.chatSessionsPath || 'Default: inside the app data folder. Chats are saved as one .json file each.'}>
            <div className="flex gap-2"><Button size="sm" onClick={async () => { const p = await api.sessionsFolder(); if (p) { await patchSettings({ chatSessionsPath: p }); toast('Chats are now saved there. Older chats stay in the old folder.', 'ok'); } }}>Choose folder…</Button>
              <Button size="sm" onClick={() => void api.sessionsReveal()}>Open folder</Button>
              {settings.chatSessionsPath && <Button size="sm" onClick={() => void patchSettings({ chatSessionsPath: '' })}>Use default</Button>}</div>
          </Field>
          <Field label="Own llama-server" hint={settings.customLlamaPath || 'Not used. Install the chat engine in Settings ▸ Environment, or choose your own build.'}>
            <div className="flex gap-2"><Button size="sm" onClick={async () => { const r = await api.engineLocate(); if (r.ok) { await setup.refresh(); toast('Using your llama-server.', 'ok'); } else if (r.error) toast(r.error, 'error'); }}>Locate…</Button>
              {settings.customLlamaPath && <Button size="sm" onClick={async () => { await api.engineClearCustom(); await patchSettings({ customLlamaPath: '' }); await setup.refresh(); }}>Stop using it</Button>}</div>
          </Field>
        </div>
      )}

      {tab === 'skills' && (
        <div className="space-y-4">
          <p className="text-xs text-dim">A skill is a folder with a <code>SKILL.md</code> file: plain-text instructions the assistant follows. Skills are only read as text; nothing in them is ever run. Bundled skills are my own short summaries of each model's official page, with the source link and the date I read it.</p>
          <div role="button" tabIndex={0} data-testid="skill-dropzone" aria-label="Drop skills here. .skill or .zip packages, SKILL.md files, or whole folders. Or click to choose."
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(e) => void onDropSkills(e)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void api.skillsImportDialog().then(showImport); } }}
            onClick={() => void api.skillsImportDialog().then(showImport)}
            className={`rounded-[14px] border-2 border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${dragOver ? 'border-(color:--primary-blue) bg-brand/10' : 'border-(color:--border-subtle) hover:bg-raised/50'}`}>
            <div className="text-sm font-semibold text-ink">Drop skills here</div>
            <div className="text-xs text-dim mt-1">.skill or .zip packages, SKILL.md files, or whole folders. Or click to choose.</div>
          </div>
          {importMsg && <div className="text-xs text-dim" role="status" data-testid="skill-import-msg">{importMsg}</div>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={async () => { const r = await api.skillsAddFolder(); if (r.ok && r.skills) { setSkills(r.skills); toast(`Folder linked: ${r.skills.filter((s) => s.origin === 'folder').length} skill(s) found in your folders.`, 'ok'); } else if (r.error) toast(r.error, 'error'); }} title="Keep using a folder where it is, without copying">Link a skills folder…</Button>
            <Button size="sm" onClick={() => setDraft({ name: '', description: '', families: '', body: '' })}>Write a new skill</Button>
            <Button size="sm" onClick={() => void api.skillsReveal()}>Open my skills folder</Button>
          </div>
          {settings.skillsFolders.length > 0 && (
            <ul className="space-y-1">{settings.skillsFolders.map((f) => (
              <li key={f} className="flex items-center gap-2 text-xs"><span className="break-all text-dim grow">{f}</span>
                <Button size="sm" variant="danger" onClick={async () => { const r = await api.skillsRemoveFolder(f); setSkills(r.skills); await patchSettings({}); }}>Remove</Button></li>))}</ul>
          )}
          {draft && (
            <div className="rounded-[12px] border border-(color:--border-subtle) p-3 space-y-2" data-testid="skill-editor">
              <input className={inputCls} placeholder="Skill name" aria-label="Skill name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              <input className={inputCls} placeholder="What it is for (one line)" aria-label="Skill description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              <input className={inputCls} placeholder="Model families it belongs to, comma separated (optional): flux2, zimage" aria-label="Families" value={draft.families} onChange={(e) => setDraft({ ...draft, families: e.target.value })} />
              <textarea className={`${inputCls} min-h-[120px]`} placeholder="Instructions…" aria-label="Skill instructions" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
              <div className="flex gap-2"><Button size="sm" variant="primary" onClick={() => void saveSkill()}>Save skill</Button><Button size="sm" onClick={() => setDraft(null)}>Cancel</Button></div>
            </div>
          )}
          <ul className="space-y-1.5">
            {skills.map((s) => (
              <li key={s.id} className="rounded-[10px] bg-[var(--bg-main)] border border-(color:--border-subtle) px-3 py-2 text-xs space-y-1">
                <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-ink">{s.name}</span>
                  <Chip tone={s.origin === 'bundled' ? 'neutral' : 'accent'}>{s.origin === 'bundled' ? 'bundled' : s.origin === 'user' ? 'mine' : 'from folder'}</Chip>
                  {s.verified && <Chip tone={/official/i.test(s.verified) && !/not verified|NOT/i.test(s.verified) ? 'good' : 'warn'} title={s.verified}>{s.verified.length > 44 ? `${s.verified.slice(0, 44)}…` : s.verified}</Chip>}
                  <span className="grow" />
                  {s.origin === 'user' && <Button size="sm" onClick={() => setDraft({ id: s.id, name: s.name, description: s.description, families: s.families.join(', '), body: s.body })}>Edit</Button>}
                  <Button size="sm" variant="danger" data-testid="skill-remove" aria-label={`Remove skill ${s.name}`}
                    onClick={async () => {
                      if (s.origin === 'user') { if (window.confirm(`Remove skill "${s.name}"? Its folder is deleted from your skills folder.`)) { await api.skillsRemove(s.id); setSkills(await api.skillsList()); } }
                      else if (window.confirm(`Remove skill "${s.name}" from the list? ${s.origin === 'bundled' ? 'It is part of the app, so it is only hidden' : 'Its files stay where they are and are only hidden'}; Restore brings it back.`)) { setSkills(await api.skillsHide(s.id)); await patchSettings({}); }
                    }}>Remove</Button>
                </div>
                {s.description && <div className="text-dim">{s.description}</div>}
                {s.sources.map((u) => <button key={u} className="block text-accent hover:underline break-all text-left" onClick={() => void studio?.app.openExternal(u)}>{u}</button>)}
              </li>
            ))}
            {skills.length === 0 && <li className="text-xs text-dim">No skills found.</li>}
            {(settings.hiddenSkills?.length ?? 0) > 0 && (
              <li className="flex items-center gap-2 text-xs text-dim" data-testid="skills-removed"><span>{settings.hiddenSkills.length} removed skill{settings.hiddenSkills.length > 1 ? 's' : ''} hidden.</span>
                <Button size="sm" data-testid="skills-restore" onClick={async () => { setSkills(await api.skillsRestore()); await patchSettings({}); }}>Restore removed skills</Button></li>
            )}
          </ul>
        </div>
      )}

    </Modal>
  );
};
