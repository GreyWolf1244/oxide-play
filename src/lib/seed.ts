import { db, uid, type Entry, type Notebook, type Section, type StageId } from '../db'
import { docText, wordCount } from '../render/StaticDoc'
import { doc, p, h, ul, ol, tasks, callout, code, math, sig, matrix, testlog, table, cols } from './templates'
import { imageSize } from './assets'
import demoImg from '../assets/demo/intake.webp'
import type { JSONContent } from '@tiptap/core'
import { designNode, sampleDrivetrainScene } from '../design/model'

export async function seedDemo(team = '56721K', author = 'Daniel Drew') {
  const now = Date.now()
  const imgBlob = await (await fetch(demoImg)).blob()
  const size = await imageSize(imgBlob)
  const assetId = uid()
  await db.assets.put({ id: assetId, blob: imgBlob, type: imgBlob.type, name: 'intake-v3.webp', w: size.w, h: size.h, demo: true })

  const nbs: Notebook[] = [
    { id: uid(), name: 'Ridge · 2026–27', color: '#F2A65A', team, robot: 'Ridge', paper: 'letter', orientation: 'portrait', order: 0, createdAt: now, demo: true },
    { id: uid(), name: 'Team & Outreach', color: '#A99BFF', team, robot: 'Ridge', paper: 'letter', orientation: 'portrait', order: 1, createdAt: now, demo: true },
    { id: uid(), name: 'Code Explanations', color: '#6FE0C2', team, robot: 'Ridge', paper: 'letter', orientation: 'portrait', order: 2, createdAt: now, demo: true },
  ]
  const [ridge, outreach, codeNb] = nbs
  const secs: Section[] = []
  const sec = (nb: Notebook, name: string) => { const s: Section = { id: uid(), notebookId: nb.id, name, order: secs.filter(x => x.notebookId === nb.id).length, demo: true }; secs.push(s); return s }
  const sTeam = sec(ridge, 'Team & Game'), sDrive = sec(ridge, 'Drivetrain'), sIntake = sec(ridge, 'Intake'), sAuton = sec(ridge, 'Autonomous')
  const sOut = sec(outreach, 'Events'), sCode = sec(codeNb, 'Drive code')

  const entries: Entry[] = []
  let t = now - 1000 * 60 * 60 * 24 * 12
  const RECENT = ['Intake v3: roller compression test', 'Auton route: 15s skills', 'Drivetrain decision matrix', 'Build log #1', 'PID tuning notes']
  const add = (s: Section, title: string, date: string, author: string, stage: StageId, tags: string[], d: JSONContent) => {
    const text = docText(d)
    t += 1000 * 60 * 60 * 3
    const r = RECENT.indexOf(title)
    if (r >= 0) t = now - (r + 1) * 1000 * 60 * 60 * 2 - (r ? 86400000 * r : 0)
    else t = now - 1000 * 60 * 60 * 24 * (12 + entries.length)
    entries.push({ id: uid(), notebookId: s.notebookId, sectionId: s.id, title, date, author, stage, tags, doc: d, order: entries.filter(e => e.sectionId === s.id).length, pageCount: 1, words: wordCount(text), text, comments: [], createdAt: t, updatedAt: t, demo: true })
  }

  add(sTeam, 'Meet the team', '2026-08-20', author, 'identify', ['team'], doc(
    p('Team ', [team, 'bold'], ' is a homeschool VEX V5 team. This notebook follows our robot ', ['Ridge', 'bold'], ' through the 2026–27 season.'),
    table([['Member', 'Role', 'Focus'], ['Daniel Drew', 'Captain · programmer', 'Autonomous, notebook'], ['Kyle Voeller', 'Builder', 'Lift, intake'], ['Micah Bennett', 'Builder · driver', 'Drivetrain'], ['Archer Johnson', 'Designer', 'CAD, strategy']]),
    callout('note', p(['Sample entry. ', 'bold'], 'This demo notebook shows what Graphite can do. Remove it any time in Settings → Sample notebook.')), sig(author)))
  add(sTeam, 'Game analysis', '2026-08-27', 'Archer Johnson', 'identify', ['strategy', 'game'], doc(
    h(2, 'How points are scored'), ul('Rings on stakes are worth the most once a stake is controlled', 'Corners double or cancel points at the end', 'Autonomous bonus decides close matches'),
    h(2, 'What our robot must do'), tasks(['Pick up rings from the floor quickly', true], ['Score on both mobile and wall stakes', false], ['Climb or park at the end', false]), sig()))
  add(sDrive, 'Problem: pushing power', '2026-09-08', 'Micah Bennett', 'identify', ['drivetrain'], doc(
    p(['Problem. ', 'bold'], 'In scrimmages we lost every pushing match. The 4-motor drive stalls when another robot holds the goal.'),
    h(2, 'Constraints'), ul('8 motors total for the whole robot', 'Must still turn quickly for autonomous', 'Fit inside 18 × 18 in'), sig()))
  add(sDrive, 'Brainstorm: 4 drive types', '2026-09-10', 'Micah Bennett', 'brainstorm', ['drivetrain'], doc(
    p('We listed four drivetrain layouts before picking one.'),
    cols([h(3, 'Tank, 6 motors'), ul('Pro: strong pushing', 'Con: uses 6 of 8 motors')], [h(3, 'X-drive'), ul('Pro: strafes in any direction', 'Con: weak pushing')]),
    cols([h(3, 'Mecanum'), ul('Pro: strafing', 'Con: wheels slip on tiles')], [h(3, 'Tank, 4 motors + traction'), ul('Pro: saves motors', 'Con: slower')]), sig()))
  add(sDrive, 'Drivetrain decision matrix', '2026-09-15', 'Archer Johnson', 'select', ['drivetrain', 'matrix'], doc(
    p('Scores are 0–10. Weights show what matters most in this game.'),
    matrix('Decision matrix', [['Pushing', 3], ['Speed', 2], ['Motors left', 2]], [['Tank, 6 motors', [9, 8, 4]], ['X-drive', [4, 9, 5]], ['Tank, 4 motors', [6, 6, 9]]]),
    callout('result', p(['Decision. ', 'bold'], 'Six-motor tank wins on pushing, which decided most of our scrimmage losses.')), sig()))
  add(sDrive, 'Build log #1', '2026-09-22', 'Kyle Voeller', 'build', ['drivetrain', 'build'], doc(
    h(2, 'What we built'), p('Assembled the six-motor tank base with 3.25 in omni wheels, 450 rpm cartridges geared to 480 rpm.'),
    h(3, 'Parts used'), table([['Part', 'Qty', 'Notes'], ['11W V5 motor', '6', 'Blue cartridges'], ['3.25 in omni wheel', '6', 'Middle wheels traction'], ['C-channel 1×2×1×35', '4', 'Main rails']]), sig()))
  add(sDrive, 'Drivetrain layout sketch', '2026-09-24', 'Archer Johnson', 'build', ['drivetrain', 'design'], doc(
    p('Top-down layout of the six-motor base, drawn to scale in the Design editor so the dimensions are real.'),
    designNode(sampleDrivetrainScene(), 'Ridge drivetrain, top view (to scale)'),
    p(['Check. ', 'bold'], 'Frame is 18 × 18 in, so the robot fits the starting size with the intake folded in.'), sig()))
  add(sIntake, 'Intake v2 jam report', '2026-11-30', 'Kyle Voeller', 'test', ['intake'], doc(
    p(['What happened. ', 'bold'], 'Rings jammed in the intake 4 out of 10 runs at the league meet.'),
    ol('Rings tilt as they reach the second roller', 'Flex wheels lose grip when dusty'), sig()))
  add(sIntake, 'Intake v3: roller compression test', '2026-12-18', author, 'test', ['intake', 'testing'], doc(
    p(['Goal. ', 'bold'], 'Find the compression that grabs rings fastest without stalling the motor. We ran 10 pickups per setup from the same spot on the field.'),
    matrix('Decision matrix', [['Speed', 3], ['Reliability', 3], ['Temp', 2]], [['3 compression (12 mm)', [7, 9, 8]], ['2 compression (8 mm)', [8, 6, 7]], ['Flex wheels', [6, 5, 9]]]),
    cols([{ type: 'figure', attrs: { assetId, w: size.w, h: size.h, crop: null, width: 100, caption: '12 mm gap at the first roller', shapes: [
      { t: 'circle', x1: 450, y1: 230, x2: 580, y2: 360, color: '#ffcf8a', sw: 5, pts: [] },
      { t: 'text', x1: 600, y1: 230, x2: 600, y2: 230, color: '#ffcf8a', sw: 5, text: '12 mm gap' },
      { t: 'arrow', x1: 820, y1: 650, x2: 690, y2: 470, color: '#ffffff', sw: 5 },
    ] } }],
    [code('python', 'def intake_until_ring():\n    intake.spin(FWD, 100)\n    while not optical.is_near():\n        wait(10, MSEC)\n    intake.stop(HOLD)')]),
    testlog('Clean pickups per 10', 'Clean pickups', [['12 mm', [9, 9, 10, 8, 9]], ['8 mm', [7, 6, 8, 6, 7]], ['Flex', [5, 6, 4, 5, 6]]], 5),
    callout('result', p(['Result. ', 'bold'], '3 compression won, 9/10 clean pickups. Next: re-test after the new hood is printed.')), sig(author)))
  add(sAuton, 'Auton route: 15s skills', '2026-12-17', author, 'build', ['autonomous', 'code'], autonDoc(author))
  add(sAuton, 'PID tuning notes', '2026-12-19', author, 'iterate', ['autonomous', 'pid'], doc(
    p('The drive overshoots by about 4 cm. We added a PID loop on the drive distance.'),
    math('u(t) = K_p e(t) + K_i \\int_0^t e(\\tau)\\,d\\tau + K_d \\frac{de(t)}{dt}'),
    table([['Kp', 'Ki', 'Kd', 'Overshoot'], ['0.8', '0', '0', '4.1 cm'], ['0.6', '0.01', '0.15', '0.9 cm']]), sig(author)))
  add(sOut, 'Library robotics demo', '2026-10-12', author, 'iterate', ['outreach'], doc(
    p('Showed Ridge at the East Grand Forks library. About 30 kids drove the robot.'), ul('Bring spare batteries next time', 'Make a one-page handout'), sig(author)))
  add(sCode, 'How the intake sensor loop works', '2026-12-05', author, 'build', ['code'], doc(
    p('The intake runs until the optical sensor sees a ring, then holds.'), code('python', 'while not optical.is_near():\n    wait(10, MSEC)'), sig(author)))

  await db.transaction('rw', db.notebooks, db.sections, db.entries, async () => {
    await db.notebooks.bulkPut(nbs); await db.sections.bulkPut(secs); await db.entries.bulkPut(entries)
  })
  return { ridgeId: ridge.id, lastEntry: entries.find(e => e.title.startsWith('Intake v3'))!.id }
}

