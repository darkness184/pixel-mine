import { shared, setShared } from 'herdr';

export const ROSTER = [
  { id: 'thunder', name: 'Thunder Kimono' },
  { id: 'golden', name: 'Solar Lantern' },
  { id: 'amber', name: 'Amber Swordplay' },
  { id: 'lavender', name: 'Lavender Hacker' },
  { id: 'sakura', name: 'Sakura Mage' },
  { id: 'nao-star', name: 'Nao Star' },
  { id: 'luna-moon', name: 'Luna Moon' },
  { id: 'prism-hanfu', name: 'Prism Hanfu' },
];

const pickPrefix = 'pixel-mine.pick.';
function keyFor(space, address) { return `${pickPrefix}${space}.${address}`; }

function savedPick(space, address) {
  const saved = shared(keyFor(space, address));
  return ROSTER.find(character => character.id === saved);
}

export function pickChibi(space, address) {
  return savedPick(space, address) ?? ROSTER[0];
}

export function setPick(space, address, char) {
  if (!ROSTER.some(character => character.id === char)) return;
  setShared(keyFor(space, address), char);
}

export function assignCharacters(crew, random = Math.random) {
  const used = new Set();
  const unassigned = [];

  for (const worker of crew) {
    const saved = savedPick(worker.space, worker.address);
    if (saved) used.add(saved.id);
    else unassigned.push(worker);
  }

  for (const worker of unassigned) {
    const character = ROSTER.find(item => !used.has(item.id))
      ?? ROSTER[Math.floor(random() * ROSTER.length)];
    setPick(worker.space, worker.address, character.id);
    used.add(character.id);
  }
}

export function pruneStalePicks(keys, spaces, agents, panes) {
  const spaceIds = new Set(spaces.map(space => space.id));
  const spaceByTab = new Map(spaces.flatMap(space => space.tabs.map(tab => [tab.id, space.id])));
  const liveKeys = new Set();

  for (const agent of agents) {
    if (agent.address && spaceIds.has(agent.space)) liveKeys.add(keyFor(agent.space, agent.address));
  }
  for (const pane of panes) {
    const space = spaceByTab.get(pane.tab);
    if (space && pane.terminal) liveKeys.add(keyFor(space, pane.terminal));
  }
  for (const key of keys) {
    if (key.startsWith(pickPrefix) && !liveKeys.has(key) && shared(key) != null) {
      // Herdr clears the value with null and keeps the key in its backing file.
      setShared(key, null);
    }
  }
}
