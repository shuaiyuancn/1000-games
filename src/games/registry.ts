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
  /** Settings that differ for one version, keyed by slug. */
  per?: Record<string, { controls?: string; backdrop?: Backdrop; lowerBetter?: boolean; scoreLabel?: string }>;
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
  'brick-breaker': { load: () => import('./brick-breaker'), controls: 'Drag or use the arrow keys to move the paddle. Tap or press Space to launch.', backdrop: 'space', ready: ['quarry-break'] },
  'snake': { load: () => import('./snake'), controls: 'Swipe or use the arrow keys to turn.', backdrop: 'meadow', ready: ['garden-snake'] },
  'whack-and-grab': { load: () => import('./whack-and-grab'), controls: 'Tap or click a mole to whack it.', backdrop: 'meadow', ready: ['mole-patrol'] },
  'road-crosser': { load: () => import('./road-crosser'), controls: 'Tap or press Up to hop forward. Swipe or use the arrow keys to step aside.', backdrop: 'day', ready: ['hop-the-highway'], scoreLabel: 'Rows' },
  'maze-muncher': { load: () => import('./maze-muncher'), controls: 'Swipe or use the arrow keys to turn.', backdrop: 'space', ready: ['lantern-maze'] },
  'helix-drop': { load: () => import('./helix-drop'), controls: 'Drag sideways or use the arrow keys to turn the tower.', backdrop: 'dusk', ready: ['spiral-fall'] },
  'claw-machine': { load: () => import('./claw-machine'), controls: 'Drag to steer the claw and let go to drop it. Or use the arrow keys and Space.', backdrop: 'room', ready: ['prize-claw'] },
  'circuit-racer': { load: () => import('./circuit-racer'), controls: 'Hold left or right of the screen to steer, or use the arrow keys. The car drives itself.', backdrop: 'day', ready: ['harbour-circuit'] },
  'boat-racer': { load: () => import('./boat-racer'), controls: 'Hold left or right to steer, or use the arrow keys. Pass between the buoys to add time.', backdrop: 'day', ready: ['lagoon-sprint'], scoreLabel: 'Gates' },
  'hill-climber': { load: () => import('./hill-climber'), controls: 'Hold the right side for gas and the left side to brake, or use the arrow keys. In the air they tilt the car.', backdrop: 'meadow', ready: ['hill-hopper'], scoreLabel: 'Metres' },
  'downhill-rider': { load: () => import('./downhill-rider'), controls: 'Drag or use the arrow keys to steer. Pass left of red flags and right of blue ones.', backdrop: 'day', ready: ['pine-slalom'], scoreLabel: 'Flags' },
  'parking-pro': { load: () => import('./parking-pro'), controls: 'Arrow keys drive and steer. On a phone, hold the top half to go forward, the bottom to reverse, and the sides to steer.', backdrop: 'room', ready: ['tight-spot'] },
  'air-racer': { load: () => import('./air-racer'), controls: 'Drag to fly, or use the arrow keys. Fly through every ring.', backdrop: 'day', ready: ['canyon-rings'] },
  'lane-runner': { load: () => import('./lane-runner'), controls: 'Swipe or use the arrow keys: left and right change lane, up jumps, down slides.', backdrop: 'day', ready: ['rooftop-run', 'crowd-run', 'colour-run', 'backpack-run', 'mirror-run'], scoreLabel: 'Metres',
    per: { 'crowd-run': { controls: 'Swipe or use the arrow keys to change lane. Pick the gates that grow your group before each wall.', scoreLabel: 'Group' }, 'colour-run': { controls: 'Swipe or use the arrow keys to change lane. Collect only orbs of your own colour.', scoreLabel: 'Orbs', backdrop: 'dusk' },
      'backpack-run': { controls: 'Swipe or use the arrow keys to change lane. Collect planks to bridge the gaps.', backdrop: 'meadow', scoreLabel: 'Score' }, 'mirror-run': { controls: 'Tap, swipe or press an arrow key to move both runners in or out together.', backdrop: 'space', scoreLabel: 'Score' } } },
  'side-runner': { load: () => import('./side-runner'), controls: 'Tap, click or press Space to jump.', backdrop: 'dusk', ready: ['dune-dash', 'gravity-dash', 'double-jump-forest', 'rope-dash', 'reverse-dash'], scoreLabel: 'Metres',
    per: { 'dune-dash': { backdrop: 'day', controls: 'Tap, click or press Space to jump the cacti. Stay on the ground under birds.' }, 'gravity-dash': { controls: 'Tap, click or press Space to flip between the floor and the ceiling.', backdrop: 'space' }, 'double-jump-forest': { controls: 'Tap, click or press Space to jump. Tap again in the air for a second jump.', backdrop: 'meadow', scoreLabel: 'Score' },
      'rope-dash': { controls: 'Tap or press Space to jump, then hold to grab the rope and let go to fly.', backdrop: 'day' }, 'reverse-dash': { controls: 'Tap, click or press Space to jump. The run turns round at every flag.', backdrop: 'meadow', scoreLabel: 'Score' } } },
  'gap-flyer': { load: () => import('./gap-flyer'), controls: 'Tap, click or press Space to flap.', backdrop: 'day', ready: ['paper-bird', 'bubble-diver', 'jetpack-miner', 'twin-bird', 'magnet-flyer'], scoreLabel: 'Gaps',
    per: { 'bubble-diver': { controls: 'You float up by yourself. Tap, click or press Space to sink.', backdrop: 'space' }, 'jetpack-miner': { controls: 'Hold the screen or Space to rise, let go to fall. Collect the ore.', backdrop: 'dusk', scoreLabel: 'Score' },
      'twin-bird': { controls: 'Tap, click or press Space. One tap flaps both birds, and the lower one is a mirror image.', backdrop: 'meadow' }, 'magnet-flyer': { controls: 'Tap, click or press Space to swap the pull between the ceiling and the floor.', backdrop: 'room' } } },
  'wall-climber': { load: () => import('./wall-climber'), controls: 'Tap, click or press Space to leap to the other wall.', backdrop: 'dusk', ready: ['ninja-shaft', 'icicle-shaft', 'sticky-shaft', 'coin-shaft', 'spinner-shaft'], scoreLabel: 'Height',
    per: { 'icicle-shaft': { controls: 'Tap, click or press Space to leap to the other wall. Watch for falling icicles.', backdrop: 'day' }, 'sticky-shaft': { controls: 'Tap, click or press Space to leap up to the other wall. You slide down while you wait.', backdrop: 'space' },
      'coin-shaft': { controls: 'Tap, click or press Space to leap. Cross at the right moment to pick up coins.', scoreLabel: 'Score', backdrop: 'room' }, 'spinner-shaft': { controls: 'Tap, click or press Space to leap. Spikes switch sides, and bars spin in the middle.' } } },
  'bridge-builder-hero': { load: () => import('./bridge-builder-hero'), controls: 'Hold to grow the plank, and let go to drop it across the gap.', backdrop: 'day', ready: ['plank-hero', 'moving-pillars', 'under-and-over', 'heavy-hero', 'double-bridge'], scoreLabel: 'Pillars',
    per: { 'moving-pillars': { controls: 'Hold to grow the plank, and let go to drop it. The next pillar drifts until the plank lands.', backdrop: 'dusk' }, 'under-and-over': { controls: 'Hold to grow the plank and let go. While walking, tap to flip under it for gems, and flip back before the pillar.', backdrop: 'meadow', scoreLabel: 'Score' },
      'heavy-hero': { controls: 'Hold to grow the plank, and let go to drop it. It grows faster and faster, and snaps past five metres.', backdrop: 'room' }, 'double-bridge': { controls: 'Hold to set the length, then tap to stop the falling plank at the right angle.', backdrop: 'space' } } },
  'platform-quest': { load: () => import('./platform-quest'), controls: 'Hold the left or right side of the screen to run, and swipe up or tap to jump. Or use the arrow keys and Space.', backdrop: 'meadow', ready: ['acorn-quest', 'switch-quest', 'ice-quest', 'shadow-quest', 'tiny-quest'],
    per: { 'switch-quest': { controls: 'Arrow keys and Space, or hold a side to run and swipe up to jump. Every jump swaps the red and blue blocks.', backdrop: 'dusk' }, 'ice-quest': { backdrop: 'day' }, 'shadow-quest': { backdrop: 'space' },
      'tiny-quest': { controls: 'Arrow keys and Space, or hold a side to run and swipe up to jump. Press Down or the button to shrink and grow.', backdrop: 'room' } } },
  'arena-survivor': { load: () => import('./arena-survivor'), controls: 'Drag or use the arrow keys to move. Your weapon fires by itself. Collect gems to level up.', backdrop: 'meadow', ready: ['pumpkin-field', 'tiny-arena', 'one-weapon', 'guard-the-well', 'reverse-survivor'], scoreLabel: 'Beaten',
    per: { 'tiny-arena': { controls: 'Drag or use the arrow keys to move. Stay inside the shrinking ring.', backdrop: 'dusk' }, 'one-weapon': { controls: 'Pick one weapon, then drag or use the arrow keys to move. Gems level it up.', backdrop: 'day' },
      'guard-the-well': { controls: 'Drag or use the arrow keys to move. The monsters head for the well, so stay close to it.' }, 'reverse-survivor': { controls: 'Tap the buttons to send monsters at the hero. Each one costs energy.', backdrop: 'space', scoreLabel: 'Score' } } },
  'target-range': { load: () => import('./target-range'), controls: 'Tap or click a target to shoot it.', backdrop: 'room', ready: ['fairground-range', 'sniper-wind', 'trick-shot-range', 'reaction-range', 'clay-sky'],
    per: { 'sniper-wind': { controls: 'Tap or click to shoot. The shot drifts with the wind and drops with distance, so aim off the target.', backdrop: 'meadow' }, 'trick-shot-range': { controls: 'Tap or click to fire from the bottom toward that point. Bank the shot off the yellow side walls to get round the shield.', backdrop: 'dusk' },
      'reaction-range': { controls: 'Tap or click the masked robbers before they hide. Do not shoot the friends in yellow hats.' }, 'clay-sky': { controls: 'Tap or click the clays while they are in the air.', backdrop: 'day' } } },
  'tank-duel': { load: () => import('./tank-duel'), controls: 'Hold and drag to drive there. Your tank fires at enemies it can see; a quick tap fires at that spot. Or use the arrow keys and Space.', backdrop: 'day', ready: ['bank-shot-tanks', 'mine-field-tanks', 'capture-tanks', 'fog-tanks', 'tank-squad'],
    per: { 'bank-shot-tanks': { controls: 'Hold and drag to drive. Tap to fire at that spot: shells bounce off walls twice. Or use the arrow keys and Space.' }, 'mine-field-tanks': { controls: 'Hold and drag to drive. Tap or press Space to lay a mine, then lead the enemy tanks over it. Avoid the red mines.', backdrop: 'dusk' },
      'capture-tanks': { controls: 'Hold and drag to drive. Take the red flag at the far end and bring it home. A hit sends you back to base.', backdrop: 'meadow', scoreLabel: 'Captures' }, 'fog-tanks': { controls: 'Hold and drag to drive. Enemies show only up close; tap to fire where their tracks and flashes are.', backdrop: 'space' }, 'tank-squad': { controls: 'Hold and drag to send all three tanks there. They fire by themselves.' } } },
  'artillery': { load: () => import('./artillery'), controls: 'Drag back and let go to fire: the pull sets angle and power. Or use the arrow keys and Space.', backdrop: 'day', ready: ['valley-cannons', 'castle-knockdown', 'moving-target-cannons', 'crater-valley', 'supply-cannon'],
    per: { 'castle-knockdown': { backdrop: 'meadow' }, 'moving-target-cannons': { backdrop: 'dusk' }, 'crater-valley': { backdrop: 'space' }, 'supply-cannon': { backdrop: 'day' } } },
  'bubble-shooter': { load: () => import('./bubble-shooter'), controls: 'Drag to aim and let go to fire. Or use the arrow keys and Space. Match three of a colour.', backdrop: 'day', ready: ['reef-bubbles', 'spinning-bubbles', 'rescue-bubbles', 'countdown-bubbles', 'bubble-siege'],
    per: { 'spinning-bubbles': { backdrop: 'space' }, 'rescue-bubbles': { controls: 'Drag to aim and let go to fire. Pop or drop the bubbles that hold a fish.' }, 'countdown-bubbles': { backdrop: 'dusk' }, 'bubble-siege': { backdrop: 'room' } } },
  'paint-blaster': { load: () => import('./paint-blaster'), controls: 'Tap or hold on the floor to splash paint there.', backdrop: 'room', ready: ['mural-blast', 'turf-blast', 'mix-blast', 'clean-up-crew', 'stencil-blast'],
    per: { 'mural-blast': { controls: 'Tap to splash paint. Fill the pink shape with the paint you have, and spill as little as you can.' }, 'turf-blast': { controls: 'Tap or hold to splash your colour. Own more of the floor than both rivals when the minute ends.', scoreLabel: 'Floor %', backdrop: 'day' },
      'mix-blast': { controls: 'Pick a colour, then tap a zone. Mix red, yellow and blue until each zone matches its sign. Wash clears a zone.', backdrop: 'dusk' }, 'clean-up-crew': { controls: 'Tap or hold to wash the green slime away before it covers half the floor.', scoreLabel: 'Cleaned', backdrop: 'meadow' }, 'stencil-blast': { controls: 'Tap or hold to paint. Cover everything except the dark taped shapes. Use the fine brush near the tape.', scoreLabel: 'Score' } } },
  'football-kicks': { load: () => import('./football-kicks'), controls: 'Flick upward from the ball: direction aims, length sets power, and a bent flick curves the shot. Space also kicks.', backdrop: 'day', ready: ['free-kick-hero', 'penalty-shootout', 'keeper-hands', 'crossbar-challenge', 'dribble-street'], scoreLabel: 'Score',
    per: { 'penalty-shootout': { controls: 'Flick to shoot. When the rival shoots, move the gloves to the ball with your finger, the mouse or the arrow keys.', scoreLabel: 'Goals and saves' }, 'keeper-hands': { controls: 'Move the gloves to the ball with your finger, the mouse or the arrow keys.', backdrop: 'dusk' },
      'crossbar-challenge': { controls: 'Flick upward from the ball to hit the yellow rings or the crossbar.', backdrop: 'meadow' }, 'dribble-street': { controls: 'Drag or use the arrow keys to steer past the defenders.', backdrop: 'room', scoreLabel: 'Beaten' } } },
  'basketball': { load: () => import('./basketball'), controls: 'Drag back from anywhere and let go to shoot. The dots show the start of the arc.', backdrop: 'room', ready: ['hoop-streak', 'moving-hoop', 'bank-only', 'three-point-clock', 'dunk-climb'], scoreLabel: 'Points',
    per: { 'moving-hoop': { backdrop: 'dusk' }, 'bank-only': { controls: 'Drag back and let go to shoot. The ball must hit the backboard before it drops in.' }, 'three-point-clock': { backdrop: 'day' }, 'dunk-climb': { controls: 'Drag back and let go to launch the ball into the next hoop above. A miss ends the climb.', backdrop: 'space', scoreLabel: 'Hoops' } } },
};
