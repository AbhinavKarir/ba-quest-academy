import { StrictMode } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { StoryLab } from './StoryLab';
import { COACH_PAUSE_MS } from './pause';
import { defaultProgress, loadProgress, PROGRESS_KEY, saveProgress, __resetProgressMemoryForTests } from '../../progress/store';
import { loadReferences } from '../../content/load';

const GOOD_STORY = 'As a customer, I want to set a low-balance alert, so that I avoid overdraft fees.';
const GOOD_AC = 'Given my balance is below $50, When the day ends, Then I receive an alert';
const NO_SO_THAT = 'As a customer, I want to set a low-balance alert.';

const storyBox = () => screen.getByLabelText('User story');
const criteriaBox = () => screen.getByLabelText('Acceptance criteria');
// Shared Button keeps disabled buttons focusable (aria-disabled), so "disabled" is aria-disabled="true".
const expectDisabled = (el: HTMLElement) => expect(el).toHaveAttribute('aria-disabled', 'true');
const expectEnabled = (el: HTMLElement) => expect(el).not.toHaveAttribute('aria-disabled');

beforeEach(() => {
  localStorage.clear();
  __resetProgressMemoryForTests();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('StoryLab', () => {
  it('shows the coach scope text and no findings initially', () => {
    render(<StoryLab />);
    expect(screen.getByText('The coach checks structure, not business value.')).toBeVisible();
    expect(screen.queryByText(/missing its \u2018so that\u2019/)).toBeNull();
  });

  it('shows the so-that finding after a pause in typing', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS - 1); });
    expect(screen.queryByText(/missing its \u2018so that\u2019/)).toBeNull();
    act(() => { vi.advanceTimersByTime(2); });
    expect(screen.getByText(/missing its \u2018so that\u2019/)).toBeInTheDocument();
  });

  it('Check button shows findings immediately', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText(/missing its \u2018so that\u2019/)).toBeInTheDocument();
  });

  it('finding card has criterion, why, fix, example and a source link from references.json', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const card = screen.getByText(/missing its \u2018so that\u2019/).closest('article') as HTMLElement;
    expect(card).not.toBeNull();
    const c = within(card);
    expect(c.getByText('Fix this before saving')).toBeInTheDocument(); // CoachCard tag; criterion is <strong>, not a heading
    expect(c.getByText('Why it matters')).toBeInTheDocument();
    expect(c.getByText('How to fix')).toBeInTheDocument();
    expect(c.getByText('Example')).toBeInTheDocument();
    const link = c.getByRole('link');
    const urls = loadReferences().map((r) => r.url);
    expect(urls).toContain(link.getAttribute('href'));
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('groups firm findings under "Fix this" before hints', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Fix this before saving')).toBeInTheDocument();
    expect(screen.getByText('Worth a look')).toBeInTheDocument(); // empty criteria hint
  });

  it('the coach summary line is not its own live region: Check announces through the status line (B8)', () => {
    render(<StoryLab />);
    expect(screen.getByTestId('coach-summary')).not.toHaveAttribute('aria-live');
    expect(screen.getByTestId('coach-summary').closest('[aria-live], [role="status"]')).toBeNull();
  });

  it('every control has a visible label and priority defaults to Should', () => {
    render(<StoryLab />);
    expect(storyBox()).toBeInTheDocument();
    expect(criteriaBox()).toBeInTheDocument();
    const sel = screen.getByLabelText('Priority') as HTMLSelectElement;
    expect(sel.value).toBe('Should');
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(['Must', 'Should', 'Could', "Won't"]);
  });

  it('Add to backlog is disabled until the story passes, then saves to labBacklog and labStories', () => {
    render(<StoryLab />);
    const add = screen.getByRole('button', { name: 'Add to backlog' });
    expectDisabled(add);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expectDisabled(add);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expectEnabled(add);
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: 'Must' } });
    fireEvent.click(add);
    const p = loadProgress();
    expect(p.labBacklog).toEqual([GOOD_STORY]);
    expect(p.labStories).toEqual([{ story: GOOD_STORY, criteria: GOOD_AC, priority: 'Must' }]);
    expect(localStorage.getItem(PROGRESS_KEY)).not.toBeNull();
    expect(screen.getByText('Backlog (1)')).toBeInTheDocument();
    expect(screen.getByText(/Must/, { selector: 'li *, li' })).toBeInTheDocument();
  });

  it('loads a saved backlog on mount', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    cleanupAndRemount();
    expect(screen.getByText('Backlog (1)')).toBeInTheDocument();
  });

  it('download buttons are disabled when the backlog is empty', () => {
    render(<StoryLab />);
    expectDisabled(screen.getByRole('button', { name: 'Download Markdown' }));
    expectDisabled(screen.getByRole('button', { name: 'Download Jira CSV' }));
  });

  it('downloads produce user-stories.md and user-stories.csv', () => {
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download Markdown' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download Jira CSV' }));
    expect(names).toEqual(['user-stories.md', 'user-stories.csv']);
    expect(create).toHaveBeenCalledTimes(2);
  });
});

