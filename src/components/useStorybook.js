import { useState, useCallback, useRef } from 'react';
import { CHAPTER_RANGES, FORMAT_DESCRIPTIONS, PERSPECTIVES, AUDIENCES, FORMATS, PLOT_STRUCTURES, LANGUAGES, GENRES, LENGTH_OPTIONS } from './story/storyOptions';
import { generateInitialCover, maybeRefreshCover } from './story/coverGenerator';
import { apiUrl } from '../lib/api';

// Word-count helpers -----------------------------------------------------------

const normalizeSelections = (value, fallback = ['Auto']) => {
  const values = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/\s+\+\s+/).map(item => item.trim()).filter(Boolean)
      : [];
  return values.length ? values : fallback;
};

const selectionString = (value, fallback = ['Auto']) => normalizeSelections(value, fallback).join(' + ');
const primarySelection = (value, fallback = 'Auto') => {
  const selected = normalizeSelections(value, [fallback]);
  return selected.includes('Auto') ? 'Auto' : (selected[0] || fallback);
};

const normalizePerspective = value => ['First person', 'Second person', 'Third person'].includes(value) ? value : 'Third person';
const normalizeAudience = value => {
  const values = normalizeSelections(value, []);
  if (values.includes('Auto')) return ['Auto'];
  if (values.includes('All ages')) return ['All ages'];
  return values.map(item => ({ 'Young adult': 'Young adults', Adult: 'Adults' }[item] || item));
};
const normalizeFormat = value => {
  const values = normalizeSelections(value, ['Auto']).map(item => item === 'Episodic' ? 'Episodic series' : item);
  return values.includes('Auto') ? ['Auto'] : values;
};
const normalizeGenreSelections = value => {
  const values = normalizeSelections(value, []);
  if (values.includes('Auto')) return ['Auto'];
  if (values.includes('Custom')) return ['Custom'];
  return values;
};

const countWords = (text) =>
  (text || '').trim()
    ? (text.trim().match(/\S+/g) || []).length
    : 0;

function resolveRange(mode, wordMin, wordMax) {
  if (mode === 'Custom') {
    const min = Number(wordMin) || 0;
    const max = Number(wordMax) > min ? Number(wordMax) : null;
    return [min, max];
  }

  if (mode === 'Auto') return [0, 0];
  const preset = CHAPTER_RANGES[mode] || CHAPTER_RANGES.Short;
  return [preset[0], preset[1]];
}

// API helpers -----------------------------------------------------------------

const AI_REQUEST_TIMEOUT_MS = 180_000;

async function callGemini(prompt, schema) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(apiUrl('/api/gemini'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, schema }),
      signal: controller.signal
    });

    if (!response.ok) {
      let message = `AI backend request failed with status ${response.status}`;

      try {
        const errorBody = await response.json();
        if (errorBody?.error) message = errorBody.error;
      } catch {}

      throw new Error(message);
    }

    return await response.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('The AI request took too long. Please try again. If this keeps happening, check that the backend and AI provider are available.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function createBookApi(book) {
  const response = await fetch(apiUrl('/api/books'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(book)
  });

  if (!response.ok) {
    let message = 'Failed to create book.';

    try {
      const errorBody = await response.json();
      if (errorBody?.error) message = errorBody.error;
    } catch {}

    throw new Error(message);
  }

  return response.json();
}

async function listBooksApi(limit = 50) {
  const response = await fetch(
    apiUrl(`/api/books/query?limit=${encodeURIComponent(limit)}`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ limit })
    }
  );

  if (!response.ok) {
    let message = 'Failed to load stories.';

    try {
      const errorBody = await response.json();
      if (errorBody?.error) message = errorBody.error;
    } catch {}

    throw new Error(message);
  }

  return response.json();
}

async function getBookApi(id) {
  const response = await fetch(
    apiUrl(`/api/books/${encodeURIComponent(id)}/get`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }
  );

  if (!response.ok) {
    let message = 'Failed to load the story.';

    try {
      const errorBody = await response.json();
      if (errorBody?.error) message = errorBody.error;
    } catch {}

    throw new Error(message);
  }

  return response.json();
}

async function updateBookApi(id, updates) {
  const response = await fetch(
    apiUrl(`/api/books/${encodeURIComponent(id)}`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    }
  );

  if (!response.ok) {
    let message = 'Failed to update the story.';

    try {
      const errorBody = await response.json();
      if (errorBody?.error) message = errorBody.error;
    } catch {}

    throw new Error(message);
  }

  return response.json();
}

async function deleteBookApi(id) {
  const response = await fetch(
    apiUrl(`/api/books/${encodeURIComponent(id)}/delete`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    }
  );

  if (!response.ok) {
    let message = 'Failed to delete the story.';

    try {
      const errorBody = await response.json();
      if (errorBody?.error) message = errorBody.error;
    } catch {}

    throw new Error(message);
  }

  return response.json();
}

// Chapter persistence helpers -------------------------------------------------

// Only chapters explicitly marked as saved are sent to the database.
// chapter_number preserves a chapter's original position if other chapters
// have not been saved.
function savedChaptersOnly(chapters = []) {
  return chapters
    .filter((chapter) => chapter.saved === true)
    .map((chapter, index) => ({
      ...chapter,
      chapter_number:
        Number(chapter.chapter_number) || index + 1
    }))
    .sort((a, b) => a.chapter_number - b.chapter_number);
}

function normalizeLoadedChapters(chapters = []) {
  return [...chapters]
    .sort(
      (a, b) =>
        (Number(a.chapter_number) || 0) -
        (Number(b.chapter_number) || 0)
    )
    .map((chapter, index) => ({
      ...chapter,
      chapter_number:
        Number(chapter.chapter_number) || index + 1,
      saved: true
    }));
}

function getNextChapterNumber(chapters = []) {
  return chapters.reduce(
    (highest, chapter, index) =>
      Math.max(
        highest,
        Number(chapter.chapter_number) || index + 1
      ),
    0
  ) + 1;
}

// Prompt schemas ---------------------------------------------------------------

const DEFAULT_CONFIG = {
  perspective: 'Third person',
  audience: ['Auto'],
  format: ['Auto'],
  language: 'Auto'
};

const DEFAULT_STORY_SETTINGS = {
  timeAtmosphere: '',
  narrativeTense: 'Auto',
  plotStructure: 'Auto',
  worldRules: '',
  worldDetails: '',
  themes: '',
  tone: '',
  proseStyle: '',
  pacing: '',
  contentBoundaries: '',
  customInstructions: ''
};

const DEFAULT_CHAPTER = {
  genre: ['Auto'],
  customGenre: '',
  lengthMode: 'Auto',
  wordMin: '',
  wordMax: '',
  tone: '',
  pacing: '',
  ending: '',
  sceneFocus: '',
  instructions: ''
};

const mapLegacyLength = (s) => {
  if (!s) return 'Medium';
  if (s.includes('5,000')) return 'Long';
  if (s.includes('1,500')) return 'Short';
  return 'Medium';
};

const chapterSchema = {
  type: 'object',
  properties: {
    heading: { type: 'string' },
    body: { type: 'string' },
    title: { type: 'string' }
  },
  required: ['heading', 'body']
};

const nextChapterSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    chapter: {
      type: 'object',
      properties: {
        heading: { type: 'string' },
        body: { type: 'string' }
      },
      required: ['heading', 'body']
    }
  },
  required: ['title', 'chapter']
};

const continueChapterSchema = {
  type: 'object',
  properties: {
    chapter: {
      type: 'object',
      properties: {
        heading: { type: 'string' },
        body: { type: 'string' }
      },
      required: ['heading', 'body']
    }
  },
  required: ['chapter']
};

const questionsSchema = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      maxItems: 3,
      items: { type: 'string' }
    }
  },
  required: ['questions']
};

const suggestionChoiceSchema = {
  type: 'object',
  properties: {
    suggestion: { type: 'string' }
  },
  required: ['suggestion']
};

const storyIdeasSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    ideas: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string' },
          premise: { type: 'string' },
          genre: { type: 'string' }
        },
        required: ['title', 'premise', 'genre']
      }
    }
  },
  required: ['ideas']
};

const storyConfigurationSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    storyIdea: { type: 'string' },
    perspective: { type: 'string', enum: PERSPECTIVES },
    audience: { type: 'array', items: { type: 'string', enum: AUDIENCES } },
    format: { type: 'array', items: { type: 'string', enum: FORMATS } },
    language: { type: 'string' },
    genre: { type: 'array', items: { type: 'string', enum: GENRES } },
    customGenre: { type: 'string' },
    setting: { type: 'string' },
    characters: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string' },
          age: { type: 'string' },
          role: { type: 'string' },
          personality: { type: 'string' },
          traits: { type: 'string' },
          relationships: { type: 'string' },
          description: { type: 'string' }
        },
        required: ['name', 'age', 'role', 'personality', 'traits', 'relationships', 'description']
      }
    },
    storySettings: {
      type: 'object',
      additionalProperties: false,
      properties: {
        timeAtmosphere: { type: 'string' },
        narrativeTense: { type: 'string', enum: ['Auto', 'Past tense', 'Present tense'] },
        plotStructure: { type: 'string', enum: PLOT_STRUCTURES },
        worldRules: { type: 'string' },
        worldDetails: { type: 'string' },
        themes: { type: 'string' },
        tone: { type: 'string' },
        proseStyle: { type: 'string' },
        pacing: { type: 'string' },
        contentBoundaries: { type: 'string' },
        customInstructions: { type: 'string' }
      },
      required: ['timeAtmosphere', 'narrativeTense', 'plotStructure', 'worldRules', 'worldDetails', 'themes', 'tone', 'proseStyle', 'pacing', 'contentBoundaries', 'customInstructions']
    },
    chapterSettings: {
      type: 'object',
      additionalProperties: false,
      properties: {
        genre: { type: 'array', items: { type: 'string', enum: GENRES } },
        customGenre: { type: 'string' },
        lengthMode: { type: 'string', enum: LENGTH_OPTIONS },
        wordMin: { type: 'string' },
        wordMax: { type: 'string' },
        tone: { type: 'string' },
        pacing: { type: 'string' },
        ending: { type: 'string' },
        sceneFocus: { type: 'string' },
        instructions: { type: 'string' }
      },
      required: ['genre', 'customGenre', 'lengthMode', 'wordMin', 'wordMax', 'tone', 'pacing', 'ending', 'sceneFocus', 'instructions']
    }
  },
  required: ['storyIdea', 'perspective', 'audience', 'format', 'language', 'genre', 'customGenre', 'setting', 'characters', 'storySettings', 'chapterSettings']
};

// Prompt builders -------------------------------------------------------------

function buildCharacterText(characters = []) {
  const filled = characters.filter((c) => c.name && c.name.trim());

  if (!filled.length) return '';

  return (
    'Characters (use these consistently, with the given personality, role, traits, relationships and description):\n' +
    filled
      .map(
        (c) =>
          `- ${c.name.trim()}${
            c.age?.toString().trim() ? ` (age: ${c.age.toString().trim()})` : ''
          }${
            c.role?.trim() ? ` — ${c.role.trim()}` : ''
          }${
            c.personality?.trim()
              ? `; personality: ${c.personality.trim()}`
              : ''
          }${
            c.traits?.trim() ? `; traits: ${c.traits.trim()}` : ''
          }${
            c.relationships?.trim()
              ? `; relationships: ${c.relationships.trim()}`
              : ''
          }${
            c.description?.trim()
              ? `; extra: ${c.description.trim()}`
              : ''
          }`
      )
      .join('\n')
  );
}

function perspectiveDirective(option) {
  switch (option) {
    case 'First person':
      return 'Narrative perspective: First person — use I/me/my from one viewpoint character. Reveal only what that narrator experiences, remembers, believes, or learns. Keep the voice consistent.';
    case 'Second person':
      return 'Narrative perspective: Second person — address the protagonist as you/your and place the reader inside the experience. Keep the second-person voice consistent and natural.';
    case 'Third person':
      return 'Narrative perspective: Third person — narrate using character names and he/she/they pronouns. Use a clear, consistent viewpoint; default to third-person limited unless the author explicitly requests an all-knowing narrator.';
    default:
      return '';
  }
}

function audienceDirective(option) {
  const selected = normalizeSelections(option);
  if (selected.includes('Auto')) return '';
  const guidance = {
    'Children': 'children (roughly ages 6–12): clear vocabulary, concrete imagery, age-appropriate complexity and emotional safety',
    'Children: boys': 'boys in the children’s age range, without relying on gender stereotypes',
    'Children: girls': 'girls in the children’s age range, without relying on gender stereotypes',
    'Teenagers': 'teenagers (roughly ages 13–17): relatable language, meaningful agency, identity and growing independence',
    'Teenage boys': 'teenage boys, without relying on gender stereotypes or assuming every reader has the same interests',
    'Teenage girls': 'teenage girls, without relying on gender stereotypes or assuming every reader has the same interests',
    'Young adults': 'young adults (roughly ages 18–25): nuanced themes, layered relationships and accessible sophisticated prose',
    'Young adult men': 'young adult men, without relying on gender stereotypes',
    'Young adult women': 'young adult women, without relying on gender stereotypes',
    'Adults': 'adult readers (18+): nuanced themes, complex motivations and mature literary treatment',
    'Adult men': 'adult men, without relying on gender stereotypes',
    'Adult women': 'adult women, without relying on gender stereotypes',
    'All ages': 'readers across age groups: accessible but vivid prose and broadly understandable themes'
  };
  return 'Audience: write for these selected reader groups: ' + selected.map(item => guidance[item] || item).join('; ') + '. When groups are combined, use inclusive language and balance accessibility with depth. Do not use gender stereotypes. Audience selection guides language and treatment, not the plot or characters.';
}

function formatDirective(option) {
  const selected = normalizeSelections(option);
  if (selected.includes('Auto')) {
    return 'Story format: choose the most suitable supported structure for the idea and keep it consistent throughout the work. Default to a continuous novel-style narrative unless the idea clearly calls for a screenplay, stage play, comic script, interactive story, poetry, audio drama, collection, or episodic structure. When choosing a non-prose format, use that format’s actual layout rather than ordinary novel paragraphs.';
  }
  const descriptions = selected.map(item => FORMAT_DESCRIPTIONS[item] || item);
  return 'Story format selection (in priority order): ' + selected.join(' + ') +
    '. Use the first selection as the primary structure. Apply additional selections as compatible structural modifiers, not as competing templates. If structures conflict, preserve the primary format and borrow only compatible features from the others. Formatting requirements: ' +
    descriptions.join(' | ') + '. The visible output must actually follow the selected structure; do not present every format as ordinary novel prose.';
}

function languageDirective(option) {
  return `Output language: ${option} — write the entire chapter, including narration, dialogue, chapter heading and descriptions, in ${option}. Do not switch to another language at any point.`;
}

function storyLevelText(book) {
  const parts = [];

  if (book.perspective && book.perspective !== 'Auto') {
    const d = perspectiveDirective(book.perspective);
    if (d) parts.push(d);
  }

  if (book.audience && book.audience !== 'Auto') {
    const d = audienceDirective(book.audience);
    if (d) parts.push(d);
  }

  if (book.format) {
    const d = formatDirective(book.format);
    if (d) parts.push(d);
  }

  if (book.language && book.language !== 'Auto') {
    parts.push(languageDirective(book.language));
  }

  if (parts.length) {
    parts.push(
      'These are stylistic and structural guidelines; always obey the story idea, characters, world, prior chapters, established facts and the rolling summary — they take precedence for plot and facts.'
    );
  }

  return parts.join('\n');
}

function storySettingsText(settings = {}) {
  const labels = [
    ['timeAtmosphere', 'Time and atmosphere'],
    ['narrativeTense', 'Narrative tense'],
    ['plotStructure', 'Plot structure'],
    ['worldRules', 'World consistency rules'],
    ['worldDetails', 'Worldbuilding details'],
    ['themes', 'Themes and motifs'],
    ['tone', 'Overall tone and mood'],
    ['proseStyle', 'Narrative / prose style'],
    ['pacing', 'Story pacing'],
    ['contentBoundaries', 'Content boundaries and preferences'],
    ['customInstructions', 'Custom story instructions']
  ];
  return labels.filter(([key]) => typeof settings[key] === 'string' && settings[key].trim() && settings[key] !== 'Auto')
    .map(([key, label]) => label + ': ' + settings[key].trim()).join('\n');
}

function chapterDirectionText(settings = {}) {
  const labels = [
    ['tone', 'Chapter tone'], ['pacing', 'Chapter pacing'],
    ['ending', 'Ending preference'], ['sceneFocus', 'Scene focus'],
    ['instructions', 'Chapter instructions']
  ];
  return labels.filter(([key]) => settings[key]?.trim())
    .map(([key, label]) => label + ': ' + settings[key].trim()).join('\n');
}

