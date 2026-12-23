import { useEffect, useMemo, useRef, useState } from 'react';
import { checkStory } from '../../coach/checkStory';
import { checkCriteria } from '../../coach/checkCriteria';
import { passes } from '../../coach/summary';
import type { Finding } from '../../coach/types';
import { loadReferences } from '../../content/load';
import { loadDraft, useDraftAutosave, type Draft } from '../../progress/drafts';
import { loadProgress, saveProgress } from '../../progress/store';
import { usePageTitle } from '../../layout/usePageTitle';
import { Button } from '../../ui';
import { useAnnounce, useCopy } from '../../ui/useCopy';
import { CoachPanel } from './CoachPanel';
import { coachSummary } from './coachSummary';
import { COACH_PAUSE_MS } from './pause';
import { nextStep } from './tips';
import { showAdvice } from './showAdvice';
import { downloadText } from './download';
import { PRIORITY_LABEL, toJiraCsv, toMarkdown, type LabStory } from './exportStory';
import styles from './StoryLab.module.css';

const PRIORITIES: LabStory['priority'][] = ['Must', 'Should', 'Could', "Won't"];
const OWN_ROLE = '__own';
/** Roles as they appear in the levels (lower case, used after "As a"). */
const ROLES = [
  'customer',
  'chequing account holder',
  'credit card holder',
  'student',
  'small business owner',
  'saver',
  'home buyer',
  'newcomer to Canada',
];
const INVEST: { name: string; hint: string }[] = [
  { name: 'Independent', hint: 'Could the team build it in any order, without waiting for another story?' },
  { name: 'Negotiable', hint: 'Does it give the gist of the need and leave the details to talk through?' },
  { name: 'Valuable', hint: 'Does the customer get something they care about, not just technical work?' },
  { name: 'Estimable', hint: 'Is it clear enough for the team to size? If not, a spike can find out.' },
  { name: 'Small', hint: 'Could the team finish it in a few person-days, or a few person-weeks at most?' },
  { name: 'Testable', hint: 'Is there a clear way to show it is done, usually through its criteria?' },
];
/** "a" or "an" by sound: hour/honest take "an", uni/use/one take "a", acronyms by letter name (MBA). */
function articleFor(role: string): 'a' | 'an' {
  const r = role.trim();
  const lower = r.toLowerCase();
  if (/^(hour|honest|honou?r|heir)/.test(lower)) return 'an';
  if (/^(uni|use|usu|ut|eu|one|ubiq)/.test(lower)) return 'a';
  if (/^[aeiou]/.test(lower)) return 'an';
  if (/^[FHLMNRSX][A-Z]{1,4}\b/.test(r)) return 'an';
  return 'a';
}
const NOT_EMPTY = 'Your story already has text, so nothing was changed.';
/** The Story Lab's draft key in the progress save. */
const DRAFT_KEY = 'lab';
const NO_DRAFT: Draft = { story: '', criteria: '' };
const SUMMARY_ID = 'lab-coach-summary';

/** The coach's findings for the story and for the criteria, kept apart so each box can be marked. */
function labFindings(story: string, criteria: string, backlog: string[]): { story: Finding[]; criteria: Finding[] } {
  return {
    story: checkStory(story, { template: 'connextra-with-ends', backlog }),
    criteria: checkCriteria(criteria, { ownStory: true }),
  };
}

/** Older saves have labBacklog strings without labStories: show them as stories with no criteria. */
function withLegacy(p: { labBacklog: string[]; labStories: LabStory[] }): LabStory[] {
  const extra = p.labBacklog
    .slice(p.labStories.length)
    .map((story): LabStory => ({ story, criteria: '', priority: 'Should' }));
  return [...p.labStories, ...extra];
}

