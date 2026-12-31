// Front elevation in the supplied mask's proportions. Y runs down the face,
// Z points towards the viewer. The last column stops at the temple and jaw.
export type Point = [number, number, number]
type Surface =
  | number
  | 'crystal'
  | 'porcelain'
  | 'hollow'
  | 'shell'
  | 'socket'
  | 'eye'
  | 'shadow'
  | 'lip'
  | 'rim'
  | 'stone'
  | 'brass'
  | 'gold'
  | 'band'
export type Facet = { points: Point[]; surface: Surface }

export function mask(blink: number, smile: number) {
  const facets: Facet[] = []
  function panel(surface: Surface, ...points: Point[]) {
    // A strip pinches to a triangle at the eye and mouth corners.
    const vertices = [...new Set(points)]
    const area = vertices.reduce((sum, [x, y], i) => {
      const next = vertices[(i + 1) % vertices.length]
      return sum + x * next[1] - y * next[0]
    }, 0)
    facets.push({ surface, points: area < 0 ? vertices.reverse() : vertices })
  }

  for (const side of [-1, 1]) {
    const p = (x: number, y: number, z: number): Point => [x * side, y, z]
    function strip(a: Point[], b: Point[], surface: Surface = 'shell') {
      for (let i = 1; i < a.length; i++) panel(surface, a[i - 1], a[i], b[i], b[i - 1])
    }

    // The inner vertices follow the octagonal jewel setting.
    const crown = [p(0, 65, 85), p(47, 65, 81), p(113, 87, 69), p(173, 115, 37)]
    const cap = [p(0, 86, 127), p(39, 86, 124), p(87, 108, 118), p(181, 145, 64), p(220, 181, 9)]
    const arch = [
      p(0, 118, 163),
      p(26, 118, 161),
      p(53, 142, 170),
      p(74, 199, 180),
      p(60, 255, 183),
      p(26, 278, 191),
      p(0, 278, 192),
    ]
    const temple = [arch[3], p(129, 205, 153), p(215, 228, 91), p(263, 264, 5)]
    const forehead = [p(0, 323, 204), p(65, 323, 198), p(139, 305, 170), p(236, 328, 101), p(284, 381, 0)]
    strip(crown, cap)
    panel('shell', crown[3], cap[4], cap[3])
    strip(cap.slice(0, 3), arch)
    strip([cap[2], cap[3], cap[4]], temple.slice(1))
    panel('shell', arch[2], cap[2], temple[1], arch[3])
    strip([arch[4], ...temple.slice(1)], forehead.slice(1))
    panel('shell', arch[4], arch[3], temple[1])
    strip(arch.slice(4).reverse(), [forehead[0], forehead[1], forehead[1]])

    // Raised brow, inset lids and a glowing opening that closes at the lash line.
    const bridge = p(0, 386, 222)
    const root = p(39, 393, 212)
    const brow = [root, p(134, 412, 195), p(222, 398, 126), p(265, 434, 26)]
    strip(forehead, [bridge, ...brow])
    const inner = p(99, 476, 184)
    const outer = p(259, 470, 56)
    const lid = [inner, p(143, 440, 167), p(218, 439, 116), outer]
    strip(brow, lid)
    const slit = [inner, p(147, 452 + 27 * blink, 159), p(214, 454 + 23 * blink, 104), outer]
    const lower = [
      inner,
      p(158 - 11 * blink, 508 - 29 * blink, 154 + 5 * blink),
      p(214, 504 - 27 * blink, 102 + 2 * blink),
      outer,
    ]
    const cheek = [inner, p(171, 516, 176), p(232, 507, 118), outer]
    strip(lid, slit, 'socket')
    strip(slit, lower, 'eye')
    strip(lower, cheek, 'socket')

    const wing = p(121, 617, 191)
    const bone = p(224, 606, 105)
    const ear = p(255, 565, 18)
    strip(cheek, [wing, wing, bone, ear])
    const corner = p(155, 708 - 20 * smile, 152)
    const jaw = p(176, 733, 22)
    const chin = [p(0, 935, 93), p(42, 935, 84), p(96, 864, 32)]
    panel('shell', wing, bone, corner)
    panel('shell', bone, ear, jaw, corner)

    // A high ridge, broad tip and two recessed nostrils.
    const ridge = p(17, 402, 233)
    const tip = [p(0, 551, 318), p(17, 551, 316), p(55, 581, 268)]
    const nose = [p(0, 628, 300), p(39, 628, 289), p(67, 630, 242)]
    const base = [p(0, 653, 211), p(25, 653, 208), nose[2]]
    strip([bridge, ridge, root], tip)
    panel('shell', bridge, ridge, root)
    panel('shell', root, inner, wing, tip[2])
    strip(tip, nose)
    panel('shell', tip[2], wing, nose[2])
    strip(nose, base, 'shadow')

    // The smile lifts at the corners while the lower lip drops at the center.
    const bow = [p(0, 718, 227), p(46, 723, 219), corner]
    const top = [p(0, 736, 235), p(44, 735, 230), p(100, 724 - 11 * smile, 195), corner]
    const bottom = [p(0, 761 + 24 * smile, 214), p(43, 761 + 24 * smile, 209), p(98, 745, 179), corner]
    const lip = [p(0, 804 + 12 * smile, 204), p(42, 803 + 12 * smile, 198), p(84, 793, 170), corner]
    const fold = [p(0, 826, 184), p(36, 826, 180), p(79, 838, 134)]
    strip(base, bow)
    panel('shell', nose[2], wing, corner)
    strip(bow.slice(0, 2), top, 'lip')
    panel('lip', bow[1], corner, top[2], top[1])
    strip(top, bottom, 'shadow')
    strip(bottom, lip, 'lip')
    strip(lip.slice(0, 3), fold)
    panel('shell', lip[2], corner, fold[2])
    panel('shell', corner, jaw, chin[2], fold[2])
    strip(fold, chin)

    function setting(scale: number, z: number) {
      return arch.map(([x, y]) => [x * scale, 198 + (y - 198) * scale, z] as Point)
    }
    const bezel = setting(0.87, 207)
    const inset = setting(0.78, 202)
    const table = setting(0.48, 241)
    strip(arch, bezel, 'rim')
    strip(bezel, inset, 'shadow')
    strip(inset, table, 'stone')
    panel('stone', ...table)
  }
  return facets
}
