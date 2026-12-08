import { PrismaModule } from '@/core/prisma/prisma.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { PersonModule } from '@/modules/person/person.module';
import { AuthModule } from '@/shared/auth/auth.module';
import { Module } from '@nestjs/common';
import { GroupInvitesController } from './controllers/group-invites.controller';
import { GroupsController } from './controllers/groups.controller';
import { MyGroupsController } from './controllers/my-groups.controller';
import { GroupInviteRepository } from './repositories/group-invite.repository';
import { GroupRepository } from './repositories/group.repository';
import { GroupInviteService } from './services/group-invite.service';
import { GroupsService } from './services/groups.service';

@Module({
  // NotificationModule: the announcement e-mail to the members (#194)
  // PersonModule: whose full name the viewer sees (#346)
  imports: [PrismaModule, AuthModule, NotificationModule, PersonModule],
  controllers: [GroupsController, MyGroupsController, GroupInvitesController],
  providers: [
    GroupsService,
    GroupRepository,
    // #352: the invite link
    GroupInviteService,
    GroupInviteRepository,
  ],
  exports: [GroupsService, GroupRepository],
})
export class GroupModule {}
