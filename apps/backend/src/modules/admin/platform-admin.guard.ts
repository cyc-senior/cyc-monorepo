import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import { Request } from 'express'

import { PrismaService } from '../../prisma/prisma.service'
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface'

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedUser }>()
    if (!user) {
      return false
    }

    // Read the role on each request so a previously issued JWT cannot preserve it.
    const account = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { isPlatformAdmin: true },
    })

    return account?.isPlatformAdmin === true
  }
}
