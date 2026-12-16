export type ResourceKey = 'board' | 'vehicle' | 'gpu' | 'coffee';
export type Resources = Record<ResourceKey, number>;
export const RESOURCE_KEYS: readonly ResourceKey[] = ['board', 'vehicle', 'gpu', 'coffee'];
