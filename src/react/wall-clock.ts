import { useSyncExternalStore } from 'react'
import { formatLocalTime, formatUtcTime } from '../format.js'

const never = () => () => {}

/** The clock the chats beside a chart use: the reader's own. A server does not know it and draws UTC. */
export function useWallClock(utc: (at: Date) => string = formatUtcTime): (at: Date) => string {
  return useSyncExternalStore(never, () => true, () => false) ? formatLocalTime : utc
}