describe('StoryLab fix round 1', () => {
  it('shows no findings after a successful add', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    expect(screen.queryByText(/Write a story to get feedback/)).toBeNull();
    expect(screen.getByTestId('findings')).toBeEmptyDOMElement();
  });

  it('does not save text edited after a pass (add before debounce)', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    const add = screen.getByRole('button', { name: 'Add to backlog' });
    expectDisabled(add);
    fireEvent.click(add);
    expect(loadProgress().labBacklog).toEqual([]);
    expect(loadProgress().labStories).toEqual([]);
  });

  it('shows no findings under StrictMode with no input', () => {
    vi.useFakeTimers();
    render(<StrictMode><StoryLab /></StrictMode>);
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    expect(screen.getByTestId('findings')).toBeEmptyDOMElement();
  });

  it('shows legacy labBacklog strings as stories with no criteria', () => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      version: 1, xp: 0, completedLevels: [], badges: [], streak: { count: 0, lastDay: null },
      labBacklog: ['Old story one'],
    }));
    const create = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<StoryLab />);
    expect(screen.getByText('Backlog (1)')).toBeInTheDocument();
    expect(screen.getByText('Old story one')).toBeInTheDocument();
    expectEnabled(screen.getByRole('button', { name: 'Download Markdown' }));
  });

  it('saves trimmed text exactly as checked', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: `  ${GOOD_STORY}  ` } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    expect(loadProgress().labStories[0].story).toBe(GOOD_STORY);
  });
  it('clears old findings when both boxes are emptied by hand after Check (final fix 4)', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText(/missing its \u2018so that\u2019/)).toBeInTheDocument();
    fireEvent.change(storyBox(), { target: { value: '' } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    expect(screen.queryByText(/missing its \u2018so that\u2019/)).toBeNull();
    expect(screen.queryByText('Fix this before saving')).toBeNull();
  });

  it('clears old findings when criteria and story are both emptied after Check (final fix 4)', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.change(criteriaBox(), { target: { value: 'Given a' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    fireEvent.change(criteriaBox(), { target: { value: '' } });
    fireEvent.change(storyBox(), { target: { value: '   ' } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    expect(screen.queryByText(/missing its \u2018so that\u2019/)).toBeNull();
  });
});

describe('StoryLab Daylight coach and accessibility', () => {
  it('clicking the empty-state download buttons downloads nothing', () => {
    const create = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<StoryLab />);
    fireEvent.click(screen.getByRole('button', { name: 'Download Markdown' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download Jira CSV' }));
    expect(create).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
  });

  it('heading reads waiting / structure passed / counts', () => {
    render(<StoryLab />);
    expect(screen.getByRole('heading', { level: 2, name: 'Coach: waiting for your story' })).toBeInTheDocument();
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByTestId('coach-summary')).toHaveTextContent(/^Coach: structure passed$/);
    // One criterion for the normal case: the coach offers a next step, without calling it a problem.
    expect(screen.getByText(/What should happen if something goes wrong/)).toBeInTheDocument();
    fireEvent.change(criteriaBox(), { target: { value: `${GOOD_AC}\nGiven my phone is off, When the day ends, Then the alert is not lost` } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.queryByText(/What should happen if something goes wrong/)).toBeNull();
    expect(screen.getByTestId('coach-summary')).toHaveTextContent(/^Coach: structure passed$/);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByTestId('coach-summary').textContent).toMatch(/^Coach: \d+ to fix, \d+ worth a look$/);
  });

  it('groups cards firm, then likely, then hints, and the live region holds only the summary', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const live = screen.getByTestId('coach-summary');
    expect(live.querySelector('article')).toBeNull();
    expect(live.children).toHaveLength(0);
    const tags = within(screen.getByTestId('findings'))
      .getAllByRole('article')
      .map((a) => a.querySelector('span')?.textContent);
    const rank = { 'Fix this before saving': 0, 'Likely issue': 1, 'Worth a look': 2 } as Record<string, number>;
    const ranks = tags.map((t) => rank[t as string]);
    expect(ranks).toEqual([...ranks].sort());
    expect(ranks[0]).toBe(0);
    expect(ranks[ranks.length - 1]).toBe(2);
    expect(screen.getByTestId('findings').closest('[aria-live]')).toBeNull();
  });

  it('disabled Add to backlog is described by its reason', () => {
    render(<StoryLab />);
    const add = screen.getByRole('button', { name: 'Add to backlog' });
    expect(add).toHaveAttribute('aria-disabled', 'true');
    const id = add.getAttribute('aria-describedby') as string;
    expect(document.getElementById(id)).toHaveTextContent('Add to backlog unlocks when nothing is left to fix.');
    expect(add).toHaveAccessibleDescription('Add to backlog unlocks when nothing is left to fix.');
  });

  it('announces "Added to backlog" after adding, and clears it on the next edit', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement(); // region exists up front so the later text is announced
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    act(() => { vi.advanceTimersByTime(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent('Added to backlog');
    fireEvent.change(storyBox(), { target: { value: 'x' } });
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement();
  });

  it('headings go h1 Story Lab then h2 Backlog and Coach, no skipped levels', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const hs = screen.getAllByRole('heading').map((h) => [Number(h.tagName[1]), h.textContent]);
    expect(hs[0]).toEqual([1, 'Story Lab']);
    expect(hs.slice(1).every(([l]) => l === 2)).toBe(true);
    expect(hs.map((h) => h[1])).toContain('Backlog (0)');
  });

  it('keeps DOM order form, coach, backlog so a phone reads them in that order', () => {
    render(<StoryLab />);
    const form = storyBox();
    const coach = screen.getByTestId('coach-summary');
    const backlog = screen.getByRole('heading', { name: /^Backlog/ });
    const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(form, coach)).toBe(true);
    expect(follows(coach, backlog)).toBe(true);
  });

  it('shows the new lede', () => {
    render(<StoryLab />);
    expect(screen.getByText('Write a story and its acceptance criteria. The coach checks as you type.')).toBeInTheDocument();
  });
});

function cleanupAndRemount() {
  document.body.innerHTML = '';
  render(<StoryLab />);
}

describe('StoryLab role picker', () => {
  const picker = () => screen.getByLabelText('Pick a role') as HTMLSelectElement;
  const insert = () => fireEvent.click(screen.getByRole('button', { name: 'Insert role' }));
  const status = () => screen.getByTestId('lab-role-status');
  const settle = () => act(() => { vi.advanceTimersByTime(60); });

  beforeEach(() => { vi.useFakeTimers(); });

  it('has a labelled select with an empty first option, common roles and Type your own', () => {
    render(<StoryLab />);
    const opts = Array.from(picker().options).map((o) => o.textContent);
    expect(opts[0]).toBe('Choose a role');
    expect(picker().options[0].value).toBe('');
    expect(opts).toEqual(
      expect.arrayContaining(['customer', 'chequing account holder', 'student', 'small business owner']),
    );
    expect(opts.at(-1)).toBe('Type your own');
    expect(opts.length).toBeGreaterThanOrEqual(8);
  });

  it('changing the select inserts nothing and moves no focus (WCAG 3.2.2)', () => {
    render(<StoryLab />);
    picker().focus();
    fireEvent.change(picker(), { target: { value: 'student' } });
    fireEvent.change(picker(), { target: { value: 'saver' } });
    expect(storyBox()).toHaveValue('');
    expect(picker()).toHaveFocus();
    expect(picker().value).toBe('saver');
  });

  it('Insert role puts the opening in an empty story box with the caret at the end', () => {
    render(<StoryLab />);
    fireEvent.change(picker(), { target: { value: 'student' } });
    insert();
    expect(storyBox()).toHaveValue('As a student, I want ');
    expect(storyBox()).toHaveFocus();
    const box = storyBox() as HTMLTextAreaElement;
    expect(box.selectionStart).toBe(box.value.length);
    expect(box.selectionEnd).toBe(box.value.length);
  });

  it('with no role chosen, Insert role says to choose one and changes nothing', () => {
    render(<StoryLab />);
    insert();
    settle();
    expect(status()).toHaveTextContent('Choose a role first.');
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement();
    expect(storyBox()).toHaveValue('');
  });

  it('role messages show in a status line directly under the role row, in view on phones', () => {
    render(<StoryLab />);
    const row = screen.getByRole('button', { name: 'Insert role' }).parentElement as HTMLElement;
    expect(row.nextElementSibling).toBe(status());
    expect(status()).toHaveAttribute('role', 'status');
    expect(status()).toBeEmptyDOMElement();
  });

  it('editing the story clears the role message', () => {
    render(<StoryLab />);
    insert();
    settle();
    expect(status()).toHaveTextContent('Choose a role first.');
    fireEvent.change(storyBox(), { target: { value: 'x' } });
    expect(status()).toBeEmptyDOMElement();
  });

  it('changing the role select clears the role message (parked item 10)', () => {
    render(<StoryLab />);
    insert();
    settle();
    expect(status()).toHaveTextContent('Choose a role first.');
    fireEvent.change(picker(), { target: { value: 'student' } });
    expect(status()).toBeEmptyDOMElement();
  });

  it('typing in the own-role box clears the role message (parked item 10)', () => {
    render(<StoryLab />);
    fireEvent.change(picker(), { target: { value: '__own' } });
    insert();
    settle();
    expect(status()).toHaveTextContent('Choose a role first.');
    fireEvent.change(screen.getByLabelText('Your role'), { target: { value: 'tax preparer' } });
    expect(status()).toBeEmptyDOMElement();
  });

  it('a pending role message is dropped too, not shown after the change (parked item 10)', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: 'My draft' } });
    insert();
    fireEvent.change(picker(), { target: { value: 'customer' } });
    settle();
    expect(status()).toBeEmptyDOMElement();
  });

  it('never touches a story that already has text, and says so', () => {
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: 'My draft' } });
    fireEvent.change(picker(), { target: { value: 'customer' } });
    insert();
    settle();
    expect(storyBox()).toHaveValue('My draft');
    expect(status()).toHaveTextContent('Your story already has text, so nothing was changed.');
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement();
  });

  it('Type your own reveals a labelled input; Enter inserts the typed role', () => {
    render(<StoryLab />);
    expect(screen.queryByLabelText('Your role')).toBeNull();
    fireEvent.change(picker(), { target: { value: '__own' } });
    const input = screen.getByLabelText('Your role');
    expect(storyBox()).toHaveValue('');
    fireEvent.change(input, { target: { value: 'tax preparer' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(storyBox()).toHaveValue('As a tax preparer, I want ');
    expect(storyBox()).toHaveFocus();
  });

  it('Insert role also inserts the typed role; leaving the input does not', () => {
    render(<StoryLab />);
    fireEvent.change(picker(), { target: { value: '__own' } });
    const input = screen.getByLabelText('Your role');
    fireEvent.change(input, { target: { value: 'insurance agent' } });
    fireEvent.blur(input);
    expect(storyBox()).toHaveValue('');
    insert();
    expect(storyBox()).toHaveValue('As an insurance agent, I want ');
  });

  it('Type your own with nothing typed asks for a role', () => {
    render(<StoryLab />);
    fireEvent.change(picker(), { target: { value: '__own' } });
    insert();
    settle();
    expect(status()).toHaveTextContent('Choose a role first.');
    expect(storyBox()).toHaveValue('');
  });

  it.each([
    ['user', 'a user'],
    ['university student', 'a university student'],
    ['hourly worker', 'an hourly worker'],
    ['analyst', 'an analyst'],
    ['MBA student', 'an MBA student'],
  ])('chooses a or an for %s', (role, expected) => {
    render(<StoryLab />);
    fireEvent.change(picker(), { target: { value: '__own' } });
    const input = screen.getByLabelText('Your role');
    fireEvent.change(input, { target: { value: role } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(storyBox()).toHaveValue(`As ${expected}, I want `);
  });
});

describe('StoryLab INVEST checklist', () => {
  it('is a fieldset with the legend, the note and six unsaved checkboxes', () => {
    render(<StoryLab />);
    const group = screen.getByRole('group', { name: 'INVEST check' });
    expect(within(group).getByText("The coach can’t judge these. Tick what you believe is true.")).toBeInTheDocument();
    const boxes = within(group).getAllByRole('checkbox');
    expect(boxes.map((b) => b.getAttribute('aria-label') ?? b.closest('label')?.querySelector('b')?.textContent)).toEqual(
      ['Independent', 'Negotiable', 'Valuable', 'Estimable', 'Small', 'Testable'],
    );
    expect(within(group).getByLabelText(/^Testable/)).not.toBeChecked();
    fireEvent.click(within(group).getByLabelText(/^Testable/));
    expect(within(group).getByLabelText(/^Testable/)).toBeChecked();
    expect(localStorage.getItem(PROGRESS_KEY) ?? '').not.toMatch(/Testable|invest/i);
  });

  it('Clear the checklist unticks everything', () => {
    render(<StoryLab />);
    const group = screen.getByRole('group', { name: 'INVEST check' });
    fireEvent.click(within(group).getByLabelText(/^Small/));
    fireEvent.click(within(group).getByLabelText(/^Valuable/));
    fireEvent.click(screen.getByRole('button', { name: 'Clear the checklist' }));
    for (const b of within(group).getAllByRole('checkbox')) expect(b).not.toBeChecked();
  });
});

describe('StoryLab copy', () => {
  const copyBtn = () => screen.getByRole('button', { name: 'Copy story and criteria' });

  afterEach(() => vi.unstubAllGlobals());

  it('copies the story, a blank line, then the criteria; visible text flips to Copied for 2 s', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    await act(async () => { fireEvent.click(copyBtn()); });
    expect(writeText).toHaveBeenCalledWith(`${GOOD_STORY}\n\n${GOOD_AC}`);
    // WCAG 2.5.3: the accessible name contains the visible word while "Copied" shows.
    const copied = screen.getByRole('button', { name: 'Copied story and criteria' });
    expect(copied).toHaveTextContent('Copied');
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent('Copied.');
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(copyBtn()).toBe(copied);
    expect(copyBtn()).toHaveTextContent('Copy');
    expect(copyBtn()).not.toHaveTextContent('Copied');
  });

  it('omits the criteria part when it is empty', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    await act(async () => { fireEvent.click(copyBtn()); });
    expect(writeText).toHaveBeenCalledWith(GOOD_STORY);
  });

  it('tells the learner to copy by hand when the clipboard fails', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('no')) } });
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    await act(async () => { fireEvent.click(copyBtn()); });
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent(
      "Copy didn’t work. Select the text and copy it yourself.",
    );
  });
});

