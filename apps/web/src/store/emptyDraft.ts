import { DEFAULT_CONFIG, type LampConfig } from '@lamp/schema';

/** Draft used while no lamp configuration has been saved yet. */
export const EMPTY_DRAFT: LampConfig = { ...DEFAULT_CONFIG, name: '내 설정', items: [] };
