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
