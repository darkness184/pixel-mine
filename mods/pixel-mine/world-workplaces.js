import { isPointWalkable, regionAt } from './world-navigation.js';
import { corridorAt } from './world-traffic.js';

function workplace(id, name, region, facing, points) {
  const anchors = points.map(([x, y], index) => {
    if (regionAt(x, y) !== region || !isPointWalkable(x, y) || corridorAt(x, y)) {
      throw new Error('Invalid Sakura Island workplace anchor ' + id + '/' + index);
    }
    return Object.freeze({ id: 'workplace:' + id + ':' + index, x, y, region, facing });
  });
  return Object.freeze({ id, name, region, capacity: anchors.length, facing, anchors: Object.freeze(anchors) });
}

export const WORKPLACES = Object.freeze([
  workplace('workshop', 'Workshop', 'workshop-path', 'right', [[232, 406], [304, 396]]),
  workplace('torii', 'Torii Courtyard', 'torii-courtyard', 'right', [[599, 411], [852, 381], [837, 550]]),
  workplace('shrine', 'Shrine Terrace', 'shrine-terrace', 'right', [[579, 266], [878, 266]]),
  workplace('gazebo', 'Gazebo', 'gazebo-plaza', 'left', [[1160, 496], [1254, 500]]),
]);

export const WORKPLACE_ANCHORS = Object.freeze(WORKPLACES.flatMap(site => site.anchors));
