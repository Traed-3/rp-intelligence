import type { WrittenGuide } from './types'

// Technical Help > Training. Keep it in step with app/(app)/training and components/training when a button or label changes.

export const guide: WrittenGuide = {
  slug: 'training',
  title: 'Training: watch, quiz and sign',
  summary: 'How to watch a training video, answer its questions, pass the quiz, sign for it, get your certificate, and see what you have finished.',
  audience: 'Everyone',
  group: 'field',
  needs: { path: '/training' },
  open: { href: '/training', label: 'Open Training' },
  parts: [
    { id: 'find', title: 'Find your courses', steps: [
      <>Press <b>Training</b> in the menu. On a phone, press the <b>Training</b> square on the home screen.</>,
      <>Each box is one course. Under the name it says who it is for and how long the video is. It also says <b>Quiz</b> or <b>Hands-on</b> when the course has one.</>,
      <>The colored tag shows where you stand: <b>Not started</b>, <b>In progress</b>, <b>Watched - needs quiz</b>, <b>Needs signature</b>, <b>Signed - needs hands-on evaluation</b> or <b>Completed</b> with the date.</>,
      <>Press a box to open the course.</>,
    ] },
    { id: 'watch', title: 'Watch the video', steps: [
      <>Press play. Turn the sound on. On a phone, turn it sideways or tap full screen.</>,
      <>The first time through you cannot skip ahead and you cannot speed it up. If you drag the bar forward, it goes back to where you were. You can go back and watch a part again any time.</>,
      <>The bar under the video shows how far you have watched, for example <b>Watched 3:10 of 7:33</b>.</>,
      <>You do not have to finish in one sitting. Leave the page and come back later: the video picks up where you left off, and the box on the Training page says <b>Keep watching</b>.</>,
      <>Under the video, <b>Jump to a part</b> lists the parts of the video. Parts you have not reached yet are gray and do not open.</>,
    ], note: <>Once you have watched the whole video one time, it plays freely. You can skip around and watch any part again.</> },
    { id: 'questions', title: 'Questions inside the video', steps: [
      <>The video stops by itself at the end of some parts and a question shows under it. It says <b>The video is stopped. Answer to keep going.</b></>,
      <>Pick an answer for each question, then press <b>Answer and keep watching</b>. The video starts again.</>,
      <>If an answer is wrong, the question turns red. Pick again, or press <b>Watch that part again</b> to see that part of the video, then answer.</>,
    ], note: <>The line under the video tells you how many times it will stop. The video will not go past a question until it is answered right.</> },
    { id: 'quiz', title: 'Take the quiz (courses that have one)', steps: [
      <>When the video ends, the <b>Quiz</b> opens under it. The top line says how many questions there are and how many you need right to pass.</>,
      <>Pick an answer for every question. The button counts down how many are left to answer, then turns into <b>Submit answers</b>. Press it.</>,
      <>If you did not pass, the screen says how many you got and how many you need. The ones you missed are marked in red. Change them and press <b>Submit answers</b> again.</>,
      <>You can take the quiz as many times as you need, and you can go back and watch any part of the video first.</>,
    ], note: <>A course with no quiz skips this part: the signature opens as soon as the video ends.</> },
    { id: 'sign', title: 'Sign for the training', steps: [
      <>After the video (and the quiz, if there is one), the box <b>Sign for this training</b> shows. Read the statement in it. It shows the name you are signing as.</>,
      <>Sign with your finger or the mouse in the <b>Signature</b> box. Press <b>Clear</b> to start over.</>,
      <>Press <b>Save signature</b>.</>,
      <>The green <b>Training completed</b> box shows your signature, your name, the date, and your quiz score if there was a quiz.</>,
    ], note: <>Your signature goes on your training record with that day&rsquo;s date. A signed record cannot be changed.</> },
    { id: 'handson', title: 'The hands-on evaluation (courses that have one)', steps: [
      <>Some courses are for running a machine. After you sign, the green box says <b>Hands-on evaluation still needed</b>, and the tag on the Training page says <b>Signed - needs hands-on evaluation</b>.</>,
      <>You do not fill this in yourself. Someone from the office, or a foreman the office has approved, watches you run the machine and signs you off on their own login.</>,
      <>When it is done, the green box says <b>Hands-on evaluation passed</b> with the date, who signed, and which machine. The tag changes to <b>Completed</b>.</>,
    ], note: <>Do not run the machine by yourself until the hands-on evaluation is passed.</> },
    { id: 'done', title: 'See what you have finished', steps: [
      <>Open <b>Training</b>. A finished course has a green <b>Completed</b> tag with the date you signed.</>,
      <>Press the box to see your signed statement and signature again. <b>Watch again</b> lets you replay the video any time.</>,
      <>The DOT Pre-Trip Inspection course has a <b>Fill out a Pre-Trip Inspection</b> button under the video, for people who can open that form.</>,
    ] },
    { id: 'certificate', title: 'Your certificate', steps: [
      <>When a course is completed (signed, and the hands-on evaluation passed if it has one), RP Intelligence makes a certificate with your name, the course, the date and your signature.</>,
      <>A copy is emailed to the Construction Department (econstruction) by itself. You do not have to send it.</>,
      <>Open the course. Under the video, the box <b>Your certificate</b> has <b>Open certificate</b> and <b>Download</b>.</>,
    ], note: <>A course you have not finished has no certificate yet.</> },
    { id: 'foreman', title: 'Foremen: hands-on evaluations waiting', steps: [
      <>If the office has approved you to sign hands-on evaluations, the top of <b>Training</b> shows a box called <b>Hands-on evaluations waiting</b>. It lists each person who has watched, passed the quiz and signed.</>,
      <>Watch the person run the machine, then press <b>Do hands-on evaluation</b> beside their name.</>,
      <>Fill in the checklist the same way the office does. See &quot;Office: sign a hands-on evaluation&quot; below.</>,
    ], note: <>You never see your own name in this list. Someone else has to evaluate you.</> },
    { id: 'records', title: 'Office: Training records', steps: [
      <>Open <b>Training</b> and press <b>Who has completed what</b> at the top right. This button shows for an Owner, Manager, Construction Manager, Construction Superintendent, Construction Admin, Shop Manager and Office Staff.</>,
      <>The boxes at the top show, for each course, how many people have signed out of everyone active, and how many passed the hands-on evaluation.</>,
      <>The table has one row per person and one column per course. Each square shows the same tag the person sees, their signature, the quiz score and number of tries, and the hands-on date, who signed it and the machine.</>,
      <>Under each completed course: <b>Certificate</b> opens that person&rsquo;s certificate, the line under it says when it was emailed to econstruction, and <b>Send again</b> (or <b>Send to econstruction</b> if it never went) emails it again.</>,
      <>To let a foreman sign hands-on evaluations, tick <b>Foreman: can sign hands-on evaluations</b> under that person&rsquo;s name. Untick it to take it away. Office people already can: their row says <b>Office: can sign hands-on evaluations</b>.</>,
    ] },
    { id: 'evaluate', title: 'Office: sign a hands-on evaluation', steps: [
      <>On <b>Training records</b>, find the person. Where their tag says <b>Signed - needs hands-on evaluation</b>, press <b>Do hands-on evaluation</b>.</>,
      <>Type which machine it was done on in <b>Machine</b>.</>,
      <>Watch the person do each line of the checklist. Check a line only if it was done right without being told. Add anything worth keeping in <b>Notes (optional)</b>.</>,
      <>When the machine is filled in and every line is checked, the <b>Evaluator signature</b> box opens. Sign it and press <b>Save evaluator signature</b>.</>,
      <>The page turns green and says <b>Hands-on evaluation passed</b>. The person&rsquo;s course now shows <b>Completed</b>.</>,
    ], note: <>Every line has to be checked to pass. If something was not done right, have the person do it again, or leave the page and come back another day: nothing is saved until you sign. Once saved it cannot be changed, and you cannot evaluate yourself.</> },
    { id: 'trouble', title: 'When something is wrong', steps: [
      <>&quot;You can go back, but you cannot skip ahead until you have watched the whole video once&quot;: you dragged the bar forward. Keep watching from where it put you.</>,
      <>&quot;That part opens once you have watched up to it&quot;: you pressed a part in <b>Jump to a part</b> that you have not reached yet.</>,
      <>&quot;Part of the video was not counted as watched. It picked back up where the count left off&quot;: the video moved back to the last point that was counted. Watch from there.</>,
      <>&quot;Sign in the box first&quot;: draw your signature before pressing <b>Save signature</b>. &quot;That signature did not come through&quot;: press <b>Clear</b> and sign again.</>,
      <>&quot;The video has not been loaded yet&quot;: the video file is not there yet. Tell the office.</>,
      <>A course someone else has is not on your list: it may still be in review, which only the office can see.</>,
      <>The video will not play after the page has been open a long time: reload the page. Your place is kept.</>,
    ] },
  ],
}
