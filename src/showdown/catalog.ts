import running from '../../assets/sound/temple-run/running.webm'
import { penguinController, startPenguins } from '../arcade/penguins'
import { validatePenguins } from '../arcade/penguins/match'
import { startTemple, templeController } from '../arcade/temple'
import { validateTemple } from '../arcade/temple/rules'
import { muffled, roundTrack } from '../roundTrack'
import { prepareShowdown, showdownController, startShowdown } from './index'
import { introTime, spawnMs } from './intro'
import { bumperTitle, type ShowdownGame } from './types'

// Key order is the draw order for a seeded match.
const catalog = {
  bumperBalls: {
    title: bumperTitle,
    music: { ...roundTrack('lasvegas'), digital: true },
    introMs: spawnMs,
    introTime,
    countdown: 'in-game',
    numberedBalls: true,
    ready: {
      prepare: prepareShowdown,
      sticker: 'ball',
      landscape: 'humans',
      genie: 'Tap the arena to launch a metal ball every 8 seconds.',
      humans: 'Drag to steer. Knock the others off the platform.',
    },
    validate: undefined,
    start: startShowdown,
    controller: showdownController,
  },
  penguins: {
    title: 'Penguin’s Arena',
    music: roundTrack('metallic-madness', muffled, 1),
    ready: { sticker: 'snow', landscape: 'humans', spectator: true },
    validate: validatePenguins,
    start: startPenguins,
    controller: penguinController,
  },
  templeRun: {
    title: 'Temple Run',
    music: {
      url: running,
      volume: 0.55,
      digital: false,
      waiting: { volume: 0.22, cutoff: 1400, reverb: 0.5 },
      countdown: { volume: 0.38, cutoff: 3200, reverb: 0.2 },
    },
    ready: { sticker: 'still' },
    validate: validateTemple,
    start: startTemple,
    controller: templeController,
  },
} satisfies Record<string, ShowdownGame>
export type ShowdownId = keyof typeof catalog
export const showdowns: Record<string, ShowdownGame> = catalog
export const showdownIds = Object.keys(catalog)