function persistentContextStyleFree(book) {
  const parts = [];

  parts.push(`Original story idea (do not lose sight of this): ${book.idea}`);

  if (
    book.genre &&
    book.genre !== 'Auto' &&
    book.genre !== 'Custom'
  ) {
    parts.push(`Overall story genre: ${book.genre}.`);
  }

  if (book.setting && book.setting.trim() && book.setting !== 'Auto') {
    parts.push(`Setting / World: ${book.setting.trim()}.`);
  }

  const charText = buildCharacterText(book.characters || []);
  if (charText) parts.push(charText);
  const worldSettings = storySettingsText(book.storySettings);
  if (worldSettings) parts.push(worldSettings);

  return parts.join('\n\n');
}

function persistentContext(book) {
  const parts = [];

  parts.push(`Original story idea (do not lose sight of this): ${book.idea}`);

  const sl = storyLevelText(book);
  if (sl) parts.push(sl);

  if (
    book.genre &&
    book.genre !== 'Auto' &&
    book.genre !== 'Custom'
  ) {
    parts.push(`Overall story genre: ${book.genre}.`);
  }

  if (book.setting && book.setting.trim() && book.setting !== 'Auto') {
    parts.push(`Setting / World: ${book.setting.trim()}.`);
  }

  const charText = buildCharacterText(book.characters || []);
  if (charText) parts.push(charText);
  const worldSettings = storySettingsText(book.storySettings);
  if (worldSettings) parts.push(worldSettings);

  return parts.join('\n\n');
}

function languageOverrideNote(book) {
  if (
    book.language &&
    book.language !== 'Auto' &&
    (book.chapters || []).length > 0
  ) {
    return `Note: write this chapter entirely in ${book.language}, regardless of the language used in the recent chapters above.`;
  }

  return '';
}

function recentChaptersBlock(book, maxChars) {
  const chapters = book.chapters || [];
  const newest = chapters[chapters.length - 1];

  if (!newest) return '';

  const block = [
    `[Latest chapter — ${newest.heading}]\n${newest.body || ''}`
  ];

  let used = newest.body?.length || 0;

  for (let i = chapters.length - 2; i >= 0; i--) {
    const c = chapters[i];
    const added = (c.heading?.length || 0) + (c.body?.length || 0);

    if (used + added > maxChars) break;

    block.unshift(`[Earlier chapter — ${c.heading}]\n${c.body || ''}`);
    used += added;
  }

  return `Recent chapter text (use this for tone, style and immediate continuity):\n${block.join('\n\n')}`;
}

function chapterGenreText(book, index) {
  const ch = (book.chapters || [])[index];
  const selected = normalizeGenreSelections(ch?.genre).filter(item => item !== 'Auto' && item !== 'Custom');
  if (normalizeGenreSelections(ch?.genre).includes('Custom') && ch?.customGenre?.trim()) selected.push(ch.customGenre.trim());
  return selected.join(' + ');
}

function sharedContext(book) {
  const parts = [];
  const nextNumber = getNextChapterNumber(book.chapters || []);

  parts.push(`Write Chapter ${nextNumber} of the story "${book.title}".`);
  parts.push(persistentContext(book));

  if (book.summary && book.summary.trim()) {
    parts.push(
      `Rolling summary of the story so far (this is binding continuity — do not contradict it):\n${book.summary}`
    );
  }

  const recent = recentChaptersBlock(book, 3500);
  if (recent) parts.push(recent);

  const directions = (book.directions || []).filter(
    (d) =>
      d.chapter_index !== undefined &&
      d.chapter_index >= (book.chapters?.length || 0) - 1
  );

  if (directions.length) {
    parts.push(
      `Recent directions the author requested (honor these and current continuity):\n${directions
        .map((d) => `- ${d.text}`)
        .join('\n')}`
    );
  }

  return parts.join('\n\n');
}

function formatEntryLabel(format) {
  const labels = {
    'Short story collection': 'short story', 'Episodic series': 'episode',
    'Screenplay': 'screenplay sequence', 'Stage play': 'play scene',
    'Graphic novel / comic script': 'comic-script entry', 'Interactive fiction': 'interactive-fiction scene',
    'Poetry collection': 'poem', 'Flash fiction collection': 'flash-fiction piece',
    'Audio drama': 'audio-drama episode'
  };
  return labels[format] || 'chapter';
}

function genPrompt(book, currentInstruction, chapterSettings) {
  const parts = [];
  const nextNumber = getNextChapterNumber(book.chapters || []);
  const format = primarySelection(book.format, 'Novel');

  const continuationInstruction =
    format === 'Short story collection'
      ? 'Write a new, distinct short story for this entry. Give it its own beginning, development, and satisfying ending. It may reuse the established world or characters, but do not simply continue the previous story’s central plot.'
      : format === 'Episodic series'
        ? 'Write a self-contained episode with its own central event and satisfying resolution. Maintain continuity with established characters and longer storylines where appropriate, but resolve the main event of this episode.'
        : format === 'Novel'
          ? 'Continue the same connected narrative, advancing the larger plot and developing characters and conflicts naturally across chapters.'
          : format === 'Serialized chapters'
            ? 'Continue the ongoing serialized narrative. Make meaningful progress in this installment and end with an appropriate hook or unresolved question that encourages the next installment.'
            : 'Continue in the selected format using its established structural conventions. Maintain continuity where appropriate and give each entry an ending that suits the chosen format.';

  const entryLabel = formatEntryLabel(format);

  const lengthLabel = 'this ' + entryLabel + ' ONLY';

  parts.push(
    `Write ${entryLabel.charAt(0).toUpperCase() + entryLabel.slice(1)} ${nextNumber} of "${book.title}". Use the selected format's natural heading and internal structure.`
  );

  parts.push(persistentContext(book));

  if (book.summary && book.summary.trim()) {
    parts.push(
      `Rolling summary of the story so far (use it to preserve relevant continuity, but allow a new short story to have its own plot):\n${book.summary}`
    );
  }

  const recent = recentChaptersBlock(book, 3500);
  if (recent) {
    parts.push(
      format === 'Short story collection'
        ? `Recent entries for reference. Preserve shared-world details when useful, but create a distinct plot for the new story:\n${recent}`
        : `Recent entries for continuity:\n${recent}`
    );
  }

  const langNote = languageOverrideNote(book);
  if (langNote) parts.push(langNote);

  if ((book.directions || []).length) {
    parts.push(
      `Previous directions the author requested (honor these and current continuity):\n${book.directions
        .map((d) => `- ${d.text}`)
        .join('\n')}`
    );
  }

  const selectedGenres = normalizeGenreSelections(chapterSettings?.genre);
  const genreNames = selectedGenres.filter(item => item !== 'Auto' && item !== 'Custom');
  if (selectedGenres.includes('Custom') && chapterSettings?.customGenre?.trim()) genreNames.push(chapterSettings.customGenre.trim());
  const genre = genreNames.length
    ? 'Genre blend for this ' + entryLabel + ': primary genre ' + genreNames[0] + '; supporting genres ' + (genreNames.slice(1).join(', ') || 'none') + '. Blend them naturally without letting secondary genres overpower the primary genre.'
    : 'Genre for this ' + entryLabel + ': choose one that fits the story idea and the direction of the narrative.';
  parts.push(genre);
  const chapterDirection = chapterDirectionText(chapterSettings);
  if (chapterDirection) parts.push(chapterDirection);

  const [min, max] = resolveRange(
    chapterSettings?.lengthMode,
    chapterSettings?.wordMin,
    chapterSettings?.wordMax
  );

  if (max) {
    parts.push(
      `Length for ${lengthLabel}: aim for approximately ${min.toLocaleString()} to ${max.toLocaleString()} words. Develop the narrative fully to reach the target length without unnecessary padding.`
    );
  } else if (min) {
    parts.push(
      `Length for ${lengthLabel}: aim for at least approximately ${min.toLocaleString()} words.`
    );
  } else {
    parts.push(
      chapterSettings?.lengthMode === 'Auto'
        ? `Length for ${lengthLabel}: decide the appropriate word count from the complexity, number of scenes, dialogue, emotional beats, and narrative needs of this entry. Include every necessary scene and detail; do not force a preset length, truncate the story, or add filler.`
        : `Length for ${lengthLabel}: write a reasonably full, developed narrative.`
    );
  }

  if (currentInstruction && currentInstruction.trim()) {
    parts.push(
      `The author's own direction for this ${entryLabel} (combine it with the original settings above; do not discard them):\n${currentInstruction.trim()}`
    );
  }

  parts.push(continuationInstruction);
  const selectedFormats = normalizeSelections(book.format);
  if (selectedFormats.includes('Serialized chapters') && ['Novel', 'Novella', 'Episodic series'].includes(format) && format !== 'Serialized chapters') {
    parts.push('Serialized-chapter modifier: shape each installment with meaningful development and a compelling forward-looking hook, while preserving the primary format.');
  }
  if (format === 'Novella') parts.push('Keep the narrative focused and compact, with a smaller cast, limited subplots, and a clear central conflict.');
  if (format === 'Flash fiction collection') parts.push('Make this entry a distinct, very short, complete piece with a clear narrative or emotional turn.');
  if (format === 'Screenplay') parts.push('Use screenplay formatting: INT./EXT. scene headings, visual action, character cues and dialogue blocks. Avoid novel-style interior narration.');
  if (format === 'Stage play') parts.push('Use stage-play formatting: ACT and SCENE headings, concise stage directions, character names and performable dialogue.');
  if (format === 'Graphic novel / comic script') parts.push('Use PAGE and PANEL units, visual descriptions, captions, dialogue and sound effects.');
  if (format === 'Interactive fiction') parts.push('Use scene prose followed by clearly labelled reader choices and meaningful branch consequences. Never choose for the reader.');
  if (format === 'Poetry collection') parts.push('Use poem titles, deliberate line breaks and stanza spacing, not ordinary prose paragraphs.');
  if (format === 'Audio drama') parts.push('Use scene labels, character dialogue and clearly marked SFX and MUSIC cues, focusing on audible information.');

  const outputInstruction =
    book.chapters?.length
      ? `Write ONE ${entryLabel} only. Return an object with a "chapter" that has a short, evocative "heading" and the full narrative "body". Separate paragraphs within the body with two newline characters. Also return the story's overall "title" unchanged unless it genuinely no longer fits.`
      : `Create a concise, memorable overall title inspired by the story idea. Do not simply copy or rephrase the story idea. The overall title must be distinct from the entry heading. Write ONE ${entryLabel} only. Return an object with a "title" and a "chapter" that has a short, evocative "heading" and the full narrative "body". Separate paragraphs within the body with two newline characters.`;

  parts.push(outputInstruction);

  return parts.join('\n\n');
}

