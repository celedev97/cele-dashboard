/// <reference types="svelte" />
import type { DashboardApi } from '@shared/types'

declare global {
  interface Window {
    api: DashboardApi
  }
}
export {}
