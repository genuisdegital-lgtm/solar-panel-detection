import { mockApi } from '../mock/mock-client'
import { httpApi } from './http-client'
import type { SolarApi } from './types'

export { ApiError, type SolarApi } from './types'

/**
 * The API used by the whole app. VITE_API_MODE=http switches to the real backend;
 * anything else (default) uses the in-browser mock.
 */
const useMockApi = import.meta.env.VITE_API_MODE === 'mock'

// Connect to the real backend by default. Set VITE_API_MODE=mock only for demos/tests.
export const api: SolarApi = useMockApi ? mockApi : httpApi
export const isMockApi = useMockApi