function continuePrompt(book, currentBody, pendingInstruction, chapterSettings) {
  const parts = [];
  const format = primarySelection(book.format, 'Novel');

  const entryLabel = formatEntryLabel(format);

  const continuationGoal =
    format === 'Short story collection'
      ? 'Continue the current short story, developing its existing events and characters. Bring this story to a satisfying conclusion when its central conflict is resolved. Do not turn it into a continuation of a previous story.'
      : format === 'Episodic series'
        ? 'Continue the current episode, developing its central event and moving toward a satisfying resolution. Preserve continuity with the established cast and world.'
        : format === 'Serialized chapters'
          ? 'Continue this installment naturally, developing its events and moving toward a satisfying installment ending or hook when appropriate.'
          : format === 'Novel'
            ? 'Continue the current chapter of the ongoing novel, maintaining continuity and advancing the larger narrative naturally.'
            : 'Continue the current narrative in a way that fits its established structure, maintaining continuity and giving the entry an appropriate ending.';

  parts.push(
    `Continue the CURRENT ${entryLabel} of "${book.title}" exactly where it left off. This is the SAME entry. Do not restart it or repeat the existing text.`
  );

  parts.push(
    `Here is the ${entryLabel} so far (extend it from this point, maintaining tone, style and continuity):\n${currentBody || ''}`
  );

  parts.push(
    `Narrative goals and established context:\n${persistentContext(book)}\n${
      chapterGenreText(book, (book.chapters?.length || 0) - 1)
        ? `Genre: ${chapterGenreText(book, (book.chapters?.length || 0) - 1)}.`
        : ''
    }`
  );

  parts.push(continuationGoal);
  const continuationGenres = normalizeGenreSelections(chapterSettings?.genre).filter(item => item !== 'Auto' && item !== 'Custom');
  if (normalizeGenreSelections(chapterSettings?.genre).includes('Custom') && chapterSettings?.customGenre?.trim()) continuationGenres.push(chapterSettings.customGenre.trim());
  if (continuationGenres.length) parts.push('Continue using this genre blend: ' + continuationGenres.join(' + ') + '.');
  const savedDirection = chapterDirectionText(chapterSettings);
  if (savedDirection) parts.push(savedDirection);

  const langNote = languageOverrideNote(book);
  if (langNote) parts.push(langNote);

  const [min, max] = resolveRange(
    chapterSettings?.lengthMode,
    chapterSettings?.wordMin,
    chapterSettings?.wordMax
  );

  if (max) {
    parts.push(
      `The ${entryLabel} needs to reach roughly ${min.toLocaleString()} to ${max.toLocaleString()} words TOTAL. Continue the narrative rather than summarizing it, developing events naturally toward the target length. Do not add unnecessary filler or delay a resolution that has already been earned.`
    );
  } else if (min) {
    parts.push(
      `The ${entryLabel} needs to reach roughly ${min.toLocaleString()} words TOTAL. Continue the narrative rather than summarizing it, developing events naturally toward the target length without unnecessary filler.`
    );
  } else if (chapterSettings?.lengthMode === 'Auto') {
    parts.push(`Automatically determine the appropriate total length for this ${entryLabel} from its narrative complexity and remaining story beats. Continue naturally without arbitrary truncation or filler.`);
  }

  if (pendingInstruction && pendingInstruction.trim()) {
    parts.push(
      `Additional author direction for this continuation:\n${pendingInstruction.trim()}`
    );
  }

  parts.push(
    'Your response must be a DIRECT CONTINUATION of the existing text, not a meta-instruction. Return an object with a "chapter" whose "heading" is empty or repeats the existing heading, and whose "body" contains ONLY the new prose to append, not the entire entry. Separate paragraphs with two newline characters.'
  );

  return parts.join('\n\n');
}

function summaryUpdatePrompt(book, changedChapters) {
  const parts = [];

  parts.push(
    `Maintain a compact rolling summary of the story "${book.title}". This summary is used as continuity context so the AI never forgets earlier events.`
  );

  if (book.summary && book.summary.trim()) {
    parts.push(
      `Previous summary (update it — incorporate the changes below, drop anything no longer true):\n${book.summary}`
    );
  }

  parts.push(`The latest/provided story content to fold in:\n${changedChapters || ''}`);

  parts.push(
    'Preserve important facts: major events, character identities, character relationships and development, important locations, world rules, discoveries, conflicts, important objects, decisions, unresolved plot threads, promises or plans set up for later. Keep it compact but information-dense — a few tight paragraphs. Do not include the full chapter text; this is a summary only.'
  );

  parts.push('Return the summary as a plain string.');
  return parts.join('\n\n');
}

function questionsPrompt(book) {
  const parts = [];

  parts.push(`You are helping the author continue the story "${book.title}".`);
  parts.push(persistentContextStyleFree(book));

  if (book.summary && book.summary.trim()) {
    parts.push(`Rolling summary of the story so far:\n${book.summary}`);
  }

  const last = (book.chapters || []).slice(-1)[0];

  if (last) {
    parts.push(
      `The story just ended with chapter "${last.heading}":\n${(last.body || '').slice(0, 1200)}`
    );
  }

  parts.push(
    'Propose 2-3 short, relevant, contextual questions or prompts the author might answer to guide the NEXT chapter. They must grow from the actual story, its characters, setting and unresolved threads — not generic or random. Phrase them as suggestions in the author\'s voice, e.g. "Have them discover what\'s inside the vault", "Introduce a rival who knows about the hidden city", "Jump forward a season and show the consequences". Each should be concise.'
  );

  return parts.join('\n\n');
}

