export type ResourceKey = 'board' | 'vehicle' | 'gpu' | 'coffee';
export type Resources = Record<ResourceKey, number>;
export const RESOURCE_KEYS: readonly ResourceKey[] = ['board', 'vehicle', 'gpu', 'coffee'];

export type SkillKey = 'coding' | 'doc' | 'hwTest' | 'comm';
export const SKILL_KEYS: readonly SkillKey[] = ['coding', 'doc', 'hwTest', 'comm'];
export type Skills = Record<SkillKey, number>;
