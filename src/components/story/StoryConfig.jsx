import React, { useMemo, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  GENRES,
  PERSPECTIVES,
  AUDIENCES,
  FORMATS,
  FORMAT_DESCRIPTIONS,
  LENGTH_OPTIONS,
  PLOT_STRUCTURES,
  LANGUAGE_CATALOG
} from './storyOptions';
import VoiceInput from './VoiceInput';

function Pick({ label, value, options, onChange, hint }) {
  return <label className="block rounded-xl border border-[#ddd8cb] bg-[#faf8f2] px-3.5 py-2.5">
    <span className="block text-[11px] font-semibold tracking-wide text-[#8b887c] mb-1 capitalize">{label}</span>
    <Select value={value || options[0]} onValueChange={onChange}>
      <SelectTrigger className="h-auto w-full border-0 bg-transparent p-0 shadow-none text-sm font-semibold text-[#2c342b] focus:ring-0 focus:ring-offset-0 [&>span]:line-clamp-1">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
      </SelectContent>
    </Select>
    {hint && <span className="block mt-1 text-[11px] text-[#8b887c]">{hint}</span>}
  </label>;
}

function MultiPick({ label, values, options, onChange, descriptions, hint, exclusiveOptions = ['Auto'] }) {
  const rawSelected = Array.isArray(values) ? values : values ? [values] : [];
  const selected = rawSelected.some(item => exclusiveOptions.includes(item))
    ? [rawSelected.find(item => exclusiveOptions.includes(item))]
    : rawSelected;
  const toggle = (option) => {
    let next;
    if (exclusiveOptions.includes(option)) {
      next = selected.includes(option) ? [] : [option];
    } else if (selected.some(item => exclusiveOptions.includes(item))) {
      return;
    } else {
      next = selected.includes(option) ? selected.filter(item => item !== option) : [...selected, option];
    }
    onChange(next);
  };

  return <div className="rounded-xl border border-[#ddd8cb] bg-[#faf8f2] px-3.5 py-3">
    <div className="flex items-center justify-between gap-2 mb-2">
      <span className="text-[11px] font-semibold tracking-wide text-[#8b887c] capitalize">{label}</span>
      <span className="text-[10px] text-[#969183]">{selected.length} selected</span>
    </div>
    <div className="flex flex-wrap gap-1.5">
      {options.map(option => {
        const active = selected.includes(option);
        const blocked = selected.some(item => exclusiveOptions.includes(item)) && !active;
        return <button
          key={option}
          type="button"
          disabled={blocked}
          aria-pressed={active}
          onClick={() => toggle(option)}
          className={`rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${active ? 'border-[#57654b] bg-[#e8ecdf] text-[#354834]' : blocked ? 'cursor-not-allowed border-[#e8e4da] bg-[#f1efe9] text-[#b5b0a5]' : 'border-[#ded9cc] bg-white text-[#716d62] hover:border-[#aeb7a1]'}`}
        >
          {active ? '✓ ' : '+ '}{option}
        </button>;
      })}
    </div>
    {descriptions && <details className="mt-3 rounded-lg border border-[#e4e0d4] bg-white px-3 py-2">
      <summary className="cursor-pointer text-[11px] font-semibold text-[#57654b]">How each story format should be written</summary>
      <div className="mt-2 space-y-2.5">
        {options.filter(option => option !== 'Auto').map(option => (
          <div key={option} className="border-t border-[#eeeae1] pt-2 first:border-0 first:pt-0">
            <p className="text-[11px] font-bold text-[#3c4436]">{option}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#777365]">{descriptions[option]}</p>
          </div>
        ))}
      </div>
    </details>}
    {hint && <p className="mt-2 text-[11px] text-[#8b887c]">{hint}</p>}
  </div>;
}

