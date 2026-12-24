/** The video's chapters: where each starts, in seconds, and what it says. */
export const CHAPTERS = [
  { at: 9, title: 'Why it was made', text: 'User stories are a core skill for a business analyst. I couldn’t find a place to practise them with real feedback, so I built one.' },
  { at: 28, title: 'What you’ll achieve', text: 'You’ll be able to write a clear user story, write criteria a tester can check, split work that is too big and talk about it in an interview.' },
  { at: 46, title: 'Start', text: 'Go to Levels and open Level 1. There are seven levels, and each teaches one skill. Finishing a level unlocks the next.' },
  { at: 67, title: 'Learn and write', text: 'Read the short lesson and compare a good story with a weak one. Then finish a story yourself. The coach tells you what to fix, and you earn 20 XP when the structure passes.' },
  { at: 109, title: 'Quiz and badge', text: 'Answer three quick questions. Two right is enough to pass, earn the badge and open the next level.' },
  { at: 127.5, title: 'Story Lab', text: 'Write any story you like, add acceptance criteria, save it to your backlog, then download it as a Markdown or Jira file.' },
  { at: 154.5, title: 'More practice', text: 'Try 18 short challenges and two fictional bank case studies. The Toolkit has templates, a glossary, interview questions and a cheat sheet.' },
  { at: 181, title: 'Your progress', text: 'Progress stays in this browser, so come back to the same one, or download a backup from My work. The Sound button turns music and effects on or off. The online leaderboard is optional.' },
  { at: 199, title: 'Good to know', text: 'The coach checks how a story is written. You check if it’s right: is it true, is it worth building, and would users agree? If you know a student or a new analyst, send them the link.' },
]

/** 127.5 to "2:07". */
export function clock(seconds: number): string {
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
