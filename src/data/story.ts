/**
 * Story text: cutscenes, found notes, villager talk, tips, universe names and ending lines.
 *
 * Tone rule: warm storybook first, darker with every land and universe, horror near the end, then relief.
 * Never graphic. When Mister Hush raises his blade over children the shot uses fx 'cutBlack' and the
 * picture goes black before anything lands. The rest is told through what is left behind.
 */

export type Bg = 'meadow' | 'woods' | 'mire' | 'frost' | 'cinder' | 'hollow' | 'void' | 'black' | 'home';

export interface Actor {
  /** hero | king | child | ghost | villager | thrall | stone | cleanstone | rift | cannon | boss:<bossId> */
  who: string;
  /** 0..1 across the screen */
  x: number;
  /** walk to this x over the shot */
  to?: number;
  flip?: boolean;
  anim?: 'idle' | 'windup' | 'kneel' | 'float' | 'shake' | 'fade' | 'cower' | 'cheer';
}

export interface Shot {
  bg: Bg;
  time?: 'day' | 'dusk' | 'night';
  actors?: Actor[];
  /** the caption: one or two short sentences */
  text: string;
  /** seconds (default: from the text length) */
  dur?: number;
  /** cutBlack: the picture snaps to black for the last part of the shot (the caption stays) */
  fx?: 'cutBlack' | 'flash' | 'shake' | 'fadeIn' | 'red';
  sfx?: string;
}

export interface Cutscene {
  id: string;
  title?: string;
  shots: Shot[];
}

