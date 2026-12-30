// What changed, version by version, as Settings → App version shows it.
//
// Newest first, and the first entry must name the CACHE in sw.js:
// test/changelog.test.js fails otherwise, so a version cannot ship without
// saying what it brought. Write the notes for the people using the app, in
// their words, not in commit-message words.

export const RELEASES = [
  {
    version: 'clengan-v158',
    date: '2026-12-30',
    notes: [
      'Chat now has its own tab next to Add. Check the newest draft in full, or tap any draft to edit it. Add keeps the usual form.',
      'Fixed: opening a chat draft in the form and going back to Chat left it filled in, so it could be saved twice.',
      'Behind the scenes: the List works out what it shows in one place. Nothing else on screen changes.',
    ],
  },
  {
    version: 'clengan-v156',
    date: '2026-12-29',
    notes: [
      'New: Chat. Write "kopi 25rb gopay" or add a photo of a receipt, and Clengan fills in the drafts for you to check and save. It is off until you add your own Claude AI key in Settings, under Money.',
      'With chat on, what you write there is sent to Anthropic, the company that makes Claude. Your balances and saved transactions never are. The privacy page says exactly what is sent.',
    ],
  },
  {
    version: 'clengan-v155',
    date: '2026-12-29',
    notes: [
      'Recurring expenses now have a Type, Fixed or Flexible, so they count against the right budget. Before this they counted against neither.',
      'If you already have recurring expenses, Clengan asks for their Type when it opens. Entries already in your List are not changed: open one there to set its Type.',
    ],
  },
  {
    version: 'clengan-v154',
    date: '2026-12-23',
    notes: [
      'More groundwork for syncing, which is still not switched on: signing back in no longer undoes newer changes from your other device, and a lost connection no longer brings deleted entries back.',
    ],
  },
  {
    version: 'clengan-v153',
    date: '2026-12-22',
    notes: [
      'On iPhone, when Safari drops the app\'s storage connection, the app now reconnects by itself and finishes the save instead of showing an error.',
      'If it still cannot save, it tells you to refresh and check List first, so an entry is not added twice.',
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
      'Importing a backup, a planner workbook or the sample data now saves in one go: if anything in the file is wrong, nothing is added, not even its accounts or categories.',
      'An account that still has transactions can no longer be removed by any route, including Remove sample data.',
    ],
  },
  {
    version: 'clengan-v149',
    date: '2026-11-17',
    notes: [
      'Behind the scenes: settings are read in one place, so a damaged month budget from an old backup can no longer upset the budget editor. Nothing on screen changes.',
    ],
  },
  {
    version: 'clengan-v148',
    date: '2026-11-17',
    notes: [
      'Behind the scenes: the Summary now works out all its figures in one place, so its cards cannot disagree. Nothing on screen changes.',
    ],
  },
  {
    version: 'clengan-v147',
    date: '2026-11-16',
    notes: [
      'Adding due recurring payments now saves all of them or none, so a payment can never be added twice or lost.',
      'If adding them fails, the app now says so instead of doing nothing.',
    ],
  },
  {
    version: 'clengan-v146',
    date: '2026-11-16',
    notes: [
      'Recurring payments are offered on the right day early in the morning, not a day late.',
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
      'Before your first account, Add says so at the top, with a button that takes you to Settings to add one.',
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
      'Until your first backup, the backup reminder on Add is a single line, so the form comes first.',
      'Settings: the names beside the icons are bigger, and the page with the PIN and amount hiding is now called Privacy.',
    ],
  },
  {
    version: 'clengan-v141',
    date: '2026-11-05',
    notes: [
      'Settings → Budget reads shorter. Your savings funds are listed first, with the form to add or change one below them.',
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
      'You can choose to have amounts shown when the app opens (Settings → Privacy). They stay hidden by default, and always while a PIN is set.',
      'A transfer now shows as one row in the List, from one account to the other.',
      'Settings has five pages instead of eleven: Money, Budget, Look & privacy, Data and About.',
    ],
  },
  {
    version: 'clengan-v137',
    date: '2026-11-04',
    notes: [
      'After you tap Later once, the backup reminder on Add shrinks to one line. It still shows until you back up.',
      'The slices of the spending ring are easier to tell apart.',
      'Budget settings now live in one place: the Budget card has an Edit budget button that opens Settings → Budget split, where you can also set category limits for any month.',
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
      'In Category limits, the "No limit" hint uses the normal font; amounts you type keep the number font.',
    ],
  },
  {
    version: 'clengan-v131',
    date: '2026-11-03',
    notes: [
      'More groundwork for syncing, which is still not switched on: a long history now uploads in parts instead of failing, and you will be able to delete your sync account.',
    ],
  },
  {
    version: 'clengan-v130',
    date: '2026-11-03',
    notes: [
      'Groundwork for syncing between your devices, which is not switched on yet: it now keeps every entry and the newest edit when two devices change the same thing.',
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
      'If another copy of the app has just updated how your records are stored, a save now tells you to close and reopen the app instead of showing a technical error.',
    ],
  },
  {
    version: 'clengan-v127',
    date: '2026-10-13',
    notes: [
      'After you save spending in a category with a limit, the Add screen says how much of that limit is left this month, or how far over you are.',
      'Saving no longer fails with "the database connection is closing" after the app has sat in the background. It now reconnects on its own.',
      'The backup reminder now comes every week instead of every month, and "Later" puts it off for 3 days instead of a week.',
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
    notes: ['Small visual tidy-up; nothing to learn.'],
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
      'Filter the List by category and by account; the total at the top follows what is listed.',
      'Each Summary card and the List rows have their own eye; the one in the title bar shows or hides everything.',
      'An optional PIN before amounts are shown (Settings → PIN for amounts).',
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
    notes: ['The title bars show this month’s net; the spending chart became a ring with percentages.'],
  },
  {
    version: 'clengan-v115',
    date: '2026-10-06',
    notes: ['Amounts are hidden until you tap the eye in a title bar.'],
  },
  {
    version: 'clengan-v114',
    date: '2026-10-06',
    notes: ['Settings became a list of pages with search; the app has its own dropdowns and month picker.'],
  },
];