describe('StoryLab status region', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('has three status regions (role line, the bottom line and the backlog’s), all always rendered and empty at first', () => {
    render(<StoryLab />);
    const regions = screen.getAllByRole('status');
    expect(regions).toEqual(['lab-role-status', 'lab-status', 'list-status'].map((id) => screen.getByTestId(id)));
    for (const r of regions) expect(r).toBeEmptyDOMElement();
  });

  it('Copy with an empty story says there is nothing to copy', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy story and criteria' }));
    act(() => { vi.advanceTimersByTime(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent('Nothing to copy yet. Write a story first.');
  });

  it('editing the story or criteria clears the copy message', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy story and criteria' })); });
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent('Copied.');
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement();
  });
});

describe('StoryLab audit fixes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('Copy then Add to backlog announces "Added to backlog", replacing "Copied." (B7)', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy story and criteria' })); });
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent('Copied.');
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement(); // cleared first, so it is announced
    act(() => { vi.advanceTimersByTime(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent(/^Added to backlog$/);
  });

  it('Check announces the coach summary, even when the coach text has not changed (B10)', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    const summary = screen.getByTestId('coach-summary').textContent;
    expect(summary).toMatch(/^Coach: 1 to fix/);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    act(() => { vi.advanceTimersByTime(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent(summary as string);
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByTestId('lab-status')).toBeEmptyDOMElement();
    act(() => { vi.advanceTimersByTime(60); });
    expect(screen.getByTestId('lab-status')).toHaveTextContent(summary as string);
    // One live announcement per Check: the status line is the only live region with text.
    const live = [...document.querySelectorAll('[role="status"], [aria-live]')].filter((el) => el.textContent !== '');
    expect(live).toEqual([screen.getByTestId('lab-status')]);
  });

  it('story and criteria boxes are described by the coach summary (B13)', () => {
    render(<StoryLab />);
    const summaryId = screen.getByTestId('coach-summary').id;
    expect(summaryId).not.toBe('');
    expect(storyBox().getAttribute('aria-describedby')?.split(' ')).toContain(summaryId);
    expect(criteriaBox().getAttribute('aria-describedby')?.split(' ')).toContain(summaryId);
  });

  it('aria-invalid marks only the field with a blocking finding, after Check, not while typing (B13)', () => {
    vi.useFakeTimers();
    render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    act(() => { vi.advanceTimersByTime(COACH_PAUSE_MS + 100); });
    expect(storyBox()).not.toHaveAttribute('aria-invalid');
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(storyBox()).toHaveAttribute('aria-invalid', 'true');
    expect(criteriaBox()).not.toHaveAttribute('aria-invalid');
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    expect(storyBox()).not.toHaveAttribute('aria-invalid');
  });

  it('inputs have names, and the story boxes are not autocompleted (L1)', () => {
    render(<StoryLab />);
    expect(storyBox()).toHaveAttribute('name', 'story');
    expect(storyBox()).toHaveAttribute('autocomplete', 'off');
    expect(criteriaBox()).toHaveAttribute('name', 'criteria');
    expect(criteriaBox()).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByLabelText('Priority')).toHaveAttribute('name', 'priority');
    expect(screen.getByLabelText('Pick a role')).toHaveAttribute('name', 'role');
  });
});

