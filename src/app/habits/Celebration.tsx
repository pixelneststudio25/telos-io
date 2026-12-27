import { Moment } from '../../components/Moment'
import { MILESTONE_MESSAGES } from '../../domain/habitsView'
import { streakKind } from '../../lib/shareCard'

/** Up to 12 bits. Balanced gets a lighter burst; Quiet gets none because it never reaches this screen. */
export const MAX_PARTICLES = 12

/** The streak milestone. 30 and 100 days are cinematic in the Full reward style, which alone has sound. */
export default function Celebration({ milestone, particles, newBest = false, habitName, userName, sound = false, onClose }: { milestone: number; particles: number; newBest?: boolean; habitName?: string; userName?: string; sound?: boolean; onClose: () => void }) {
  const full = particles >= MAX_PARTICLES
  return <Moment testId="celebration" kind={streakKind(milestone)} level={full && milestone >= 30 ? 'cinematic' : 'full'}
    particles={Math.max(0, Math.min(MAX_PARTICLES, Math.floor(particles)))} sound={full && sound}
    words={{ medal: String(milestone), headline: `${milestone}-day streak`, sub: MILESTONE_MESSAGES[milestone] ?? '', kicker: newBest ? 'New best streak' : undefined }}
    habitName={habitName} userName={userName} onClose={onClose} />
}
