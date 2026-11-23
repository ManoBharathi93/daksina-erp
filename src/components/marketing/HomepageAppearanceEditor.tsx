'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { PageHeading } from '@/components/workspace/WorkspaceUI';
import { defaultHomeTheme, homeThemePresets, homeThemeStyle, type HomeTheme } from '@/services/home-theme';

export function HomepageAppearanceEditor() {
  const [theme, setTheme] = useState<HomeTheme>(defaultHomeTheme);
  const [published, setPublished] = useState<HomeTheme>(defaultHomeTheme);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const frame = useRef<HTMLIFrameElement>(null);

  const paintPreview = useCallback(() => {
    const root = frame.current?.contentDocument?.querySelector<HTMLElement>('[data-home-theme]');
    if (!root) return;
    for (const [name, value] of Object.entries(homeThemeStyle(theme))) root.style.setProperty(name, String(value));
    root.dataset.mode = theme.mode;
  }, [theme]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/homepage-theme', { cache: 'no-store' }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load homepage appearance.');
      if (active) { setTheme(data.theme); setPublished(data.theme); }
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Could not load settings.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => { paintPreview(); }, [paintPreview]);

  async function publish() {
    setSaving(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/admin/homepage-theme', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(theme) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not publish appearance.');
      setPublished(data.theme);
      setMessage('Published. New visitors will see this homepage appearance.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not publish appearance.'); }
    finally { setSaving(false); }
  }

  const dirty = JSON.stringify(theme) !== JSON.stringify(published);
  return <AppShell>
    <PageHeading eyebrow="Administration" title="Homepage appearance" description="Choose the public website colors, preview them, then publish for visitors. Portal pages keep their own styling." />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {message && <p role="status" className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">{message}</p>}
    <div className="grid gap-6 xl:grid-cols-[350px_minmax(0,1fr)]">
      <section className="workspace-panel space-y-6 p-5" aria-label="Homepage color settings">
        <div><h2 className="text-lg font-semibold">Color templates</h2><p className="mt-1 text-sm text-zinc-500">Start with a design, then adjust either color below.</p></div>
        <div className="grid grid-cols-2 gap-2">{homeThemePresets.map(preset => <button type="button" key={preset.name} onClick={() => { setTheme({ background: preset.background, accent: preset.accent, mode: preset.mode }); setMessage(''); }} aria-pressed={theme.background === preset.background && theme.accent === preset.accent && theme.mode === preset.mode} className="rounded-lg border p-2 text-left text-xs transition hover:border-red-600 aria-pressed:border-red-600 aria-pressed:ring-1 aria-pressed:ring-red-600"><span className="mb-2 flex h-12 items-center justify-center rounded border" style={{ background: preset.background }}><span className="h-5 w-14 rounded" style={{ background: preset.accent }} /></span>{preset.name}</button>)}</div>
        <fieldset><legend className="mb-2 text-sm font-semibold">Default visitor mode</legend><div className="flex gap-2">{(['light', 'dark'] as const).map(mode => <button key={mode} type="button" aria-pressed={theme.mode === mode} onClick={() => setTheme(current => ({ ...current, mode }))} className="flex-1 rounded-lg border px-3 py-2 text-sm capitalize aria-pressed:border-red-600 aria-pressed:bg-red-50">{mode}</button>)}</div></fieldset>
        <div className="space-y-3"><label className="flex items-center justify-between gap-3 text-sm font-medium">Page color <input type="color" aria-label="Page color" value={theme.background} onChange={e => setTheme(current => ({ ...current, background: e.target.value }))} className="h-10 w-16 cursor-pointer" /></label><label className="flex items-center justify-between gap-3 text-sm font-medium">Accent color <input type="color" aria-label="Accent color" value={theme.accent} onChange={e => setTheme(current => ({ ...current, accent: e.target.value }))} className="h-10 w-16 cursor-pointer" /></label><p className="text-xs text-zinc-500">Choose any color. The preview updates before you publish.</p></div>
        <div className="flex gap-2"><button type="button" className="workspace-button flex-1" disabled={loading || saving || !dirty} onClick={publish}>{saving ? 'Publishing…' : 'Publish colors'}</button><button type="button" className="rounded-lg border px-3 text-sm" disabled={loading || saving || !dirty} onClick={() => setTheme(published)}>Undo</button></div>
      </section>
      <section className="workspace-panel min-w-0 overflow-hidden p-4" aria-label="Live homepage preview"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Live preview</h2><p className="text-xs text-zinc-500">Scroll to inspect every section. Preview changes are private until published.</p></div><a href="/" target="_blank" rel="noopener noreferrer" className="text-sm text-red-700 underline">Open published homepage ↗</a></div><iframe ref={frame} onLoad={paintPreview} title="Homepage appearance preview" src="/" className="h-[650px] w-full rounded-lg border bg-white" /></section>
    </div>
  </AppShell>;
}
