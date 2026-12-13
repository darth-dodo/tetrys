import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { useAudio } from '@/composables/useAudio'

// Records every AudioContext the composable creates; starts running so no resume wait.
const contexts: any[] = []
let createdOscillators = 0

beforeEach(() => {
  contexts.length = 0
  createdOscillators = 0
  const Base = (globalThis as any).AudioContext
  ;(globalThis as any).AudioContext = class extends Base {
    state = 'running'
    constructor() {
      super()
      contexts.push(this)
    }
    createOscillator() {
      createdOscillators++
      return super.createOscillator()
    }
  }
})

afterEach(async () => {
  vi.useRealTimers()
  await useAudio().cleanup()
})

describe('useAudio lifecycle', () => {
  it('keeps the shared AudioContext open when a child component unmounts', async () => {
    const audio = useAudio()
    await audio.ensureAudioContextRunning()

    const Child = defineComponent({
      setup() {
        useAudio()
        return () => h('div')
      }
    })
    mount(Child).unmount()

    expect(contexts).toHaveLength(1)
    expect(contexts[0].state).toBe('running')
  })

  it('closes the AudioContext when cleanup is called', async () => {
    const audio = useAudio()
    await audio.ensureAudioContextRunning()

    await audio.cleanup()

    expect(contexts[0].state).toBe('closed')
  })

  it('does not burst missed notes after the scheduler was throttled', async () => {
    vi.useFakeTimers()
    const audio = useAudio()
    await audio.toggleMusic() // music is off by default; this enables and starts it
    const afterStart = createdOscillators

    // Simulate a hidden tab: 10 seconds pass before the next scheduler tick
    contexts[0].currentTime = 10
    vi.advanceTimersByTime(25)

    // Only the notes in the 100ms lookahead window, not ~10s worth of notes
    expect(createdOscillators - afterStart).toBeLessThanOrEqual(2)
  })
})
