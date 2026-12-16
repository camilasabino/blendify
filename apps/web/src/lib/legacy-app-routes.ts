import {
  AI_PATH,
  APP_HOME_PATH,
  DISCOVER_PATH,
  LIBRARY_PATH,
  MIX_PATH,
  STATS_PATH,
} from '@/lib/app-routes'

export const LEGACY_APP_ROUTES = {
  '/app': APP_HOME_PATH,
  '/app/mix': MIX_PATH,
  '/app/discover': DISCOVER_PATH,
  '/app/ai': AI_PATH,
  '/app/library': LIBRARY_PATH,
  '/app/stats': STATS_PATH,
} as const
