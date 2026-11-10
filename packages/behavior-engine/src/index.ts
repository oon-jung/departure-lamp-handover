export * from './types.js';
export { LampStateMachine, behaviorTotalMs, remainingItems } from './stateMachine.js';
export { restPose, resolveGaze, oledTextFor } from './gaze.js';
export type { Pose } from './gaze.js';
export { ledAt } from './led.js';
export { buildMotion, buildReturnToRest } from './motion.js';
export { buildTimeline } from './timeline.js';
export type { Timeline, Vector } from './timeline.js';
export { VECTOR_IDS, vectorConfig, vectorScenarioId } from './vectorConfig.js';
