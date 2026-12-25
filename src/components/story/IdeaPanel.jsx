import React from 'react';
import { Sparkles, BookOpenText } from 'lucide-react';
import VoiceInput from './VoiceInput';
import {
  GenrePicker,
  ChapterLengthPicker,
  SettingInput,
  CharacterSection,
  PerspectivePicker,
  AudiencePicker,
  FormatPicker,
  LanguagePicker,
  StoryWorldSettings,
  ChapterDirectionSettings
} from './StoryConfig';

export default function IdeaPanel({
  idea,
  onIdeaChange,
  config,
  setConfig,
  characters,
  setCharacters,
  setting,
  setSetting,
  storySettings,
  setStorySettings,
  chapterSettings,
  setChapterSettings,
  status,
  error,
  onGenerate
}) {
  const busy = status === 'story' || status === 'regen';
  const minWords = Number(chapterSettings.wordMin) || 0;
  const maxWords = Number(chapterSettings.wordMax) || 0;
  const invalidCustomLength = chapterSettings.lengthMode === 'Custom' && (!minWords || !maxWords || maxWords <= minWords || minWords > 10000 || maxWords > 10000);
  const invalidCustomGenre = (chapterSettings.genre || []).includes('Custom') && !chapterSettings.customGenre?.trim();
  const steps = ['Story idea', 'Story settings', 'World settings', 'Characters', 'Entry settings', 'Generate'];

  return <form onSubmit={(e) => { e.preventDefault(); if (idea.trim() && !busy && !invalidCustomLength && !invalidCustomGenre) onGenerate(); }} className="space-y-5">
    <ol className="flex flex-wrap gap-x-3 gap-y-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8b887c]">
      {steps.map((step, index) => (
        <li key={step} className="flex items-center gap-1.5">
          <span className="w-4 h-4 rounded-full bg-[#e5e1d4] text-[#57654b] flex items-center justify-center text-[9px]">{index + 1}</span>
          {step}
          {index < steps.length - 1 && <span className="text-[#c9c5b8] ml-1.5">→</span>}
        </li>
      ))}
    </ol>

    <div>
      <label htmlFor="story-idea" className="block text-xs font-bold tracking-[0.18em] uppercase text-[#746e62] mb-1.5">Your story idea</label>
      <VoiceInput
        id="story-idea"
        value={idea}
        onChange={onIdeaChange}
        placeholder="Describe the story you want to create..."
        className="min-h-[190px] h-[190px] resize-y rounded-2xl border border-[#d7d0c3] bg-[#fffdf8] px-5 py-4 text-[16px] leading-relaxed text-[#22251f] placeholder:text-[#a7a094] focus:outline-none focus:ring-2 focus:ring-[#57654b]/40 focus:border-[#57654b] transition-shadow"
        buttonClassName="!right-4 !top-auto !bottom-4 !z-30 !h-10 !w-10 !border-[#354834] !bg-[#354834] !text-white !shadow-lg ring-2 ring-[#fffdf8] hover:!bg-[#253626]"
      />
      <p className="mt-1.5 text-sm text-[#847e70]">Describe your idea first. The controls below help the generator follow your creative decisions.</p>
    </div>

    {idea.trim().length > 0 && <div className="space-y-4">
      <section className="space-y-2">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#746e62] mb-1">Story settings</p>
          <p className="text-[11px] text-[#a7a094]">Apply to the entire story. Some settings allow multiple selections.</p>
        </div>
        <div className="grid grid-cols-1 gap-2.5">
          <PerspectivePicker value={config.perspective} onChange={v => setConfig({ ...config, perspective: v })} />
          <AudiencePicker value={config.audience} onChange={v => setConfig({ ...config, audience: v })} />
          <FormatPicker value={config.format} onChange={v => setConfig({ ...config, format: v })} />
          <LanguagePicker value={config.language} onChange={v => setConfig({ ...config, language: v })} />
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#746e62] mb-1">Setting / World</p>
          <p className="text-[11px] text-[#a7a094]">Describe the world first, then add rules and creative details.</p>
        </div>
        <SettingInput value={setting} onChange={setSetting} />
        <StoryWorldSettings value={storySettings} onChange={setStorySettings} />
      </section>

      <CharacterSection characters={characters} onChange={setCharacters} />

      <section className="space-y-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.18em] uppercase text-[#746e62] mb-1">Chapter settings</p>
          <p className="text-[11px] text-[#a7a094]">These settings apply to the next generated chapter or entry.</p>
        </div>
        <GenrePicker value={chapterSettings.genre} onChange={v => setChapterSettings({ ...chapterSettings, genre: v })} customGenre={chapterSettings.customGenre} onCustomGenreChange={v => setChapterSettings({ ...chapterSettings, customGenre: v })} />
        <ChapterLengthPicker
          mode={chapterSettings.lengthMode}
          onModeChange={v => setChapterSettings({ ...chapterSettings, lengthMode: v })}
          wordMin={chapterSettings.wordMin}
          wordMax={chapterSettings.wordMax}
          onRangeChange={(key, value) => setChapterSettings({ ...chapterSettings, [key === 'min' ? 'wordMin' : 'wordMax']: value })}
        />
        <ChapterDirectionSettings
          value={chapterSettings}
          onChange={v => setChapterSettings({ ...chapterSettings, ...v })}
        />
      </section>
    </div>}

    {error && <p role="alert" className="text-sm text-[#a34235] bg-[#f9eee9] rounded-xl p-3">{error}</p>}

    <button type="submit" disabled={busy || !idea.trim() || invalidCustomLength || invalidCustomGenre} className="w-full rounded-2xl bg-[#354834] text-white px-5 py-4 flex items-center justify-center gap-2 font-semibold hover:bg-[#253626] disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
      {busy
        ? <><Sparkles size={17} className="animate-pulse" />{status === 'story' ? 'Writing opening entry…' : 'Writing…'}</>
        : <><BookOpenText size={17} />Generate opening entry</>}
    </button>
  </form>;
}
