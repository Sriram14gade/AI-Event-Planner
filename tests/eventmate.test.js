import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const html = readFileSync(new URL('../public/eventmate/index.html', import.meta.url), 'utf8')
const appScript = readFileSync(new URL('../public/eventmate/app.js', import.meta.url), 'utf8')
const instances = []

function mountDashboard() {
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only' })
  const { window } = dom
  window.HTMLDialogElement.prototype.showModal = function showModal() { this.open = true }
  window.HTMLDialogElement.prototype.close = function close() { this.open = false }
  window.HTMLElement.prototype.scrollIntoView = vi.fn()
  window.eval(appScript)
  instances.push(dom)
  return dom
}

function fillEventForm(window, { name = 'Campus showcase', requirements = 'Vegan menu and wheelchair access' } = {}) {
  const form = window.document.querySelector('#event-form')
  const values = {
    name,
    type: 'College Fest',
    date: '2030-04-20',
    budget: '150000',
    guests: '180',
    duration: '6',
    venue: 'Main auditorium',
    requirements,
  }

  for (const [key, value] of Object.entries(values)) form.elements.namedItem(key).value = value
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }))
  return form
}

afterEach(() => {
  for (const dom of instances.splice(0)) dom.window.close()
})

describe('EVENTMATE dashboard interactions', () => {
  it('starts in the empty state and creates a detailed event plan', () => {
    const { window } = mountDashboard()
    const document = window.document

    expect(document.querySelector('#empty-state').classList.contains('hidden')).toBe(false)
    expect(document.querySelector('#dashboard').classList.contains('hidden')).toBe(true)

    document.querySelector('#create-first').click()
    fillEventForm(window)

    expect(document.querySelector('#dashboard').classList.contains('hidden')).toBe(false)
    expect(document.querySelector('#event-title').textContent).toBe('Campus showcase')
    expect(document.querySelector('#schedule-count').textContent).toBe('7 activities')
    expect(document.querySelector('#checklist').textContent).toContain('Collect dietary requirements and confirm safe service')
    expect(document.querySelector('#checklist').textContent).toContain('Confirm requested accessibility arrangements')
    expect(document.querySelector('#risk-list').textContent).not.toContain('Dietary requirements need an explicit owner')
    expect(document.querySelector('#event-list').textContent).toContain('Campus showcase')
    expect(JSON.parse(window.localStorage.getItem('eventmate360.events.v1'))).toHaveLength(1)
  })

  it('shows accessible validation feedback and does not create an invalid event', () => {
    const { window } = mountDashboard()
    const document = window.document

    document.querySelector('#create-first').click()
    fillEventForm(window, { name: '   ', requirements: '' })

    expect(document.querySelector('#form-error').textContent).toMatch(/highlighted fields/i)
    expect(document.querySelector('[name="name"]').parentElement.querySelector('.field-error').textContent).toBe('Enter an event name.')
    expect(document.querySelector('#dashboard').classList.contains('hidden')).toBe(true)
    expect(window.localStorage.getItem('eventmate360.events.v1')).toBeNull()
  })

  it('persists checklist completion and reflects it in progress metrics', () => {
    const { window } = mountDashboard()
    const document = window.document

    fillEventForm(window, { requirements: '' })
    const checkbox = document.querySelector('#checklist [data-task-id]')
    checkbox.checked = true
    checkbox.dispatchEvent(new window.Event('change', { bubbles: true }))

    expect(document.querySelector('#check-progress-text').textContent).toMatch(/^1 \/ \d+ complete$/)
    expect(document.querySelector('#metrics').textContent).toContain('1 /')
    expect(JSON.parse(window.localStorage.getItem('eventmate360.events.v1'))[0].tasks[0].done).toBe(true)
  })

  it('simulates revised assumptions before applying them to the saved plan', () => {
    const { window } = mountDashboard()
    const document = window.document

    fillEventForm(window, { requirements: '' })
    document.querySelector('#sim-guests').value = '260'
    document.querySelector('#sim-budget').value = '210000'
    document.querySelector('#sim-duration').value = '8'
    document.querySelector('#simulate').click()

    expect(document.querySelector('#simulation-result').classList.contains('hidden')).toBe(false)
    expect(document.querySelector('#simulation-result').textContent).toContain('260 guests')
    expect(document.querySelector('#event-guests').textContent).toContain('180 guests')
    expect(document.querySelector('#apply-simulation').classList.contains('hidden')).toBe(false)

    document.querySelector('#apply-simulation').click()

    expect(document.querySelector('#event-guests').textContent).toContain('260 guests')
    expect(JSON.parse(window.localStorage.getItem('eventmate360.events.v1'))[0].guests).toBe(260)
    expect(document.querySelector('#apply-simulation').classList.contains('hidden')).toBe(true)
  })

  it('rejects invalid what-if inputs without changing the event', () => {
    const { window } = mountDashboard()
    const document = window.document

    fillEventForm(window, { requirements: '' })
    document.querySelector('#sim-guests').value = '0'
    document.querySelector('#simulate').click()

    expect(document.querySelector('#toast').textContent).toMatch(/check simulation inputs/i)
    expect(document.querySelector('#event-guests').textContent).toContain('180 guests')
    expect(document.querySelector('#simulation-result').classList.contains('hidden')).toBe(true)
  })

  it('switches specialist reports and navigation with accessible selected state', () => {
    const { window } = mountDashboard()
    const document = window.document

    fillEventForm(window, { requirements: '' })
    document.querySelector('[data-agent="auditor"]').click()

    expect(document.querySelector('[data-agent="auditor"]').getAttribute('aria-selected')).toBe('true')
    expect(document.querySelector('#agent-report').textContent).toContain('Independent pre-mortem')

    document.querySelector('[data-nav="plan"]').click()
    expect(document.querySelector('[data-nav="plan"]').classList.contains('active')).toBe(true)
  })
})
