import { PrismaService } from '@/core/prisma/prisma.service';
import { isUniqueViolation } from '@/core/prisma/unique-violation';
import { ActivityCategory } from '@/modules/catalog/domain/activity';
import { Locality } from '@/modules/catalog/domain/locality';
import { Injectable } from '@nestjs/common';

// Prisma passes `contains` to LIKE without escaping, so "%" or "_" typed by a
// user would act as a wildcard and match everything.
const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&');

@Injectable()
export class CatalogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getActivityTree(): Promise<ActivityCategory[]> {
    const categories = await this.prisma.activityCategory.findMany({
      include: { activities: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { sortOrder: 'asc' },
    });
    return categories.map((category) => ({
      id: category.id,
      slug: category.slug,
      name: category.name,
      icon: category.icon,
      activities: category.activities.map((activity) => ({
        id: activity.id,
        slug: activity.slug,
        name: activity.name,
        keywords: activity.keywords,
      })),
    }));
  }

  /**
   * Localities whose name (case-insensitive) or slug contains the query.
   * Ordered before `take`, so the cut-off is stable: cities first, then by name.
   * Without `limit` all matches.
   */
  async findLocalities(query: {
    name: string;
    slug?: string;
    limit?: number;
  }): Promise<Locality[]> {
    const localities = await this.prisma.locality.findMany({
      where: {
        OR: [
          { name: { contains: escapeLike(query.name), mode: 'insensitive' } },
          ...(query.slug ? [{ slug: { contains: query.slug } }] : []),
        ],
      },
      orderBy: [{ parentId: { sort: 'asc', nulls: 'first' } }, { name: 'asc' }],
      take: query.limit,
    });
    return localities.map((locality) => ({
      id: locality.id,
      slug: locality.slug,
      name: locality.name,
      parentId: locality.parentId,
      lat: locality.lat,
      lng: locality.lng,
    }));
  }

  async findLocalitiesNamed(name: string): Promise<Locality[]> {
    const localities = await this.prisma.locality.findMany({
      where: { name: { startsWith: name } },
    });
    return localities.map(toLocality);
  }

  async isSlugTaken(slug: string): Promise<boolean> {
    return (await this.prisma.locality.count({ where: { slug } })) > 0;
  }

  /** Null when another request took the slug meanwhile. */
  async createLocality(
    locality: Omit<Locality, 'id'>,
  ): Promise<Locality | null> {
    try {
      return toLocality(await this.prisma.locality.create({ data: locality }));
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }
}

const toLocality = (locality: Locality): Locality => ({
  id: locality.id,
  slug: locality.slug,
  name: locality.name,
  parentId: locality.parentId,
  lat: locality.lat,
  lng: locality.lng,
});
