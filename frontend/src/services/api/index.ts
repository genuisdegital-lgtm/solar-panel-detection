import { mockApi } from '../mock/mock-client'
import { httpApi } from './http-client'
import type { SolarApi } from './types'

export { ApiError, type SolarApi } from './types'

/**
 * The API used by the whole app. VITE_API_MODE=http switches to the real backend;
 * anything else (default) uses the in-browser mock.
 */
export const api: SolarApi = import.meta.env.VITE_API_MODE === 'http' ? httpApi : mockApi
export const isMockApi = import.meta.env.VITE_API_MODE !== 'http'
