// Everything the hammer can place. One floor and one object fit on a tile.
import { B } from './balance';

export interface PieceDef {
  id: string;
  name: string;
  cat: 'Floors' | 'Walls' | 'Stations' | 'Useful' | 'Cosy';
  layer: 'floor' | 'obj';
  solid: boolean;
  hp: number;
  cost: Record<string, number>;
  souls?: number;
  desc: string;
  /** light radius in tiles and colour */
  light?: [number, string];
  /** counts toward Comfort */
  comfort?: 1;
  station?: 'bench' | 'forge' | 'pot' | 'anvil';
  /** stand by it to change how you look */
  mirror?: 1;
  /** a Map Table: what you and others who may use it have uncovered of the map, shared */
  chart?: 1;
  door?: 1;
  wall?: 1;
  /** a boss that must have fallen in this universe */
  boss?: string;
  /** at most this many in the world (per camp in an own-camps world) */
  max?: number;
  /** a storage chest of this land tier: it holds B.pack.chest[store] slots */
  store?: number;
}

const P = (p: PieceDef): PieceDef => p;
export const PIECES: PieceDef[] = [
  P({ id: 'floorWood', name: 'Plank Floor', cat: 'Floors', layer: 'floor', solid: false, hp: 0, cost: { wood0: 1 }, desc: 'Warm oak boards.' }),
  P({ id: 'floorStone', name: 'Flagstones', cat: 'Floors', layer: 'floor', solid: false, hp: 0, cost: { stone: 2 }, desc: 'Cool stone underfoot.' }),
  P({ id: 'floorPath', name: 'Gravel Path', cat: 'Floors', layer: 'floor', solid: false, hp: 0, cost: { stone: 1 }, desc: 'Walk a little faster on paths.' }),
  P({ id: 'floorMoon', name: 'Moonsilver Tiles', cat: 'Floors', layer: 'floor', solid: false, hp: 0, cost: { bar2: 1 }, desc: 'They glow faintly at night.', comfort: 1 }),
  P({ id: 'wallWood', name: 'Timber Wall', cat: 'Walls', layer: 'obj', solid: true, wall: 1, hp: 250, cost: { wood0: 2 }, desc: 'Keeps the night out. Mostly.' }),
  P({ id: 'wallStone', name: 'Stone Wall', cat: 'Walls', layer: 'obj', solid: true, wall: 1, hp: 900, cost: { stone: 4 }, desc: 'Sturdy.' }),
  P({ id: 'wallIron', name: 'Iron Wall', cat: 'Walls', layer: 'obj', solid: true, wall: 1, hp: 4000, cost: { bar1: 2 }, desc: 'For when they start bringing friends.' }),
  P({ id: 'wallVoid', name: 'Voidsteel Wall', cat: 'Walls', layer: 'obj', solid: true, wall: 1, hp: 60000, cost: { bar5: 2 }, desc: 'Even he has to knock.' }),
  P({ id: 'doorWood', name: 'Door', cat: 'Walls', layer: 'obj', solid: false, door: 1, wall: 1, hp: 200, cost: { wood0: 12 }, desc: 'You walk through; they do not.' }),
  P({ id: 'gate', name: 'Iron Gate', cat: 'Walls', layer: 'obj', solid: false, door: 1, wall: 1, hp: 3000, cost: { bar1: 3 }, desc: 'A door that takes a beating.' }),
  P({ id: 'fence', name: 'Fence', cat: 'Walls', layer: 'obj', solid: true, hp: 80, cost: { wood0: 1 }, desc: 'Tidy. Not very strong.' }),
  P({ id: 'bench', name: 'Workbench', cat: 'Stations', layer: 'obj', solid: true, hp: 300, cost: { wood0: 10 }, desc: 'Makes every weapon, armour, trinket and tool. Metal ones need bars from the Forge.', station: 'bench', comfort: 1 }),
  P({ id: 'forge', name: 'Forge', cat: 'Stations', layer: 'obj', solid: true, hp: 600, cost: { stone: 20, wood0: 10, ore0: 6, sigil0: 1 }, desc: 'Smelts ore into bars. Needs a Briar Heart from the Briar Sow that guards a den in the meadow.', station: 'forge', light: [4, '255,150,60'], comfort: 1 }),
  P({ id: 'pot', name: 'Alchemy Pot', cat: 'Stations', layer: 'obj', solid: true, hp: 300, cost: { stone: 10, bar0: 4, herb0: 10, dropB0: 10, core0: 1 }, desc: 'Brews draughts, stews and elixirs. Needs Bramble Heartwood from Old Bramblehide.', station: 'pot', light: [3, '150,255,170'], comfort: 1 }),
  P({ id: 'maptable', name: 'Map Table', cat: 'Stations', layer: 'obj', solid: true, hp: 300, cost: { wood1: 12, dropA1: 4, stone: 8 }, desc: 'Use it to add what you have uncovered of the map to it, and to copy onto your map what everyone else who used it has. Shared with your guild.', chart: 1, comfort: 1 }),
  P({ id: 'anvil', name: 'Soul Anvil', cat: 'Stations', layer: 'obj', solid: true, hp: 900, cost: { bar1: 12, stone: 20, shard: 5 }, desc: 'Temper gear, reroll it, and make relics.', station: 'anvil', light: [4, '190,90,255'], boss: 'bramblehide', comfort: 1 }),
  P({ id: 'campfire', name: 'Campfire', cat: 'Useful', layer: 'obj', solid: false, hp: 100, cost: { wood0: 5, stone: 4 }, desc: 'Light, warmth, and faster healing nearby.', light: [7, '255,150,60'], comfort: 1 }),
  P({ id: 'torch', name: 'Torch', cat: 'Useful', layer: 'obj', solid: false, hp: 40, cost: { wood0: 1, dropA0: 1 }, desc: 'A little light.', light: [5, '255,170,80'] }),
  P({ id: 'lamp', name: 'Soul Lamp', cat: 'Useful', layer: 'obj', solid: false, hp: 80, cost: { bar0: 2, shard: 1 }, desc: 'A lot of light.', light: [9, '200,150,255'], comfort: 1 }),
  P({ id: 'bed', name: 'Bed', cat: 'Useful', layer: 'obj', solid: false, hp: 100, cost: { wood0: 8, dropB0: 6 }, desc: 'You wake up here. Sleep through the night indoors.', comfort: 1 }),
  ...(
    [
      ['chest', 'Oak Chest', { wood0: 12, stone: 6 }],
      ['chest1', 'Whisperwood Chest', { wood1: 14, bar0: 4 }],
      ['chest2', 'Mire Chest', { wood2: 14, bar1: 4 }],
      ['chest3', 'Frost Chest', { wood3: 14, bar2: 4 }],
      ['chest4', 'Ember Chest', { wood4: 14, bar3: 4 }],
      ['chest5', 'Hushwold Chest', { wood5: 14, bar4: 4 }],
    ] as const
  ).map(([id, name, cost], t) => P({ id, name, cat: 'Useful', layer: 'obj', solid: true, hp: 200 + 300 * t, cost: { ...cost }, desc: `Storage: holds ${B.pack.chest[t]} slots. Crafting and building nearby can use what is in it.`, comfort: t === 0 ? 1 : undefined, store: t })),
  P({ id: 'tele', name: 'Waystone', cat: 'Useful', layer: 'obj', solid: false, hp: 500, cost: { stone: 20, bar1: 6, shard: 8 }, desc: 'Step on it to travel to any other Waystone.', light: [5, '90,220,255'] }),
  P({ id: 'ward', name: 'Ward Totem', cat: 'Useful', layer: 'obj', solid: true, hp: 800, cost: { wood1: 10, shard: 6, herb1: 6 }, desc: 'Nothing wild appears within 18 steps. Raiders burn nearby.', light: [4, '120,255,200'] }),
  P({ id: 'planter', name: 'Planter', cat: 'Useful', layer: 'obj', solid: false, hp: 60, cost: { wood0: 6, herb0: 2 }, desc: 'Grows the herb of the land it stands in.' }),
  P({ id: 'rift', name: 'Rift Gate', cat: 'Useful', layer: 'obj', solid: false, hp: 5000, cost: { stone: 60, bar1: 20, shard: 30 }, souls: 2e6, desc: 'A way out of this universe. He cannot follow at once.', light: [7, '120,200,255'], boss: 'weaver', max: 1 }),
  P({ id: 'cannon', name: 'Soul Cannon', cat: 'Useful', layer: 'obj', solid: true, hp: 20000, cost: { bar5: 40, shard: 60, bar2: 40 }, souls: 1e20, desc: 'Feed it souls. Point it at a king.', light: [6, '255,120,255'], boss: 'cradle', max: 1 }),
  P({ id: 'table', name: 'Table', cat: 'Cosy', layer: 'obj', solid: true, hp: 80, cost: { wood0: 6 }, desc: 'Somewhere to put the stew.', comfort: 1 }),
  P({ id: 'chair', name: 'Chair', cat: 'Cosy', layer: 'obj', solid: false, hp: 40, cost: { wood0: 3 }, desc: 'Sit a while.', comfort: 1 }),
  P({ id: 'rug', name: 'Hide Rug', cat: 'Cosy', layer: 'obj', solid: false, hp: 20, cost: { dropB0: 4 }, desc: 'Soft.', comfort: 1 }),
  P({ id: 'banner', name: 'Banner', cat: 'Cosy', layer: 'obj', solid: false, hp: 20, cost: { dropB1: 4, wood0: 2 }, desc: 'Your colours.', comfort: 1 }),
  P({ id: 'shelf', name: 'Bookshelf', cat: 'Cosy', layer: 'obj', solid: true, hp: 80, cost: { wood1: 8 }, desc: 'Mostly notes you found.', comfort: 1 }),
  P({ id: 'flowers', name: 'Flower Pot', cat: 'Cosy', layer: 'obj', solid: false, hp: 20, cost: { stone: 2, herb0: 3 }, desc: 'Something alive.', comfort: 1 }),
  P({ id: 'well', name: 'Well', cat: 'Cosy', layer: 'obj', solid: true, hp: 300, cost: { stone: 30, wood0: 6 }, desc: 'Cold, clean water.', comfort: 1 }),
  P({ id: 'statue', name: 'Soul Statue', cat: 'Cosy', layer: 'obj', solid: true, hp: 500, cost: { stone: 40, shard: 10 }, desc: 'In memory of everyone who is still in the stone.', light: [3, '190,90,255'], comfort: 1 }),
  P({ id: 'toybox', name: 'Toy Box', cat: 'Cosy', layer: 'obj', solid: false, hp: 40, cost: { wood0: 6, dropB0: 2 }, desc: 'For when they come home.', comfort: 1 }),
  P({ id: 'trophy', name: 'Trophy Stand', cat: 'Cosy', layer: 'obj', solid: true, hp: 200, cost: { wood1: 6, bar0: 2 }, desc: 'Shows off what you have beaten.', comfort: 1 }),
  P({ id: 'scarecrow', name: 'Scarecrow', cat: 'Cosy', layer: 'obj', solid: true, hp: 60, cost: { wood0: 4, dropB0: 2 }, desc: 'The crows are not impressed.', comfort: 1 }),
  P({ id: 'mirror', name: 'Mirror', cat: 'Cosy', layer: 'obj', solid: true, hp: 60, cost: { wood0: 6, stone: 6 }, desc: 'Stand by it to change how you look.', mirror: 1, comfort: 1 }),
  P({ id: 'bell', name: 'Quiet Bell', cat: 'Cosy', layer: 'obj', solid: true, hp: 200, cost: { bar2: 6, wood2: 4 }, desc: 'It never rings. That is the point.', comfort: 1 }),
];
export const PIECE: Record<string, PieceDef> = Object.fromEntries(PIECES.map((p) => [p.id, p]));
