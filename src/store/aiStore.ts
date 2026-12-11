import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { AI_DEFAULTS, type AiSettings, type AiStatus } from '../lib/ai'

/**
 * AI preferences are kept apart from the resume store: they are a property of
 * this browser, not of any resume, and exporting/importing a resume must never
 * carry a key with it.
 */
interface AiStore extends AiSettings {
  status: AiStatus | null
  patch: (patch: Partial<AiSettings>) => void
  setStatus: (status: AiStatus | null) => void
}

export const useAiStore = create<AiStore>()(
  persist(
    (set) => ({
      ...AI_DEFAULTS,
      status: null,
      patch: (patch) => set(patch),
      setStatus: (status) => set({ status }),
    }),
    {
      name: 'resume-forge-ai',
      // `status` is a probe result, not a preference — re-check on every visit.
      partialize: ({ enabled, baseUrl, model, apiKey }) => ({ enabled, baseUrl, model, apiKey }),
    },
  ),
)

/** The settings subset the client needs, for use inside async work. */
export function aiSettings(): AiSettings {
  const { enabled, baseUrl, model, apiKey } = useAiStore.getState()
  return { enabled, baseUrl, model, apiKey }
}
