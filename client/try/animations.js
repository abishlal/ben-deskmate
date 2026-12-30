// Every animation that has a switch of its own, by the switch's name, and how to play it (see play() in main.js).
// play: a scene, a way in or a way out: [label, { scene | arrive | leave | show | fling, ...options, at: 'the date he thinks it is' }]
const DAY = (d, h = 10) => `2027-01-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00`;
const XMAS = '2026-12-20T10:00:00', XMAS_NIGHT = '2026-12-20T21:00:00';

module.exports = [
  { title: 'Kites and Pongal', when: '11 to 31 January', season: 'kites', isNew: true, day: DAY(14), items: [
    ['shawl', 'Shoulder cloth and garland', 'What he wears in these weeks.', [['Show', { show: 'wave' }]]],
    ['coffee', 'Filter coffee', 'Also in his hand late at night.', [['Play', { scene: 'coffee' }], ['Late at night', { show: 'sip', at: DAY(14, 21) }]]],
    ['pot', 'Pongal pot', 'Until 22 January.', [['Boils over', { scene: 'pot', ending: 'overflows' }], ['Burns', { scene: 'pot', ending: 'burns' }], ['Perfect', { scene: 'pot', ending: 'perfect' }]]],
    ['cow', 'The cow and the sugarcane', 'Until 22 January.', [['She steals it', { scene: 'cow', ending: 'steals' }], ['He gives it', { scene: 'cow', ending: 'fed' }], ['Tug of war', { scene: 'cow', ending: 'tugs' }]]],
    ['tricolour', 'Republic Day paper planes', '25 and 26 January.', [['Play', { scene: 'planes', at: DAY(26) }]]],
    ['kiteride', 'Kite entrance', 'When he comes with your briefing.', [['Play', { arrive: 'kiteride' }]]],
    ['cart', 'Bullock cart exit', 'Now and then when he leaves.', [['Play', { leave: 'cart' }]]],
    ['kiteflying', 'Kite flying', '10 to 20 January.', [['Play', { scene: 'kiteflying' }]]],
  ] },
  { title: 'New Year', when: '1 to 10 January', season: 'newyear', isNew: true, day: DAY(5), items: [
    ['nyoutfit', 'Party hat and headband', 'The hat on 1 to 3 January, then the headband.', [['Party hat', { show: 'wave', at: DAY(2) }], ['Headband', { show: 'wave' }]]],
    ['confetti', 'First hello of the year', 'Once a year.', [['Play', { scene: 'greet', at: DAY(1) }]]],
    ['fitness', 'Getting fit', 'A different part each day.', [['Writes a list', { scene: 'fitness', plan: 'resolve' }], ['Weights', { scene: 'fitness', plan: 'lift' }], ['Skipping rope', { scene: 'fitness', plan: 'rope' }],
      ['Yoga', { scene: 'fitness', plan: 'yoga' }], ['Laddu', { scene: 'fitness', plan: 'snack' }], ['Nap', { scene: 'fitness', plan: 'nap' }], ['Gives up', { scene: 'fitness', plan: 'crossoff' }]]],
    ['smoothie', 'Green smoothie', 'Also in his hand late at night.', [['Play', { scene: 'smoothie' }], ['Late at night', { show: 'sip', at: DAY(5, 21) }]]],
    ['balloons', 'Balloon entrance', 'When he comes with your briefing.', [['Play', { arrive: 'balloons' }]]],
  ] },
  { title: 'Christmas', when: 'December', season: 'christmas', day: XMAS, items: [
    ['outfit', 'Christmas outfit', 'Santa hat, scarf and mittens.', [['Show', { show: 'wave' }]]],
    ['snowman', 'Building a snowman', 'The longest one.', [['Play', { scene: 'snowman' }]]],
    ['snowball', 'Snowball fight', '', [['Play', { scene: 'snowball' }]]],
    ['cocoa', 'Hot cocoa', 'Also in his hand late at night.', [['Play', { scene: 'cocoa' }], ['Late at night', { show: 'sip', at: XMAS_NIGHT }]]],
    ['sled', 'Sledding', '', [['Play', { scene: 'sled' }]]],
    ['skate', 'Ice skating', '', [['Play', { scene: 'skate' }]]],
    ['sleigh', 'Sleigh entrance', 'When he comes with your briefing.', [['Play', { arrive: 'sleigh' }]]],
    ['snowexit', 'Snow dive and sled exits', 'Now and then when he leaves.', [['Snow dive', { leave: 'snowdive' }], ['Sled', { leave: 'sledoff' }]]],
    ['snowland', 'Powder snow landing', 'When you throw him hard.', [['Throw him', { fling: [260, -900, 620] }]]],
  ] },
  { title: 'All year', when: 'any day', season: 'off', day: XMAS, items: [
    ['rope', 'Rope climbing', '', [['Play', { scene: 'ropeplay' }]]],
    ['ball', 'Beach ball', '', [['Play', { scene: 'ball' }]]],
    ['read', 'Reading a book', '', [['Play', { scene: 'read' }]]],
    ['exercise', 'Jumping jacks and dance', '', [['Jumping jacks', { scene: 'jacks' }], ['Dance', { scene: 'dance' }]]],
    ['plane', 'Paper plane', '', [['Play', { scene: 'plane' }]]],
    ['doze', 'Dozing at night', '', [['Play', { scene: 'doze', at: XMAS_NIGHT }]]],
    ['abseil', 'Abseil entrance', 'When he comes with a message.', [['Play', { arrive: 'abseil' }]]],
    ['climbout', 'Climb-out exit', 'Now and then when he leaves.', [['Play', { leave: 'climb' }]]],
    ['callrope', 'Rope when called', 'Full Ben only: he asks "What?" on the way down.', [['Play', { arrive: 'ask' }]]],
    ['catch', 'Rope catch', 'Needs your mouse: press Play, drag him off the rope, then let go of him next to it.', [['Play', { scene: 'ropeplay', alsoOn: 'rope' }]]],
  ] },
];