const scenes: Cutscene[] = [
  // ───────────────────────────── opening ─────────────────────────────
  {
    id: 'intro',
    title: 'The Last Warm Evening',
    shots: [
      {
        bg: 'home',
        time: 'dusk',
        fx: 'fadeIn',
        actors: [
          { who: 'child', x: 0.3, to: 0.45, anim: 'cheer' },
          { who: 'child', x: 0.62, to: 0.5, flip: true, anim: 'cheer' },
          { who: 'villager', x: 0.85, flip: true },
        ],
        text: "Gladmere, at the end of a long warm day. The children would not come in for supper, and somebody had to call twice.",
      },
      {
        bg: 'home',
        time: 'dusk',
        sfx: 'king',
        actors: [
          { who: 'child', x: 0.4, anim: 'idle' },
          { who: 'child', x: 0.5, anim: 'idle' },
          { who: 'king', x: 1.05, to: 0.82, flip: true },
        ],
        text: "Then the birds stopped. A tall shadow came up the lane in a long grey nightgown, holding one finger to where its lips should be.",
      },
      {
        bg: 'home',
        time: 'night',
        fx: 'red',
        actors: [
          { who: 'king', x: 0.8, flip: true },
          { who: 'thrall', x: 0.2, anim: 'idle' },
          { who: 'thrall', x: 0.62, flip: true, anim: 'idle' },
        ],
        text: "The grown-ups looked at him and went quiet. Their eyes turned red, one by one, like lamps being lit.",
      },
      {
        bg: 'home',
        time: 'night',
        fx: 'cutBlack',
        dur: 5.5,
        actors: [
          { who: 'king', x: 0.6, flip: true, anim: 'windup' },
          { who: 'child', x: 0.42, anim: 'cower' },
          { who: 'child', x: 0.34, anim: 'cower' },
        ],
        text: "He had not come for the grown-ups. He raised his long blade over the two smallest.",
      },
      {
        bg: 'black',
        dur: 4,
        text: "You do not remember the rest. You are glad of that.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'fadeIn',
        actors: [
          { who: 'hero', x: 0.38, anim: 'kneel' },
          { who: 'stone', x: 0.62 },
        ],
        text: "You wake alone in the wet grass. Beside you stands a great cracked stone, purple as a plum gone bad.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.38, to: 0.5 },
          { who: 'stone', x: 0.62, anim: 'shake' },
        ],
        text: "There are small voices inside it. One of them is counting, the way children count in hide and seek.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.5, anim: 'windup' },
          { who: 'stone', x: 0.62 },
        ],
        text: "You have no sword. You have two hands. You make a fist.",
      },
    ],
  },

  // ───────────────────────────── firsts ─────────────────────────────
  {
    id: 'raid',
    title: 'The Horn',
    shots: [
      {
        bg: 'home',
        time: 'night',
        sfx: 'horn',
        actors: [{ who: 'hero', x: 0.4 }],
        text: "A horn, out past the fence. Not a hunting horn. Nobody here hunts at night.",
      },
      {
        bg: 'home',
        time: 'night',
        actors: [
          { who: 'thrall', x: 1.05, to: 0.75, flip: true },
          { who: 'thrall', x: 1.15, to: 0.88, flip: true },
        ],
        text: "They come out of the dark in a line. Some carry farm tools. Some of them you have met.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'stone', x: 0.5, anim: 'shake' },
          { who: 'hero', x: 0.3 },
        ],
        text: "He knows where the stone is now. He will keep sending them until it is his again.",
      },
      {
        bg: 'home',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.4, anim: 'windup' },
          { who: 'thrall', x: 0.7, flip: true },
        ],
        text: "Hold the walls. Hit hard enough to wake them, and no harder.",
      },
    ],
  },
  {
    id: 'taken',
    title: 'The Wrong Colour',
    shots: [
      {
        bg: 'home',
        time: 'day',
        actors: [
          { who: 'villager', x: 0.6, flip: true, anim: 'cheer' },
          { who: 'hero', x: 0.35 },
        ],
        text: "The miller waved to you this morning. He asked about your roof.",
      },
      {
        bg: 'home',
        time: 'night',
        fx: 'red',
        actors: [{ who: 'thrall', x: 0.6, flip: true, anim: 'idle' }],
        text: "Tonight he is standing in your garden, very still. His eyes are the wrong colour.",
      },
      {
        bg: 'home',
        time: 'night',
        actors: [
          { who: 'thrall', x: 0.6, to: 0.48, flip: true },
          { who: 'hero', x: 0.3 },
        ],
        text: "He does not know you. Something far away is looking out through him.",
      },
      {
        bg: 'home',
        time: 'night',
        fx: 'flash',
        actors: [
          { who: 'villager', x: 0.5, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.34 },
        ],
        text: "The taken are not gone. Knock the red out of them and they wake up, sore and sorry.",
      },
      {
        bg: 'home',
        time: 'night',
        actors: [
          { who: 'villager', x: 0.5, to: 0.9, anim: 'idle' },
          { who: 'hero', x: 0.34 },
        ],
        text: "He will not remember tonight. Do not tell him what he nearly did.",
      },
    ],
  },
  {
    id: 'spirit',
    title: 'Time To Come In',
    shots: [
      {
        bg: 'woods',
        time: 'night',
        actors: [{ who: 'ghost', x: 0.62, anim: 'float' }],
        text: "A small pale shape is standing by the path. It has been standing there a long time.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [
          { who: 'ghost', x: 0.62, flip: true, anim: 'float' },
          { who: 'hero', x: 0.2, to: 0.4 },
        ],
        text: "She asks if it is time to go in yet. She says nobody called.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [
          { who: 'ghost', x: 0.62, flip: true, anim: 'float' },
          { who: 'hero', x: 0.4, anim: 'kneel' },
        ],
        text: "You hold up the light. You say yes. It is time to come in.",
      },
      {
        bg: 'woods',
        time: 'night',
        fx: 'flash',
        sfx: 'spirit',
        actors: [
          { who: 'ghost', x: 0.62, to: 0.46, flip: true, anim: 'fade' },
          { who: 'hero', x: 0.4, anim: 'kneel' },
        ],
        text: "She walks into the light the way children walk into a warm kitchen. Then the path is only a path.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [{ who: 'hero', x: 0.4 }],
        text: "There are more of them out here. Every one is waiting to be called.",
      },
    ],
  },
  {
    id: 'shrines',
    title: 'The Ring of Six',
    shots: [
      {
        bg: 'hollow',
        time: 'night',
        sfx: 'shrine',
        actors: [{ who: 'hero', x: 0.45, anim: 'kneel' }],
        text: "Six lands. Six cold shrines. The last small fire catches.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'flash',
        actors: [{ who: 'stone', x: 0.5, anim: 'shake' }],
        text: "The light runs from shrine to shrine, all the way round the world, and closes like a ring.",
      },
      {
        bg: 'void',
        sfx: 'king',
        actors: [{ who: 'king', x: 0.6, flip: true, anim: 'shake' }],
        text: "Far off, something tall stops walking. It turns its head.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.6 },
        ],
        text: "The old rite can be spoken now. It cannot touch him while the Soulstone stands. But the ring will wait.",
      },
    ],
  },

  // ───────────────────────────── bosses ─────────────────────────────
  {
    id: 'boss_bramblehide',
    title: 'Old Bramblehide',
    shots: [
      {
        bg: 'meadow',
        time: 'day',
        sfx: 'bossDown',
        actors: [
          { who: 'boss:bramblehide', x: 0.62, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.3 },
        ],
        text: "Old Bramblehide goes down slowly, like a barn in the rain.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [
          { who: 'boss:bramblehide', x: 0.62, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.3, to: 0.48 },
        ],
        text: "Under the thorns he was only a boar. A big one, in a leather collar gone far too tight.",
      },
      {
        bg: 'void',
        actors: [
          { who: 'king', x: 0.42, anim: 'kneel' },
          { who: 'boss:bramblehide', x: 0.6, flip: true, anim: 'idle' },
        ],
        text: "Someone tall used to scratch him behind the ears. Then that someone changed, and so did he.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [
          { who: 'boss:bramblehide', x: 0.62, flip: true, anim: 'fade' },
          { who: 'hero', x: 0.48, anim: 'kneel' },
        ],
        text: "There is a name stamped on the collar. It is a kind name. You cut the collar off.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [
          { who: 'hero', x: 0.4 },
          { who: 'stone', x: 0.7 },
        ],
        text: "The meadow is a little quieter tonight. The stone is not.",
      },
    ],
  },
  {
    id: 'boss_weaver',
    title: 'Mother Weaver',
    shots: [
      {
        bg: 'woods',
        time: 'night',
        sfx: 'bossDown',
        actors: [
          { who: 'boss:weaver', x: 0.62, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.3 },
        ],
        text: "Mother Weaver folds her legs in, one at a time, and is still.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [{ who: 'hero', x: 0.3, to: 0.45 }],
        text: "The branches above her are hung with white bundles. Dozens of them. All of them small.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [
          { who: 'boss:weaver', x: 0.62, flip: true, anim: 'fade' },
          { who: 'hero', x: 0.45 },
        ],
        text: "She was not hunting. She wrapped every lost thing she found, to keep it safe from him.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [{ who: 'hero', x: 0.45, anim: 'kneel' }],
        text: "She never learned how to unwrap them again. Nobody had taught her that part.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.45, anim: 'kneel' },
          { who: 'ghost', x: 0.7, flip: true, anim: 'float' },
        ],
        text: "You cut the silk down. Most of it is empty now. In one, a wooden horse. In one, a single shoe.",
      },
      {
        bg: 'woods',
        time: 'night',
        actors: [{ who: 'hero', x: 0.45, to: 0.1, flip: true }],
        text: "Behind you the wood whispers thank you. Or it whispers something else.",
      },
    ],
  },
  {
    id: 'boss_bellkeeper',
    title: 'The Bellkeeper',
    shots: [
      {
        bg: 'mire',
        time: 'night',
        sfx: 'bossDown',
        actors: [
          { who: 'boss:bellkeeper', x: 0.62, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.3 },
        ],
        text: "The Bellkeeper lets go of the rope. The bell swings twice more on its own, then stops.",
      },
      {
        bg: 'mire',
        time: 'night',
        actors: [
          { who: 'child', x: 0.2, to: 0.6, anim: 'idle' },
          { who: 'child', x: 0.08, to: 0.48, anim: 'idle' },
        ],
        text: "It rang every night at the hour children dream of sweets. They got out of bed and walked into the fog, smiling.",
      },
      {
        bg: 'mire',
        time: 'night',
        actors: [{ who: 'boss:bellkeeper', x: 0.62, flip: true, anim: 'fade' }],
        text: "He was a schoolmaster once. It was the school bell. He rang it because he was told to, and then because he could not stop.",
      },
      {
        bg: 'mire',
        time: 'night',
        actors: [{ who: 'hero', x: 0.3, to: 0.5 }],
        text: "At the edge of the water there is a row of shoes. Set down neatly. Toes pointing out.",
      },
      {
        bg: 'mire',
        time: 'night',
        fx: 'shake',
        actors: [{ who: 'hero', x: 0.5, anim: 'windup' }],
        text: "You tear the clapper out of the bell. You are not gentle about it.",
      },
    ],
  },
  {
    id: 'boss_hoarfather',
    title: 'The Hoarfather',
    shots: [
      {
        bg: 'frost',
        time: 'dusk',
        sfx: 'bossDown',
        actors: [
          { who: 'boss:hoarfather', x: 0.64, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.28 },
        ],
        text: "The Hoarfather kneels in the snow. He is so cold that the cold itself steps back.",
      },
      {
        bg: 'frost',
        time: 'dusk',
        actors: [{ who: 'hero', x: 0.28, to: 0.45 }],
        text: "Behind him the snow is covered in footprints. Small ones. They go out onto the ice and do not come back.",
      },
      {
        bg: 'frost',
        time: 'dusk',
        actors: [
          { who: 'boss:hoarfather', x: 0.64, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.45 },
        ],
        text: "He was guarding them. He would not let the wind fill them in. It was all there was left to guard.",
      },
      {
        bg: 'frost',
        time: 'night',
        actors: [{ who: 'boss:hoarfather', x: 0.64, flip: true, anim: 'fade' }],
        text: "He was somebody's grandfather. He followed the bell as far as he could, and froze where he stood, still looking.",
      },
      {
        bg: 'frost',
        time: 'night',
        actors: [
          { who: 'ghost', x: 0.55, anim: 'float' },
          { who: 'ghost', x: 0.68, anim: 'float' },
        ],
        text: "Under the ice there are small lights. They are not fish.",
      },
      {
        bg: 'frost',
        time: 'night',
        actors: [{ who: 'hero', x: 0.45, to: 0.9 }],
        text: "You stand there longer than you should. Then you go on, and you step around every footprint.",
      },
    ],
  },
  {
    id: 'boss_matron',
    title: 'The Cinder Matron',
    shots: [
      {
        bg: 'cinder',
        time: 'night',
        sfx: 'bossDown',
        actors: [
          { who: 'boss:matron', x: 0.62, flip: true, anim: 'kneel' },
          { who: 'hero', x: 0.3 },
        ],
        text: "The Cinder Matron burns down to the shape of a woman, and then to less.",
      },
      {
        bg: 'home',
        time: 'day',
        actors: [
          { who: 'villager', x: 0.55, anim: 'idle' },
          { who: 'child', x: 0.4, anim: 'cheer' },
        ],
        text: "She baked for three villages once. She knew every child by name, and which ones liked the crust.",
      },
      {
        bg: 'home',
        time: 'dusk',
        fx: 'red',
        actors: [
          { who: 'king', x: 0.72, flip: true },
          { who: 'villager', x: 0.4, anim: 'cower' },
        ],
        text: "He came to her door and said: burn the villages, and I will leave the children. She believed him.",
      },
      {
        bg: 'cinder',
        time: 'night',
        actors: [{ who: 'boss:matron', x: 0.5, to: 0.8, anim: 'idle' }],
        text: "She burned all three. He took the children anyway. After that there was nothing in her left to say no.",
      },
      {
        bg: 'cinder',
        time: 'night',
        actors: [{ who: 'hero', x: 0.3, to: 0.5 }],
        text: "The chimneys still stand in the ash. No walls. Only chimneys, in rows, like headstones.",
      },
      {
        bg: 'cinder',
        time: 'night',
        actors: [{ who: 'hero', x: 0.5, anim: 'kneel' }],
        text: "In what is left of her apron there is a list of names. It is very long. She wrote down every one, so that somebody would.",
      },
    ],
  },
  {
    id: 'boss_cradle',
    title: 'The Cradle',
    shots: [
      {
        bg: 'hollow',
        time: 'night',
        sfx: 'bossDown',
        dur: 3.5,
        actors: [
          { who: 'boss:cradle', x: 0.6, anim: 'idle' },
          { who: 'hero', x: 0.3 },
        ],
        text: "The Cradle stops rocking.",
      },
      {
        bg: 'hollow',
        time: 'night',
        actors: [{ who: 'boss:cradle', x: 0.6, anim: 'fade' }],
        text: "It was a room once. A nursery in a castle, when Hushwold was a kingdom and Mister Hush was only a king.",
      },
      {
        bg: 'void',
        actors: [
          { who: 'king', x: 0.42, anim: 'kneel' },
          { who: 'child', x: 0.6, flip: true, anim: 'idle' },
        ],
        text: "He had a daughter. She caught a fever. He sat by her bed all night saying hush, hush. There is no blade that can fight a fever.",
      },
      {
        bg: 'void',
        actors: [
          { who: 'king', x: 0.38 },
          { who: 'stone', x: 0.66, anim: 'shake' },
        ],
        text: "A purple stone under the castle offered him a bargain. One soul kept, for every soul given. He only meant to give a few.",
      },
      {
        bg: 'void',
        fx: 'cutBlack',
        dur: 5.5,
        actors: [
          { who: 'king', x: 0.58, flip: true, anim: 'windup' },
          { who: 'child', x: 0.42, anim: 'cower' },
        ],
        text: "The first time, his hand shook. You see the blade go up. You see him close his eyes.",
      },
      {
        bg: 'black',
        text: "It did not work. It never worked. But the stone kept asking, and he kept paying.",
      },
      {
        bg: 'hollow',
        time: 'night',
        actors: [{ who: 'hero', x: 0.3, to: 0.5, anim: 'idle' }],
        text: "The bed stayed empty. The Cradle rocked it anyway, all these years, in case.",
      },
    ],
  },

  // ───────────────────────────── the hunt ─────────────────────────────
  {
    id: 'arrive',
    title: 'He Is Here',
    shots: [
      {
        bg: 'meadow',
        time: 'dusk',
        sfx: 'king',
        actors: [{ who: 'hero', x: 0.35 }],
        text: "The sky goes the colour of old milk. The birds stop. Then everything stops: the wind, the crickets, the creak of the gate.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        fx: 'red',
        actors: [
          { who: 'king', x: 1.05, to: 0.75, flip: true },
          { who: 'hero', x: 0.35 },
        ],
        text: "He is here. He found this world the way water finds a crack.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        fx: 'shake',
        actors: [
          { who: 'king', x: 0.62, flip: true },
          { who: 'hero', x: 0.48, anim: 'windup' },
        ],
        text: "You hit him. It is like hitting a shadow on a wall. Behind you the Soulstone hums, and he lifts one finger to where his lips should be.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'stone', x: 0.3, anim: 'shake' },
          { who: 'king', x: 0.66, flip: true },
        ],
        text: "While the stone stands, he cannot be hurt. Not by you. Not by anything.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.45, to: 0, flip: true },
          { who: 'king', x: 0.75, to: 0.6, flip: true },
        ],
        text: "Run. Reach the Rift Gate if you built one. If you did not, run anyway.",
      },
    ],
  },
  {
    id: 'caught',
    title: 'Caught',
    shots: [
      {
        bg: 'meadow',
        time: 'night',
        fx: 'red',
        actors: [
          { who: 'hero', x: 0.35, anim: 'cower' },
          { who: 'king', x: 0.8, to: 0.55, flip: true },
        ],
        text: "He is faster than he looks. He was always faster.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.35, anim: 'cower' },
          { who: 'king', x: 0.55, flip: true, anim: 'windup' },
        ],
        text: "The blade comes up. For a moment you see yourself in it, very small.",
      },
      {
        bg: 'void',
        fx: 'flash',
        sfx: 'warp',
        actors: [{ who: 'rift', x: 0.4 }],
        text: "Something tears before the blade lands. Not you. The world.",
      },
      {
        bg: 'void',
        actors: [{ who: 'hero', x: 0.45, anim: 'float' }],
        text: "You fall through the dark between worlds with nothing in your hands.",
      },
      {
        bg: 'void',
        actors: [
          { who: 'hero', x: 0.3, anim: 'float' },
          { who: 'king', x: 0.9, flip: true, anim: 'fade' },
        ],
        text: "Behind you, getting smaller: two red eyes. Patient. He has found you before.",
      },
      {
        bg: 'void',
        actors: [
          { who: 'hero', x: 0.3, anim: 'float' },
          { who: 'ghost', x: 0.5, anim: 'float' },
        ],
        text: "But the souls you freed fall with you. They remember. That is worth something.",
      },
    ],
  },
  {
    id: 'flee',
    title: 'Through the Rift',
    shots: [
      {
        bg: 'home',
        time: 'dusk',
        actors: [
          { who: 'rift', x: 0.7 },
          { who: 'hero', x: 0.35 },
        ],
        text: "The Rift Gate stands open. Through it: a meadow, a morning, a stone.",
      },
      {
        bg: 'home',
        time: 'dusk',
        actors: [{ who: 'hero', x: 0.5, flip: true }],
        text: "You look back once at the house you built. The bed. The fire. The crooked fence.",
      },
      {
        bg: 'home',
        time: 'dusk',
        actors: [
          { who: 'rift', x: 0.7 },
          { who: 'hero', x: 0.5, to: 0.6 },
        ],
        text: "You leave the door unlocked. Somebody might need it.",
      },
      {
        bg: 'home',
        time: 'dusk',
        fx: 'flash',
        sfx: 'warp',
        actors: [
          { who: 'rift', x: 0.7 },
          { who: 'hero', x: 0.6, to: 0.7, anim: 'fade' },
        ],
        text: "Then you step through, on your own feet, in your own time. He will arrive to an empty world.",
      },
    ],
  },

  // ───────────────────────────── new universes ─────────────────────────────
  {
    id: 'u2',
    title: 'The Borrowed Meadow',
    shots: [
      {
        bg: 'meadow',
        time: 'day',
        fx: 'fadeIn',
        actors: [
          { who: 'hero', x: 0.35, anim: 'kneel' },
          { who: 'stone', x: 0.62 },
        ],
        text: "The same meadow. The same morning. The stone is whole again, and so is everything inside it.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.62 },
        ],
        text: "But your hands remember the work. The Echoes came through with you.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [{ who: 'hero', x: 0.35, to: 0.5 }],
        text: "The flowers are the right colour. You check twice.",
      },
    ],
  },
  {
    id: 'u3',
    title: 'The Swing With No Wind',
    shots: [
      {
        bg: 'meadow',
        time: 'day',
        fx: 'fadeIn',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.62 },
        ],
        text: "The same meadow. The swing on the old oak is moving, and there is no wind.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [
          { who: 'villager', x: 0.7, flip: true, anim: 'cheer' },
          { who: 'hero', x: 0.35 },
        ],
        text: "A villager greets you by a name you have never told anyone here.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [
          { who: 'hero', x: 0.5, anim: 'windup' },
          { who: 'stone', x: 0.62 },
        ],
        text: "You do not ask how. You begin again.",
      },
    ],
  },
  {
    id: 'u4',
    title: 'The Long Dusk',
    shots: [
      {
        bg: 'meadow',
        time: 'dusk',
        fx: 'fadeIn',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.62 },
        ],
        text: "The same meadow. It is dusk here already, though you have only just arrived.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [
          { who: 'villager', x: 0.2, anim: 'idle' },
          { who: 'villager', x: 0.85, flip: true, anim: 'idle' },
        ],
        text: "Every scarecrow in the fields has been turned to face the stone. Nobody will say who turned them.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.62, anim: 'shake' },
        ],
        text: "You are stronger than you have ever been. So, you think, is he.",
      },
    ],
  },
  {
    id: 'u5',
    title: 'The Counting Dark',
    shots: [
      {
        bg: 'meadow',
        time: 'night',
        fx: 'fadeIn',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.62 },
        ],
        text: "The same meadow. The grass lies flat in a wide ring, as if something tall has been walking round and round.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'villager', x: 0.68, flip: true, anim: 'cower' },
          { who: 'hero', x: 0.35 },
        ],
        text: "The villagers here do not ask where you came from. They ask how long they have.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'red',
        actors: [{ who: 'stone', x: 0.62, anim: 'shake' }],
        text: "Somewhere close, a child is counting. Ninety-eight. Ninety-nine.",
      },
    ],
  },
  {
    id: 'u6',
    title: 'The Cracked Sky',
    shots: [
      {
        bg: 'meadow',
        time: 'night',
        fx: 'fadeIn',
        actors: [{ who: 'hero', x: 0.35, anim: 'kneel' }],
        text: "The same meadow. Barely. The sky has a seam in it, and the stars on either side do not match.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'flash',
        actors: [
          { who: 'hero', x: 0.35 },
          { who: 'stone', x: 0.62, anim: 'shake' },
        ],
        text: "But look at the stone. A crack runs through it from top to bottom, and light is coming out.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.35, to: 0.5 },
          { who: 'stone', x: 0.62, anim: 'shake' },
        ],
        text: "The voices inside are not crying now. They are shouting. They are saying: here. Hit here.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.5, anim: 'windup' },
          { who: 'stone', x: 0.62 },
        ],
        text: "One more world. Make it this one.",
      },
    ],
  },

  // ───────────────────────────── the shatter ─────────────────────────────
  {
    id: 'shatter',
    title: 'Every Door in the World',
    shots: [
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.48, anim: 'windup' },
          { who: 'stone', x: 0.62, anim: 'shake' },
        ],
        text: "One last blow. Your arm knows it before you do.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'flash',
        sfx: 'shatter',
        actors: [
          { who: 'hero', x: 0.48 },
          { who: 'stone', x: 0.62, anim: 'fade' },
        ],
        text: "The Cursed Soulstone breaks like ice in spring. All at once, with a sound like every door in the world opening.",
      },
      {
        bg: 'meadow',
        time: 'night',
        sfx: 'spirit',
        actors: [
          { who: 'ghost', x: 0.5, anim: 'float' },
          { who: 'ghost', x: 0.62, anim: 'float' },
          { who: 'ghost', x: 0.74, anim: 'float' },
        ],
        text: "Lights come up out of it. Hundreds. Thousands. Each one about the size of a held breath.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'ghost', x: 0.55, to: 0.2, flip: true, anim: 'float' },
          { who: 'ghost', x: 0.68, to: 0.95, anim: 'float' },
          { who: 'hero', x: 0.42, anim: 'kneel' },
        ],
        text: "They do not rush. They rise the way children leave a schoolhouse: slowly at first, and then running.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'cleanstone', x: 0.62 },
          { who: 'hero', x: 0.42, to: 0.52 },
        ],
        text: "Where the old stone stood, a new one stands. White. Smooth. Warm to the touch. It asks for nothing.",
      },
      {
        bg: 'void',
        fx: 'shake',
        sfx: 'king',
        actors: [{ who: 'king', x: 0.55, anim: 'shake' }],
        text: "Far away, Mister Hush screams. It is the first sound he has ever made. It sounds like a person.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'cleanstone', x: 0.62 },
          { who: 'hero', x: 0.52 },
        ],
        text: "His anchor is gone. He can be hurt now. He knows it, and he is coming.",
      },
    ],
  },
  {
    id: 'arriveMortal',
    title: 'No More Running',
    shots: [
      {
        bg: 'meadow',
        time: 'dusk',
        sfx: 'king',
        actors: [
          { who: 'king', x: 1.05, to: 0.8, flip: true },
          { who: 'cleanstone', x: 0.35 },
        ],
        text: "He comes over the hill at a walk. He has never needed to hurry.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [{ who: 'king', x: 0.8, to: 0.7, flip: true }],
        text: "But his shadow falls behind him now, like anyone's. His breath shows in the air.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [
          { who: 'king', x: 0.7, flip: true },
          { who: 'cleanstone', x: 0.35 },
          { who: 'hero', x: 0.48 },
        ],
        text: "He looks at the white stone. Then he looks at you. For once, he looks at you second.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        fx: 'red',
        actors: [
          { who: 'king', x: 0.7, flip: true, anim: 'windup' },
          { who: 'hero', x: 0.48, anim: 'windup' },
        ],
        text: "No more running. Blade, rite or cannon. Choose how this ends.",
      },
    ],
  },

  // ───────────────────────────── endings ─────────────────────────────
  {
    id: 'win_slay',
    title: 'The Blade',
    shots: [
      {
        bg: 'meadow',
        time: 'dusk',
        fx: 'flash',
        actors: [
          { who: 'hero', x: 0.45, anim: 'windup' },
          { who: 'king', x: 0.6, flip: true, anim: 'shake' },
        ],
        text: "Your blade finds him. He looks down, surprised, as if he had forgotten he could be touched.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        sfx: 'death',
        actors: [
          { who: 'hero', x: 0.45 },
          { who: 'king', x: 0.6, flip: true, anim: 'kneel' },
        ],
        text: "Mister Hush kneels. The nightcap falls first. Under the white face there is only a tired man.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [
          { who: 'hero', x: 0.45 },
          { who: 'king', x: 0.6, flip: true, anim: 'fade' },
        ],
        text: "He says a name. It is not yours. It is a little girl's. Then he is dust, and the dust is wind.",
      },
      {
        bg: 'meadow',
        time: 'night',
        sfx: 'spirit',
        actors: [
          { who: 'ghost', x: 0.3, to: 0.6, anim: 'float' },
          { who: 'ghost', x: 0.15, to: 0.45, anim: 'float' },
          { who: 'ghost', x: 0, to: 0.3, anim: 'float' },
        ],
        text: "The children come down out of the sky like lanterns and find the roads. They know the way. They always did.",
      },
      {
        bg: 'home',
        time: 'day',
        fx: 'fadeIn',
        actors: [
          { who: 'villager', x: 0.65, flip: true, anim: 'kneel' },
          { who: 'ghost', x: 0.2, to: 0.55, anim: 'float' },
        ],
        text: "In Gladmere a door opens. Then another. Somebody calls a name, and this time somebody answers.",
      },
      {
        bg: 'meadow',
        time: 'day',
        actors: [
          { who: 'cleanstone', x: 0.6 },
          { who: 'hero', x: 0.4 },
        ],
        text: "The meadow is warm again. The clean stone hums one low note, like a kettle thinking about singing.",
      },
      {
        bg: 'meadow',
        time: 'day',
        sfx: 'win',
        actors: [
          { who: 'cleanstone', x: 0.6 },
          { who: 'hero', x: 0.4, anim: 'kneel' },
        ],
        text: "You put down the sword. It was a good sword. You will not need it tomorrow.",
      },
    ],
  },
  {
    id: 'win_banish',
    title: 'The Rite',
    shots: [
      {
        bg: 'meadow',
        time: 'night',
        sfx: 'shrine',
        actors: [
          { who: 'hero', x: 0.4, anim: 'kneel' },
          { who: 'king', x: 0.68, flip: true },
        ],
        text: "You speak the rite. Six shrines answer, one after another, like bells across a valley.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'flash',
        actors: [
          { who: 'hero', x: 0.4 },
          { who: 'king', x: 0.68, flip: true, anim: 'shake' },
        ],
        text: "The ring of light closes around him. He pushes against it. It holds.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'king', x: 0.62, flip: true },
          { who: 'rift', x: 0.82 },
        ],
        text: "Behind him a door opens onto nothing at all. Not dark. Not cold. Only away.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'hero', x: 0.4 },
          { who: 'king', x: 0.62, flip: true, anim: 'kneel' },
        ],
        text: "He does not beg. He asks one thing: whether they are safe now. You tell him the truth.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'flash',
        sfx: 'warp',
        actors: [
          { who: 'king', x: 0.62, to: 0.82, anim: 'fade' },
          { who: 'rift', x: 0.82, anim: 'fade' },
        ],
        text: "The door takes him and shuts without a sound. All six shrines burn steady and gold.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        sfx: 'spirit',
        actors: [
          { who: 'ghost', x: 0.1, to: 0.5, anim: 'float' },
          { who: 'ghost', x: 0.02, to: 0.42, anim: 'float' },
          { who: 'ghost', x: -0.06, to: 0.34, anim: 'float' },
        ],
        text: "The children walk home along the ring of light, shrine to shrine, holding hands so nobody gets lost.",
      },
      {
        bg: 'meadow',
        time: 'day',
        sfx: 'win',
        actors: [
          { who: 'cleanstone', x: 0.6 },
          { who: 'hero', x: 0.4 },
        ],
        text: "The meadow is warm again. The clean stone hums. Six fires keep watch, and will, for as long as someone feeds them.",
      },
    ],
  },
  {
    id: 'win_unmake',
    title: 'The Soul Cannon',
    shots: [
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'cannon', x: 0.35 },
          { who: 'hero', x: 0.22 },
          { who: 'king', x: 0.8, flip: true },
        ],
        text: "The Soul Cannon is loaded with every soul that chose to stay and help. They chose this too.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [
          { who: 'cannon', x: 0.35 },
          { who: 'hero', x: 0.22, anim: 'windup' },
          { who: 'ghost', x: 0.28, anim: 'float' },
        ],
        text: "You do not pull the cord alone. A great many small hands are on it with yours.",
      },
      {
        bg: 'meadow',
        time: 'night',
        fx: 'flash',
        sfx: 'shatter',
        actors: [
          { who: 'cannon', x: 0.35, anim: 'shake' },
          { who: 'king', x: 0.8, flip: true, anim: 'shake' },
        ],
        text: "What comes out is not fire. It is every name he ever took, said back to him at once.",
      },
      {
        bg: 'meadow',
        time: 'night',
        actors: [{ who: 'king', x: 0.8, flip: true, anim: 'fade' }],
        text: "He comes apart like a knot. Thread by thread. Nothing in him is broken. It is only let go.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        actors: [
          { who: 'cannon', x: 0.35 },
          { who: 'hero', x: 0.22, anim: 'kneel' },
        ],
        text: "When the light fades there is no Mister Hush. There is a nightcap on the grass, and it is empty, and it is small.",
      },
      {
        bg: 'meadow',
        time: 'dusk',
        sfx: 'spirit',
        actors: [
          { who: 'ghost', x: 0.4, to: 0.9, anim: 'float' },
          { who: 'ghost', x: 0.32, to: 0.8, anim: 'float' },
        ],
        text: "The souls drift down through the smoke and set off home in twos and threes, arguing about who gets the top bunk.",
      },
      {
        bg: 'meadow',
        time: 'day',
        sfx: 'win',
        actors: [
          { who: 'cleanstone', x: 0.62 },
          { who: 'cannon', x: 0.35 },
          { who: 'child', x: 0.35, anim: 'cheer' },
        ],
        text: "The meadow is warm again. The clean stone hums. Somebody small has already climbed on top of the cannon.",
      },
    ],
  },
];

