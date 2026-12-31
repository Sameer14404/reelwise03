import { z } from 'zod';

const required = z.string().trim().min(1);

/** Server-side configuration, grouped so one missing integration only disables itself. */
const groups = {
  database: z.object({ MONGODB_URI: required, MONGODB_DB: required }),
  auth: z.object({ BETTER_AUTH_SECRET: required.min(32), BETTER_AUTH_URL: z.string().url() }),
  planner: z.object({ GEMINI_API_KEY: required, GEMINI_MODEL: required }),
  speech: z.object({ ELEVENLABS_API_KEY: required, ELEVENLABS_MODEL: required }),
  instagram: z.object({
    META_APP_ID: required,
    META_APP_SECRET: required,
    META_LOGIN_CONFIG_ID: required,
    INSTAGRAM_TOKEN_KEY: required.refine((key) => Buffer.from(key, 'base64').length === 32, '32 bytes in base64'),
  }),
  media: z.object({ CLOUDINARY_CLOUD_NAME: required, CLOUDINARY_API_KEY: required, CLOUDINARY_API_SECRET: required }),
  storage: z.object({
    R2_ACCOUNT_ID: required,
    R2_ACCESS_KEY_ID: required,
    R2_SECRET_ACCESS_KEY: required,
    R2_BUCKET: required,
  }),
};

type Groups = typeof groups;
export type ConfigGroup = keyof Groups;
type Env = Record<string, string | undefined>;

export function readConfig<G extends ConfigGroup>(group: G, env: Env = process.env): z.infer<Groups[G]> {
  const result = groups[group].safeParse(env);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((i) => i.path.join('.')))].join(', ');
    throw new Error(`Missing or invalid ${group} configuration: ${names}`);
  }
  return result.data as z.infer<Groups[G]>;
}

export function configStatus(env: Env = process.env): Record<ConfigGroup, boolean> {
  return Object.fromEntries(
    Object.entries(groups).map(([name, schema]) => [name, schema.safeParse(env).success]),
  ) as Record<ConfigGroup, boolean>;
}
