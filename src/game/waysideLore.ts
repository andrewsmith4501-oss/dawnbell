// Words for the wayside finds: the Warden Stones' pages of lore, the rune-circle riddles and the
// travelling traders. Every page plants a clue about the King, the bells, the princess or the
// missing Wardens, so walking between places slowly tells the hidden story.

/** One page per Warden Stone (keep at LORE_COUNT in poiLayout.ts) */
export const WARDEN_LORE: string[] = [
  'We set these stones along the roads so that no traveller would walk alone. Read them in any order. They remember what we could not say aloud. (Warden Ysolde)',
  'The bells were not made to tell the hours. The first Wardens tuned them to hold something shut. Ring them all together and you will feel the air go still.',
  'King Edric opened the granaries in the hungry winter. He was cheered in every square. That same winter, three Wardens were called to the castle and did not come back.',
  'If you find a bell cracked open, look at the inside of the lip. Someone has been scratching numbers there. A count of some sort. Or a tuning.',
  'The Chancellor collects bells the way other men collect coins. He has never once been heard to ring one.',
  'Princess Rosalind loved the lamplighters. She would walk the night rounds with them as a girl. When she stopped coming, the lamplighters were the first to say something was wrong.',
  'The pool in the Whisperwood is older than the kingdom. On still nights the water shows a sky that is not ours.',
  'A Warden swears three things: to keep the bells, to keep the roads, and to keep the doors closed. Nobody now alive can tell you which doors we meant.',
  'There is a tower room in Highcrown Castle with no stair to it. Lamps burn there every night. The servants are told it is the princess, working.',
  'We buried our records under the Old Quarry when the order came to disband. If the seal is ever broken, the Hollow Deep will remember us.',
  'The King never says no. He says, "Of course, in time." Ask any Warden how long "in time" has lasted.',
  'Old Wick was the best of us at reading bells. He went into the Fen to keep his notes safe. If you meet him, be patient. He has been alone a long while.',
  'The great Dawnbell at the Spire has been retuned. Not cracked, not stolen. Retuned, by a careful hand that knew exactly what it was doing.',
  'The royal crates go out from Port Gullhaven at night, unlabelled, with the Chancellor\'s seal. They come back empty. Always empty.',
  'Children in Brackenford sing a counting rhyme: "One bell for morning, two for the sea, three for the door that is locked with no key." Nobody remembers who taught it to them.',
  'Some travellers who come out of the Whisperwood pool do not know our King, our coins or our songs. The Wardens used to take them in. Now the Crown Guard takes them instead.',
  'Captain Venn once carried the banner for the Wardens. He keeps it folded in the Hall still, and will not let anyone wash it.',
  'The lamps of Highcrown are lit by hand, every one, every night. One lamplighter always lights a single extra lamp, on a pole by the north gate, and never says why.',
  'The Gazette prints a portrait of the princess on her birthday each year. Look closely. It is the same portrait, every year, painted older.',
  'A bell rung near the Ashen Wilds sounds wrong, as if something on the other side is ringing back.',
  'Edric was not born to the crown. His elder brother died at sea, near Gullrock, on a night the Light went dark.',
  'Fen and Nell\'s mother worked in the castle laundry. She wrote home every week, until the week she wrote about the tower room. Then nothing.',
  'If a stranger asks you the way to Hollowmere, do not laugh at them. Write the name down. Bring it to a Warden.',
  'The doors between realms are not doors as you think of them. They are places where a sound can pass through. That is why the bells matter.',
  'The Mirewatch keeper kept a lamp burning to guide boats through the Fen. The Crown ordered it put out. The bogwraiths came the next spring.',
  'A true Warden can tell a tuned bell from a broken one by touch. The new bells in Highcrown are tuned. Every one of them. To the same note.',
  'The King\'s project needs a voice the bells will listen to. A voice from somewhere else. That is all I learned before they found my notes.',
  'There is one door that no bell can close: the Echo Shore, where the sea remembers every song. We never found it. Perhaps you will.',
  'The princess in the tower writes letters to no one. The laundry finds them burned in the grate, half read. One word survives on most of them: home.',
  'If you have read every stone, you know as much as we did. More, perhaps, because you are still walking. Keep the roads. Keep the bells. Keep the doors. (The last Wardens)',
];

/** Rune circles: four pillars at the points of the compass, touched in the order a riddle gives. */
export const RUNE_RIDDLES: Array<{ text: string; order: Array<'N' | 'E' | 'S' | 'W'> }> = [
  { text: 'Greet the sun where it wakes. Follow it to its highest seat. Bid it farewell. Then keep watch while it sleeps.', order: ['E', 'S', 'W', 'N'] },
  { text: 'Begin where the day ends, and walk the sun\'s road backwards to where it began. Rest last where it never shines.', order: ['W', 'S', 'E', 'N'] },
  { text: 'Start where the cold wind comes from. Then turn the way a clock\'s hand turns, and do not stop until you are home.', order: ['N', 'E', 'S', 'W'] },
  { text: 'First the warm side, then the cold side. Then dawn, then dusk.', order: ['S', 'N', 'E', 'W'] },
  { text: 'Touch the sunset stone, then the stone across from it. Then the cold stone, then the warm one.', order: ['W', 'E', 'N', 'S'] },
];

export const TRADER_NAMES = ['Hesketh', 'Old Margery', 'Tobin', 'Brisk Annet', 'Pelham', 'Widow Crane', 'Juniper', 'Lark'];

export const TRADER_GOSSIP: string[] = [
  'They say the King pays good money for old bells. I sell pans. Nobody pays good money for pans.',
  'Roads are safer near the lamps. Bandits do not like being seen, and beetles do not like the smell of oil.',
  'I passed a Crown wagon heading west. Covered, guarded, and creaking like it carried church bells. Funny, that.',
  'If you see a ring of four tall stones, read the tablet before you touch them. The old Wardens liked their riddles.',
  'A lookout tower is worth the climb. The Wardens left something at the top of most of them, and you can see for miles.',
];