export const CUTSCENES: Record<string, Cutscene> = Object.fromEntries(scenes.map((c) => [c.id, c]));

/** NOTES[land 0..5]: scraps found in the world. Meadow, Whisperwood, Sorrowmire, Frostreach, Cinderlands, Hushwold. */
export const NOTES: string[][] = [
  // 0: Gladmere Meadow
  [
    "Mam says I can keep the frog if it stays in the bucket. It did not stay in the bucket. — Tolly",
    "Harvest tally: forty sacks of barley, twelve of oats, three pumpkins too big to move. Best year in ten.",
    "To whoever finds my kite: it is red and it is MINE. It went over the big purple rock. I am not allowed near the big purple rock.",
    "The boar came through the fence again. Biggest I ever saw. It had a collar on. Who puts a collar on a boar?",
    "Dear diary. A tall man stood at the edge of the wheat tonight. Da says it was a scarecrow. We do not have a scarecrow there.",
    "NOTICE. All children indoors by lamp-lighting. No exceptions. This is not about the wolves.",
    "The Waystone by the mill is humming again. Gran says in her day you stepped into one and stepped out three valleys off.",
    "I hit the big rock with a stick and it said OW in a little voice. Nobody believes me. — Tolly",
    "Pip and Wren were not at lessons. Their mother says they are visiting an aunt. Her eyes looked strange when she said it.",
    "Honey cake, for when they come home: two cups of flour, one of honey, and patience.",
    "If you are reading this, the swing is yours now. Push it sometimes. — W.",
  ],
  // 1: Whisperwood
  [
    "Day three of looking for the twins. Found a ribbon on a branch, too high for any child to reach.",
    "Do not cut the white silk. I cut some, and something up in the leaves made a sound like a mother clearing her throat.",
    "Charcoal tally: six loads. Stopped early. The trees were whispering names, and one of them was mine.",
    "I am hiding in the hollow log like we said. I have been counting. I am at four thousand. Come and find me now please.",
    "The spider does not chase you. She follows. There is a difference, and it is worse.",
    "Found a bundle hung low. Inside: a blanket, a doll, an apple gone brown. As if someone had packed for a journey.",
    "The shrine in the clearing is cold. Old folk say a relic would wake it. Old folk say many things. I would try it anyway.",
    "Soldier's log, 2nd Company. We went in forty strong to find the lost children. The wood is not large. We have been walking nine days.",
    "Soldier's log. Corporal Dunn walked off in the night, smiling. This morning he came back with red eyes and we had to tie him to a tree.",
    "She sings, you know. Up in the dark. It is a lullaby. She has most of the words wrong.",
    "Mushrooms that glow blue are fine. Mushrooms that glow red are not mushrooms.",
  ],
  // 2: Sorrowmire
  [
    "The bell rang again at the dreaming hour. I put wax in the little ones' ears. In the morning one bed was empty anyway.",
    "Lessons are cancelled. The schoolmaster has gone to live in the bell tower and will not come down.",
    "Dear Mam. I heard the bell and it sounded like you calling me for supper. I am going to see. Back soon. — Edda",
    "Ferryman's ledger. Carried: nobody. Saw: nine small lanterns crossing the water with no boat under them.",
    "We nailed the shutters. We barred the door. She went up the chimney. She was six.",
    "Soldier's log. The fog took the horses. Then it took the sergeant, who walked into it saying he could hear his daughter.",
    "I asked the Bellkeeper why. He said: it is a school bell, it calls children, that is all it has ever done. Then he wept, and rang it.",
    "Found at the waterline this week: four shoes, none a pair. One wooden duck. One slate with half a sum on it.",
    "If the bell rings, sing. Loud as you can. Anything. It cannot get in past a song. We lasted a month that way, until our voices went.",
    "The reeds here grow in rows now, like a class standing in line.",
    "To my sister. I kept your side of the bed warm every night. I am too tired now. I am sorry.",
  ],
  // 3: Frostreach
  [
    "Followed the footprints north for two days. They are very small, and they never once stop to rest.",
    "Trapper's diary. There is a giant out on the ice. He does not move. He keeps the snow off one patch of ground with his hands.",
    "It is not cold when you follow the bell. I want that written down. They were not cold.",
    "Soldier's log. Eleven of us left. We found the children's tracks. We found where the tracks go out onto the lake. We found nothing else.",
    "Grandda went after little Brann with a lantern and no coat. That was at first snow. The lantern is still burning out there. I can see it from the window.",
    "I left mittens on the fence post, in case. In the morning they were gone. I have knitted more.",
    "The ice sings at night. Do not listen for words. If you listen for words, you will find them.",
    "Soldier's log. The captain says we turn back at dawn. Nobody has said which way back is.",
    "I cut a hole to fish. There are lights under the lake. One came up and looked at me, and I swear it waved.",
    "Frozen to a stone: 'I am going with the others. There is a tall man who knows the way. He says it is not far. — Brann'",
    "The old story says he made the snow giant to guard the children. Then he took the children, and forgot to tell the giant.",
  ],
  // 4: Cinderlands
  [
    "By the King's hand: Emberwick, Sootfall and Cole's Rest are to be burned by week's end. The Matron will see to it.",
    "She came through at dusk with a torch and a list. She was crying. She did not stop.",
    "They told us he would spare the little ones if we burned our own homes. We burned our own homes.",
    "Soldier's log. Last entry. I am the 2nd Company now. I found the villages. There is nothing left to defend. I am going to sit by this chimney a while.",
    "Found in the ash: a tin soldier, half melted, still standing to attention.",
    "My daughter drew our house on this wall with a burnt stick. It is the only house left in Sootfall.",
    "The Matron used to bring bread round on feast days. I want somebody to remember that as well as the rest.",
    "He does not need the villages gone. He needs us to have nowhere to go back to. A person with no home will follow anyone.",
    "We dug forty small graves on the hill. Most have nothing in them. We put a toy in each, so the ground would know who it was for.",
    "The ash falls warm here. The children who are left call it snow. We let them.",
    "To the one hitting the stone: we can hear it out here when the wind is right. Every blow. Do not stop.",
  ],
  // 5: Hushwold (Mister Hush's own writings, from when he was its king, and those who served him)
  [
    "My daughter laughed today, the first time since the fever. I had the bells rung. I would have had the sun rung, if I knew how.",
    "The physicians say a season, perhaps. I have dismissed the physicians.",
    "There is a voice under the castle. It speaks from a purple stone. It says nothing is ever lost that is properly kept.",
    "The bargain is simple. A soul placed in the stone holds another to the world. One for one. I asked whose. It said: small ones hold best.",
    "I gave it a stranger's child. I chose one nobody would miss. She was missed. Someone always misses them.",
    "She did not wake. The stone says: more. It says the scale is not yet level. I have started to believe in scales.",
    "I can no longer be cut. I tested it. The stone holds me now, as I asked it to hold her. It misunderstood. Or I did.",
    "Nurse's note, hidden behind a panel: The bed has been empty a year. He still has it rocked every night. We take turns. We do not dare stop.",
    "I do not remember her face. I remember that there was a face. I will take as many as it needs until I remember.",
    "The court all have red eyes now. It is quieter. Nobody asks me to stop.",
    "If someone breaks the stone, everything in it goes free. Everything. I have thought about that longer than I have thought about anything. I am afraid I would thank them.",
    "Scratched small, low on the nursery wall: PAPA I AM IN THE STONE TOO. I CAN SEE YOU. PLEASE STOP.",
  ],
];

