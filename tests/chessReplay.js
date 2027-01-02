import '../src/base.css'
import '../src/arcade/arcade.css'
import { asyncChess, setup } from '../src/arcade/chess'
import options from '../spec/big-orange-heads-options.json'
const phone = location.pathname === '/phone'
const players = Array.from({ length: 8 }, (_, i) => ({
  id: String(i),
  name: 'Seat ' + i,
  iq: 100,
  wishIds: i ? [] : ['army'],
}))
const root = document.body
root.style.cssText = 'height:100vh;margin:0'
let elapsed = 0,
  game
const now = () => elapsed
// Eight seats with An Army of Pawns. Feed the host actual inputs and the
// human controller the matching snapshots without a second board in memory.
const moves = [
  [1, 34, 42],
  [0, 74, 66],
  [2, 35, 43],
  [3, 36, 44],
  [0, 75, 67],
  [4, 37, 45],
  [5, 24, 32],
  [0, 76, 68],
  [6, 25, 33],
  [7, 30, 38],
  [0, 77, 69],
  [1, 42, 50],
]
window.start = () => {
  game = phone
    ? asyncChess.controller({ root, now, send() {} })
    : asyncChess.start({
        screen: root,
        players,
        options,
        now,
        silent: true,
        genieId: '0',
        twist: 'classic',
        send(id, data) {
          if (data.rejected) throw Error('Rejected move ' + id + ' ' + data.rejected)
        },
        adjustIq() {},
        finish() {},
      })
  if (phone)
    game.receive({
      board: setup(7, 'classic', Math.random, true),
      side: 'humans',
      until: 0,
      moveCooldown: 0,
      pieceCooldown: 1750,
      deadline: 96000,
      last: [],
      now: 0,
    })
}
window.run = async () => {
  let first = performance.now(),
    prev = first,
    i = 0,
    until = 0
  const board = setup(7, 'classic', Math.random, true),
    times = []
  do {
    await new Promise(requestAnimationFrame)
    const stamp = performance.now()
    times.push(stamp - prev)
    prev = stamp
    elapsed = stamp - first
    if (i < moves.length && elapsed >= i * 400 + 100) {
      const [id, from, to] = moves[i++]
      if (phone) {
        board[to] = { piece: board[from].piece, readyAt: id ? elapsed + 1750 : undefined }
        board[from] = null
        if (id === 1) until = elapsed + 3500
        game.receive({
          board,
          side: 'humans',
          until,
          moveCooldown: 3500,
          pieceCooldown: 1750,
          deadline: 96000,
          last: [from, to],
          now: elapsed,
        })
      } else game.input(String(id), { from, to })
    }
  } while (elapsed < 5000)
  game.paused(true)
  const last = [...document.querySelectorAll('.ar-square')].flatMap((el, i) =>
    el.classList.contains('ar-last') ? [i] : [],
  )
  if (last.join() !== '42,50' || document.querySelectorAll('.ar-occupied').length !== 60)
    throw Error('Replay diverged ' + last + ' ' + document.querySelectorAll('.ar-occupied').length)
  return times
}
window.stopGame = () => {
  game.stop()
  elapsed = 0
}
