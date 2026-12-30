// What changed, version by version, as Settings → Updates shows it.
//
// Newest first, and the first entry must name the CACHE in sw.js:
// test/changelog.test.js fails otherwise, so a version cannot ship without
// saying what it brought. Write the notes for the people using the app, in
// their words, not in commit-message words.

export const RELEASES = [
  {
    version: 'clengan-v160',
    date: '2026-12-30',
    notes: [
      'You can now add your first account straight from Chat.',
      'If you tap Send with an empty message, Chat shows what to do next.',
    ],
  },
  {
    version: 'clengan-v159',
    date: '2026-12-30',
    notes: [
      'Chat has its own tab next to Add. Turn it on in Settings → Money.',
      'Review your newest draft in full or tap any draft to edit it. Add keeps your unfinished entry.',
      'A quick double tap on Save or Discard only affects one draft.',
      'You can read earlier updates here, even offline.',
    ],
  },
  {
    version: 'clengan-v156',
    date: '2026-12-29',
    notes: [
      'Type a note like “kopi 25rb gopay” or add a receipt photo. Chat prepares drafts for you to check before saving.',
      'Chat is optional. Anthropic processes the messages and photos you send. See the privacy notice in Chat settings for details.',
    ],
  },
  {
    version: 'clengan-v155',
    date: '2026-12-29',
    notes: [
      'Choose Fixed or Flexible for recurring expenses so they count toward the right budget.',
      'Clengan asks you to choose a type for existing recurring expenses. Past entries stay the same unless you edit them in List.',
    ],
  },
  {
    version: 'clengan-v154',
    date: '2026-12-23',
    notes: [
      'Improved how Clengan handles changes made on different devices in preparation for sync.',
    ],
  },
  {
    version: 'clengan-v153',
    date: '2026-12-22',
    notes: [
      'Saving on iPhone is more reliable after you return to Clengan.',
      'If a save fails, Clengan reminds you to check List before trying again.',
    ],
  },
  {
    version: 'clengan-v152',
    date: '2026-12-08',
    notes: [
      'The app can no longer get stuck reloading over and over after an update.',
    ],
  },
  {
    version: 'clengan-v151',
    date: '2026-11-30',
    notes: [
      'A recurring payment set up before 7am on the 1st of a month no longer asks to be paid straight away.',
      'Add, Edit and Recurring now check the amount the same way and say the same thing when it is missing or zero.',
    ],
  },
  {
    version: 'clengan-v150',
    date: '2026-11-30',
    notes: [
      'If a backup, planner or sample import fails, Clengan leaves your records as they were.',
      'Accounts with transactions stay in place when you remove sample data.',
    ],
  },
  {
    version: 'clengan-v149',
    date: '2026-11-17',
    notes: [
      'You can edit your monthly budget even if an old backup has missing budget details.',
    ],
  },
  {
    version: 'clengan-v148',
    date: '2026-11-17',
    notes: [
      'Budget and spending figures are more consistent across Summary.',
    ],
  },
  {
    version: 'clengan-v147',
    date: '2026-11-16',
    notes: [
      'Due payments save together. If any payment fails, Clengan lets you know and leaves the whole group for you to try again.',
    ],
  },
  {
    version: 'clengan-v146',
    date: '2026-11-16',
    notes: [
      'Recurring payments now appear on the day they’re due, even early in the morning.',
    ],
  },
  {
    version: 'clengan-v145',
    date: '2026-11-10',
    notes: [
      'In the Rose tone, the Delete label behind a swiped row is easier to read.',
      'The short Year and All buttons are a little wider, so they are easier to tap.',
    ],
  },
  {
    version: 'clengan-v144',
    date: '2026-11-09',
    notes: [
      'If you have no accounts yet, a button on Add takes you straight to account setup.',
    ],
  },
  {
    version: 'clengan-v143',
    date: '2026-11-09',
    notes: [
      'Every screen has a little more room at the left and right edges.',
    ],
  },
  {
    version: 'clengan-v142',
    date: '2026-11-09',
    notes: [
      'The backup reminder takes up less room on Add.',
      'Settings labels are easier to read. Find options for showing and hiding amounts under Privacy.',
    ],
  },
  {
    version: 'clengan-v141',
    date: '2026-11-05',
    notes: [
      'In Settings → Budget, your savings funds now appear above the form for adding or editing them.',
    ],
  },
  {
    version: 'clengan-v140',
    date: '2026-11-05',
    notes: [
      'When one card shows its amounts, the eye in the title bar now opens in grey to say some amounts are showing. Tapping it then hides them all.',
    ],
  },
  {
    version: 'clengan-v139',
    date: '2026-11-04',
    notes: [
      'Every slice of the spending ring is now easy to see in the rose tone too, and Other is drawn as a thinner ring.',
    ],
  },
  {
    version: 'clengan-v138',
    date: '2026-11-04',
    notes: [
      'Choose whether amounts are visible when you open Clengan in Settings → Privacy.',
      'Transfers appear as one entry in List, showing both accounts.',
      'Related settings are grouped into five pages.',
    ],
  },
  {
    version: 'clengan-v137',
    date: '2026-11-04',
    notes: [
      'Tap Later to shrink the backup reminder to one line.',
      'The spending chart is easier to read.',
      'Tap Edit budget in Summary to adjust your budget or set monthly category limits.',
    ],
  },
  {
    version: 'clengan-v136',
    date: '2026-11-04',
    notes: [
      'Screen readers now announce each pop-up by its title.',
      'The arrows for reordering accounts are bigger and easier to tap.',
    ],
  },
  {
    version: 'clengan-v135',
    date: '2026-11-04',
    notes: [
      'In the Rose room theme, Save is a deeper pink with a fine edge, so it no longer looks switched off.',
    ],
  },
  {
    version: 'clengan-v134',
    date: '2026-11-03',
    notes: [
      'Buttons are bigger and easier to tap.',
      'When editing an entry, Delete now sits on the far left, away from Save.',
      'After deleting an entry, tap Undo within a few seconds to bring it back exactly as it was.',
    ],
  },
  {
    version: 'clengan-v133',
    date: '2026-11-03',
    notes: [
      'Editing an entry now uses the same calendar as the Add screen, with dates like "26 Nov 2026", and the calendar opens upward so it is never cut off.',
    ],
  },
  {
    version: 'clengan-v132',
    date: '2026-11-03',
    notes: [
      'In Category limits, it’s easier to tell which categories have no limit.',
    ],
  },
  {
    version: 'clengan-v131',
    date: '2026-11-03',
    notes: [
      'Improved support for longer transaction histories in preparation for sync.',
    ],
  },
  {
    version: 'clengan-v130',
    date: '2026-11-03',
    notes: [
      'Clengan can better keep track of edits made on different devices in preparation for sync.',
    ],
  },
  {
    version: 'clengan-v129',
    date: '2026-11-03',
    notes: [
      'The small grey line under each entry is easier to read: words use the normal font, and only amounts keep the number font.',
      'In Settings, an account\'s starting balance no longer splits "Rp" from the amount.',
    ],
  },
  {
    version: 'clengan-v128',
    date: '2026-10-30',
    notes: [
      'If Clengan needs to reopen after an update, it now tells you what to do.',
    ],
  },
  {
    version: 'clengan-v127',
    date: '2026-10-13',
    notes: [
      'After saving an expense, you can see how much of the category limit is left or how far over it you are.',
      'Saving is more reliable after Clengan has been in the background.',
      'The backup reminder now appears weekly. Tap Later to postpone it for three days.',
    ],
  },
  {
    version: 'clengan-v126',
    date: '2026-10-13',
    notes: [
      'Give any spending category a monthly limit: tap Category limits on the Budget card in Summary. A limit carries on into later months until you change it.',
    ],
  },
  {
    version: 'clengan-v125',
    date: '2026-10-06',
    notes: [
      'Three more category colours: Azure, Mauve and Slate.',
      'This page now shows when the app was last updated and what changed.',
    ],
  },
  {
    version: 'clengan-v124',
    date: '2026-10-06',
    notes: [
      'In the calendar, tap the month or the year to jump straight to it.',
      'The open page in Settings is marked more quietly.',
    ],
  },
  {
    version: 'clengan-v123',
    date: '2026-10-06',
    notes: ['Savings by fund is one bar for the split and a table of this month and this year.'],
  },
  {
    version: 'clengan-v122',
    date: '2026-10-06',
    notes: [
      'Small improvements to the layout.',
    ],
  },
  {
    version: 'clengan-v121',
    date: '2026-10-06',
    notes: ['Buttons use the app’s own font and rounded corners again, and every button in Settings is styled.'],
  },
  {
    version: 'clengan-v120',
    date: '2026-10-06',
    notes: [
      'Filter List by account or category. The total follows your filters.',
      'Use the eye on a Summary card or in List to show just those amounts. The eye at the top controls all amounts.',
      'You can choose how to protect your amounts in Settings → Privacy.',
    ],
  },
  {
    version: 'clengan-v119',
    date: '2026-10-06',
    notes: [
      'The spending chart is calmer: one colour, the four biggest categories, and the rest as Other.',
      'The Budget card leads with what is left (or over) in each bucket.',
    ],
  },
  {
    version: 'clengan-v118',
    date: '2026-10-06',
    notes: ['Sample data covers six months across four accounts.'],
  },
  {
    version: 'clengan-v117',
    date: '2026-10-06',
    notes: ['Every tab slides in the same way, and popups and month changes animate.'],
  },
  {
    version: 'clengan-v116',
    date: '2026-10-06',
    notes: [
      'The title bar shows your net total for the month. The spending chart shows each category’s share.',
    ],
  },
  {
    version: 'clengan-v115',
    date: '2026-10-06',
    notes: ['Amounts are hidden until you tap the eye in a title bar.'],
  },
  {
    version: 'clengan-v114',
    date: '2026-10-06',
    notes: [
      'Settings now has search. You can also pick a month from the calendar.',
    ],
  },
];
