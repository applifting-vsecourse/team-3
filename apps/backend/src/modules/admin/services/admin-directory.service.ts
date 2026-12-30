import {
  normaliseSearch,
  type EventFilter,
  type GroupFilter,
  type UserFilter,
} from '@/modules/admin/domain/directory';
import {
  AdminDirectoryRepository,
  type AdminEventDetail,
  type AdminUserDetail,
  type DirectoryEvent,
  type DirectoryGroup,
  type DirectoryPage,
  type DirectorySummary,
  type DirectoryUser,
} from '@/modules/admin/repositories/admin-directory.repository';
import { Injectable, NotFoundException } from '@nestjs/common';

type ListQuery<Filter> = { filter: Filter; q?: string; page: number };

/** „Akce a lidé“ (#353): the lists and the panels, with the time and what is not found. */
@Injectable()
export class AdminDirectoryService {
  constructor(private readonly directory: AdminDirectoryRepository) {}

  async openReports(): Promise<{ openReports: number }> {
    return { openReports: await this.directory.openReportCount() };
  }

  summary(): Promise<DirectorySummary> {
    return this.directory.summary(new Date());
  }

  events(
    query: ListQuery<EventFilter> & { localityId?: string },
  ): Promise<DirectoryPage<DirectoryEvent, EventFilter>> {
    return this.directory.listEvents(
      query.filter,
      normaliseSearch(query.q),
      query.page,
      new Date(),
      query.localityId,
    );
  }

  users(
    query: ListQuery<UserFilter>,
  ): Promise<DirectoryPage<DirectoryUser, UserFilter>> {
    return this.directory.listUsers(
      query.filter,
      normaliseSearch(query.q),
      query.page,
      new Date(),
    );
  }

  groups(
    query: ListQuery<GroupFilter>,
  ): Promise<DirectoryPage<DirectoryGroup, GroupFilter>> {
    return this.directory.listGroups(
      query.filter,
      normaliseSearch(query.q),
      query.page,
    );
  }

  async event(id: string): Promise<AdminEventDetail> {
    const detail = await this.directory.eventDetail(id);
    if (!detail)
      throw new NotFoundException({
        code: 'EVENT_NOT_FOUND',
        message: 'Akce neexistuje.',
      });
    return detail;
  }

  async user(id: string): Promise<AdminUserDetail> {
    const detail = await this.directory.userDetail(id, new Date());
    if (!detail)
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Uživatel neexistuje.',
      });
    return detail;
  }
}
