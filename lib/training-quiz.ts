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
  'scissor-lift': {
    pass: 16,
    questions: [
      { q: 'How many people can be on our scissor lift at once?', options: ['Two', 'Three', 'Four', 'As many as fit'], answer: 0 },
      { q: 'The 1,250 lb limit on our lift counts:', options: ['Only the people', 'People, tools and material together', 'Only the material', 'Everything except the people'], answer: 1 },
      { q: 'How much can the slide-out extension deck hold?', options: ['1,250 lb', 'As much as the main deck', '300 lb', '500 lb'], answer: 2 },
      { q: 'The ground controls on our lift:', options: ['Only start the engine', 'Only work when the platform is down', 'Are for driving', 'Override the platform controls and are for the daily check and emergencies'], answer: 3 },
      { q: 'At the walk-around you find a hydraulic leak. You:', options: ['Do not use it, tag it, and email eshoptasks@gmail.com', 'Wipe it off and go up', 'Use it and watch it', 'Tell someone at the end of the week'], answer: 0 },
      { q: 'During the function test, what has to happen when the platform is up about 8 feet?', options: ['The engine shuts off', 'The fast drive speed cuts out', 'The tilt alarm sounds', 'Nothing'], answer: 1 },
      { q: 'When do you get on or off the platform?', options: ['Any height, if you are careful', 'From the canopy roof', 'Only when it is all the way down, through the gate', 'By climbing the scissor arms'], answer: 2 },
      { q: 'Your harness lanyard clips to:', options: ['The canopy', 'A light pole', 'Any guardrail', 'The marked anchor point on the platform, one lanyard per anchor'], answer: 3 },
      { q: 'You cannot quite reach the work. You:', options: ['Lower it, reposition the lift, and go back up', 'Stand on the middle rail', 'Put a bucket on the platform and stand on it', 'Step out onto the canopy'], answer: 0 },
      { q: 'Outdoors, why should you not carry a big fascia panel on the platform?', options: ['It scratches the rails', 'It catches the wind like a sail', 'It is too heavy to lift', 'It blocks the controls'], answer: 1 },
      { q: 'At a gas station, you set a wheel on a manway cover or a sump lid:', options: ['Any time', 'Only to raise it a little', 'Never', 'If you drive across it fast'], answer: 2 },
      { q: 'How far does the chassis stay from holes, curbs, open tank pits and open sumps?', options: ['Right at the edge is fine', '6 inches', '1 foot', 'At least 2 feet'], answer: 3 },
      { q: 'The tilt alarm sounds with the platform up. You:', options: ['Lower it all the way, move to level ground, and start again', 'Keep working, it is only a warning', 'Raise it higher', 'Drive slowly to level ground with it up'], answer: 0 },
      { q: 'While the lift drives, people on the ground stay:', options: ['Right beside it to guide it', 'At least 6 feet away', 'In front of it', 'Under the platform'], answer: 1 },
      { q: 'What is the biggest crush danger above you at a gas station?', options: ['Birds', 'The fuel dispensers', 'The underside of the canopy', 'The store sign'], answer: 2 },
      { q: 'How close can the lift, you, or your tools come to a power line?', options: ['Anything, the lift is insulated', '3 feet', '6 feet', 'No closer than 10 feet'], answer: 3 },
      { q: 'What is the wind limit for our lift?', options: ['28 mph', '40 mph', '15 mph', 'There is no limit'], answer: 0 },
      { q: 'The fuel truck pulls in to drop. You:', options: ['Keep working at the vents', 'Lower the platform, shut the engine off, and stay clear', 'Speed up to finish', 'Move the lift next to the fills'], answer: 1 },
      { q: 'The person on the platform cannot run the lift and there is no power. You:', options: ['Climb up the scissor arms', 'Wait for the shop', 'Pull the manual descent ring on the front of the frame', 'Push the lift over'], answer: 2 },
      { q: 'Hauling the lift on the trailer:', options: ['One person may ride on the platform', 'Leave the extension deck out', 'Chain it at two points', 'Platform down, deck in and pinned, nothing on it, chained at the four red loops'], answer: 3 },
    ],
  },
  'mini-excavator': {
    pass: 16,
    questions: [
      { q: 'What is the most common way people get hurt around a mini excavator?', options: ['Struck or pinned by the house or boom when it swings', 'Falling out of the seat', 'Hydraulic oil burns', 'Engine fires'], answer: 0 },
      { q: 'On our Bobcat, raising the left control console:', options: ['Turns on the work lights', 'Locks out the hydraulics so nothing moves', 'Switches the control pattern', 'Starts the engine'], answer: 1 },
      { q: 'When do you lock the hydraulics?', options: ['Never, it slows you down', 'Only at the end of the day', 'To start the engine, any time you stop to talk, and every time you leave the seat', 'Only when someone is in the trench'], answer: 2 },
      { q: 'With the blade behind you, the travel levers:', options: ['Do not work', 'Only work in low speed', 'Work the same', 'Work backward'], answer: 3 },
      { q: 'How do you check for a hydraulic leak?', options: ['Hold up cardboard or wood', 'Wait for the warning light', 'Smell for it', 'Run your hand along the hose'], answer: 0 },
      { q: 'After you change a bucket on the quick coupler, you:', options: ['Start digging', 'Put the locking pin in, get out and look, then test it against the ground', 'Ask the spotter if it looks right', 'Shake the bucket in the air'], answer: 1 },
      { q: 'The mini ex is least stable when you work:', options: ['With the bucket low', 'Over the front with the blade down', 'Over the side, across the tracks', 'Close in to the machine'], answer: 2 },
      { q: 'On a slope, you never:', options: ['Swing a load downhill', 'Go slow', 'Travel straight up and down', 'Carry the bucket low'], answer: 0 },
      { q: 'If the machine starts to tip, you:', options: ['Stay in the seat with your belt on and lower the bucket', 'Raise the boom', 'Unbuckle and brace', 'Jump clear'], answer: 0 },
      { q: 'The numbers on the lift chart are figured:', options: ['With the bucket on', 'Without the bucket, on firm level ground', 'For any ground', 'Over the side only'], answer: 1 },
      { q: 'You rig a load from:', options: ['The blade', 'The bucket teeth', 'The lifting eye, with rated rigging', 'Any part of the bucket'], answer: 2 },
      { q: 'Someone needs to walk into the swing radius. What has to happen first?', options: ['They wear a hard hat', 'They stay behind the machine', 'The operator slows the swing', 'The bucket is on the ground, the hydraulics are locked, and the operator gives a nod'], answer: 3 },
      { q: 'In Virginia, the tolerance zone on each side of a utility mark is:', options: ['12 inches', '2 feet', '10 feet', '6 inches'], answer: 1 },
      { q: 'Inside the tolerance zone, you:', options: ['Dig carefully with the bucket', 'Hand dig or vacuum until the line is exposed', 'Dig faster to get past it', 'Use the hammer'], answer: 1 },
      { q: 'At a gas station, does 811 mark the product lines, vent lines and dispenser conduit?', options: ['Only if you ask twice', 'Yes, always', 'No. They belong to the station and need a private locate or the site drawings', 'Only the vent lines'], answer: 2 },
      { q: 'You hit a product line. You:', options: ['Cover it with dirt', 'Call at the end of the day', 'Keep digging to find the leak', 'Stop, engine off, hit the emergency stop, get everyone back, and call'], answer: 3 },
      { q: 'A trench is 5 feet deep. Before anyone goes in:', options: ['There has to be a trench box, shoring, or sloped sides', 'Only a ladder is needed', 'The machine has to be shut off', 'Nothing, it is shallow'], answer: 0 },
      { q: 'How far back from the edge do spoil and the machine stay?', options: ['At the edge is fine', '1 foot', 'At least 2 feet', 'It depends on the operator'], answer: 2 },
      { q: 'How close can the boom come to a power line?', options: ['Anything, if the line is insulated', '3 feet', '6 feet', 'No closer than 10 feet'], answer: 3 },
      { q: 'Loading a truck with broken concrete, you:', options: ['Have the driver stand by the bed', 'Fill it as high as you can', 'Swing over the cab to save time', 'Never swing over the cab or a person'], answer: 3 },
    ],
  },
}

