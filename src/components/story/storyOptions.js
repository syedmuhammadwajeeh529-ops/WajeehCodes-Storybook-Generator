// Central, configurable sources of truth for story-level and chapter-level options.
// Changing these values updates selectors, prompt guidance, and validation.

// Word-count ranges for one chapter / entry.
export const CHAPTER_RANGES = {
  Short: [500, 1000],
  Medium: [1000, 2000],
  Long: [2000, 4000]
};

export const LENGTH_OPTIONS = ['Short', 'Medium', 'Long', 'Custom'];

// Narrative perspective is deliberately limited to the three core grammatical perspectives.
export const PERSPECTIVES = ['First person', 'Second person', 'Third person'];

export const AUDIENCES = [
  'Auto',
  'Children',
  'Children: boys',
  'Children: girls',
  'Teenagers',
  'Teenage boys',
  'Teenage girls',
  'Young adults',
  'Young adult men',
  'Young adult women',
  'Adults',
  'Adult men',
  'Adult women',
  'All ages'
];

// Formats describe how the generated entry should actually be structured.
// Multiple selections are supported: the first selected format is primary;
// compatible additional formats act as structural modifiers.
export const FORMATS = [
  'Auto',
  'Novel',
  'Novella',
  'Serialized chapters',
  'Short story collection',
  'Episodic series',
  'Screenplay',
  'Stage play',
  'Graphic novel / comic script',
  'Interactive fiction',
  'Poetry collection',
  'Flash fiction collection',
  'Audio drama'
];

export const FORMAT_DESCRIPTIONS = {
  Auto: 'Let the generator choose the best structure for the idea.',
  Novel: 'One continuous long-form prose narrative. Chapters advance a central plot, develop character arcs, and build toward an overall resolution.',
  Novella: 'A shorter, tightly focused continuous prose narrative with a smaller cast, limited subplots, and a compact central conflict.',
  'Serialized chapters': 'Connected installments released chapter by chapter. Each installment makes meaningful progress and ends with a compelling hook, reveal, or question. This can be combined with Novel or Novella.',
  'Short story collection': 'A collection of distinct, complete short stories. Each entry has its own beginning, development, and ending; stories may share a world or theme but do not simply continue one plot.',
  'Episodic series': 'A recurring cast or setting with self-contained episodes. Each episode resolves its central event while allowing longer character arcs to continue.',
  Screenplay: 'Film/TV script layout: scene headings (INT./EXT.), concise visual action, character names above dialogue, dialogue blocks, and occasional transitions. Avoid novel-style interior narration.',
  'Stage play': 'Theatrical script layout: acts and scenes, stage directions in parentheses or brackets, character names, and dialogue. Write for performance on a stage.',
  'Graphic novel / comic script': 'Page-and-panel layout with panel numbers, visual descriptions, captions, dialogue, and sound effects. Keep directions clear for an illustrator.',
  'Interactive fiction': 'A branching story presented in scenes with clearly labelled reader choices and distinct consequences or branch destinations. Do not pretend a choice was made by the reader.',
  'Poetry collection': 'A sequence of poems with individual titles, deliberate line breaks, stanzas, and a coherent collection theme. Do not force prose chapter formatting.',
  'Flash fiction collection': 'A set of very short, complete fictional pieces. Each piece is focused, self-contained, and economical, with a clear emotional or narrative turn.',
  'Audio drama': 'An audio-first script using scene labels, character dialogue, sound-effect cues (SFX), music cues (MUSIC), and narration only when needed. Avoid visual-only description.'
};

export const LANGUAGES = [
  'Auto',
  'English',
  'Arabic',
  'Urdu',
  'Hindi',
  'Bengali',
  'Punjabi',
  'Gujarati',
  'Marathi',
  'Tamil',
  'Telugu',
  'Malayalam',
  'Kannada',
  'Nepali',
  'Sinhala',
  'Persian',
  'Turkish',
  'Azerbaijani',
  'Indonesian',
  'Malay',
  'Filipino',
  'Vietnamese',
  'Thai',
  'Chinese (Simplified)',
  'Chinese (Traditional)',
  'Japanese',
  'Korean',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Italian',
  'Dutch',
  'Russian',
  'Ukrainian',
  'Polish',
  'Czech',
  'Romanian',
  'Greek',
  'Hebrew',
  'Swedish',
  'Norwegian',
  'Danish',
  'Finnish',
  'Hungarian',
  'Swahili'
];

// Multiple chapter genres can be combined. The first selected genre is primary.
export const GENRES = [
  'Auto',
  'Fantasy',
  'Science Fiction',
  'Adventure',
  'Mystery',
  'Crime',
  'Thriller',
  'Psychological',
  'Horror',
  'Supernatural',
  'Historical Fiction',
  'Drama',
  'Romance',
  'Comedy',
  'Action',
  'Dystopian',
  'Utopian',
  'Western',
  'War',
  'Survival',
  'Coming-of-Age',
  'Slice of Life',
  'Family',
  'Sports',
  'Political',
  'Satire',
  'Gothic',
  'Mythology',
  'Fairy Tale',
  'Magical Realism',
  'Literary Fiction',
  'Tragedy',
  'Custom'
];

export const ABSOLUTE_MAX_WORDS = 10000;

export function lengthLabel(mode, wordMin, wordMax) {
  if (mode === 'Custom') {
    const min = Number(wordMin) || 0;
    const max = Number(wordMax) > min ? Number(wordMax) : null;
    return max ? `${min.toLocaleString()}–${max.toLocaleString()} words` : `${min.toLocaleString()}+ words`;
  }
  const preset = CHAPTER_RANGES[mode] || CHAPTER_RANGES.Short;
  return `${preset[0].toLocaleString()}–${preset[1].toLocaleString()} words`;
}
