import { describe, expect, it } from 'vitest'
import { cn } from '@/lib/utils'

describe('cn', () => {
  it('joins conditional class values and ignores falsey entries', () => {
    expect(cn('flex', false && 'hidden', ['items-center', null], { 'font-bold': true, italic: false })).toBe('flex items-center font-bold')
  })

  it('resolves conflicting Tailwind utilities in favor of the last class', () => {
    expect(cn('px-2 py-1 text-sm', 'px-6 text-base')).toBe('py-1 px-6 text-base')
  })

  it('preserves arbitrary and variant-scoped utilities', () => {
    expect(cn('bg-primary hover:bg-primary/80', 'hover:bg-secondary')).toBe('bg-primary hover:bg-secondary')
  })
})
