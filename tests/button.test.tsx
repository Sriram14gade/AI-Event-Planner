// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Button, buttonVariants } from '@/components/ui/button'

describe('Button', () => {
  it('renders accessible children and invokes the click handler', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save plan</Button>)

    const button = screen.getByRole('button', { name: 'Save plan' })
    fireEvent.click(button)

    expect(onClick).toHaveBeenCalledOnce()
    expect(button).toHaveAttribute('data-slot', 'button')
  })

  it('forwards native props and respects its disabled state', () => {
    render(<Button type="submit" disabled aria-label="Submit plan">Submit</Button>)

    expect(screen.getByRole('button', { name: 'Submit plan' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Submit plan' })).toHaveAttribute('type', 'submit')
  })

  it('applies the selected visual variant and size classes', () => {
    render(<Button variant="outline" size="lg">Cancel</Button>)

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('border-border', 'h-9')
    expect(buttonVariants({ variant: 'destructive', size: 'icon' })).toContain('text-destructive')
  })

  it('merges caller utility classes without retaining conflicting size classes', () => {
    render(<Button className="h-12 px-8">Custom</Button>)

    const button = screen.getByRole('button', { name: 'Custom' })
    expect(button).toHaveClass('h-12', 'px-8')
    expect(button).not.toHaveClass('h-8')
  })
})