describe('StoryLab drafts', () => {
  it('keeps the story and criteria after leaving the page and coming back', () => {
    const first = render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    first.unmount();
    render(<StoryLab />);
    expect(storyBox()).toHaveValue(NO_SO_THAT);
    expect(criteriaBox()).toHaveValue(GOOD_AC);
  });

  it('a restored draft is checked again by the coach', () => {
    const first = render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: NO_SO_THAT } });
    first.unmount();
    render(<StoryLab />);
    expect(screen.getByTestId('coach-summary')).toHaveTextContent(/^Coach: 1 to fix/);
  });

  it('Add to backlog clears the draft', () => {
    const first = render(<StoryLab />);
    fireEvent.change(storyBox(), { target: { value: GOOD_STORY } });
    fireEvent.change(criteriaBox(), { target: { value: GOOD_AC } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to backlog' }));
    first.unmount();
    expect(loadProgress().drafts).toEqual({});
    render(<StoryLab />);
    expect(storyBox()).toHaveValue('');
  });
});

describe('StoryLab: edit and delete saved stories', () => {
  const A = { story: GOOD_STORY, criteria: GOOD_AC, priority: 'Must' as const };
  const B = { story: 'As a student, I want to see my card limit, so that I do not overspend.', criteria: '', priority: 'Should' as const };
  const C = { story: 'As a saver, I want to set a savings goal, so that I can see how close I am.', criteria: '', priority: 'Could' as const };
  const seed = (labStories = [A, B, C], drafts = {}) =>
    saveProgress({ ...defaultProgress(), labStories, labBacklog: labStories.map((s) => s.story), drafts });
  const button = (name: string) => screen.getByRole('button', { name });
  const items = () =>
    within(screen.getByRole('region', { name: /^Backlog/ })).queryAllByRole('listitem').map((li) => li.querySelector('span:nth-child(2)')!.textContent);
  const saved = () => loadProgress();
  const type = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

  it('Edit fills the form, Save changes replaces that story in place and focus returns to it', () => {
    seed();
    render(<StoryLab />);
    fireEvent.click(button('Edit story 2'));
    expect(storyBox()).toHaveValue(B.story);
    expect(screen.getByLabelText('Priority')).toHaveValue('Should');
    expect(screen.getByRole('heading', { name: 'Editing story 2' })).toBeInTheDocument();
    expect(document.activeElement).toBe(storyBox());
    expect(screen.queryByRole('button', { name: 'Add to backlog' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete story 2' })).toBeNull();
    const next = 'As a student, I want to see my card limit, so that I stay on budget.';
    type(storyBox(), next);
    type(screen.getByLabelText('Priority'), 'Must');
    fireEvent.click(button('Save changes'));
    expect(items()).toEqual([A.story, next, C.story]);
    expect(saved().labStories[1]).toEqual({ story: next, criteria: '', priority: 'Must' });
    expect(saved().labBacklog).toEqual([A.story, next, C.story]);
    expect(storyBox()).toHaveValue('');
    expect(document.activeElement).toBe(button('Edit story 2'));
  });

  it('the coach still guards an edit, but the same words can always be kept, for example to change the priority', () => {
    const weak = { story: 'As a student, I want to see my limit', criteria: '', priority: 'Should' as const };
    seed([weak]);
    render(<StoryLab />);
    fireEvent.click(button('Edit story 1'));
    expectEnabled(button('Save changes'));
    type(storyBox(), 'As a student, I want');
    expectDisabled(button('Save changes'));
    expect(button('Save changes')).toHaveAccessibleDescription('Save changes unlocks when nothing is left to fix.');
    fireEvent.click(button('Save changes'));
    expect(saved().labStories).toEqual([weak]);
  });

  it('Cancel changes nothing and brings back the new story that was in the form', () => {
    seed();
    render(<StoryLab />);
    type(storyBox(), 'As a newcomer, I want');
    fireEvent.click(button('Edit story 1'));
    expect(screen.getByText(/The new story you were writing comes back after/)).toBeInTheDocument();
    type(storyBox(), 'something else');
    // Switching to another story keeps the first new story safe too.
    fireEvent.click(button('Edit story 3'));
    fireEvent.click(button('Cancel'));
    expect(storyBox()).toHaveValue('As a newcomer, I want');
    expect(saved().labStories).toEqual([A, B, C]);
    expect(button('Add to backlog')).toBeInTheDocument();
  });

  it('an unfinished edit survives leaving the page, apart from the new story', () => {
    seed();
    const first = render(<StoryLab />);
    type(storyBox(), 'As a newcomer, I want');
    fireEvent.click(button('Edit story 2'));
    type(storyBox(), 'As a student, I want to see my limit today');
    first.unmount();
    expect(saved().labStories[1]).toEqual(B);
    render(<StoryLab />);
    expect(screen.getByRole('heading', { name: 'Editing story 2' })).toBeInTheDocument();
    expect(storyBox()).toHaveValue('As a student, I want to see my limit today');
    fireEvent.click(button('Cancel'));
    expect(storyBox()).toHaveValue('As a newcomer, I want');
    expect(Object.keys(saved().drafts)).toEqual(['lab']);
  });

  it('drops an edit draft whose story is gone', () => {
    seed([A], { 'lab-edit:4': { story: 'old', criteria: '' }, 'lab-edit:x': { story: 'odd', criteria: '' } });
    render(<StoryLab />);
    expect(screen.queryByRole('heading', { name: /^Editing/ })).toBeNull();
    expect(saved().drafts).toEqual({});
  });

  it('Delete removes one story, moves focus to Undo, and Undo puts it back in its place', () => {
    seed();
    render(<StoryLab />);
    fireEvent.click(button('Delete story 2'));
    expect(items()).toEqual([A.story, C.story]);
    expect(saved().labStories).toEqual([A, C]);
    const undo = button('Undo delete, put story 2 back');
    expect(document.activeElement).toBe(undo);
    fireEvent.click(undo);
    expect(items()).toEqual([A.story, B.story, C.story]);
    expect(saved().labBacklog).toEqual([A.story, B.story, C.story]);
    expect(document.activeElement).toBe(button('Edit story 2'));
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });

  it('deleting and restoring an earlier story keeps the edit on the right one', () => {
    seed();
    render(<StoryLab />);
    fireEvent.click(button('Edit story 3'));
    fireEvent.click(button('Delete story 1'));
    expect(screen.getByRole('heading', { name: 'Editing story 2' })).toBeInTheDocument();
    fireEvent.click(button('Undo delete, put story 1 back'));
    expect(screen.getByRole('heading', { name: 'Editing story 3' })).toBeInTheDocument();
    const next = 'As a saver, I want to set a savings goal, so that I know when I can book my trip.';
    type(storyBox(), next);
    fireEvent.click(button('Save changes'));
    expect(items()).toEqual([A.story, B.story, next]);
  });

  it('works with an old save that has only plain stories', () => {
    saveProgress({ ...defaultProgress(), labBacklog: [A.story, B.story] });
    render(<StoryLab />);
    fireEvent.click(button('Delete story 1'));
    expect(saved().labBacklog).toEqual([B.story]);
    expect(saved().labStories).toEqual([B]);
  });

  it('deleting the last story shows the empty list and disables the downloads', () => {
    seed([A]);
    render(<StoryLab />);
    fireEvent.click(button('Delete story 1'));
    expect(screen.getByText('No stories yet.')).toBeInTheDocument();
    expectDisabled(button('Download Markdown'));
  });
});