function chooseSuggestionPrompt(book, options) {
  const parts = [
    `Choose the strongest next-chapter direction for the story "${book.title}".`,
    persistentContextStyleFree(book)
  ];

  if (book.summary && book.summary.trim()) {
    parts.push(`Rolling story summary:\n${book.summary}`);
  }

  const recent = recentChaptersBlock(book, 1800);
  if (recent) parts.push(`Recent story events:\n${recent}`);

  parts.push(
    'Select exactly one supplied suggestion. Choose the option that best develops the story while respecting its established characters, world, continuity, and unresolved threads. Do not invent a new option. Return the exact text of the selected suggestion.'
  );
  parts.push(`Available suggestions:\n${options.map((option, index) => `${index + 1}. ${option}`).join('\n')}`);

  return parts.join('\n\n');
}


function expandSuggestionPrompt(book, suggestion) {
  const parts = [
    `Turn this short next-chapter suggestion into a complete, specific chapter idea that the author can review and edit before generating Chapter ${getNextChapterNumber(book.chapters || [])} of "${book.title}".`,
    persistentContext(book),
    `Selected recommendation (this must remain the central direction): ${suggestion}`
  ];

  if (book.summary && book.summary.trim()) {
    parts.push(`Rolling story summary. Preserve established facts, character arcs, and unresolved threads:
${book.summary}`);
  }

  const recent = recentChaptersBlock(book, 2200);
  if (recent) parts.push(`Recent chapter context for immediate continuity and tone:
${recent}`);

  parts.push(
    'Write approximately 5–6 clear, useful sentences in one cohesive paragraph. Expand the selected recommendation into actionable creative direction: explain what should happen, which established characters or story elements matter, how the events should develop, the intended emotional tone or conflict, and a suitable outcome or hook when appropriate. Adapt the length only when the idea genuinely needs more or fewer sentences. Keep the recommendation’s core meaning, do not invent facts that contradict the story, and do not write the chapter itself. Return only the editable chapter idea, with no heading, quotation marks, bullets, or commentary.'
  );

  return parts.join('\n\n');
}

// Main hook -------------------------------------------------------------------

