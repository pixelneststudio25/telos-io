import { describe, expect, it } from 'vitest'
import { mergeTemplates } from '../src/domain/myTemplates'

const set = (id: string, at: number, gone?: boolean) => ({ id, name: id, group: 'Study', habits: [], at, ...(gone ? { gone } : {}) })

describe('saved templates across devices', () => {
  it('keeps sets saved on either device', () => expect(mergeTemplates([set('a', 1)], [set('b', 2)]).map((t) => t.id)).toEqual(['a', 'b']))
  it('lets a later delete win over an older copy', () => expect(mergeTemplates([set('a', 1)], [set('a', 2, true)])[0]!.gone).toBe(true))
  it('lets a later save win over an older delete', () => expect(mergeTemplates([set('a', 3)], [set('a', 2, true)])[0]!.gone).toBeUndefined())
})
