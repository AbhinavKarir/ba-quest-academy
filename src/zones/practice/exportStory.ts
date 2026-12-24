export type LabStory = {
  story: string;
  criteria: string;
  priority: 'Must' | 'Should' | 'Could' | "Won't";
};

/** Older saves have labBacklog strings without labStories: show them as stories with no criteria. */
export function withLegacy(p: { labBacklog: string[]; labStories: LabStory[] }): LabStory[] {
  const extra = p.labBacklog
    .slice(p.labStories.length)
    .map((story): LabStory => ({ story, criteria: '', priority: 'Should' }));
  return [...p.labStories, ...extra];
}

/**
 * The priority as a learner reads it. The stored value keeps its straight apostrophe ("Won't") so saved
 * progress still loads; only the shown text uses the curly one.
 */
export const PRIORITY_LABEL: Record<LabStory['priority'], string> = {
  Must: 'Must',
  Should: 'Should',
  Could: 'Could',
  "Won't": 'Won\u2019t',
};

const JIRA_PRIORITY: Record<LabStory['priority'], string> = {
  Must: 'Highest',
  Should: 'High',
  Could: 'Medium',
  "Won't": 'Lowest',
};

/** The criteria as lines, without bullets or numbers. */
export const criteriaLines = (criteria: string): string[] =>
  criteria
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim().replace(/^(?:[-*•]\s+|\d{1,3}[.)]\s+)/, '').trim())
    .filter((l) => l.length > 0);

export function toMarkdown(stories: LabStory[]): string {
  const parts = ['# User stories'];
  stories.forEach((st, i) => {
    const lines = [
      `## Story ${i + 1}`,
      '',
      st.story,
      '',
      `**Priority:** ${PRIORITY_LABEL[st.priority]}`,
      '',
      '**Acceptance criteria:**',
      '',
      ...criteriaLines(st.criteria).map((l) => `- ${l}`),
    ];
    parts.push(lines.join('\n'));
  });
  return parts.join('\n\n') + '\n';
}

// Spreadsheet formula injection guard: neutralise cells that start with a formula trigger.
const guard = (v: string): string => (/^\s*[=+\-@]/.test(v) ? `'${v}` : v);

// RFC 4180 field escaping.
const field = (v: string): string =>
  /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;

export function toJiraCsv(stories: LabStory[]): string {
  const rows = ['Summary,Description,Issue Type,Priority'];
  for (const st of stories) {
    rows.push(
      [guard(st.story), guard(criteriaLines(st.criteria).join('\n')), 'Story', JIRA_PRIORITY[st.priority]]
        .map(field)
        .join(','),
    );
  }
  return rows.join('\r\n');
}
