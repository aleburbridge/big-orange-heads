import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { HeadReveal } from '../src/HeadReveal'

test('seven simultaneous awards start 200 ms apart across both rows', () => {
  const players = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    name: 'Player ' + i,
    face: 'human' as const,
  }))
  const html = renderToStaticMarkup(createElement(HeadReveal, { players, paused: false }))
  const delays = Array.from(html.matchAll(/--delay:(\d+)ms/g), (match) => Number(match[1]))
  expect(delays).toEqual([0, 200, 400, 600, 800, 1000, 1200])
})
