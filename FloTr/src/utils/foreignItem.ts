/**
 * An activity/training the caller did not author (unclaimed or colleague's) is "foreign": a coach may
 * open and change it, but saving always creates the caller's own copy (after an explicit confirmation).
 * Admin maintains shared content directly and is exempt.
 */
export function isForeignItem(
  item: { createdByUserId?: string | null } | null | undefined,
  user: { id: string } | null | undefined,
  isAdmin: boolean
): boolean {
  return !!item && !isAdmin && item.createdByUserId !== user?.id
}
