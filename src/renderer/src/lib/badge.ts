// Colore deterministico per stato Jira: stesso stato, stesso colore.
const PALETTE = [
  ['#222a3a', '#8fb4f5'],
  ['#3a2f17', '#f2c46d'],
  ['#173226', '#7fd2a4'],
  ['#2f2240', '#c6a3f2'],
  ['#3a1f2b', '#f29ab9'],
  ['#1d3238', '#7fd0e0']
] as const

export function statusColors(status: string, category: string): { bg: string; fg: string } {
  if (category === 'new') return { bg: PALETTE[0][0], fg: PALETTE[0][1] }
  let h = 0
  for (const c of status.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const [bg, fg] = PALETTE[1 + (h % (PALETTE.length - 1))]
  return { bg, fg }
}