export function StoryLab() {
  usePageTitle('Story Lab');
  const refs = useMemo(() => loadReferences(), []);
  // the draft comes back on the next visit.
  const [restored] = useState(() => loadDraft(DRAFT_KEY) ?? NO_DRAFT);
  const [story, setStory] = useState(restored.story);
  const [criteria, setCriteria] = useState(restored.criteria);
  const [priority, setPriority] = useState<LabStory['priority']>('Should');
  const [backlog, setBacklog] = useState<string[]>(() => loadProgress().labBacklog);
  const [saved, setSaved] = useState<LabStory[]>(() => withLegacy(loadProgress()));
  // null = nothing shown yet (initial / blank state); a restored draft is checked at once.
  const [shown, setShown] = useState<Finding[] | null>(() => {
    if (restored.story.trim() === '' && restored.criteria.trim() === '') return null;
    const f = labFindings(restored.story.trim(), restored.criteria.trim(), loadProgress().labBacklog);
    return [...f.story, ...f.criteria];
  });
  const [forced, setForced] = useState(false); // Check pressed on blank input
  // Boxes marked aria-invalid by the last Check, until the learner edits them (B13).
  const [invalid, setInvalid] = useState({ story: false, criteria: false });
  const { clear: clearDraft } = useDraftAutosave({ [DRAFT_KEY]: { story, criteria } }, { [DRAFT_KEY]: NO_DRAFT });
  const [roleChoice, setRoleChoice] = useState('');
  const [ownRole, setOwnRole] = useState('');
  const [focusTick, setFocusTick] = useState(0);
  const [invest, setInvest] = useState<string[]>([]); // self-assessed, never saved
  const storyRef = useRef<HTMLTextAreaElement>(null);
  const { status: copyStatus, copiedKey, copy, announce, clear } = useCopy();
  // Role messages get their own line under the role row, so they are in view on a phone.
  const roleNote = useAnnounce();

  // After a role is inserted, focus the story box with the caret at the end.
  useEffect(() => {
    const box = storyRef.current;
    if (focusTick === 0 || !box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  }, [focusTick]);

  const cleanStory = story.trim();
  const cleanCriteria = criteria.trim();
  const blank = cleanStory === '' && cleanCriteria === '';
  // Always current: used for canAdd and add(). The debounce only delays what is displayed.
  const byField = useMemo(() => labFindings(cleanStory, cleanCriteria, backlog), [cleanStory, cleanCriteria, backlog]);
  const live = useMemo(() => [...byField.story, ...byField.criteria], [byField]);

  useEffect(() => {
    if (blank) return;
    const t = setTimeout(() => setShown(live), COACH_PAUSE_MS);
    return () => clearTimeout(t);
  }, [live, blank]);

  // Blank inputs: back to the initial state; only the Check button may show the empty-input finding.
  const display = blank && !forced ? null : shown;
  const canAdd = cleanStory !== '' && passes(live);

  const add = () => {
    if (!canAdd) return;
    const entry: LabStory = { story: cleanStory, criteria: cleanCriteria, priority };
    const nextBacklog = [...backlog, entry.story];
    const nextSaved = [...saved, entry];
    saveProgress({ ...loadProgress(), labBacklog: nextBacklog, labStories: nextSaved });
    setBacklog(nextBacklog);
    setSaved(nextSaved);
    setStory('');
    setCriteria('');
    setShown(null);
    setForced(false);
    setInvalid({ story: false, criteria: false });
    clearDraft([DRAFT_KEY]);
    // Replaces any earlier message (such as "Copied."), and is announced again on a repeat (B7).
    announce('Added to backlog');
  };

  // Check shows the findings at once and always announces the summary, even when it is the same
  // text the coach already shows (B10). Boxes with something to fix are marked (B13).
  const check = () => {
    setShown(live);
    setForced(true);
    setInvalid({ story: !passes(byField.story), criteria: !passes(byField.criteria) });
    announce(coachSummary(live));
    setChecks((n) => n + 1);
  };

  // On a phone the coach sits under the form: bring its advice into view after a Check.
  const [checks, setChecks] = useState(0);
  useEffect(() => {
    if (checks > 0) showAdvice(SUMMARY_ID);
  }, [checks]);

  // Any edit ends a forced Check; emptying both boxes also drops old findings.
  const edit = (nextStory: string, nextCriteria: string) => {
    setInvalid((cur) => ({
      story: cur.story && nextStory === story,
      criteria: cur.criteria && nextCriteria === criteria,
    }));
    setStory(nextStory);
    setCriteria(nextCriteria);
    setForced(false);
    clear();
    roleNote.clear();
    if (nextStory.trim() === '' && nextCriteria.trim() === '') setShown(null);
  };

  // Only the Insert role button (or Enter in the own-role box) changes the story: picking an
  // option alone must not change content or move focus (WCAG 3.2.2).
  const insertRole = () => {
    const role = (roleChoice === OWN_ROLE ? ownRole : roleChoice).trim();
    if (role === '') {
      roleNote.announce('Choose a role first.');
      return;
    }
    if (story.trim() !== '') {
      roleNote.announce(NOT_EMPTY);
      return;
    }
    edit(`As ${articleFor(role)} ${role}, I want `, criteria);
    if (roleChoice === OWN_ROLE) setOwnRole('');
    setFocusTick((n) => n + 1);
  };

  const toggleInvest = (name: string) =>
    setInvest((cur) => (cur.includes(name) ? cur.filter((n) => n !== name) : [...cur, name]));

  const copyText = () => {
    if (blank) {
      announce('Nothing to copy yet. Write a story first.');
      return;
    }
    void copy('story', cleanCriteria === '' ? cleanStory : `${cleanStory}\n\n${cleanCriteria}`, 'Copied.');
  };

  const empty = saved.length === 0;

  return (
    <div>
      <h1 tabIndex={-1} className={styles.title}>Story Lab</h1>
      <p className={styles.lede}>Write a story and its acceptance criteria. The coach checks as you type.</p>
      <div className={styles.layout}>
        <div className={styles.formCol}>
          <div className={styles.roleRow}>
            <label htmlFor="lab-role" className={styles.inlineLabel}>Pick a role</label>
            <select
              id="lab-role"
              name="role"
              className={styles.select}
              value={roleChoice}
              onChange={(e) => {
                setRoleChoice(e.target.value);
                // The role message was about the old choice.
                roleNote.clear();
              }}
            >
              <option value="">Choose a role</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value={OWN_ROLE}>Type your own</option>
            </select>
            {roleChoice === OWN_ROLE && (
              <>
                <label htmlFor="lab-own-role" className={styles.inlineLabel}>Your role</label>
                <input
                  id="lab-own-role"
                  name="own-role"
                  type="text"
                  className={styles.textInput}
                  value={ownRole}
                  autoComplete="off"
                  onChange={(e) => {
                    setOwnRole(e.target.value);
                    roleNote.clear();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      insertRole();
                    }
                  }}
                />
              </>
            )}
            <Button variant="secondary" onClick={insertRole}>
              Insert role
            </Button>
          </div>
          <p role="status" data-testid="lab-role-status" className={styles.roleStatus}>
            {roleNote.status}
          </p>
          <label htmlFor="lab-story" className={styles.label}>User story</label>
          <textarea
            id="lab-story"
            name="story"
            autoComplete="off"
            ref={storyRef}
            className={styles.field}
            rows={3}
            value={story}
            aria-describedby={SUMMARY_ID}
            aria-invalid={invalid.story || undefined}
            onChange={(e) => edit(e.target.value, criteria)}
          />
          <label htmlFor="lab-criteria" className={styles.label}>Acceptance criteria</label>
          <textarea
            id="lab-criteria"
            name="criteria"
            autoComplete="off"
            className={`${styles.field} ${styles.crit}`}
            rows={5}
            value={criteria}
            aria-describedby={SUMMARY_ID}
            aria-invalid={invalid.criteria || undefined}
            onChange={(e) => edit(story, e.target.value)}
          />
          <div className={styles.row}>
            <label htmlFor="lab-priority" className={styles.inlineLabel}>Priority</label>
            <select
              id="lab-priority"
              name="priority"
              className={styles.select}
              value={priority}
              onChange={(e) => setPriority(e.target.value as LabStory['priority'])}
            >
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <span className={styles.spacer} />
            <Button variant="secondary" onClick={check}>
              Check
            </Button>
            <Button
              variant="secondary"
              ariaLabel={`${copiedKey === 'story' ? 'Copied' : 'Copy'} story and criteria`}
              onClick={copyText}
            >
              {copiedKey === 'story' ? 'Copied' : 'Copy'}
            </Button>
            <Button
              variant="primary"
              onClick={add}
              disabled={!canAdd}
              describedBy={canAdd ? undefined : 'lab-add-note'}
            >
              Add to backlog
            </Button>
          </div>
          {!canAdd && (
            <p id="lab-add-note" className={styles.note}>
              Add to backlog unlocks when nothing is left to fix.
            </p>
          )}
          <p role="status" data-testid="lab-status" className={styles.added}>
            {copyStatus}
          </p>
        </div>
        <CoachPanel findings={display ?? []} refs={refs} checked={display !== null} summaryId={SUMMARY_ID} tip={nextStep(cleanCriteria)} />
        <fieldset className={styles.invest}>
          <legend className={styles.legend}>INVEST check</legend>
          <p className={styles.note}>The coach can’t judge these. Tick what you believe is true.</p>
          <ul className={styles.investList}>
            {INVEST.map((i) => (
              <li key={i.name}>
                <label className={styles.investItem}>
                  <input
                    type="checkbox"
                    className={styles.checkbox}
                    checked={invest.includes(i.name)}
                    onChange={() => toggleInvest(i.name)}
                  />
                  <span>
                    <b>{i.name}</b> <span className={styles.hint}>{i.hint}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <Button variant="secondary" onClick={() => setInvest([])}>
            Clear the checklist
          </Button>
        </fieldset>
        <section aria-labelledby="backlog-h" className={styles.backlog}>
          <h2 id="backlog-h" className={styles.h2}>Backlog ({saved.length})</h2>
          {empty ? (
            <p className={styles.empty}>No stories yet.</p>
          ) : (
            <ul className={styles.items}>
              {saved.map((s, i) => (
                <li key={i} className={styles.item}>
                  <span className={styles.pill}>Priority: {PRIORITY_LABEL[s.priority]}</span>
                  <span className={styles.storyText}>{s.story}</span>
                </li>
              ))}
            </ul>
          )}
          <div className={styles.row}>
            <Button
              variant="secondary"
              disabled={empty}
              onClick={() => downloadText('user-stories.md', toMarkdown(saved), 'text/markdown')}
            >
              Download Markdown
            </Button>
            <Button
              variant="secondary"
              disabled={empty}
              onClick={() => downloadText('user-stories.csv', toJiraCsv(saved), 'text/csv')}
            >
              Download Jira CSV
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
