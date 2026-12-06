// ============================================================
// Training quizzes and hands-on evaluations (Trae, 12/04/26).
// SERVER ONLY in practice: import this from server actions and server pages, never from a client component, so the
// answers are not shipped to the phone. The catalog (lib/training.ts) only carries the flags hasQuiz / hasPractical.
// A quiz is taken after the video has been watched through and has to be passed before the person can sign.
// A hands-on evaluation is filled in by someone in the office (TRAINING_OFFICE_ROLES) after watching the person run
// the machine; every line has to be checked for it to count.
// ============================================================

export type QuizQuestion = { q: string; options: string[]; answer: number }
export type TrainingQuiz = { pass: number; questions: QuizQuestion[] }
/** A stop inside the video: when the chapter named `after` ends, the video pauses until these are answered right. */
export type TrainingCheckpoint = { after: string; questions: QuizQuestion[] }
export type TrainingPractical = { title: string; intro: string; items: string[] }

export const TRAINING_QUIZZES: Record<string, TrainingQuiz> = {
  'skid-steer': {
    pass: 16,
    questions: [
      { q: 'How are most people killed on skid steers?', options: ['Engine fires', 'Crushed between the lift arms or bucket and the frame', 'Electric shock', 'Falling off the trailer'], answer: 1 },
      { q: 'Before you start the machine you must:', options: ['Buckle the seat belt and pull the seat bar down', 'Raise the lift arms', 'Release the parking brake first', 'Open the cab door'], answer: 0 },
      { q: 'The controls only work with the seat bar down. If that interlock is not working, you:', options: ['Tie the seat bar down', 'Run it carefully', 'Do not run it, and report it to the shop', 'Have someone else run it'], answer: 2 },
      { q: 'How should you carry a load?', options: ['High, so you can see under it', 'Low and tilted back', 'Level with the cab', 'It does not matter on flat ground'], answer: 1 },
      { q: 'On a slope with a loaded bucket, you:', options: ['Drive across the slope', 'Keep the bucket downhill', 'Keep the heavy end uphill and go straight up and down', 'Turn around halfway up'], answer: 2 },
      { q: 'The rated operating capacity on a wheel machine is:', options: ['Equal to the tipping load', 'Half of the tipping load', 'Whatever the hydraulics can lift', 'The breakout force'], answer: 1 },
      { q: 'With pallet forks, compared to a bucket, the machine can safely carry:', options: ['More', 'The same', 'Less, because the load sits farther out front', 'Twice as much'], answer: 2 },
      { q: 'If the machine starts to tip, you:', options: ['Jump clear', 'Stay in the cab with your belt on and lower the load if you can', 'Unbuckle and brace against the door', 'Raise the load'], answer: 1 },
      { q: 'Someone has to work under raised lift arms. What has to be true?', options: ['The operator stays in the seat holding the control', 'The engine is off and the lift arm support is locked in place', 'A spotter is watching', 'The parking brake is on'], answer: 1 },
      { q: 'After hooking up an attachment, you:', options: ['Start working', 'Get out and look: both levers down, both pins through', 'Shake the attachment to test it', 'Ask the spotter if it looks good'], answer: 1 },
      { q: 'Before pulling a dispenser, the first thing done is:', options: ['Strap it to the forks', 'Unbolt it', 'Lockout / tagout: power locked off, tagged and tested dead', 'Lift it to check the weight'], answer: 2 },
      { q: 'A dispenser is moved with:', options: ['The bucket', 'A chain off the bucket teeth', 'Pallet forks, with the dispenser strapped to the carriage', 'Two people steadying it by hand'], answer: 2 },
      { q: 'You lose sight of your spotter. You:', options: ['Stop', 'Sound the horn and keep going', 'Back up slowly', 'Go by the backup alarm'], answer: 0 },
      { q: 'Before you break or dig on a fuel site:', options: ['The lines are located and marked, and you know where they run', 'You start in the middle of the pad', 'You only need to check for overhead lines', 'Nothing, the concrete protects the lines'], answer: 0 },
      { q: 'Near a tank excavation, the skid steer:', options: ['Can lift the tank if it is empty', 'Stays back from the edge, and does not lift tanks', 'Runs along the edge to save time', 'Parks at the edge with the bucket down'], answer: 1 },
      { q: 'You smell fuel vapor while running the machine near an open tank. You:', options: ['Keep working with the door closed', 'Shut it down and move people back', 'Rev the engine to clear the air', 'Move faster'], answer: 1 },
      { q: 'Before you leave the seat:', options: ['Lift arms up, engine running', 'Attachment on the ground, parking brake on, engine off', 'Just set the parking brake', 'Leave the key in for the next person'], answer: 1 },
      { q: 'Loading an empty skid steer on the trailer, you:', options: ['Drive on forward as fast as you can', 'Back it on, slow and straight, with the heavy end uphill', 'Turn on the ramps to line up', 'Load it with the trailer unhitched'], answer: 1 },
      { q: 'Who may ride in the bucket or on the forks?', options: ['A spotter, for short moves', 'Anyone wearing a harness', 'Nobody, ever', 'Only the foreman'], answer: 2 },
      { q: 'Something is wrong with the machine at the walk-around. You:', options: ['Run it and report it at the end of the day', 'Do not run it, and email eshoptasks@gmail.com', 'Fix it yourself with whatever is on the truck', 'Swap attachments'], answer: 1 },
    ],
  },
}

