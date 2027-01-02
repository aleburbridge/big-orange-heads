// Follow the real loop through pause and resume. The browser clock and the
// audio clock advance independently, so identify sources by their decoded URL.
export async function watchMusic(page) {
  await page.addInitScript(() => {
    const files = new WeakMap()
    const read = Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer = async function () {
      const data = await read.call(this)
      files.set(data, this.url)
      return data
    }
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (data, ...args) {
      const buffer = await decode.call(this, data, ...args)
      files.set(buffer, files.get(data))
      return buffer
    }
    window.loops = []
    window.buttonSounds = []
    window.winCues = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      const file = files.get(this.buffer)
      if (!this.loop) {
        // A late button sound can start during the result banner too.
        if (file?.endsWith('/assets/audio/music/invincibility.webm') && document.querySelector('.cue-result'))
          window.winCues.push({ at: args[0], duration: this.buffer.duration })
        const sound = file?.match(
          /\/(tarot-\d|hover-\d|wish-click|(?:mask|ready|wish)-select-\w+?)-[^/]+\.webm$/,
        )
        if (sound) window.buttonSounds.push(sound[1])
        return
      }
      const loop = { file, offset: args[1], stopped: false }
      window.loops.push(loop)
      this.addEventListener('ended', () => (loop.stopped = true))
    }
  })
}

export async function playingMusic(page, file) {
  await page.waitForFunction((file) => {
    const loop = window.loops.at(-1)
    return loop?.file?.endsWith('/assets/audio/music/' + file + '.webm') && !loop.stopped
  }, file)
  return page.evaluate(() => window.loops.length)
}
