// A* pathfinding across the bus route network.
//
// Nodes  = distinct city names that appear as a route's start/end location.
// Edges  = individual agency routes, weighted by real travel distance
//          (route.distanceKm if the agency provided it, otherwise the
//          straight-line Haversine distance between the two cities as a
//          fallback so the graph still works without that field).
// Goal   = find the lowest-cost sequence of routes connecting a start city
//          to a destination city, possibly via other cities/agencies.
//
// A* is Dijkstra's algorithm plus a heuristic that estimates the remaining
// distance to the goal, so the search expands nodes that are actually
// moving toward the destination first instead of exploring uniformly in
// every direction. The heuristic here is straight-line (Haversine)
// distance to the goal — this never overestimates true road distance
// (roads are never shorter than a straight line), so it's "admissible"
// and the algorithm is still guaranteed to find the true shortest path.

const EARTH_RADIUS_KM = 6371;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

// Great-circle distance between two lat/lng points, in kilometers.
function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some(v => v === null || v === undefined || Number.isNaN(v))) {
    return null;
  }
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

const normalizeKey = (name) => (name || '').trim().toLowerCase();

/**
 * Build an adjacency-list graph from a list of Mongoose Route documents.
 * Each route becomes a bidirectional-searchable edge (buses run both ways
 * across separate route records in practice, but we only traverse the
 * direction the route was actually defined in, to respect real schedules).
 */
function buildGraph(routes) {
  const nodes = new Map(); // key -> { name, lat, lng }
  const adjacency = new Map(); // key -> [{ to, weight, route }]

  const upsertNode = (name, lat, lng) => {
    const key = normalizeKey(name);
    if (!key) return null;
    if (!nodes.has(key)) {
      nodes.set(key, { name, lat: lat ?? null, lng: lng ?? null });
    } else if (lat != null && lng != null && nodes.get(key).lat == null) {
      nodes.set(key, { name, lat, lng });
    }
    return key;
  };

  for (const route of routes) {
    const fromKey = upsertNode(route.startLocation, route.startLat, route.startLng);
    const toKey = upsertNode(route.endLocation, route.endLat, route.endLng);
    if (!fromKey || !toKey) continue;

    const straightLine = haversineKm(route.startLat, route.startLng, route.endLat, route.endLng);
    const weight = route.distanceKm || straightLine || 1; // never let an edge be free/unweighted

    if (!adjacency.has(fromKey)) adjacency.set(fromKey, []);
    adjacency.get(fromKey).push({ to: toKey, weight, route });
  }

  return { nodes, adjacency };
}

// Simple binary-heap-free priority queue (fine at this graph size — a few
// hundred routes at most). Swap for a real heap if the network gets huge.
class PriorityQueue {
  constructor() { this.items = []; }
  push(item, priority) {
    this.items.push({ item, priority });
    this.items.sort((a, b) => a.priority - b.priority);
  }
  pop() { return this.items.shift(); }
  isEmpty() { return this.items.length === 0; }
}

/**
 * Runs A* from `fromCity` to `toCity` over the graph built from `routes`.
 * Returns { path: [routeDoc, ...], totalDistanceKm, nodesExplored } or null
 * if no path exists.
 */
function findShortestPath(routes, fromCity, toCity) {
  const { nodes, adjacency } = buildGraph(routes);
  const startKey = normalizeKey(fromCity);
  const goalKey = normalizeKey(toCity);

  if (!nodes.has(startKey) || !nodes.has(goalKey)) return null;

  const goalNode = nodes.get(goalKey);

  // Heuristic: admissible straight-line estimate to the goal. Falls back to
  // 0 (turns A* into plain Dijkstra) if we don't have coordinates for a node.
  const heuristic = (key) => {
    const n = nodes.get(key);
    if (!n || n.lat == null || n.lng == null || goalNode.lat == null || goalNode.lng == null) return 0;
    return haversineKm(n.lat, n.lng, goalNode.lat, goalNode.lng) || 0;
  };

  const gScore = new Map([[startKey, 0]]);       // known cost from start
  const fScore = new Map([[startKey, heuristic(startKey)]]); // gScore + heuristic
  const cameFrom = new Map();                    // key -> { fromKey, route }
  const visited = new Set();

  const open = new PriorityQueue();
  open.push(startKey, fScore.get(startKey));

  let nodesExplored = 0;

  while (!open.isEmpty()) {
    const { item: current } = open.pop();
    if (visited.has(current)) continue;
    visited.add(current);
    nodesExplored++;

    if (current === goalKey) {
      // Reconstruct the path of routes taken
      const path = [];
      let cursor = current;
      while (cameFrom.has(cursor)) {
        const { fromKey, route } = cameFrom.get(cursor);
        path.unshift(route);
        cursor = fromKey;
      }
      return { path, totalDistanceKm: gScore.get(goalKey), nodesExplored };
    }

    const neighbors = adjacency.get(current) || [];
    for (const edge of neighbors) {
      const tentativeG = gScore.get(current) + edge.weight;
      if (tentativeG < (gScore.get(edge.to) ?? Infinity)) {
        cameFrom.set(edge.to, { fromKey: current, route: edge.route });
        gScore.set(edge.to, tentativeG);
        const f = tentativeG + heuristic(edge.to);
        fScore.set(edge.to, f);
        open.push(edge.to, f);
      }
    }
  }

  return null; // no path found
}

module.exports = { findShortestPath, haversineKm, buildGraph };
