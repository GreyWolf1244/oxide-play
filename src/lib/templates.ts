import type { JSONContent } from '@tiptap/core'
import type { StageId } from '../db'

/* Tiny builders for TipTap JSON */
type Run = string | [string, ...string[]] // [text, ...marks]
const txt = (r: Run): JSONContent => (typeof r === 'string' ? { type: 'text', text: r } : { type: 'text', text: r[0], marks: r.slice(1).map(m => ({ type: m })) })
export const p = (...runs: Run[]): JSONContent => ({ type: 'paragraph', content: runs.filter(r => (typeof r === 'string' ? r : r[0])).map(txt) })
export const h = (level: number, text: string): JSONContent => ({ type: 'heading', attrs: { level }, content: [txt(text)] })
export const ul = (...items: string[]): JSONContent => ({ type: 'bulletList', content: items.map(i => ({ type: 'listItem', content: [p(i)] })) })
export const ol = (...items: string[]): JSONContent => ({ type: 'orderedList', content: items.map(i => ({ type: 'listItem', content: [p(i)] })) })
export const tasks = (...items: [string, boolean][]): JSONContent => ({ type: 'taskList', content: items.map(([t, c]) => ({ type: 'taskItem', attrs: { checked: c }, content: [p(t)] })) })
export const callout = (kind: string, ...content: JSONContent[]): JSONContent => ({ type: 'callout', attrs: { kind }, content })
export const code = (language: string, text: string): JSONContent => ({ type: 'codeBlock', attrs: { language }, content: [{ type: 'text', text }] })
export const math = (latex: string): JSONContent => ({ type: 'mathBlock', attrs: { latex } })
export const sig = (leftName = ''): JSONContent => ({ type: 'signature', attrs: { left: 'Written by', leftName, right: 'Witnessed by', rightName: '', showDate: true } })
export const matrix = (title: string, criteria: [string, number][], options: [string, number[]][]): JSONContent => ({
  type: 'decisionMatrix', attrs: { title, criteria: criteria.map(([name, weight]) => ({ name, weight })), options: options.map(([name, scores]) => ({ name, scores })) },
})
export const testlog = (title: string, metric: string, series: [string, (number | null)[]][], trials = 5, higherBetter = true): JSONContent => ({
  type: 'testLog', attrs: { title, metric, higherBetter, trials, series: series.map(([name, values]) => ({ name, values })) },
})
export const table = (rows: string[][]): JSONContent => ({
  type: 'table', content: rows.map((r, i) => ({ type: 'tableRow', content: r.map(c => ({ type: i === 0 ? 'tableHeader' : 'tableCell', content: [p(c)] })) })),
})
export const cols = (a: JSONContent[], b: JSONContent[]): JSONContent => ({ type: 'columns', content: [{ type: 'column', content: a }, { type: 'column', content: b }] })
export const doc = (...content: JSONContent[]): JSONContent => ({ type: 'doc', content })

export interface BuiltinTemplate { id: string; name: string; stage: StageId | ''; description: string; doc: () => JSONContent }

export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
  { id: 'tpl-identify', name: 'Identify the problem', stage: 'identify', description: 'Problem statement, constraints, game rules, success criteria.', doc: () => doc(
    h(2, 'Problem'), p('What is not working, or what does the robot need to do?'),
    h(2, 'Constraints'), ul('Game rules that apply (cite the rule numbers)', 'Size / weight / motor limits', 'Time before the next competition'),
    h(2, 'What success looks like'), tasks(['Measurable goal #1', false], ['Measurable goal #2', false]), sig()) },
  { id: 'tpl-brainstorm', name: 'Brainstorm', stage: 'brainstorm', description: 'Several options side by side with pros and cons.', doc: () => doc(
    h(2, 'Ideas'), p('List every idea first. Judge later.'),
    cols([h(3, 'Option A'), ul('Pro:', 'Con:')], [h(3, 'Option B'), ul('Pro:', 'Con:')]),
    cols([h(3, 'Option C'), ul('Pro:', 'Con:')], [h(3, 'Option D'), ul('Pro:', 'Con:')]),
    callout('idea', p(['Sketch it. ', 'bold'], 'Add photos or drawings with the Image block and annotate them.')), sig()) },
  { id: 'tpl-select', name: 'Select the best solution', stage: 'select', description: 'Weighted decision matrix and the reasoning behind the pick.', doc: () => doc(
    h(2, 'Criteria'), p('Why these criteria and weights matter for this game.'),
    matrix('Decision matrix', [['Speed', 3], ['Reliability', 3], ['Ease of build', 1]], [['Option A', [5, 5, 5]], ['Option B', [5, 5, 5]], ['Option C', [5, 5, 5]]]),
    h(2, 'Decision'), callout('result', p(['We chose ', 'bold'], '… because …')), sig()) },
  { id: 'tpl-build', name: 'Build & program', stage: 'build', description: 'Build log with photos, parts and code.', doc: () => doc(
    h(2, 'What we built'), p('Describe the work session.'),
    h(3, 'Parts used'), table([['Part', 'Qty', 'Notes'], ['', '', ''], ['', '', '']]),
    h(3, 'Code'), code('python', '# describe what this does\n'),
    h(3, 'Problems we hit'), ul(''), sig()) },
  { id: 'tpl-test', name: 'Test & evaluate', stage: 'test', description: 'Goal, procedure, trials table with auto chart, result.', doc: () => doc(
    p(['Goal. ', 'bold'], 'What are we measuring and why?'),
    p(['Procedure. ', 'bold'], 'How each trial is run so results are fair.'),
    testlog('Test log', 'Result', [['Setup A', []], ['Setup B', []]], 5),
    callout('result', p(['Result. ', 'bold'], 'What won, and what we change next.')), sig()) },
  { id: 'tpl-iterate', name: 'Repeat / iterate', stage: 'iterate', description: 'Close the loop: what changed after testing.', doc: () => doc(
    h(2, 'What the last test showed'), p(''),
    h(2, 'Change we are making'), p(''),
    h(2, 'How we will re-test'), tasks(['Re-run the same test', false]), sig()) },
  { id: 'tpl-meeting', name: 'Meeting notes', stage: '', description: 'Attendance, agenda, decisions and to-dos.', doc: () => doc(
    p(['Present: ', 'bold'], ''), h(2, 'Agenda'), ol('', ''), h(2, 'Decisions'), ul(''), h(2, 'To-dos'), tasks(['', false]), sig()) },
  { id: 'tpl-tournament', name: 'Tournament recap', stage: 'iterate', description: 'Matches, scores, what broke, what to fix.', doc: () => doc(
    p(['Event: ', 'bold'], '', ['   Result: ', 'bold'], ''),
    table([['Match', 'Alliance', 'Score', 'Notes'], ['Q1', '', '', ''], ['Q2', '', '', ''], ['Q3', '', '', '']]),
    h(2, 'What worked'), ul(''), h(2, 'What broke'), ul(''), h(2, 'Fix before next event'), tasks(['', false]), sig()) },
  { id: 'tpl-code', name: 'Code explanation', stage: 'build', description: 'Walk through a function, the math behind it, and how it was tested.', doc: () => doc(
    h(2, 'What this code does'), p(''), code('python', 'def example():\n    pass\n'), h(2, 'How it works'), ol('', ''), h(2, 'Math'), math('\\text{error} = \\text{target} - \\text{current}'), sig()) },
]