export default function useStorybook() {
  const [book, setBook] = useState(null);
  const [started, setStarted] = useState(false);
  const [view, setView] = useState('start');
  const [bookshelf, setBookshelf] = useState([]);
  const [idea, setIdea] = useState('');
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [characters, setCharacters] = useState([]);
  const [setting, setSetting] = useState('');
  const [storySettings, setStorySettings] = useState(DEFAULT_STORY_SETTINGS);
  const [chapterSettings, setChapterSettings] = useState(DEFAULT_CHAPTER);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [saving, setSaving] = useState(false);
  const [coverStatus, setCoverStatus] = useState('idle');
  const [storyIdeas, setStoryIdeas] = useState([]);
  const [storyIdeasLoading, setStoryIdeasLoading] = useState(false);
  const [applyingIdeaId, setApplyingIdeaId] = useState(null);

  const bookRef = useRef(null);
  bookRef.current = book;

  const generatingRef = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;

  // Persist only explicitly saved chapters.
  const updateBook = async (id, updates) => {
    const safeUpdates = { ...updates };


    if (Array.isArray(safeUpdates.chapters)) {
      safeUpdates.chapters = savedChaptersOnly(safeUpdates.chapters);
      safeUpdates.chapter_count = safeUpdates.chapters.length;
    }

    return updateBookApi(id, safeUpdates);
  };

  // Only show stories that have at least one explicitly saved chapter.
  // Empty metadata records remain in the database so active workspaces can
  // continue using their book IDs, but they do not appear on the bookshelf.
  const loadBookshelf = useCallback(async () => {
    try {
      const shelf = await listBooksApi(100);

      const savedBooks = shelf
        .map((b) => {
          const chapters = Array.isArray(b.chapters)
            ? b.chapters.filter((chapter) => chapter?.saved === true)
            : [];

          return {
            id: b.id,
            title: b.title,
            idea: b.idea || '',
            genre: b.genre,
            chapters: chapters.length,
            updated: b.updated_date || b.updated_at,
            cover_url: b.cover_url || null
          };
        })
        .filter((b) => b.chapters > 0);

      setBookshelf(savedBooks);
    } catch {
      /* bookshelf best-effort */
    }
  }, []);

  // Update the rolling summary in memory. Database persistence happens only
  // when the author explicitly saves a chapter.
  const updateSummary = async (chaptersText, { persist = false } = {}) => {
    const current = bookRef.current;
    if (!current?.id) return false;

    setStatus('summary');

    try {
      const result = await callGemini(
        summaryUpdatePrompt(current, chaptersText),
        {
          type: 'object',
          properties: { summary: { type: 'string' } },
          required: ['summary']
        }
      );

      const newSummary = (result && result.summary) || '';
      const latest = bookRef.current;

      if (!latest) return false;

      const next = { ...latest, summary: newSummary };
      setBook(next);

      if (persist) {
        try {
          await updateBook(current.id, { summary: newSummary });
        } catch {
          /* summary persistence is best-effort */
        }
      }

      return true;
    } catch {
      return false;
    } finally {
      setStatus('idle');
    }
  };

  const loadSuggestions = useCallback(async () => {
    setSuggestions([]);

    const current = bookRef.current;

    if (!current?.id || !(current.chapters || []).length) return;

    try {
      const res = await callGemini(questionsPrompt(current), questionsSchema);

      setSuggestions(
        Array.isArray(res?.questions) ? res.questions.slice(0, 3) : []
      );
    } catch {
      /* suggestions optional */
    }
  }, []);

  const expandSuggestion = async (suggestion) => {
    const current = bookRef.current;
    if (!current || !suggestion?.trim() || statusRef.current !== 'idle') return '';

    setStatus('expanding');
    setError('');

    try {
      const result = await callGemini(
        expandSuggestionPrompt(current, suggestion.trim()),
        {
          type: 'object',
          properties: { prompt: { type: 'string' } },
          required: ['prompt']
        }
      );

      const expandedPrompt = result?.prompt?.trim();
      if (!expandedPrompt) {
        throw new Error('The suggestion could not be expanded. Please try again.');
      }

      return expandedPrompt;
    } catch (err) {
      setError(err?.message || 'The suggestion could not be expanded. Please try again.');
      return '';
    } finally {
      setStatus('idle');
    }
  };

  const generateStoryIdeas = useCallback(async () => {
    setStoryIdeas([]);
    setStoryIdeasLoading(true);
    setApplyingIdeaId(null);
    setError('');

    try {
      const result = await callGemini(
        'Create exactly three original, varied, compelling story ideas for a general storybook creator. Avoid clichés and make the concepts distinct in genre, setting, central conflict and emotional hook. Each idea must have a memorable short title, a vivid 2–3 sentence premise that can be expanded into a complete story, and one concise primary genre label. Return exactly three ideas.',
        storyIdeasSchema
      );

      const ideas = Array.isArray(result?.ideas)
        ? result.ideas.filter((item) => item?.title?.trim() && item?.premise?.trim()).slice(0, 3)
        : [];

      if (ideas.length !== 3) {
        throw new Error('The AI did not return three complete story ideas. Please try again.');
      }

      setStoryIdeas(ideas.map((item, index) => ({ ...item, id: `idea-${index + 1}` })));
    } catch (err) {
      setError(err?.message || 'Story ideas could not be loaded. You can still write your own idea.');
    } finally {
      setStoryIdeasLoading(false);
    }
  }, []);

  const applyStoryIdea = useCallback(async (selectedIdea) => {
    if (!selectedIdea?.premise || applyingIdeaId) return;

    setApplyingIdeaId(selectedIdea.id);
    setError('');

    try {
      const result = await callGemini(
        `Turn this selected story concept into a complete, coherent story-writing configuration. Expand the premise into a polished, detailed story prompt that preserves its core idea and gives the author a strong starting point. Fill every configuration area thoughtfully: narrative perspective, audience, story format, output language, genre, setting/world, characters, world direction, and chapter direction. Choose sensible specific values rather than Auto wherever the concept gives enough information. Keep all generated details mutually consistent and suitable for the premise. Use only supported values when choosing perspective, audience, format, language, and chapter length.\n\nSelected idea: ${selectedIdea.title}\nPremise: ${selectedIdea.premise}\nSuggested genre: ${selectedIdea.genre || 'Choose what fits best'}\n\nReturn a complete configuration. The expanded storyIdea should be a standalone multi-paragraph prompt ready for the story generator. If a field is not necessary, provide an empty string or an appropriate Auto value. Include 1–4 well-developed main characters when the concept benefits from them; otherwise return an empty characters array.`,
        storyConfigurationSchema
      );

      const expandedIdea = result?.storyIdea?.trim();
      if (!expandedIdea) throw new Error('The story idea could not be expanded. Please try again.');

      setIdea(expandedIdea);
      const validAudience = normalizeSelections(result.audience).filter((item) => AUDIENCES.includes(item));
      const validFormat = normalizeSelections(result.format).filter((item) => FORMATS.includes(item));
      const validGenre = normalizeSelections(result.chapterSettings?.genre || result.genre).filter((item) => GENRES.includes(item));
      setConfig({
        perspective: PERSPECTIVES.includes(result.perspective) ? result.perspective : DEFAULT_CONFIG.perspective,
        audience: validAudience.length ? validAudience : DEFAULT_CONFIG.audience,
        format: validFormat.length ? validFormat : DEFAULT_CONFIG.format,
        language: LANGUAGES.includes(result.language) ? result.language : DEFAULT_CONFIG.language
      });
      setSetting(result.setting || '');
      setCharacters(Array.isArray(result.characters) ? result.characters : []);
      setStorySettings({ ...DEFAULT_STORY_SETTINGS, ...(result.storySettings || {}) });
      setChapterSettings({
        ...DEFAULT_CHAPTER,
        ...(result.chapterSettings || {}),
        lengthMode: LENGTH_OPTIONS.includes(result.chapterSettings?.lengthMode) ? result.chapterSettings.lengthMode : DEFAULT_CHAPTER.lengthMode,
        genre: validGenre.length ? validGenre : DEFAULT_CHAPTER.genre,
        wordMin: String(result.chapterSettings?.wordMin || ''),
        wordMax: String(result.chapterSettings?.wordMax || '')
      });
    } catch (err) {
      setError(err?.message || 'The selected idea could not be expanded into a story configuration.');
    } finally {
      setApplyingIdeaId(null);
    }
  }, [applyingIdeaId]);

  const startNewStory = useCallback(() => {
    setBook(null);
    setIdea('');
    setCharacters([]);
    setSetting('');
    setStorySettings(DEFAULT_STORY_SETTINGS);
    setConfig(DEFAULT_CONFIG);
    setChapterSettings(DEFAULT_CHAPTER);
    setError('');
    setSuggestions([]);
    setStoryIdeas([]);
    setView('workspace');
    setStarted(true);
    generateStoryIdeas();
  }, [generateStoryIdeas]);

  const goToStart = useCallback(() => {
    setBook(null);
    setView('start');
    setStarted(false);
    setIdea('');
    setCharacters([]);
    setSetting('');
    setStorySettings(DEFAULT_STORY_SETTINGS);
    setConfig(DEFAULT_CONFIG);
    setChapterSettings(DEFAULT_CHAPTER);
    setError('');
    setSuggestions([]);
    setStoryIdeas([]);
    setApplyingIdeaId(null);
  }, []);

  const goToStories = useCallback(() => {
    setView('stories');
  }, []);

  // Generate Chapter 1, but do not persist its text.
  const generate = async () => {
    if (generatingRef.current) return;

    generatingRef.current = true;
    setStatus('story');
    setError('');
    setSuggestions([]);

    try {
      if (!idea.trim()) {
        throw new Error('Please enter a story idea first.');
      }

      const titleGuess = 'Untitled Story';

      const base = {
        idea: idea.trim(),
        perspective: config.perspective,
        audience: selectionString(config.audience),
        format: selectionString(config.format),
        language: config.language,
        characters,
        setting: setting.trim() || 'Auto',
        storySettings,
        summary: '',
        directions: []
      };

      const res = await callGemini(
        genPrompt(
          { ...base, title: titleGuess, chapters: [] },
          '',
          chapterSettings
        ),
        nextChapterSchema
      );

      const ch = res?.chapter;

      if (!ch?.body?.trim()) {
        throw new Error(
          'The story did not come back in a readable format. Please try again.'
        );
      }

      const title = (res?.title && res.title.trim()) || titleGuess;

      const body = await ensureChapterLength(
        base,
        title,
        ch,
        [],
        chapterSettings
      );

      const newCh = {
        heading: (ch.heading || 'Chapter 1').trim(),
        body,
        mode: 'ai',
        genre: selectionString(chapterSettings.genre),
        customGenre: chapterSettings.customGenre || '',
        lengthMode: chapterSettings.lengthMode,
        wordMin: chapterSettings.wordMin,
        wordMax: chapterSettings.wordMax,
        creativeSettings: { tone: chapterSettings.tone, pacing: chapterSettings.pacing, ending: chapterSettings.ending, sceneFocus: chapterSettings.sceneFocus, instructions: chapterSettings.instructions },
        wordCount: countWords(body),
        chapter_number: 1,
        saved: false
      };

      // Create the story metadata only. No chapter text is stored.
      const created = await createBookApi({
        ...base,
        title,
        genre: selectionString(chapterSettings.genre),
        story_settings: storySettings,
        chapter_count: 0,
        cover_url: null,
        chapters: []
      });

      const nextBook = {
        id: created.id,
        title,
        ...base,
        genre: selectionString(chapterSettings.genre),
        chapters: [newCh]
      };

      setBook(nextBook);
      setIdea('');
      setCharacters([]);
      setSetting('');
      setStorySettings(DEFAULT_STORY_SETTINGS);
      setConfig(DEFAULT_CONFIG);
      setChapterSettings(DEFAULT_CHAPTER);

      await loadBookshelf();

      // Summary is working-copy context until a chapter is explicitly saved.
      await updateSummary(`[Chapter 1 — ${newCh.heading}]\n${newCh.body}`);

      await loadSuggestions();

      setCoverStatus('painting');

      try {
        const coverBook = {
          ...nextBook,
          characters,
          chapters: [newCh],
          summary: bookRef.current?.summary || newCh.body
        };

        const url = await generateInitialCover(coverBook);

        if (url) {
          setBook((prev) => (prev ? { ...prev, cover_url: url } : prev));
        }
      } catch (err) {
        setError(err?.message || 'The book cover could not be generated.');
      } finally {
        setCoverStatus('idle');
      }

    } catch (err) {
      setError(
        err?.message ||
          'The story could not be created. Please try again.'
      );
    } finally {
      setStatus('idle');
      generatingRef.current = false;
    }
  };

  const ensureChapterLength = async (
    base,
    title,
    ch,
    prevChapters,
    chapterSettings
  ) => {
    const [min] = resolveRange(
      chapterSettings?.lengthMode,
      chapterSettings?.wordMin,
      chapterSettings?.wordMax
    );

    if (!min) return ch.body;

    let body = ch.body || '';
    let guard = 0;

    while (countWords(body) < min && guard < 3) {
      const res = await callGemini(
        continuePrompt(
          { ...base, title, chapters: prevChapters },
          body,
          '',
          chapterSettings
        ),
        continueChapterSchema
      );

      const piece = res?.chapter?.body?.trim?.();
      if (!piece) break;

      body = (body.trimEnd() + '\n\n' + piece).trim();
      guard++;
    }

    return body;
  };

  const generateNextChapter = async (direction) => {
    if (generatingRef.current) {
      if (statusRef.current === 'idle') {
        generatingRef.current = false;
      } else {
        return;
      }
    }

    const current = bookRef.current;
    if (!current?.id) return;

    generatingRef.current = true;
    setStatus('next');
    setError('');
    setSuggestions([]);

    try {
      const res = await callGemini(
        genPrompt(current, direction, chapterSettings),
        nextChapterSchema
      );

      const ch = res?.chapter;

      if (!ch?.body?.trim()) {
        throw new Error(
          'The chapter did not come back in a readable format. Please try again.'
        );
      }

      const title = (res?.title && res.title.trim()) || current.title;
      const chapterNumber = getNextChapterNumber(current.chapters || []);

      const body = await ensureChapterLength(
        current,
        title,
        ch,
        current.chapters || [],
        chapterSettings
      );

      const newCh = {
        heading: (ch.heading || `Chapter ${chapterNumber}`).trim(),
        body,
        mode: 'ai',
        genre: selectionString(chapterSettings.genre),
        customGenre: chapterSettings.customGenre || '',
        lengthMode: chapterSettings.lengthMode,
        wordMin: chapterSettings.wordMin,
        wordMax: chapterSettings.wordMax,
        creativeSettings: { tone: chapterSettings.tone, pacing: chapterSettings.pacing, ending: chapterSettings.ending, sceneFocus: chapterSettings.sceneFocus, instructions: chapterSettings.instructions },
        wordCount: countWords(body),
        chapter_number: chapterNumber,
        saved: false
      };

      const chapters = [...(current.chapters || []), newCh];

      const directions =
        direction && direction.trim()
          ? [
              ...(current.directions || []),
              {
                text: direction.trim(),
                chapter_index: chapters.length - 1,
                created_at: Date.now()
              }
            ]
          : current.directions || [];

      const next = { ...current, title, chapters, directions };
      setBook(next);

      // Do not send chapters to the database here.
      // Only the title and author directions are updated.
      await updateBook(current.id, { title, directions });

      await updateSummary(
        `[Chapter ${chapterNumber} — ${newCh.heading}]\n${newCh.body}`
      );

      setCoverStatus('painting');

      try {
        const coverBook = {
          ...bookRef.current,
          characters: current.characters
        };

        const url = await maybeRefreshCover(coverBook);

        if (url) {
          setBook((prev) => (prev ? { ...prev, cover_url: url } : prev));
        }
      } catch (err) {
        setError(err?.message || 'The book cover could not be refreshed.');
      } finally {
        setCoverStatus('idle');
      }

      await loadSuggestions();
      await loadBookshelf();
    } catch (err) {
      setError(
        err?.message ||
          'That chapter could not be generated. Please try again.'
      );
    } finally {
      setStatus('idle');
      setChapterSettings(DEFAULT_CHAPTER);
      generatingRef.current = false;
    }
  };

  const regenerateChapter = async (index) => {
    const current = bookRef.current;
    if (!current?.id) return;

    setStatus(`regen:${index}`);
    setError('');

    try {
      const res = await callGemini(
        regeneratePrompt(current, index),
        chapterSchema
      );

      if (!res?.body?.trim()) {
        throw new Error(
          'The chapter did not come back in a readable format. Please try again.'
        );
      }

      const oldCh = current.chapters[index];
      const chapterNumber =
        Number(oldCh.chapter_number) || index + 1;

      const body = await ensureChapterLength(
        current,
        current.title,
        {
          heading: res.heading || oldCh.heading,
          body: res.body
        },
        current.chapters || [],
        {
          lengthMode: oldCh?.lengthMode,
          wordMin: oldCh?.wordMin,
          wordMax: oldCh?.wordMax
        }
      );

      const newCh = {
        ...oldCh,
        heading: (res.heading || oldCh.heading).trim(),
        body,
        wordCount: countWords(body),
        chapter_number: chapterNumber,
        saved: false,
      };

      const chapters = current.chapters.map((c, i) =>
        i === index ? newCh : c
      );

      const next = { ...current, chapters };
      setBook(next);

      // Regeneration is a new unsaved draft, even if the previous version
      // had been saved. The author must click Save Chapter to persist it.
      await updateSummary(
        `[Chapter ${chapterNumber} — ${newCh.heading}]\n${newCh.body}`
      );

      await loadBookshelf();
    } catch (err) {
      setError(
        err?.message ||
          'That chapter could not be regenerated. Please try again.'
      );
    } finally {
      setStatus('idle');
    }
  };

  // Build a format-aware prompt for rewriting only the selected entry.
  const regeneratePrompt = (book, index) => {
    const parts = [];
    const oldCh = book.chapters[index];

    const chapterNumber =
      Number(oldCh?.chapter_number) || index + 1;

    const format = primarySelection(book.format, 'Novel');

    const entryLabel =
      format === 'Short story collection'
        ? 'short story'
        : format === 'Episodic series'
          ? 'episode'
          : 'chapter';

    const rewriteInstruction =
      format === 'Short story collection'
        ? `Rewrite ONLY Short Story ${chapterNumber} in the collection "${book.title}". Make this a complete, independent short story with its own central situation, development, and satisfying resolution. It may share characters or a world with other stories, but must have its own plot. Do not rewrite any other entry.`
        : format === 'Episodic series'
          ? `Rewrite ONLY Episode ${chapterNumber} of "${book.title}". Give the episode a clear central event and a satisfying resolution while preserving continuity with the recurring cast and world. Do not rewrite any other episode.`
          : format === 'Serialized chapters'
            ? `Rewrite ONLY Chapter ${chapterNumber} of the serialized story "${book.title}". Preserve the ongoing plot and give the installment appropriate forward momentum and, where suitable, a hook for the next installment. Do not rewrite other chapters.`
            : format === 'Novel'
              ? `Rewrite ONLY Chapter ${chapterNumber} of the novel "${book.title}". Preserve the connected narrative, character development, and larger plot. Do not rewrite other chapters.`
              : `Rewrite ONLY ${entryLabel} ${chapterNumber} of "${book.title}". Preserve the established narrative structure and the entry's appropriate ending. Do not rewrite any other entries.`;

    parts.push(rewriteInstruction);
    parts.push(persistentContext(book));

    if (book.summary && book.summary.trim()) {
      parts.push(
        `Rolling summary of the story so far. Use it to preserve relevant continuity, while respecting the selected format:\n${book.summary}`
      );
    }

    const others = (book.chapters || [])
      .map((c, i) =>
        i === index
          ? ''
          : `[${format === 'Short story collection'
              ? 'Other short story'
              : format === 'Episodic series'
                ? 'Other episode'
                : 'Other chapter'} ${Number(c.chapter_number) || i + 1} — ${c.heading}]\n${(
              c.body || ''
            ).slice(0, 900)}`
      )
      .filter(Boolean)
      .join('\n\n');

    if (others) {
      parts.push(
        format === 'Short story collection'
          ? `Other stories for reference. Preserve shared-world details when useful, but do not copy their central plots or merge them into the story being rewritten:\n${others}`
          : `Other entries for continuity. Do not rewrite or contradict them:\n${others}`
      );
    }

    const previousGenres = chapterGenreText(book, index);
    if (previousGenres) parts.push(`Preserve the genre blend for this ${entryLabel}: ${previousGenres}.`);

    const oldCreativeSettings = chapterDirectionText(oldCh?.creativeSettings || {});
    if (oldCreativeSettings) parts.push(oldCreativeSettings);

    const [min, max] = resolveRange(
      oldCh?.lengthMode,
      oldCh?.wordMin,
      oldCh?.wordMax
    );

    if (max) {
      parts.push(
        `Aim for approximately ${min.toLocaleString()} to ${max.toLocaleString()} words for this rewritten ${entryLabel}. Develop it fully without unnecessary padding.`
      );
    } else if (min) {
      parts.push(
        `Aim for at least approximately ${min.toLocaleString()} words for this rewritten ${entryLabel}.`
      );
    }

    parts.push(
      `The rewritten ${entryLabel} must fit the selected format and remain consistent with the established characters, setting, tone, and relevant continuity.`
    );

    parts.push(
      'Return only this entry as an object with "heading" and "body". The heading should be short and evocative. Separate paragraphs within the body with two newline characters.'
    );

    return parts.join('\n\n');
  };

  // Explicit Save Chapter action. Only this function marks the edited chapter
  // as saved and sends the saved chapter collection to MySQL.
  const saveChapterEdit = async (index, ch) => {
    const current = bookRef.current;
    if (!current?.id) return;

    const existingChapter = current.chapters[index];
    if (!existingChapter) return;

    const chapterNumber =
      Number(existingChapter.chapter_number) || index + 1;

    const chapters = current.chapters.map((c, i) =>
      i === index
        ? {
            ...c,
            ...ch,
            chapter_number: chapterNumber,
            saved: true,
            wordCount: countWords(ch.body ?? c.body)
          }
        : c
    );

    const next = { ...current, chapters };
    setBook(next);
    setSaving(true);
    setError('');

    try {
      await updateBook(current.id, {
        chapters,
        chapter_count: savedChaptersOnly(chapters).length
      });

      // The chapter is explicitly saved, so now update and persist the
      // rolling summary based on saved chapters.
      const savedText = savedChaptersOnly(chapters)
        .map(
          (chapter) =>
            `[Chapter ${chapter.chapter_number} — ${chapter.heading}]\n${chapter.body || ''}`
        )
        .join('\n\n');

      await updateSummary(savedText, { persist: true });
      await loadBookshelf();
    } catch (err) {
      setError(err?.message || 'The chapter could not be saved.');

      // Keep the local draft, but revert its saved flag if persistence failed.
      setBook((previous) => {
        if (!previous) return previous;

        return {
          ...previous,
          chapters: previous.chapters.map((chapter, i) =>
            i === index
              ? { ...chapter, saved: false }
              : chapter
          )
        };
      });
    } finally {
      setSaving(false);
    }
  };

  // Adding a chapter creates a draft only. It is not stored in MySQL.
  const addChapterAfter = async (index, mode = 'ai') => {
    const current = bookRef.current;
    if (!current?.id) return;

    const isManual = mode === 'manual';
    const chapterNumber = index + 2;

    const newCh = {
      heading: isManual ? `Chapter ${chapterNumber}` : '',
      body: '',
      mode,
      manual: isManual,
      genre: 'Auto',
      lengthMode: 'Auto',
      lengthLabel: '',
      chapter_number: chapterNumber,
      saved: false
    };

    const chapters = [...current.chapters];
    chapters.splice(index + 1, 0, newCh);

    // Keep stored chapter numbers aligned with the order shown in the reader.
    const orderedChapters = chapters.map((chapter, chapterIndex) => ({
      ...chapter,
      heading:
        chapter.manual && /^Chapter \d+$/i.test(chapter.heading || '')
          ? `Chapter ${chapterIndex + 1}`
          : chapter.heading,
      chapter_number: chapterIndex + 1
    }));

    setBook({ ...current, chapters: orderedChapters });
    return newCh;
  };

  // Deleting a chapter explicitly removes it from the working copy.
  // If it was saved, persist the deletion without saving any draft chapters.
  // The active workspace stays open even when the last saved chapter is removed.
  const deleteChapter = async (index) => {
    const current = bookRef.current;
    if (!current?.id) return;

    const removedChapter = current.chapters[index];
    if (!removedChapter) return;

    const savedCountBefore = savedChaptersOnly(
      current.chapters || []
    ).length;

    const isLastSavedChapter =
      removedChapter.saved === true && savedCountBefore === 1;

    // StoryReader already displays the first deletion confirmation.
    // These three additional confirmations apply only to the last saved chapter.
    if (isLastSavedChapter) {
      const stageTwo = window.confirm(
        'This is your last saved chapter. Deleting it will remove this story from Saved Stories. Continue?'
      );

      if (!stageTwo) return;

      const stageThree = window.confirm(
        'Your current writing workspace will remain open, but this story will no longer appear in Saved Stories until you save a chapter again. Do you understand?'
      );

      if (!stageThree) return;

      const stageFour = window.confirm(
        'FINAL CONFIRMATION: Delete the last saved chapter? This action cannot be undone.'
      );

      if (!stageFour) return;
    }

    const chapters = current.chapters
      .filter((_, i) => i !== index)
      .map((chapter, chapterIndex) => ({
        ...chapter,
        heading:
          chapter.manual && /^Chapter \d+$/i.test(chapter.heading || '')
            ? `Chapter ${chapterIndex + 1}`
            : chapter.heading,
        chapter_number: chapterIndex + 1
      }));
    const next = { ...current, chapters };

    setBook(next);
    setError('');

    try {
      await updateBook(current.id, {
        chapters,
        chapter_count: savedChaptersOnly(chapters).length
      });
    } catch (err) {
      // Restore the original workspace if the database update fails.
      setBook(current);
      setError(err?.message || 'The chapter could not be deleted.');
      return;
    }

    // Refresh the summary using only the remaining saved chapters.
    const savedText = savedChaptersOnly(chapters)
      .map(
        (chapter) =>
          `[Chapter ${chapter.chapter_number} — ${chapter.heading}]\n${chapter.body || ''}`
      )
      .join('\n\n');

    if (savedText.trim()) {
      await updateSummary(savedText, { persist: true });
    } else {
      setBook((previous) =>
        previous ? { ...previous, summary: '' } : previous
      );

      try {
        await updateBook(current.id, { summary: '' });
      } catch {
        /* summary persistence is best-effort */
      }
    }

    // The story remains active in the workspace, but disappears from the shelf
    // when it has no saved chapters.
    await loadBookshelf();
  };

  const deleteSavedBook = async (id) => {
    const confirmed = window.confirm(
      'Delete this story and all its chapters? This cannot be undone.'
    );

    if (!confirmed) return false;

    await deleteBookApi(id);

    setBookshelf((previous) =>
      previous.filter(
        (savedBook) => String(savedBook.id) !== String(id)
      )
    );

    if (String(bookRef.current?.id) === String(id)) {
      setBook(null);
      setStarted(false);
      setView('stories');
    }

    return true;
  };

  // Save Story saves metadata such as the title, not unsaved chapter drafts.
  // A story cannot be saved to My Stories unless it has at least one saved chapter.
  const saveStory = async (title) => {
    const current = bookRef.current;
    if (!current?.id) return;

    if (savedChaptersOnly(current.chapters || []).length === 0) {
      setError(
        'Save at least one chapter before saving this story to My Stories.'
      );
      return;
    }

    setSaving(true);
    setError('');

    try {
      const next = { ...current, title };
      setBook(next);

      await updateBook(current.id, { title });
      await loadBookshelf();
    } catch (err) {
      setError(err?.message || 'The story could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const openBook = async (id) => {
    setError('');
    setView('workspace');
    setStarted(true);

    let saved;

    try {
      saved = await getBookApi(id);
    } catch {
      saved = null;
    }

    if (!saved) {
      setError('That story could not be opened.');
      return;
    }

    const chapters = normalizeLoadedChapters(saved.chapters || []);
    const openedBook = {
      id: saved.id,
      title: saved.title,
      idea: saved.idea || '',
      perspective: normalizePerspective(saved.perspective),
      audience: normalizeAudience(saved.audience).join(' + '),
      format: normalizeFormat(saved.format).join(' + '),
      language: saved.language || 'English',
      genre: saved.genre || 'Auto',
      characters: saved.characters || [],
      setting: saved.setting || 'Auto',
      storySettings: saved.story_settings || {},
      chapters,
      directions: saved.directions || [],
      summary: saved.summary || '',
      story_length:
        saved.story_length || mapLegacyLength(saved.story_length),
      cover_url: saved.cover_url || null
    };

    setBook(openedBook);

    // Older stories may have no saved cover because earlier image writes
    // exceeded the database TEXT limit. Generate one when such a story opens.
    if (!openedBook.cover_url && chapters.length > 0) {
      setCoverStatus('painting');

      try {
        const url = await generateInitialCover(openedBook);

        if (url) {
          setBook((prev) =>
            prev?.id === openedBook.id
              ? { ...prev, cover_url: url }
              : prev
          );
          await loadBookshelf();
        }
      } catch (err) {
        setError(
          err?.message || 'The book cover could not be generated. Please try again.'
        );
      } finally {
        setCoverStatus('idle');
      }
    }

    setIdea('');
    setCharacters([]);
    setSetting('');

    setConfig({
      perspective: normalizePerspective(saved.perspective),
      audience: normalizeAudience(saved.audience),
      format: normalizeFormat(saved.format),
      language: saved.language || 'English'
    });
    setStorySettings({ ...DEFAULT_STORY_SETTINGS, ...(saved.story_settings || {}) });

    setChapterSettings(DEFAULT_CHAPTER);
    setSuggestions([]);
  };

  const continueAutomatically = async () => {
    const current = bookRef.current;
    if (!current?.id) return;

    const options = suggestions
      .filter((suggestion) => typeof suggestion === 'string' && suggestion.trim())
      .slice(0, 3);

    if (!options.length) {
      return generateNextChapter('');
    }

    if (generatingRef.current) return;

    generatingRef.current = true;
    setStatus('choosing');
    setError('');

    try {
      const result = await callGemini(
        chooseSuggestionPrompt(current, options),
        suggestionChoiceSchema
      );

      const selected = options.find(
        (option) => option === result?.suggestion?.trim()
      ) || options[0];

      generatingRef.current = false;
      await generateNextChapter(selected);
    } catch (err) {
      generatingRef.current = false;
      setStatus('idle');
      setError(
        err?.message || 'The next chapter direction could not be selected. Please try again.'
      );
    }
  };

  return {
    book,
    started,
    view,
    startNewStory,
    goToStart,
    goToStories,
    bookshelf,
    loadBookshelf,
    idea,
    setIdea,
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
    suggestions,
    storyIdeas,
    storyIdeasLoading,
    applyingIdeaId,
    generateStoryIdeas,
    applyStoryIdea,
    saving,
    coverStatus,
    generate,
    generateNextChapter,
    expandSuggestion,
    continueAutomatically,
    regenerateChapter,
    saveChapterEdit,
    addChapterAfter,
    deleteChapter,
    deleteSavedBook,
    saveStory,
    openBook
  };
}