export const TRAINING_CHECKPOINTS: Record<string, TrainingCheckpoint[]> = {
  'skid-steer': [
    { after: 'Standards and Why We Train', questions: [{ q: 'The operator\'s manual and the decals on the machine are:', options: ['Suggestions', 'The rules for that machine', 'Only for the mechanics'], answer: 1 }] },
    { after: 'Safe Operation Begins With You', questions: [{ q: 'Your phone rings while you are operating. You:', options: ['Answer it and keep moving slowly', 'Stop, lower the attachment, then answer', 'Put in an ear bud so your hands are free'], answer: 1 }] },
    { after: 'Inside the Cab', questions: [{ q: 'The backup alarm does not work. You:', options: ['Run it with a spotter', 'Only drive forward', 'Do not run the machine until it is fixed'], answer: 2 }] },
    { after: 'Walk-Around Inspection', questions: [{ q: 'How do you look for a hydraulic leak?', options: ['Run your hand along the hose', 'Look for it. Never feel for it by hand', 'Rev the engine and listen'], answer: 1 }] },
    { after: 'Lift Arms and Attachments', questions: [{ q: 'Can you chain a load to the bucket or the teeth to lift it?', options: ['Yes, if it is light', 'Yes, with a spotter', 'No, never'], answer: 2 }] },
    { after: 'Capacity', questions: [
      { q: 'A bucket of broken concrete looks only half full. What matters?', options: ['How full it looks', 'The weight', 'The size of the bucket'], answer: 1 },
      { q: 'The back wheels start to get light. You:', options: ['Speed up', 'Raise the load higher', 'Set the load down and take less'], answer: 2 },
    ] },
    { after: 'Ground, Slopes and Weather', questions: [{ q: 'At a gas station, you may drive over a sump lid or a manhole cover:', options: ['Any time', 'Only if you know it is rated for the machine', 'If you cross it fast'], answer: 1 }] },
    { after: 'Traveling and Handling Loads', questions: [{ q: 'The load blocks your view ahead. You:', options: ['Raise it so you can see under it', 'Travel in reverse or use a spotter', 'Lean out of the cab to see around it'], answer: 1 }] },
    { after: 'People and Communication', questions: [{ q: 'Whose stop signal do you have to obey?', options: ['Only the spotter\'s', 'Only the foreman\'s', 'Anyone\'s'], answer: 2 }] },
    { after: 'The Fuel Site', questions: [{ q: 'How far do raised lift arms stay from power lines?', options: ['3 feet', 'At least 10 feet', 'Anything, as long as they do not touch'], answer: 1 }] },
    { after: 'Pulling Dispensers', questions: [{ q: 'Where does the spotter walk while you carry a dispenser?', options: ['In front of the load', 'Beside you, never in front of the load', 'Right behind the machine'], answer: 1 }] },
    { after: 'Tank Replacements', questions: [{ q: 'How far back from the edge of an excavation do spoil and material stay?', options: ['At the edge is fine', '6 inches', 'At least 2 feet'], answer: 2 }] },
    { after: 'Fuel, Problems and Parking', questions: [{ q: 'When you park the machine for the night:', options: ['Lift arms up, to keep the attachment clean', 'Attachment down, brake on, engine off, key out and with you', 'Leave the key in it for the morning crew'], answer: 1 }] },
  ],
  'lockout-tagout': [
    { after: 'What lockout / tagout is', questions: [{ q: 'You switch the breaker off and tell the cashier. Is that a lockout?', options: ['Yes', 'Yes, if you put tape on the breaker', 'No. Only a lock holding it off is a lockout'], answer: 2 }] },
    { after: 'Energy at a fuel site', questions: [{ q: 'After the pump shuts off, the product line:', options: ['Stays pressurized until you bleed it', 'Is empty', 'Is safe to open right away'], answer: 0 }] },
    { after: 'The emergency stop is not a lockout', questions: [{ q: 'Why is the emergency stop not a lockout?', options: ['It only shuts off the lights', 'Anyone in the store can reset it while you are in a dispenser', 'It takes too long to reset'], answer: 1 }] },
    { after: 'Your lockout kit', questions: [{ q: 'You get to the job and you have no lockout device. You:', options: ['Turn the breaker off and tape it', 'Have a helper stand at the panel', 'Do not do the work. Call the office and get one'], answer: 2 }] },
    { after: 'Step 1: Notify', questions: [{ q: 'Before you shut anything down, you tell the store manager or site contact:', options: ['What is going off and for how long', 'Nothing, they will see the cones', 'Only that you are on site'], answer: 0 }] },
    { after: 'Step 3: Isolate', questions: [{ q: 'The panel directory says which breaker feeds the dispenser. You:', options: ['Trust it. It is the official label', 'Read it, but do not trust it alone', 'Skip it and turn off the main'], answer: 1 }] },
    { after: 'Step 4: Lock and tag', questions: [
      { q: 'Three people are working on the same equipment. How many locks go on?', options: ['One, the foreman\'s', 'Two', 'Three, one for each person, on a hasp'], answer: 2 },
      { q: 'When do you send the picture of the locked panel?', options: ['Before you start the work', 'At the end of the day', 'Only if the office asks'], answer: 0 },
    ] },
    { after: 'Step 5: Verify', questions: [{ q: 'How do you meter the equipment?', options: ['Test the equipment once', 'Check the meter on a live circuit, test the equipment, then check the meter on the live circuit again', 'Look at the breaker handle'], answer: 1 }] },
    { after: 'Step 6: Restore', questions: [{ q: 'Who takes a lock off?', options: ['Only the person who put it on', 'Anyone on the crew', 'The store manager'], answer: 0 }] },
    { after: 'If the lock\'s owner is gone', questions: [{ q: 'A lock is still on and the person who put it on has left. You:', options: ['Cut it off', 'Call your supervisor', 'Work around it'], answer: 1 }] },
    { after: 'Closures: disconnected, not locked', questions: [{ q: 'A system is shut down for good (tank removal or site closure). The circuit is:', options: ['Left locked out', 'Left with the breaker off', 'Disconnected: tested dead, wires capped, breaker marked spare'], answer: 2 }] },
  ],
  'pre-trip-inspection': [
    { after: 'Before you start', questions: [{ q: 'Which RP trucks are commercial motor vehicles under the federal rules?', options: ['Only trucks that need a CDL', 'Any truck rated 10,001 pounds or more, by itself or with a trailer', 'Only trucks pulling a trailer'], answer: 1 }] },
    { after: 'Step 1: Approach', questions: [{ q: 'The truck rating plus the trailer rating adds up to 26,001 pounds or more. You:', options: ['Stop and call the office before you hook up', 'Hook up and drive slower', 'Take some weight off the truck'], answer: 0 }] },
    { after: 'Step 2: Engine compartment', questions: [{ q: 'The brake fluid is low. That means:', options: ['Nothing, top it off', 'It is normal in cold weather', 'There is a leak or the pads are worn. Write it up'], answer: 2 }] },
    { after: 'Step 3: Cab and start-up', questions: [{ q: 'The steering wheel has more than about 2 inches of free play. You:', options: ['Drive it carefully to the job', 'Write it up and do not drive it', 'Tell the shop at the end of the week'], answer: 1 }] },
    { after: 'Step 4: Lights', questions: [{ q: 'You have no helper to check the lights. You:', options: ['Back up to a wall and watch the reflection', 'Skip the rear lights', 'Assume they work if the dash is clear'], answer: 0 }] },
    { after: 'Step 5: Walkaround', questions: [
      { q: 'How much tread do the front tires need?', options: ['2/32 inch', 'Any tread you can see', 'At least 4/32 inch'], answer: 2 },
      { q: 'A rust streak running from a lug nut means:', options: ['The lug nut is loose', 'The wheel was just washed', 'Nothing'], answer: 0 },
    ] },
    { after: 'Step 6: Trailer and coupling', questions: [
      { q: 'The red hitch is:', options: ['The 2-5/16 inch ball, for double-axle trailers', 'The 2 inch ball, for single-axle trailers', 'For any trailer'], answer: 1 },
      { q: 'The safety chains go:', options: ['Straight back, hooked to the ball', 'One chain is enough', 'Crossed under the tongue, hooked to the truck'], answer: 2 },
    ] },
    { after: 'Step 7: Load securement', questions: [
      { q: 'How does RP tie down a Bobcat or an excavator?', options: ['At four points, one near each corner', 'Two chains, front and back', 'The bucket on the deck holds it'], answer: 0 },
      { q: 'After you leave, you check the load again:', options: ['Only if you hear something', 'Within the first 50 miles', 'When you get to the job'], answer: 1 },
    ] },
    { after: 'Step 8: Emergency equipment', questions: [{ q: 'You break down. How soon do the triangles go out?', options: ['Within an hour', 'Only at night', 'Within 10 minutes'], answer: 2 }] },
    { after: 'Step 9: Brake check', questions: [{ q: 'You find a brake problem. You:', options: ['Drive it to the job and call from there', 'Do not drive it, not even to the job', 'Drive it if the parking brake holds'], answer: 1 }] },
  ],
}