export async function removeDemo() {
  await db.transaction('rw', [db.notebooks, db.sections, db.entries, db.assets, db.snapshots], async () => {
    const ids = (await db.entries.toArray()).filter(e => e.demo).map(e => e.id)
    await db.snapshots.where('entryId').anyOf(ids).delete()
    await db.entries.bulkDelete(ids)
    // keep sections/notebooks the user added entries to
    const remaining = await db.entries.toArray()
    const secs = (await db.sections.toArray()).filter(s => s.demo && !remaining.some(e => e.sectionId === s.id))
    await db.sections.bulkDelete(secs.map(s => s.id))
    const nbs = (await db.notebooks.toArray()).filter(n => n.demo && !remaining.some(e => e.notebookId === n.id))
    await db.notebooks.bulkDelete(nbs.map(n => n.id))
    await db.sections.where('notebookId').anyOf(nbs.map(n => n.id)).delete()
    const assets = (await db.assets.toArray()).filter(a => a.demo)
    await db.assets.bulkDelete(assets.map(a => a.id))
  })
}

/* Sample entry with divisions (Program / Code / Drive), so Home → Quick add has parts of a page to target. */
const AUTON_CODE = 'def auton_15s():\n    drive.drive_for(FORWARD, 600, MM)\n    clamp.set(True)\n    intake_until_ring()\n    drive.turn_for(RIGHT, 90, DEGREES)\n    drive.drive_for(FORWARD, 900, MM)'
const division = (name: string, color: string): JSONContent => ({ type: 'division', attrs: { name, color } })
export function autonDocV1(author: string) {
  return doc(
    p('Route for the 15-second autonomous: grab the alliance stake, score preload, sweep two rings.'),
    code('python', AUTON_CODE),
    tasks(['Tune the 90° turn', false], ['Add optical sensor check', true]), sig(author))
}
export function autonDoc(author: string) {
  return doc(
    p('Route for the 15-second autonomous: grab the alliance stake, score preload, sweep two rings.'),
    division('Program', '#A99BFF'),
    ol('Drive 600 mm to the alliance stake and clamp it', 'Run the intake until the optical sensor sees a ring', 'Turn 90° right and sweep 900 mm for two more rings'),
    division('Code', '#6FE0C2'),
    code('python', AUTON_CODE),
    tasks(['Tune the 90° turn', false], ['Add optical sensor check', true]),
    division('Drive', '#F2A65A'),
    p('Starting tile: red left, front edge on the tape. The clamp needs a full stop before it fires.'),
    sig(author))
}
/** One-time: give the existing sample auton entry its divisions, if it was never edited. */
export async function migrateSampleDivisions() {
  const KEY = 'mig-divisions-v1'
  if ((await db.kv.get(KEY))?.value) return
  const es = (await db.entries.toArray()).filter(e => e.demo && !e.deleted && e.title === 'Auton route: 15s skills')
  for (const e of es) {
    if (JSON.stringify(e.doc) !== JSON.stringify(autonDocV1(e.author))) continue
    const d = autonDoc(e.author); const text = docText(d)
    await db.entries.update(e.id, { doc: d, text, words: wordCount(text) })
  }
  await db.kv.put({ key: KEY, value: true })
}
