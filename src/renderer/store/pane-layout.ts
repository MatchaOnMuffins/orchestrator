import type { PaneNode, LayoutPreset } from '../../shared/types';

// --- Tree queries ---

/** Find the largest leaf (by recursive weight) to split when adding a new pane. */
function leafWeight(node: PaneNode, weight = 1): { agentId: string; weight: number }[] {
  if (node.type === 'leaf') return [{ agentId: node.agentId, weight }];
  const [a, b] = node.children;
  return [
    ...leafWeight(a, weight * node.ratio),
    ...leafWeight(b, weight * (1 - node.ratio)),
  ];
}

function largestLeafId(node: PaneNode): string {
  const leaves = leafWeight(node);
  leaves.sort((a, b) => b.weight - a.weight);
  return leaves[0].agentId;
}

/** Direction of the parent split containing a leaf — used to alternate. */
function parentDirection(node: PaneNode, targetId: string): 'h' | 'v' | null {
  if (node.type === 'leaf') return null;
  for (const child of node.children) {
    if (child.type === 'leaf' && child.agentId === targetId) return node.direction;
    const found = parentDirection(child, targetId);
    if (found) return found;
  }
  return null;
}

// --- Tree mutations (immutable) ---

/** Insert a new agent by splitting the largest pane. */
export function insertLeaf(tree: PaneNode, newAgentId: string): PaneNode {
  const targetId = largestLeafId(tree);
  const parentDir = parentDirection(tree, targetId);
  const newDir: 'h' | 'v' = parentDir === 'h' ? 'v' : 'h';
  return replaceLeaf(tree, targetId, {
    type: 'split',
    direction: newDir,
    ratio: 0.5,
    children: [
      { type: 'leaf', agentId: targetId },
      { type: 'leaf', agentId: newAgentId },
    ],
  });
}

/** Remove a leaf and collapse its parent split. */
export function removeLeaf(tree: PaneNode, agentId: string): PaneNode | null {
  if (tree.type === 'leaf') {
    return tree.agentId === agentId ? null : tree;
  }
  const [left, right] = tree.children;

  // If one child is the target leaf, return the other child
  if (left.type === 'leaf' && left.agentId === agentId) return right;
  if (right.type === 'leaf' && right.agentId === agentId) return left;

  // Recurse
  const newLeft = removeLeaf(left, agentId);
  const newRight = removeLeaf(right, agentId);

  if (newLeft === null) return newRight;
  if (newRight === null) return newLeft;
  if (newLeft === left && newRight === right) return tree; // unchanged

  return { ...tree, children: [newLeft, newRight] };
}

/** Replace a specific leaf with a new node (used for splitting). */
function replaceLeaf(node: PaneNode, targetId: string, replacement: PaneNode): PaneNode {
  if (node.type === 'leaf') {
    return node.agentId === targetId ? replacement : node;
  }
  const newLeft = replaceLeaf(node.children[0], targetId, replacement);
  const newRight = replaceLeaf(node.children[1], targetId, replacement);
  if (newLeft === node.children[0] && newRight === node.children[1]) return node;
  return { ...node, children: [newLeft, newRight] };
}

/** Replace an agent ID in all leaves (used when local ID swaps to real ID). */
export function replaceAgentId(node: PaneNode, oldId: string, newId: string): PaneNode {
  if (node.type === 'leaf') {
    return node.agentId === oldId ? { type: 'leaf', agentId: newId } : node;
  }
  const newLeft = replaceAgentId(node.children[0], oldId, newId);
  const newRight = replaceAgentId(node.children[1], oldId, newId);
  if (newLeft === node.children[0] && newRight === node.children[1]) return node;
  return { ...node, children: [newLeft, newRight] };
}

