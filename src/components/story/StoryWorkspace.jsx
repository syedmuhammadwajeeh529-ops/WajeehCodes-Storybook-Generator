import React from 'react';
import { Sparkles as SparklesIcon } from 'lucide-react';
import IdeaPanel from './IdeaPanel';
import StoryReader from './StoryReader';
import { RefreshCw, Sparkles, WandSparkles } from 'lucide-react';

export default function StoryWorkspace(s) {
  // Give the new-story form the full available width.
  // Keep the two-column layout when an existing book is open.
  const workspaceClass = s.book
    ? 'grid lg:grid-cols-[minmax(320px,470px)_minmax(0,1fr)] gap-10 lg:gap-16 items-start'
    : 'grid grid-cols-1 gap-10 items-start';

  return (
    <section
      aria-label="Story workspace"
      className={workspaceClass}
    >
      <div className="space-y-6 min-w-0 w-full">
        {!s.book && (
          <>
            <div>
              <span className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] uppercase text-[#7864bd]">
                <SparklesIcon size={14} />
                The story starts here
              </span>

              <h1 className="font-serif text-4xl sm:text-5xl leading-[1.08] tracking-tight mt-4 text-[#28304b]">
                Every idea
                <br />
                <em className="font-normal text-[#7864bd]">
                  has a story.
                </em>
              </h1>

              <p className="text-[#6f7082] leading-relaxed mt-4 max-w-sm">
                Configure your characters, world and settings, then write
                your opening chapter.
              </p>
            </div>

            <section className="rounded-[1.5rem] border border-[#e2deed] bg-gradient-to-br from-[#fbf9ff] to-[#f3effb] p-4 sm:p-5 space-y-3" aria-label="AI story ideas">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#7864bd]">
                    <Sparkles size={13} /> AI story inspiration
                  </div>
                  <h2 className="mt-1 font-serif text-xl text-[#34304d]">Pick a spark. Build a whole world.</h2>
                  <p className="mt-1 text-xs text-[#817b91]">Three fresh ideas, ready to become a complete story configuration.</p>
                </div>
                <button type="button" onClick={s.generateStoryIdeas} disabled={s.storyIdeasLoading || Boolean(s.applyingIdeaId)} className="inline-flex items-center gap-2 rounded-xl border border-[#d9d1ec] bg-white px-3 py-2 text-xs font-semibold text-[#5b4b91] hover:bg-[#f8f5ff] disabled:opacity-50">
                  <RefreshCw size={13} className={s.storyIdeasLoading ? 'animate-spin' : ''} /> Refresh ideas
                </button>
              </div>
              {s.storyIdeasLoading ? (
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {[1, 2, 3].map((item) => <div key={item} className="min-h-28 rounded-xl border border-[#e6e0f0] bg-white/80 p-3 animate-pulse"><div className="h-3 w-2/3 rounded bg-[#eee9f7]" /><div className="mt-3 h-2 w-full rounded bg-[#f1edf7]" /><div className="mt-2 h-2 w-5/6 rounded bg-[#f1edf7]" /><div className="mt-2 h-2 w-4/6 rounded bg-[#f1edf7]" /></div>)}
                </div>
              ) : s.storyIdeas.length ? (
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {s.storyIdeas.map((item) => (
                    <button key={item.id} type="button" onClick={() => s.applyStoryIdea(item)} disabled={Boolean(s.applyingIdeaId)} className="group min-w-0 rounded-xl border border-[#e4deef] bg-white p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-[#b9acd9] hover:shadow-md disabled:cursor-wait disabled:opacity-60">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-bold tracking-[0.14em] text-[#a49ab9]">{String(Number(item.id.split('-')[1])).padStart(2, '0')}</span>
                        <span className="rounded-full bg-[#f1edf8] px-2 py-0.5 text-[9px] font-semibold text-[#7665a8]">{item.genre}</span>
                      </div>
                      <h3 className="mt-2 font-serif text-lg leading-tight text-[#37314f]">{item.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#777184]">{item.premise}</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold text-[#66549e] group-hover:text-[#443576]">
                        {s.applyingIdeaId === item.id ? <><RefreshCw size={11} className="animate-spin" /> Building configuration…</> : <><WandSparkles size={11} /> Use this idea</>}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#d9d1ec] bg-white/70 px-4 py-5 text-center">
                  <p className="text-xs text-[#817b91]">Your three ideas will appear here. You can also start typing your own idea below.</p>
                  <button type="button" onClick={s.generateStoryIdeas} className="mt-2 text-xs font-semibold text-[#66549e] hover:underline">Generate ideas</button>
                </div>
              )}
            </section>

            <IdeaPanel
              idea={s.idea}
              onIdeaChange={s.setIdea}
              config={s.config}
              setConfig={s.setConfig}
              characters={s.characters}
              setCharacters={s.setCharacters}
              setting={s.setting}
              setSetting={s.setSetting}
              storySettings={s.storySettings}
              setStorySettings={s.setStorySettings}
              chapterSettings={s.chapterSettings}
              setChapterSettings={s.setChapterSettings}
              status={s.status}
              error={s.error}
              onGenerate={s.generate}
            />
          </>
        )}

        {s.book && (
          <div className="mt-2">
            <p className="text-[#847e70] text-sm leading-relaxed">
              Continuing{' '}
              <span className="font-semibold text-[#3c4436]">
                {s.book.title}
              </span>
              . Use the composer below the chapters to guide the next one.
            </p>

            <button
              onClick={s.goToStart}
              className="mt-3 text-sm font-semibold text-[#66549e] hover:text-[#443576]"
            >
              ← Start page
            </button>
          </div>
        )}
      </div>

      <section
        id="story-reader"
        aria-label="Your story"
        className="min-w-0 w-full bg-[#fffdf8] rounded-[1.75rem] border border-[#e2deed] shadow-[0_15px_55px_rgba(66,57,90,0.06)] p-5 sm:p-9 lg:p-11 min-h-[620px]"
      >
        {s.book ? (
          <StoryReader
            {...s}
            onExpandSuggestion={s.expandSuggestion}
            onGenerateNext={s.generateNextChapter}
            onContinueAuto={s.continueAutomatically}
            onRegen={s.regenerateChapter}
            onDelete={s.deleteChapter}
            onEdit={s.saveChapterEdit}
            onAddAfter={(i) => s.addChapterAfter(i, 'manual')}
            onAddManual={() =>
              s.addChapterAfter(
                (s.book.chapters || []).length - 1,
                'manual'
              )
            }
            onSaveStory={s.saveStory}
          />
        ) : (
          <div className="min-h-[540px] flex flex-col items-center justify-center text-center px-4">
            <img
              src="/story-canvas-hero.svg"
              alt="An open storybook ready for your story"
              className="w-44 sm:w-52 h-auto drop-shadow-[0_16px_24px_rgba(87,72,150,0.14)]"
            />

            <p className="font-serif text-2xl mt-8 text-[#443b61]">
              A world waiting to be written
            </p>

            <p className="text-sm text-[#89839b] mt-2 max-w-xs">
              Your story and its chapters will appear here after you generate them.
            </p>
          </div>
        )}
      </section>
    </section>
  );
}
