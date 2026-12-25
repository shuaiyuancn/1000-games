import type { GameFactory } from '../engine/game';
import type { Backdrop } from '../engine/palette';

export interface CoreMeta {
  load: () => Promise<{ default: GameFactory }>;
  /** One line that explains the controls on every device. */
  controls: string;
  backdrop: Backdrop;
  /** Slugs of the versions that are built and pass the automatic player. */
  ready: string[];
  /** Golf-style scoring. */
  lowerBetter?: boolean;
  scoreLabel?: string;
}

/** Core games, keyed by the catalogue's coreId. A game appears on the site only when its slug is listed in `ready`. */
export const CORES: Record<string, CoreMeta> = {
  'tower-stacker': { load: () => import('./tower-stacker'), controls: 'Tap, click or press Space to drop the block.', backdrop: 'dusk', ready: ['skyline-drop'], scoreLabel: 'Floors' },
  'traffic-weaver': { load: () => import('./traffic-weaver'), controls: 'Swipe or use the arrow keys to change lane.', backdrop: 'day', ready: ['motorway-weave'], scoreLabel: 'Metres' },
  'sky-jumper': { load: () => import('./sky-jumper'), controls: 'Drag or use the arrow keys to steer. You bounce by yourself.', backdrop: 'day', ready: ['cloud-climb'], scoreLabel: 'Height' },
  'space-blaster': { load: () => import('./space-blaster'), controls: 'Drag or use the arrow keys to move. Your ship fires by itself.', backdrop: 'space', ready: ['comet-patrol'] },
  'mini-golf': { load: () => import('./mini-golf'), controls: 'Drag back from the ball and let go to putt.', backdrop: 'meadow', ready: ['windmill-golf'], lowerBetter: true, scoreLabel: 'Strokes' },
  'marble-run': { load: () => import('./marble-run'), controls: 'Drag or use the arrow keys to tip the board.', backdrop: 'room', ready: ['tilt-maze'] },
  'box-pusher': { load: () => import('./box-pusher'), controls: 'Swipe or use the arrow keys to walk and push.', backdrop: 'room', ready: ['warehouse-push'] },
  'number-merger': { load: () => import('./number-merger'), controls: 'Swipe or use the arrow keys to slide every tile.', backdrop: 'room', ready: ['double-tiles'] },
  'four-in-a-row': { load: () => import('./four-in-a-row'), controls: 'Tap or click a column to drop your piece.', backdrop: 'meadow', ready: ['drop-four'] },
  'path-defence': { load: () => import('./path-defence'), controls: 'Pick a tower, then tap a pad to build. Tap a tower to upgrade it.', backdrop: 'meadow', ready: ['toy-defence'] },
};
