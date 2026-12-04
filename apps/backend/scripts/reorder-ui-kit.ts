import 'dotenv/config'

import { PrismaPg } from '@prisma/adapter-pg'

import { moveUiKitFirst } from '../src/modules/design/html/ui-kits'
import { PrismaClient } from '../src/generated/prisma/client'

/**
 * Designs saved before the UI kit became the base layer have the kit's
 * stylesheet after their own CSS, so a restyle the designer asked for (CSS on
 * a kit class) is cancelled by the kit. This moves each saved design's kit
 * block, unchanged, before its own CSS. Idempotent; only `html` changes.
 *
 * Usage: `pnpm --filter backend run ui-kit:reorder [--dry-run]`
 */
async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  })
  let checked = 0
  let moved = 0
  try {
    let cursor: string | undefined
    for (;;) {
      const page = await prisma.uIVariant.findMany({
        where: { html: { contains: 'data-ui-kit' } },
        select: { id: true, html: true },
        orderBy: { id: 'asc' },
        take: 100,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      })
      if (page.length === 0) {
        break
      }
      for (const { id, html } of page) {
        checked++
        const next = html ? moveUiKitFirst(html) : html
        if (next && next !== html) {
          moved++
          if (!dryRun) {
            await prisma.uIVariant.update({
              where: { id },
              data: { html: next },
            })
          }
        }
      }
      cursor = page.at(-1)?.id
    }
  } finally {
    await prisma.$disconnect()
  }
  process.stdout.write(
    `${dryRun ? 'Would move' : 'Moved'} the UI kit in ${moved} of ${checked} designs.\n`,
  )
}
void main()