export const TRAINING_CHECKPOINTS: Record<string, TrainingCheckpoint[]> = {
  'scissor-lift': [
    { after: 'Standards and Why We Train', questions: [{ q: 'At a gas station, what overhead thing pins people against the guardrail?', options: ['The underside of the canopy', 'The fuel dispensers', 'The store doors'], answer: 0 }] },
    { after: 'Safe Operation Begins With You', questions: [{ q: 'The lift or the job does not look safe. You:', options: ['Finish quickly', 'Shut it down. You always have that authority', 'Wait until the foreman leaves'], answer: 1 }] },
    { after: 'Know Our Lift', questions: [{ q: 'Our lift holds at most:', options: ['Four people and 2,000 lb', 'Three people and 1,500 lb', 'Two people and 1,250 lb total'], answer: 2 }] },
    { after: 'Pre-Start Inspection', questions: [{ q: 'The gate does not latch by itself. You:', options: ['Do not use it, and email eshoptasks@gmail.com', 'Tie it shut with a rope', 'Use it and stay away from the gate'], answer: 0 }] },
    { after: 'Function Test', questions: [{ q: 'Where do you start the function test?', options: ['At the platform controls, raised all the way', 'At the ground controls, platform empty', 'Driving around the lot'], answer: 1 }] },
    { after: 'Getting On and Fall Protection', questions: [{ q: 'The platform is raised next to the canopy roof. Can you step onto the roof?', options: ['Yes, if you are clipped in', 'Yes, for a minute', 'No. Come down first'], answer: 2 }] },
    { after: 'Capacity and the Extension Deck', questions: [{ q: 'Before you lower the platform, the extension deck:', options: ['Is pulled all the way in and pinned', 'Can stay out', 'Is unpinned so it slides'], answer: 0 }] },
    { after: 'Checking the Ground', questions: [{ q: 'How far does the chassis stay from an open sump or a curb?', options: ['Up against it', 'At least 2 feet', '6 inches'], answer: 1 }] },
    { after: 'Raising and Driving', questions: [{ q: 'You drive with the platform up only on:', options: ['Gravel, if it is packed', 'Any slope under the alarm', 'A smooth, firm, level surface with no holes or curbs'], answer: 2 }] },
    { after: 'Overhead: Crush Points', questions: [{ q: 'The platform gets caught on the canopy. You:', options: ['Stop and call your foreman. Do not force it', 'Drive it free', 'Lift harder to push past it'], answer: 0 }] },
    { after: 'Power Lines', questions: [{ q: 'How close can the lift come to a power line?', options: ['3 feet, it is insulated', 'No closer than 10 feet', 'Anything, if you go slow'], answer: 1 }] },
    { after: 'Wind and Weather', questions: [{ q: 'Large branches are moving and the wires whistle. You:', options: ['Hold on tighter', 'Raise it higher to finish', 'Lower it and wait'], answer: 2 }] },
    { after: 'The Fuel Site', questions: [
      { q: 'The fuel truck arrives to drop. You:', options: ['Lower it, shut the engine off, and stay clear until it is done', 'Keep working on the vents', 'Move closer to watch'], answer: 0 },
      { q: 'Before you raise over a fuel island, the pumps under you are:', options: ['Left open for customers', 'Closed and the nozzles bagged', 'Turned to slow flow'], answer: 1 },
    ] },
    { after: 'People on the Ground', questions: [{ q: 'Who may stand under the raised platform?', options: ['The spotter', 'Anyone in a hard hat', 'Nobody'], answer: 2 }] },
    { after: 'Emergencies', questions: [{ q: 'There is no power and the platform is up. You:', options: ['Pull the manual descent ring on the front of the frame', 'Climb down the scissor arms', 'Jump'], answer: 0 }] },
    { after: 'Loading and Hauling', questions: [{ q: 'Where do the chains go on the trailer?', options: ['Two chains across the platform', 'All four corners, through the loops painted red', 'Around the tires'], answer: 1 }] },
    { after: 'Fuel, Problems and Parking', questions: [{ q: 'What fuel goes in our scissor lift?', options: ['Diesel only, with the engine off', 'Gasoline from the store pumps', 'Whatever is in the truck'], answer: 0 }, { q: 'When you park the lift:', options: ['Leave it raised so it dries', 'Leave the key in for the morning', 'Platform down, E-stop in, key out, two wheels chocked'], answer: 2 }] },
  ],
  'mini-excavator': [
    { after: 'Standards and Why We Train', questions: [{ q: 'At a fuel site, what extra way can you get hurt with the mini ex?', options: ['Sunburn', 'Running out of fuel', 'Hitting a product line or a live wire with the bucket'], answer: 2 }] },
    { after: 'Inside the Cab', questions: [{ q: 'You stop to talk to your foreman. You:', options: ['Lock the hydraulics', 'Leave the engine racing', 'Keep a hand on the joystick'], answer: 0 }] },
    { after: 'Walk-Around Inspection', questions: [{ q: 'You find a hydraulic leak at the walk-around. You:', options: ['Do not run it, and send it to eshoptasks@gmail.com', 'Wipe it off and go', 'Run it and watch it'], answer: 0 }] },
    { after: 'Tracks, Blade and Coupler', questions: [{ q: 'You just changed the bucket. Before you dig:', options: ['Wave the bucket in the air', 'Nothing, the coupler locks itself', 'Locking pin in, get out and look, then test it against the ground'], answer: 2 }] },
    { after: 'How It Stays Upright', questions: [{ q: 'Where is the mini ex least stable?', options: ['Over the side, across the tracks', 'Close in, bucket low', 'Over the front with the blade down'], answer: 0 }] },
    { after: 'Lifting With the Excavator', questions: [{ q: 'Who may stand under a load on the mini ex?', options: ['Nobody, ever', 'Anyone in a hard hat', 'The rigger, for a second'], answer: 0 }] },
    { after: 'Ground, Slopes and Weather', questions: [{ q: 'On a slope you travel:', options: ['Straight up and down, slow, bucket low', 'Fast, to get it over with', 'Across it'], answer: 0 }] },
    { after: 'The Swing Radius', questions: [{ q: 'Who can be inside the swing radius while the machine moves?', options: ['The foreman', 'Nobody', 'The spotter'], answer: 1 }] },
    { after: 'Digging Near Utilities', questions: [
      { q: 'Inside the tolerance zone of a mark, you:', options: ['Hand dig or vacuum until the line is exposed', 'Skip that spot', 'Dig slowly with the bucket'], answer: 0 },
      { q: 'Who marks the product lines and dispenser conduit at a gas station?', options: ['Nobody, unless we get a private locate or the site drawings', 'The power company', '811 marks them'], answer: 0 },
    ] },
    { after: 'The Fuel Site', questions: [{ q: 'You hit a product line. First:', options: ['Keep digging to see how bad it is', 'Cover it up', 'Stop, engine off, emergency stop, everyone back, call'], answer: 2 }] },
    { after: 'Trenches and Excavations', questions: [{ q: 'A trench is 5 feet deep. Before anyone goes in, there has to be:', options: ['A second person watching', 'Nothing more', 'A trench box, shoring, or sloped sides'], answer: 2 }] },
    { after: 'Breaking and Loading Concrete', questions: [{ q: 'Loading a dump truck, the bucket never swings over:', options: ['The cab or a person', 'The tailgate', 'The bed'], answer: 0 }] },
    { after: 'Power Lines', questions: [{ q: 'How close can the boom come to a power line?', options: ['3 feet', 'Any distance if it is insulated', 'No closer than 10 feet'], answer: 2 }] },
    { after: 'Loading and Hauling', questions: [{ q: 'On the loading ramps, you:', options: ['Go straight and slow, no turning or swinging', 'Push it up with the boom', 'Turn to line up'], answer: 0 }] },
    { after: 'Fuel, Problems and Parking', questions: [{ q: 'When you park the mini ex:', options: ['Bucket and blade on the ground, hydraulics locked, key with you', 'Leave the key in for the morning', 'Bucket up, so it stays clean'], answer: 0 }] },
  ],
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
  'scissor-lift': {
    title: 'Scissor lift hands-on evaluation',
    intro: 'Watch the operator do each of these on our JLG 260MRT. Check a line only if it was done right without being told. Every line has to be checked to pass.',
    items: [
      'Did the walk-around: manual and decals, leaks, welds, tires and wheel nuts, arms and pins, engine oil, hydraulic oil, fuel',
      'Checked the guardrails were pinned and the gate closed and latched by itself',
      'Ran the function test from the ground controls first (up, down, emergency stop), then from the platform',
      'Showed where the manual descent ring is and how the ground controls lower the platform',
      'Got on only with the platform all the way down, facing the machine with three points of contact',
      'Put on a harness and clipped the lanyard to the marked anchor point on the platform',
      'Checked the ground before raising: firm and level, off lids and covers, at least 2 feet from holes and curbs',
      'Looked up for the canopy, beams, lights and power lines before raising, and stayed 10 feet from lines',
      'Raised in short moves near the canopy and stopped with room to work',
      'Drove in low speed in tight spots with people at least 6 feet away and used a spotter where it could not see',
      'Kept the load inside the rails and within 1,250 lb, and the extension deck within 300 lb',
      'Set up the work zone at the station: cones, pumps under the lift closed and bagged, nobody under the platform',
      'Loaded it on the trailer: platform down, deck in and pinned, straight up the ramps, chained at the four red loops',
      'Parked it: platform down, emergency stop in, key out, two wheels chocked',
    ],
  },
  'mini-excavator': {
    title: 'Mini excavator hands-on evaluation',
    intro: 'Watch the operator do each of these on the machine. Check a line only if it was done right without being told. Every line has to be checked to pass.',
    items: [
      'Did the walk-around: fluids, leaks checked with cardboard, hoses, pins and keepers, tracks',
      'Checked the quick coupler: locking pin in, got out and looked, tested the bucket against the ground',
      'Got on with three points of contact, belt on, hydraulics locked before starting',
      'Checked which control pattern was set and tried every function slowly',
      'Marked off the swing radius and kept everyone out of it while moving',
      'Looked all the way around and sounded the horn before traveling or swinging',
      'Dug with the blade down and the work over the front',
      'Knew where the marked and unmarked lines were and hand dug inside the tolerance zone',
      'Kept the machine and spoil at least 2 feet back from the edge, and did not undercut the tracks',
      'Kept the bucket low, swung slow, and never swung a load downhill',
      'Loaded a truck from the side without swinging over the cab or anyone',
      'Worked with a spotter and stopped right away on the stop signal',
      'Loaded the machine on the trailer: straight, no turning on the ramps, chained at four points',
      'Shut down: bucket and blade on the ground, hydraulics locked, engine off, key out',
    ],
  },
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