/** VILLAGER_LINES[0] the hunt is far, [1] uneasy, [2] frightened. */
export const VILLAGER_LINES: string[][] = [
  [
    "Morning! You'll want a bed before dark. Sleep under a roof and you wake up where you left yourself.",
    "Can't make much with bare hands. Knock together a workbench first, then see what you can craft.",
    "That big purple rock? Stand close and hit it. Every blow lets a few souls loose, and they seem to like you.",
    "My gran swears by Waystones. Build two and you can step from one to the other like crossing a room.",
    "Put something cosy near the Soulstone. A rug, a lamp, a chair. The souls come easier where it feels like home.",
    "The boar in the far meadow wears a collar. Biggest boar I ever saw. I'd bring more than fists.",
    "If your new axe comes out Crude, don't sulk. Make another. Every piece rolls its own luck.",
    "There's an old shrine in every land, gone cold. Folk say the right relic would light one.",
    "Lovely day. They're always lovely here. Well. They were.",
    "The children play by the oak till the lamps are lit. You can hear them from here. Listen. ...Hm. Usually you can.",
  ],
  [
    "Did you hear a horn last night? No? Good. Neither did I.",
    "The longer he hunts, the quicker the raids come. Get your walls up before they do, that's my advice.",
    "Ward Totems. Plant one and the wild things stop turning up in your cabbages. Won't stop his lot, mind.",
    "The Hush has crept closer. I paced it out. Forty steps since last week. Past the edge of it, nothing makes a sound.",
    "You can't hurt him. My brother tried. The stone protects him. As long as it stands, he stands.",
    "If one of us comes at you with red eyes, hit us. Hard. We'll wake up sore and thank you for it.",
    "Beat the big ones. Once a land's master falls, your forge can melt the next metal, and the cores it drops make the next gear.",
    "Might, Legion or Craft. They share one price ladder: a first rank in a new Path costs as much as your next rank in the old one.",
    "A Pact is for keeps, in this world anyway. Read it twice before you take it.",
    "The children have a new skipping rhyme. Mister Hush, Mister Hush, finger on his lips. I don't like the rest of it. I don't know who taught it to them.",
  ],
  [
    "He's close. The milk turned in the pail. The dog won't come out from under the bed.",
    "Build a Rift Gate. Please. Leave on your own feet. They say you carry more out that way than if he catches you.",
    "Don't fight him. Not yet. Not while the stone is whole. Run.",
    "I counted the children at supper. Then I counted again. Then I stopped counting.",
    "If my eyes go red, promise you'll knock me down. Promise me.",
    "There's a little ghost by the well. She only wants lighting home. I haven't the nerve. Have you?",
    "Light the shrines. All six. My mother said there's a rite that only works with the whole ring burning.",
    "Keep hitting the stone. I know your arms ache. Every soul out of it is one he doesn't have.",
    "When his blade comes, roll through it. Don't back away. He has a very long reach.",
    "When you go, don't look back at us. We'll be all right. We won't. But go.",
  ],
];

