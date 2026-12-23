import { can, Permission, ROLE_PERMISSIONS, rolesWith } from './permissions'

const ALL = Object.values(Permission)

describe('role permissions', () => {
  const STAKEHOLDER_ONLY: Permission[] = [
    Permission.SharedRoundRespond,
    Permission.HandoffRead,
  ]

  it('makes designers the owners of the project and its design', () => {
    expect(ALL.filter((p) => !can('DESIGNER', p))).toEqual(STAKEHOLDER_ONLY)
  })

  it.each(['PROJECT_MANAGER', 'PRODUCT_OWNER'] as const)(
    'lets a %s follow the project and change nothing',
    (role) => {
      const granted = [...ROLE_PERMISSIONS[role]]

      expect(granted.filter((p) => !p.endsWith(':read'))).toEqual([])
      expect(can(role, Permission.StatusRead)).toBe(true)
      expect(can(role, Permission.DesignRead)).toBe(false)
      expect(can(role, Permission.FeedbackRead)).toBe(false)
    },
  )

  it('reserves every change to designers, except a client’s response', () => {
    for (const permission of ALL.filter((p) => !p.endsWith(':read'))) {
      expect(rolesWith(permission)).toEqual(
        permission === Permission.SharedRoundRespond
          ? ['CLIENT']
          : ['DESIGNER'],
      )
    }
  })

  it('gives the development handoff to developers only', () => {
    expect(rolesWith(Permission.HandoffRead)).toEqual(['DEVELOPER'])
  })

  it('lists roles from most to least privileged', () => {
    expect(rolesWith(Permission.StatusRead)).toEqual([
      'DESIGNER',
      'PROJECT_MANAGER',
      'PRODUCT_OWNER',
    ])
  })
})
