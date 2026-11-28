// The shelf is clipped to a fixed height, while GPUI scales the image to its width.
export const WORLD_SHELF_HEIGHT = 68;
export function shelfArtworkHeight(sidebarWidth) {
  return Number.isFinite(sidebarWidth)
    ? Math.max(0, sidebarWidth - 18) * 141 / 576
    : WORLD_SHELF_HEIGHT;
}

// Bounds are percentages of sakura-shelf.png.
export const ENVIRONMENT_OBJECTS = [
  { id: 'lantern', type: 'lantern', theme: 'sakura', bounds: [45, 16, 13, 65],
    label: 'Lantern', visitX: 53, watchReach: 88, toggle: { defaultOn: true }, window: [15, 16, 66, 63] },
  { id: 'sakura-tree', type: 'tree', theme: 'sakura', bounds: [7, 14, 31, 71],
    label: 'Sakura tree', visitX: 20, watchReach: 88, animation: { duration: 1050, cooldown: 400, count: 10 } },
];

const colors = ['#FFB9D8', '#F29AC7', '#FFE0F0', '#E58BB7'];

export class EnvironmentController {
  constructor(definitions = ENVIRONMENT_OBJECTS) {
    this.definitions = definitions;
    this.cooldownUntil = 0;
    this.toggles = new Map(definitions.filter(object => object.toggle)
      .map(object => [object.id, object.toggle.defaultOn]));
  }

  sync({ space, sakura, visible, reducedMotion }) {
    this.theme = !this.closed && sakura ? 'sakura' : null;
    this.visible = !this.closed && !!visible;
    this.reducedMotion = !!reducedMotion;
    if (space !== this.space || !this.visible || !this.theme || this.reducedMotion) this.cancelBlossom();
    this.space = space;
  }

  get objects() {
    return this.definitions.filter(object => this.theme && object.theme === this.theme);
  }

  isLit(id) { return this.toggles.get(id) === true; }

  activate(id, now) {
    if (!this.visible) return false;
    const object = this.objects.find(candidate => candidate.id === id);
    if (object?.toggle) {
      this.toggles.set(id, !this.isLit(id));
      return true;
    }
    return this.startBlossom(id, now);
  }

  startBlossom(id, now, owner) {
    const object = this.objects.find(candidate => candidate.id === id);
    if (!this.visible || !object?.animation || this.reducedMotion || now < this.cooldownUntil) return false;
    const end = now + object.animation.duration;
    this.burst = { id, start: now, end, count: object.animation.count, owner };
    this.cooldownUntil = end + object.animation.cooldown;
    return true;
  }

  cancelOwnedBlossom(owner) {
    if (owner && this.burst?.owner === owner) this.burst = null;
  }

  particles(id, now) {
    const burst = this.burst;
    if (!burst || burst.id !== id || now >= burst.end) return [];
    const life = Math.max(0, (now - burst.start) / (burst.end - burst.start));
    return Array.from({ length: burst.count }, (_, index) => ({
      x: Math.round(12 + (index * 29 % 72) + Math.sin(life * 5 + index) * life * 9),
      y: Math.round(6 + (index * 7 % 29) + life * (38 + index % 4 * 5)),
      size: index % 3 + 3,
      color: colors[index % colors.length],
      opacity: 0.94 * (1 - life ** 2),
    }));
  }

  nextFrameDelay(now) { return this.burst ? Math.max(1, Math.min(64, this.burst.end - now)) : null; }

  tick(now) {
    if (!this.burst) return false;
    if (now >= this.burst.end) this.burst = null;
    return true;
  }

  cancelBlossom() {
    this.burst = null;
    this.cooldownUntil = 0;
  }

  close() {
    this.closed = true;
    this.visible = false;
    this.theme = null;
    this.cancelBlossom();
    this.toggles.clear();
  }
}