export const TIPS: string[] = [
  "Move with WASD. Aim with the mouse. Click to swing.",
  "Stand beside the Soulstone and click it. Every click frees souls, and souls buy almost everything.",
  "Space rolls. You pass clean through attacks while rolling, so roll into a swing, not away from it.",
  "Red marks on the ground follow you, then hold still a moment before they land: a white edge means now. Roll then. You cannot walk out in time.",
  "A charging beast turns after you as it runs. Roll through it when it is nearly on you.",
  "Rings that spread out from a monster cannot be outrun for long. Roll through the ring as it reaches you.",
  "Hold Shift to sprint. It will not outrun Mister Hush, but it will outrun most of what he sends.",
  "Right-click or press F to use your weapon's skill. Every weapon type has a different one.",
  "Press Q to drink a potion. Brew more than you think you need.",
  "Press E to talk, open, pick up and light. If something glows, try E.",
  "B opens building. C opens crafting. I shows your gear. U opens the Soulstone shop.",
  "M opens the map. J opens achievements. There are a great many achievements.",
  "Auto-breakers keep striking the Soulstone for you, but only while the game is open. Nothing is earned while it is closed.",
  "Every crafted item rolls a quality from Crude to Ascendant, and every stat on it rolls too. The same recipe can give you junk or a treasure.",
  "The Soul Anvil tempers gear and re-rolls its stats. A good roll on good quality is worth the souls.",
  "There are three Paths: Might, Legion and Craft. Every rank costs more than the last, whichever Path it is in, so spreading out is expensive.",
  "Pacts are permanent for the whole universe. Read both halves before you agree.",
  "Each boss you beat lets the Forge melt the next metal, and drops the cores the next land's gear needs.",
  "Comfort raises the souls you free. Put cosy things near the Soulstone: rugs, lamps, a chair, a fire.",
  "Ward Totems stop wild creatures appearing nearby. They do not stop raids.",
  "Raids come as the hunt meter fills. Walls and a few traps before the horn sounds will save your workbench.",
  "The Hush creeps inward as Mister Hush gets closer. When the grass near home turns grey and the birds go quiet, your time is short.",
  "Mister Hush cannot be hurt while the Soulstone stands. When he arrives, do not fight. Leave.",
  "Build a Rift Gate and leave on your own terms. You carry more Echoes out than if he catches you.",
  "Echoes are spent between universes. They make every run after this one stronger.",
  "The Soulstone's health starts over in each universe. Your strength does not.",
  "Waystones let you travel between any two you have built. Put one in every land.",
  "Light a land's shrine with its relic. With all six lit, an old rite becomes possible.",
  "The taken have red eyes. Beat them and they wake up as themselves. You are freeing them, not ending them.",
  "A ghost child only needs a light. Walk one home whenever you find one.",
  "Build a bed and sleep in it to set where you wake after a fall.",
  "Friends can join your world with a code or from your friends list. Up to four can play together.",
  "Found notes are kept in your journal. The ones in Hushwold were written by Mister Hush himself, when he was still a king.",
];

