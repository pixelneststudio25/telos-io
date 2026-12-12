/** Part of the day, shared by the daily quote and the Today carousel's ordering. Morning before 12:00, evening from 17:00. */
export type DayPart = 'morning' | 'midday' | 'evening'
export const MORNING_ENDS = 12
export const EVENING_STARTS = 17

export const dayPart = (hour: number): DayPart => (hour < MORNING_ENDS ? 'morning' : hour >= EVENING_STARTS ? 'evening' : 'midday')