/** A video's stops with the second each one happens at (the start of the chapter after `after`). Answers included: server only. */
export function checkpointsFor(v: { slug: string; chapters: { at: number; label: string }[] }): (TrainingCheckpoint & { at: number; from: number })[] {
  return (TRAINING_CHECKPOINTS[v.slug] ?? []).flatMap(c => {
    const i = v.chapters.findIndex(ch => ch.label === c.after)
    return i >= 0 && v.chapters[i + 1] ? [{ ...c, at: v.chapters[i + 1].at, from: v.chapters[i].at }] : []
  }).sort((a, b) => a.at - b.at)
}
/** The stops without the answers, for the phone. */
export const checkpointsForClient = (v: { slug: string; chapters: { at: number; label: string }[] }) =>
  checkpointsFor(v).map(c => ({ at: c.at, from: c.from, after: c.after, questions: c.questions.map(x => ({ q: x.q, options: x.options })) }))

export const TRAINING_PRACTICALS: Record<string, TrainingPractical> = {
  'skid-steer': {
    title: 'Skid steer hands-on evaluation',
    intro: 'Watch the operator do each of these on the machine. Check a line only if it was done right without being told. Every line has to be checked to pass.',
    items: [
      'Did the walk-around: fluids, leaks, tires, frame and cab cage, attachment levers and pins',
      'Got in with three points of contact, attachment on the ground',
      'Seat belt on and seat bar down before starting',
      'Checked the controls, horn, backup alarm and parking brake',
      'Smooth starts, stops and turns, and controlled the tail swing',
      'Carried the load low and tilted back',
      'Looked over both shoulders before and while backing up',
      'Bucket: picked up a load, carried it, squared up, stopped, then raised and dumped it',
      'Forks: forks wide, load all the way back, lifted, traveled low, set it down',
      'Changed an attachment, then got out and checked both levers and both pins',
      'Worked with a spotter and stopped right away on the stop signal',
      'Kept people out of the work zone and out from under raised lift arms',
      'Loaded the machine on the trailer: straight, heavy end uphill, chained at four corners',
      'Shut down: attachment on the ground, parking brake on, engine off, key out',
    ],
  },
}

/** The questions without the answers, for the phone. */
export const quizForClient = (slug: string) => {
  const q = TRAINING_QUIZZES[slug]
  return q ? { pass: q.pass, questions: q.questions.map(x => ({ q: x.q, options: x.options })) } : null
}

/** Grade a set of answers (one option index per question). `wrong` lists the question numbers missed, starting at 0. */
export function gradeQuiz(quiz: TrainingQuiz, answers: unknown): { score: number; total: number; passed: boolean; wrong: number[] } {
  const a = Array.isArray(answers) ? answers : []
  const wrong: number[] = []
  quiz.questions.forEach((x, i) => { if (a[i] !== x.answer) wrong.push(i) })
  const score = quiz.questions.length - wrong.length
  return { score, total: quiz.questions.length, passed: score >= quiz.pass, wrong }
}