/** Names for universes 1..12 (index 0 is the first). */
export const UNIVERSE_NAMES: string[] = [
  "The First Morning",
  "The Borrowed Meadow",
  "The Swing With No Wind",
  "The Long Dusk",
  "The Counting Dark",
  "The Cracked Sky",
  "The Quiet After",
  "The Garden of Echoes",
  "The Thousandth Door",
  "The Lantern Road",
  "The World That Remembers",
  "The Last Morning",
];

export const ENDING_LINES: Record<'slay' | 'banish' | 'unmake', string[]> = {
  slay: [
    "Mister Hush is dead. It took six worlds and one good sword.",
    "The nightcap was buried on the hill above Gladmere, beside forty small graves that are empty now for a better reason.",
    "The taken woke up in fields and kitchens and ditches, and walked home rubbing their eyes.",
    "The children came in for supper. Somebody still had to call twice.",
    "The clean stone hums in the meadow. Strike it if you like. It does not mind, and nothing inside it is afraid.",
    "Thank you for staying until the end.",
  ],
  banish: [
    "Mister Hush is gone. Not dead. Away, behind a door with six locks.",
    "Somebody tends each shrine now. It is thought a fine job for a careful child.",
    "The taken woke up all at once, in the middle of whatever they were doing, and most of them sat down.",
    "On clear nights you can see the ring of fires from the hill, all the way round the world.",
    "The clean stone hums in the meadow. The children use it as home base in hide and seek.",
    "Keep the fires fed. Thank you for staying until the end.",
  ],
  unmake: [
    "Mister Hush was unmade. There is no grave, because there is nothing to put in one.",
    "The Soul Cannon was never fired again. Somebody planted beans in the barrel.",
    "Every name he took was given back. It took the villages a week just to say them all aloud.",
    "A tall man's nightcap hangs on a peg in the Gladmere schoolhouse. The little bell on it rings now, whenever the door opens. Nobody is frightened of it.",
    "The clean stone hums in the meadow, and on warm evenings a great many small voices hum along.",
    "Thank you for staying until the end.",
  ],
};
