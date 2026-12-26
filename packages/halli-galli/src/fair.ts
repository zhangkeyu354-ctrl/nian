/** All timestamps use one monotonic server clock, in milliseconds. */
export function medianRtt(history: readonly number[]) {
  const samples = history.filter(n => Number.isFinite(n) && n >= 0).slice(-5).sort((a,b) => a-b)
  const i = samples.length >> 1
  if (!samples.length) return 0
  return Math.min(350, samples.length % 2 ? samples[i]! : (samples[i-1]! + samples[i]!) / 2)
}

type Frame = { board: number; sentAt: number; valid: boolean }
type Press = { seat: string; board: number; arrived: number; react: number; rtt: number }

// Pass previous only for an uninterrupted pair of open frames. Clear it on settlement.
export function adjudicate(p: Press, current: Frame, previous?: Frame) {
  const rtt = medianRtt([p.rtt])
  const reported = Number.isFinite(p.react) && p.react > 0
  const prior = previous?.board === current.board - 1 ? previous : undefined
  const age = p.arrived - current.sentAt
  if (age < 0) return
  let frame = current
  if (p.board !== current.board) {
    if (!prior || p.board !== prior.board || age >= rtt + 60) return
    frame = prior
  } else if (!current.valid && prior?.valid && reported && p.react < 150) {
    frame = prior
  }
  const estimate = p.arrived - frame.sentAt - rtt
  const fair = Math.max(0, estimate - 120, reported ? p.react : estimate)
  return { ...frame, seat: p.seat, arrived: p.arrived, fair }
}

type Candidate = NonNullable<ReturnType<typeof adjudicate>>

/** Call only with correct presses, in arrival order. */
export function race(first: Candidate, rest: readonly Candidate[], online: ReadonlyMap<string, number>) {
  const winner = rest.reduce((a,b) =>
    b.board < a.board || (b.board === a.board && b.fair < a.fair) ? b : a, first)
  const others = [...online].filter(([seat]) => seat !== winner.seat)
  const wait = Math.max(0, ...others.map(([,rtt]) => medianRtt([rtt])))
  const deadline = others.length
    ? Math.min(first.arrived + 300, winner.sentAt + winner.fair + wait + 30)
    : first.arrived
  return { winner, deadline: Math.max(first.arrived, deadline) }
}