/** Update the ratio of a split node found by walking a path. */
export function updateRatio(node: PaneNode, path: number[], ratio: number): PaneNode {
  if (path.length === 0 && node.type === 'split') {
    return { ...node, ratio: Math.max(0.1, Math.min(0.9, ratio)) };
  }
  if (node.type === 'leaf' || path.length === 0) return node;
  const [head, ...rest] = path;
  const newChildren: [PaneNode, PaneNode] = [...node.children];
  newChildren[head] = updateRatio(node.children[head], rest, ratio);
  return { ...node, children: newChildren };
}

// --- Layout presets ---

export function buildLayout(agentIds: string[], preset: LayoutPreset): PaneNode | null {
  if (agentIds.length === 0) return null;
  if (agentIds.length === 1) return { type: 'leaf', agentId: agentIds[0] };

  switch (preset) {
    case 'even-horizontal':
      return buildEvenSplit(agentIds, 'h');
    case 'even-vertical':
      return buildEvenSplit(agentIds, 'v');
    case 'main-vertical':
      return buildMainSplit(agentIds, 'h');
    case 'main-horizontal':
      return buildMainSplit(agentIds, 'v');
    case 'tiled':
    default:
      return buildTiled(agentIds);
  }
}

/** All panes split in one direction with equal ratios. */
function buildEvenSplit(ids: string[], dir: 'h' | 'v'): PaneNode {
  if (ids.length === 1) return { type: 'leaf', agentId: ids[0] };
  if (ids.length === 2) {
    return {
      type: 'split', direction: dir, ratio: 0.5,
      children: [{ type: 'leaf', agentId: ids[0] }, { type: 'leaf', agentId: ids[1] }],
    };
  }
  // Split: first element gets 1/N, rest get (N-1)/N recursively
  return {
    type: 'split', direction: dir, ratio: 1 / ids.length,
    children: [
      { type: 'leaf', agentId: ids[0] },
      buildEvenSplit(ids.slice(1), dir),
    ],
  };
}

/** First pane gets ~60%, rest stacked in the other direction. */
function buildMainSplit(ids: string[], mainDir: 'h' | 'v'): PaneNode {
  if (ids.length === 1) return { type: 'leaf', agentId: ids[0] };
  const secondaryDir: 'h' | 'v' = mainDir === 'h' ? 'v' : 'h';
  return {
    type: 'split', direction: mainDir, ratio: 0.6,
    children: [
      { type: 'leaf', agentId: ids[0] },
      buildEvenSplit(ids.slice(1), secondaryDir),
    ],
  };
}

/** Balanced tiled layout — splits alternating h/v. */
function buildTiled(ids: string[]): PaneNode {
  if (ids.length === 1) return { type: 'leaf', agentId: ids[0] };
  if (ids.length === 2) {
    return {
      type: 'split', direction: 'h', ratio: 0.5,
      children: [{ type: 'leaf', agentId: ids[0] }, { type: 'leaf', agentId: ids[1] }],
    };
  }
  // Split roughly in half, alternating direction based on depth
  const mid = Math.ceil(ids.length / 2);
  const left = ids.slice(0, mid);
  const right = ids.slice(mid);
  return {
    type: 'split', direction: 'h', ratio: left.length / ids.length,
    children: [buildTiledV(left), buildTiledV(right)],
  };
}

function buildTiledV(ids: string[]): PaneNode {
  if (ids.length === 1) return { type: 'leaf', agentId: ids[0] };
  const mid = Math.ceil(ids.length / 2);
  const top = ids.slice(0, mid);
  const bottom = ids.slice(mid);
  return {
    type: 'split', direction: 'v', ratio: top.length / ids.length,
    children: [buildTiled(top), buildTiled(bottom)],
  };
}

// --- Preset cycling ---

const PRESETS: LayoutPreset[] = ['tiled', 'main-vertical', 'main-horizontal', 'even-horizontal', 'even-vertical'];

export function nextPreset(current: LayoutPreset): LayoutPreset {
  const idx = PRESETS.indexOf(current);
  return PRESETS[(idx + 1) % PRESETS.length];
}
