/** Icons the planner may name. src/video/icons.tsx maps each one to a drawing. */
export const ICON_NAMES = [
  'sun', 'moon', 'cloud', 'rain', 'snow', 'droplet', 'waves', 'mountain', 'leaf', 'tree', 'sprout', 'wind', 'flame',
  'thermometer', 'globe', 'zap', 'battery', 'plug', 'lightbulb', 'magnet', 'atom', 'microscope', 'flask', 'dna',
  'heart', 'brain', 'eye', 'person', 'people', 'home', 'factory', 'building', 'car', 'bike', 'plane', 'rocket',
  'phone', 'laptop', 'server', 'database', 'memory', 'cpu', 'disk', 'wifi', 'router', 'code', 'lock', 'key', 'search',
  'book', 'school', 'pencil', 'calculator', 'chart', 'money', 'bank', 'cart', 'clock', 'calendar', 'gear', 'target',
  'scale', 'food', 'music', 'camera', 'mail', 'recycle', 'arrow-up', 'arrow-down', 'check', 'cross', 'warning', 'star',
] as const;

export type IconName = (typeof ICON_NAMES)[number];