function TextInput({ label, hint, value, onChange, placeholder, type = 'text', voice = type !== 'number', min, max }) {
  return <label className="block">
    <span className="block text-[11px] font-semibold tracking-wide text-[#8b887c] mb-1.5 capitalize">{label}</span>
    {voice ? (
      <VoiceInput
        value={value ?? ''}
        onChange={onChange}
        placeholder={placeholder}
        multiline={false}
        type={type}
        className="w-full rounded-xl border border-[#d7d0c3] bg-[#fffdf8] px-3.5 py-2.5 text-sm text-[#2c342b] placeholder:text-[#a7a094] focus:outline-none focus:ring-1 focus:ring-[#57654b]/40"
      />
    ) : (
      <input
        type={type}
        value={value ?? ''}
        min={min}
        max={max}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-[#d7d0c3] bg-[#fffdf8] px-3.5 py-2.5 text-sm text-[#2c342b] placeholder:text-[#a7a094] focus:outline-none focus:ring-1 focus:ring-[#57654b]/40"
      />
    )}
    {hint && <span className="block mt-1 text-[11px] text-[#8b887c]">{hint}</span>}
  </label>;
}

function TextAreaInput({ label, hint, value, onChange, placeholder, rows = 3 }) {
  return <label className="block">
    <span className="block text-[11px] font-semibold tracking-wide text-[#8b887c] mb-1.5">{label}</span>
    <VoiceInput
      value={value ?? ''}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      className="w-full resize-y rounded-xl border border-[#d7d0c3] bg-[#fffdf8] px-3.5 py-2.5 text-sm leading-relaxed text-[#2c342b] placeholder:text-[#a7a094] focus:outline-none focus:ring-1 focus:ring-[#57654b]/40"
    />
    {hint && <span className="block mt-1 text-[11px] text-[#8b887c]">{hint}</span>}
  </label>;
}

// ---- Story-level settings ----

export function PerspectivePicker({ value, onChange }) {
  return <Pick label="Narrative perspective" value={value} options={PERSPECTIVES} onChange={onChange} hint="First person uses I; second person addresses you; third person uses character names and he/she/they. Third person defaults to a limited viewpoint unless your custom instructions request omniscient narration." />;
}

export function AudiencePicker({ value, onChange }) {
  return <MultiPick label="Audience" values={value} options={AUDIENCES} onChange={onChange} exclusiveOptions={['Auto', 'All ages']} hint="Combine specific audience groups. Auto and All ages are exclusive and cannot be combined with another audience." />;
}

export function FormatPicker({ value, onChange }) {
  return <MultiPick label="Story format" values={value} options={FORMATS} onChange={onChange} descriptions={FORMAT_DESCRIPTIONS} exclusiveOptions={['Auto']} hint="Select one main format or combine compatible formats. Auto is exclusive. The first selected format is the primary structure." />;
}

export function LanguagePicker({ value, onChange }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const selected = value || 'Auto';
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return LANGUAGE_CATALOG.slice(0, 40);
    return LANGUAGE_CATALOG.filter(language => language.name.toLocaleLowerCase().includes(needle) || language.code.includes(needle)).slice(0, 40);
  }, [query]);
  const choose = language => { onChange(language); setQuery(''); setOpen(false); };
  return <div className="relative rounded-xl border border-[#ddd8cb] bg-[#faf8f2] px-3.5 py-2.5">
    <label className="block"><span className="mb-1 block text-[11px] font-semibold tracking-wide text-[#8b887c]">Output language</span>
      <input role="combobox" aria-expanded={open} aria-controls="story-language-options" value={open ? query : selected}
        onFocus={() => { setQuery(selected === 'Auto' ? '' : selected); setOpen(true); }}
        onChange={event => { setQuery(event.target.value); setOpen(true); }}
        onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
        placeholder="Search 7,700+ languages by name or ISO code..."
        className="w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#2c342b] outline-none placeholder:text-[#a7a094]" />
    </label>
    {open && <div id="story-language-options" role="listbox" className="absolute left-0 right-0 top-full z-50 mt-2 max-h-64 overflow-y-auto rounded-xl border border-[#d7d0c3] bg-white p-1.5 shadow-xl">
      {(!query.trim() || 'auto'.includes(query.trim().toLocaleLowerCase())) && <button type="button" role="option" aria-selected={selected === 'Auto'} onClick={() => choose('Auto')} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-[#eef0e8]"><span>Auto</span><span className="text-[10px] text-[#8b887c]">Let the generator choose</span></button>}
      {filtered.map(language => <button type="button" role="option" aria-selected={selected === language.name} key={language.code} onClick={() => choose(language.name)} className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-[#2c342b] hover:bg-[#eef0e8]"><span>{language.name}</span><span className="ml-3 text-[10px] uppercase text-[#8b887c]">{language.code}</span></button>)}
      {filtered.length === 0 && <p className="px-3 py-3 text-xs text-[#8b887c]">No matching language found. Try another name or ISO 639-3 code.</p>}
      {filtered.length === 40 && <p className="px-3 py-2 text-[10px] text-[#8b887c]">Showing the first 40 matches. Refine your search.</p>}
    </div>}
    <p className="mt-1 text-[10px] text-[#8b887c]">Search the ISO 639-3 catalogue of living, historical, extinct, and constructed languages.</p>
  </div>;
}

export function GenrePicker({ value, onChange, customGenre, onCustomGenreChange }) {
  const selected = Array.isArray(value) ? value : value ? [value] : [];
  return <div className="space-y-2">
    <MultiPick label="Genre" values={value} options={GENRES} onChange={onChange} exclusiveOptions={['Auto', 'Custom']} hint="Select multiple genres to blend them. Auto and Custom are exclusive selections." />
    {selected.includes('Custom') && <TextInput label="Custom genre" value={customGenre} onChange={onCustomGenreChange} placeholder="Describe your custom genre or subgenre..." voice />}
  </div>;
}

export function ChapterLengthPicker({ mode, onModeChange, wordMin, wordMax, onRangeChange }) {
  const min = Number(wordMin) || 0;
  const max = Number(wordMax) || 0;
  const invalid = mode === 'Custom' && (!min || !max || max <= min || min > 10000 || max > 10000);

  return <div className="rounded-xl border border-[#ddd8cb] bg-[#faf8f2] px-3.5 py-2.5 space-y-2.5">
    <label className="block">
      <span className="block text-[11px] font-semibold tracking-wide text-[#8b887c] mb-1">Chapter length</span>
      <Select value={mode} onValueChange={onModeChange}>
        <SelectTrigger className="h-auto w-full border-0 bg-transparent p-0 shadow-none text-sm font-semibold text-[#2c342b] focus:ring-0 focus:ring-offset-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LENGTH_OPTIONS.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    </label>
    {mode === 'Custom' && <div className="grid grid-cols-2 gap-2">
      <TextInput label="Min words" type="number" min={1} max={10000} value={wordMin} onChange={v => onRangeChange('min', v)} placeholder="e.g. 1500" />
      <TextInput label="Max words" type="number" min={1} max={10000} value={wordMax} onChange={v => onRangeChange('max', v)} placeholder="e.g. 3000" />
    </div>}
    {mode === 'Custom' && <p className={`text-[11px] ${invalid ? 'text-[#a34235]' : 'text-[#8b887c]'}`}>
      {invalid ? 'Maximum must be greater than minimum. Each value must be 10,000 words or less.' : 'Set a minimum and a larger maximum. Maximum supported value: 10,000 words.'}
    </p>}
  </div>;
}

export function SettingInput({ value, onChange }) {
  return <TextAreaInput
    label="Setting / World description"
    hint="Describe where and when the story takes place, including the world, geography, era, society, technology or magic."
    value={value}
    onChange={onChange}
    placeholder="e.g. A port town beneath a permanent twilight sky, in a distant age of steam..."
    rows={4}
  />;
}

export function StoryWorldSettings({ value = {}, onChange }) {
  const update = (key, next) => onChange({ ...value, [key]: next });
  return <section className="space-y-3 rounded-2xl border border-[#ddd8cb] bg-[#f7f5ee] p-4">
    <div>
      <h3 className="text-sm font-bold text-[#3c4436]">World and story direction</h3>
      <p className="mt-1 text-[11px] text-[#8b887c]">Optional controls that guide the whole story and stay active in every chapter.</p>
    </div>
    <TextAreaInput label="Time and atmosphere" value={value.timeAtmosphere} onChange={v => update('timeAtmosphere', v)} placeholder="Time of day, seasons, weather, lighting, mood, and how the environment should feel..." />
    <TextAreaInput label="World consistency rules" value={value.worldRules} onChange={v => update('worldRules', v)} placeholder="Rules that must never be broken: social rules, physics, magic limits, daily routines, geography, technology..." />
    <TextAreaInput label="Worldbuilding details" value={value.worldDetails} onChange={v => update('worldDetails', v)} placeholder="Culture, history, communities, laws, technology, transportation, economy, customs, and everyday life..." />
    <div className="grid sm:grid-cols-2 gap-3">
      <Pick label="Narrative tense" value={value.narrativeTense || 'Auto'} options={['Auto', 'Past tense', 'Present tense']} onChange={v => update('narrativeTense', v)} />
      <Pick label="Plot structure" value={value.plotStructure || 'Auto'} options={PLOT_STRUCTURES} onChange={v => update('plotStructure', v)} />
    </div>
    <div className="grid sm:grid-cols-2 gap-3">
      <TextAreaInput label="Themes and motifs" value={value.themes} onChange={v => update('themes', v)} placeholder="Family, freedom, trust, identity, loss, belonging..." rows={2} />
      <TextAreaInput label="Overall tone and mood" value={value.tone} onChange={v => update('tone', v)} placeholder="Hopeful, tense, humorous, melancholic, eerie..." rows={2} />
      <TextAreaInput label="Narrative / prose style" value={value.proseStyle} onChange={v => update('proseStyle', v)} placeholder="Lyrical, cinematic, minimal, descriptive, conversational..." rows={2} />
      <TextAreaInput label="Story pacing" value={value.pacing} onChange={v => update('pacing', v)} placeholder="Slow-burn, fast-paced, alternating, gradual escalation..." rows={2} />
    </div>
    <TextAreaInput label="Content boundaries and preferences" value={value.contentBoundaries} onChange={v => update('contentBoundaries', v)} placeholder="What to include, avoid, keep off-page, or handle gently..." />
    <TextAreaInput label="Custom story instructions" value={value.customInstructions} onChange={v => update('customInstructions', v)} placeholder="Any other rules or preferences the generator must follow..." />
  </section>;
}

export function CharacterSection({ characters, onChange }) {
  const addCharacter = () => onChange([
    ...characters,
    { name: '', age: '', role: '', personality: '', traits: '', relationships: '', description: '' }
  ]);
  const update = (i, key, v) => onChange(characters.map((c, idx) => idx === i ? { ...c, [key]: v } : c));
  const remove = (i) => onChange(characters.filter((_, idx) => idx !== i));

  return <div className="rounded-xl border border-[#ddd8cb] bg-[#faf8f2] px-4 py-3.5">
    <div className="flex items-center justify-between">
      <span className="text-[11px] font-semibold tracking-wide text-[#8b887c]">Character development</span>
      <button type="button" onClick={addCharacter} className="text-xs font-semibold text-[#57654b] hover:text-[#354834]">
        {characters.length === 0 ? 'Add a character' : '+ Add another'}
      </button>
    </div>
    {characters.length === 0 ? (
      <p className="mt-2 text-[11px] text-[#8b887c]">Optional — add names, ages, roles, personalities, traits, relationships and descriptions to keep characters consistent.</p>
    ) : (
      <div className="mt-3 space-y-3">
        {characters.map((c, i) => (
          <div key={i} className="rounded-lg bg-white border border-[#e4e0d4] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-[#3c4436]">Character {i + 1}</span>
              <button type="button" onClick={() => remove(i)} className="text-[11px] font-semibold text-[#a34235] hover:underline">Remove</button>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              <TextInput label="Name" value={c.name} onChange={v => update(i, 'name', v)} placeholder="e.g. Eira" voice />
              <TextInput label="Age" value={c.age || ''} onChange={v => update(i, 'age', v)} placeholder="e.g. 12 or 35" />
              <TextInput label="Role" value={c.role} onChange={v => update(i, 'role', v)} placeholder="e.g. The lighthouse keeper" voice />
              <TextInput label="Personality" value={c.personality} onChange={v => update(i, 'personality', v)} placeholder="e.g. Quiet, stubborn, gentle" voice />
              <TextInput label="Key traits" value={c.traits} onChange={v => update(i, 'traits', v)} placeholder="e.g. Fearless, truthful" voice />
              <TextInput label="Relationships" value={c.relationships || ''} onChange={v => update(i, 'relationships', v)} placeholder="e.g. Eira's estranged sister" voice />
              <div className="sm:col-span-2">
                <TextAreaInput label="Additional description (optional)" value={c.description} onChange={v => update(i, 'description', v)} placeholder="Appearance, background, habits, motivations, abilities, or anything else that defines them..." />
              </div>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>;
}


export function ChapterDirectionSettings({ value = {}, onChange }) {
  const update = (key, next) => onChange({ ...value, [key]: next });
  return <section className="space-y-3 rounded-2xl border border-[#ddd8cb] bg-[#f7f5ee] p-4">
    <div>
      <h3 className="text-sm font-bold text-[#3c4436]">Chapter-specific direction</h3>
      <p className="mt-1 text-[11px] text-[#8b887c]">These controls apply to the chapter being generated, not every chapter in the story.</p>
    </div>
    <div className="grid sm:grid-cols-2 gap-3">
      <TextAreaInput label="Chapter tone" value={value.tone} onChange={v => update('tone', v)} placeholder="Tense, hopeful, funny, unsettling..." rows={2} />
      <TextAreaInput label="Chapter pacing" value={value.pacing} onChange={v => update('pacing', v)} placeholder="Slow build, fast action, alternating..." rows={2} />
      <TextAreaInput label="Ending preference" value={value.ending} onChange={v => update('ending', v)} placeholder="Cliffhanger, reveal, emotional resolution, quiet transition..." rows={2} />
      <TextAreaInput label="Scene focus" value={value.sceneFocus} onChange={v => update('sceneFocus', v)} placeholder="Which character, conflict, location, or event should receive attention?" rows={2} />
    </div>
    <TextAreaInput label="Chapter instructions" value={value.instructions} onChange={v => update('instructions', v)} placeholder="Specific events, dialogue beats, details to include, or things the generator must not change..." />
  </section>;
}
