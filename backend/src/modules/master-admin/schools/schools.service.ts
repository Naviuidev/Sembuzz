import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { MasterAdminJwtPayload } from '../types/master-admin-jwt.types';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  EVENT_PUBLIC_STATUSES,
  EVENT_SCHEDULED_STATUSES,
  EVENT_STATUS,
} from '../../events/event-publishing.constants';

const MASTER_ADMIN_POST_STATUSES = [
  ...EVENT_PUBLIC_STATUSES,
  ...EVENT_SCHEDULED_STATUSES,
  'pending',
  'draft',
] as const;

const adminSelect = { id: true, name: true, email: true, isActive: true } as const;

function uniqueAdmins<T extends { id: string }>(admins: T[]): T[] {
  const seen = new Set<string>();
  return admins.filter((a) => {
    if (seen.has(a.id)) return false;
    seen.add(a.id);
    return true;
  });
}

type OverviewAdmin = { id: string; name: string; email: string; isActive: boolean };
type OverviewCategoryTreeRow = {
  id: string;
  name: string;
  admins: OverviewAdmin[];
  subcategories: { id: string; name: string; admins: OverviewAdmin[] }[];
};

@Injectable()
export class MasterAdminSchoolsService {
  private readonly logger = new Logger(MasterAdminSchoolsService.name);

  constructor(private prisma: PrismaService) {}

  private async overviewTry<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await fn();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`School overview ${label} failed: ${msg}`);
      return fallback;
    }
  }

  private async loadSchoolForOverview(schoolId: string) {
    const baseSelect = {
      id: true,
      refNum: true,
      name: true,
      image: true,
      country: true,
      state: true,
      city: true,
      domain: true,
      tenure: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    } as const;

    try {
      return await this.prisma.school.findUnique({
        where: { id: schoolId },
        select: { ...baseSelect, filtersVisibility: true },
      });
    } catch (err: unknown) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        (err.code === 'P2022' || err.code === 'P2010')
      ) {
        const row = await this.prisma.school.findUnique({
          where: { id: schoolId },
          select: baseSelect,
        });
        return row ? { ...row, filtersVisibility: null } : null;
      }
      throw err;
    }
  }

  private mapCategoryTreeFromFull(
    categories: {
      id: string;
      name: string;
      categoryAdmins: OverviewAdmin[];
      categoryAdminCategories: { categoryAdmin: OverviewAdmin }[];
      subcategories: {
        id: string;
        name: string;
        subCategoryAdmins: OverviewAdmin[];
        subCategoryAdminSubCategories: { subCategoryAdmin: OverviewAdmin }[];
      }[];
    }[],
  ): OverviewCategoryTreeRow[] {
    return categories.map((category) => ({
      id: category.id,
      name: category.name,
      admins: uniqueAdmins([
        ...category.categoryAdmins,
        ...category.categoryAdminCategories.map((link) => link.categoryAdmin),
      ]),
      subcategories: category.subcategories.map((sub) => ({
        id: sub.id,
        name: sub.name,
        admins: uniqueAdmins([
          ...sub.subCategoryAdmins,
          ...sub.subCategoryAdminSubCategories.map((link) => link.subCategoryAdmin),
        ]),
      })),
    }));
  }

  private async loadCategoryTreeForOverview(schoolId: string): Promise<OverviewCategoryTreeRow[]> {
    const fullInclude = {
      categoryAdmins: { select: adminSelect },
      categoryAdminCategories: {
        include: { categoryAdmin: { select: adminSelect } },
      },
      subcategories: {
        orderBy: { name: 'asc' as const },
        include: {
          subCategoryAdmins: { select: adminSelect },
          subCategoryAdminSubCategories: {
            include: { subCategoryAdmin: { select: adminSelect } },
          },
        },
      },
    };

    try {
      const categories = await this.prisma.category.findMany({
        where: { schoolId },
        orderBy: { name: 'asc' },
        include: fullInclude,
      });
      return this.mapCategoryTreeFromFull(categories);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`School overview categories (full) failed: ${msg}`);
    }

    try {
      const categories = await this.prisma.category.findMany({
        where: { schoolId },
        orderBy: { name: 'asc' },
        include: {
          categoryAdmins: { select: adminSelect },
          subcategories: {
            orderBy: { name: 'asc' },
            include: { subCategoryAdmins: { select: adminSelect } },
          },
        },
      });
      return categories.map((category) => ({
        id: category.id,
        name: category.name,
        admins: uniqueAdmins(category.categoryAdmins),
        subcategories: category.subcategories.map((sub) => ({
          id: sub.id,
          name: sub.name,
          admins: uniqueAdmins(sub.subCategoryAdmins),
        })),
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`School overview categories (simple) failed: ${msg}`);
    }

    const categories = await this.prisma.category.findMany({
      where: { schoolId },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        subcategories: { orderBy: { name: 'asc' }, select: { id: true, name: true } },
      },
    });
    return categories.map((category) => ({
      id: category.id,
      name: category.name,
      admins: [],
      subcategories: category.subcategories.map((sub) => ({
        id: sub.id,
        name: sub.name,
        admins: [],
      })),
    }));
  }

  private assertSchoolScope(actor: MasterAdminJwtPayload | undefined, schoolId: string) {
    if (actor?.role === 'school_master_admin' && actor.schoolId !== schoolId) {
      throw new ForbiddenException('You do not have access to this school');
    }
  }

  list(actor?: MasterAdminJwtPayload) {
    const schoolSelect = {
      id: true,
      refNum: true,
      name: true,
      image: true,
      city: true,
      state: true,
      isActive: true,
    } as const;

    if (actor?.role === 'school_master_admin' && actor.schoolId) {
      return this.prisma.school.findMany({
        where: { id: actor.schoolId },
        orderBy: { name: 'asc' },
        select: schoolSelect,
      });
    }

    return this.prisma.school.findMany({
      orderBy: { name: 'asc' },
      select: schoolSelect,
    });
  }

  async getOverview(schoolId: string, actor?: MasterAdminJwtPayload) {
    this.assertSchoolScope(actor, schoolId);
    const school = await this.loadSchoolForOverview(schoolId);

    if (!school) {
      throw new NotFoundException('School not found');
    }

    const categoryTree = await this.loadCategoryTreeForOverview(schoolId);

    const [
      schoolAdmins,
      schoolFeatures,
      adsAdmins,
      postCount,
      clubCount,
      clubs,
      socialAccounts,
      directMessaging,
      userCount,
      bannerAdCount,
      sponsoredAdCount,
      blogCount,
      upcomingCount,
    ] = await Promise.all([
      this.overviewTry(
        'schoolAdmins',
        () =>
          this.prisma.schoolAdmin.findMany({
            where: { schoolId },
            select: adminSelect,
            orderBy: { createdAt: 'asc' },
          }),
        [],
      ),
      this.overviewTry(
        'schoolFeatures',
        () =>
          this.prisma.schoolFeature.findMany({
            where: { schoolId, isEnabled: true },
            include: { feature: { select: { code: true, name: true } } },
          }),
        [],
      ),
      this.overviewTry(
        'adsAdmins',
        () =>
          this.prisma.adsAdmin.findMany({
            where: { schoolId },
            select: adminSelect,
            orderBy: { createdAt: 'asc' },
          }),
        [],
      ),
      this.overviewTry('postCount', () => this.prisma.event.count({ where: { schoolId } }), 0),
      this.overviewTry('clubCount', () => this.prisma.clubGroupChat.count({ where: { schoolId } }), 0),
      this.overviewTry(
        'clubs',
        async () => {
          try {
            return await this.prisma.clubGroupChat.findMany({
              where: { schoolId },
              orderBy: { pageName: 'asc' },
              select: { id: true, pageName: true, icon: true, isEnabled: true, messageMode: true },
            });
          } catch {
            return await this.prisma.clubGroupChat.findMany({
              where: { schoolId },
              orderBy: { pageName: 'asc' },
              select: { id: true, pageName: true, icon: true, isEnabled: true },
            });
          }
        },
        [],
      ),
      this.overviewTry(
        'socialAccounts',
        () =>
          this.prisma.schoolSocialAccount.findMany({
            where: { schoolId },
            orderBy: { platformName: 'asc' },
            select: { id: true, platformName: true, pageName: true, link: true, icon: true },
          }),
        [],
      ),
      this.overviewTry(
        'directMessaging',
        () =>
          this.prisma.schoolDirectMessagingSetting.findUnique({
            where: { schoolId },
            select: { isEnabled: true },
          }),
        null,
      ),
      this.overviewTry('userCount', () => this.prisma.user.count({ where: { schoolId } }), 0),
      this.overviewTry('bannerAdCount', () => this.prisma.bannerAd.count({ where: { schoolId } }), 0),
      this.overviewTry('sponsoredAdCount', () => this.prisma.sponsoredAd.count({ where: { schoolId } }), 0),
      this.overviewTry('blogCount', () => this.prisma.blogPost.count({ where: { schoolId } }), 0),
      this.overviewTry('upcomingCount', () => this.prisma.upcomingPost.count({ where: { schoolId } }), 0),
    ]);

    const enabledFeatures = schoolFeatures.map((sf) => ({
      code: sf.feature.code,
      name: sf.feature.name,
    }));

    const subcategoryCount = categoryTree.reduce((n, c) => n + c.subcategories.length, 0);

    const postCountRows = await this.overviewTry(
      'postCountBySubcategory',
      () =>
        this.prisma.event.groupBy({
          by: ['subCategoryId'],
          where: {
            schoolId,
            status: { in: [...MASTER_ADMIN_POST_STATUSES] },
          },
          _count: { id: true },
        }),
      [],
    );
    const postCountBySub = new Map(postCountRows.map((r) => [r.subCategoryId, r._count.id]));

    const categoriesWithCounts = categoryTree.map((category) => ({
      ...category,
      subcategories: category.subcategories.map((sub) => ({
        ...sub,
        postCount: postCountBySub.get(sub.id) ?? 0,
      })),
    }));

    return {
      school,
      enabledFeatures,
      schoolAdmins,
      adsAdmins,
      categories: categoriesWithCounts,
      counts: {
        posts: postCount,
        clubs: clubCount,
        categories: categoryTree.length,
        subcategories: subcategoryCount,
        users: userCount,
        bannerAds: bannerAdCount,
        sponsoredAds: sponsoredAdCount,
        blogs: blogCount,
        upcoming: upcomingCount,
      },
      clubs,
      socialAccounts,
      directMessaging: directMessaging ?? { isEnabled: true },
    };
  }

  async listPosts(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    return this.prisma.event.findMany({
      where: {
        schoolId,
        status: { in: [...MASTER_ADMIN_POST_STATUSES] },
      },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        status: true,
        publishedAt: true,
        publishAt: true,
        createdAt: true,
        subCategory: {
          select: {
            id: true,
            name: true,
            category: { select: { id: true, name: true } },
          },
        },
        subCategoryAdmin: { select: { name: true, email: true } },
        schoolAdmin: { select: { name: true, email: true } },
      },
    });
  }

  async getPost(schoolId: string, postId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    const event = await this.prisma.event.findFirst({
      where: { id: postId, schoolId },
      include: {
        school: { select: { name: true, image: true } },
        subCategory: { select: { id: true, name: true } },
      },
    });
    if (!event) {
      throw new NotFoundException('Post not found');
    }
    return event;
  }

  async listUsers(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    return this.prisma.user.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: {
        id: true,
        name: true,
        email: true,
        registrationMethod: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async listBlogs(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    return this.prisma.blogPost.findMany({
      where: { schoolId },
      orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        title: true,
        status: true,
        published: true,
        publishedAt: true,
        createdAt: true,
        category: { select: { id: true, name: true } },
        subCategory: { select: { id: true, name: true } },
        subCategoryAdmin: { select: { name: true, email: true } },
      },
    });
  }

  async listUpcoming(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const upcomingRowSelect = {
      id: true,
      title: true,
      description: true,
      imageUrls: true,
      scheduledTo: true,
      createdAt: true,
      category: { select: { id: true, name: true } },
      subCategory: { select: { id: true, name: true } },
      school: { select: { id: true, name: true, image: true } },
    } as const;

    const [upcomingPosts, scheduledEvents] = await Promise.all([
      this.prisma.upcomingPost.findMany({
        where: { schoolId, scheduledTo: { gte: startOfToday } },
        orderBy: [{ scheduledTo: 'asc' }, { createdAt: 'desc' }],
        select: upcomingRowSelect,
      }),
      this.prisma.event.findMany({
        where: {
          schoolId,
          status: EVENT_STATUS.SCHEDULED,
          publishAt: { gt: now },
        },
        orderBy: [{ publishAt: 'asc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          title: true,
          description: true,
          imageUrls: true,
          publishAt: true,
          createdAt: true,
          school: { select: { id: true, name: true, image: true } },
          subCategory: {
            select: {
              id: true,
              name: true,
              category: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const fromScheduledPosts = scheduledEvents
      .filter((e): e is typeof e & { publishAt: Date } => e.publishAt != null)
      .map((e) => ({
        id: e.id,
        title: e.title,
        description: e.description,
        imageUrls: e.imageUrls,
        scheduledTo: e.publishAt,
        createdAt: e.createdAt,
        category: e.subCategory.category,
        subCategory: { id: e.subCategory.id, name: e.subCategory.name },
        school: e.school,
      }));

    return [...upcomingPosts, ...fromScheduledPosts].sort((a, b) => {
      const bySchedule = a.scheduledTo.getTime() - b.scheduledTo.getTime();
      if (bySchedule !== 0) return bySchedule;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }

  async listBannerAds(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    return this.prisma.bannerAd.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        imageUrl: true,
        externalLink: true,
        startAt: true,
        endAt: true,
        createdAt: true,
        categoryAdmin: {
          select: {
            name: true,
            email: true,
            category: { select: { name: true } },
          },
        },
        adsAdmin: { select: { name: true, email: true } },
      },
    });
  }

  async getPrivacy(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);

    const [
      schoolFeatures,
      schoolAdmins,
      categoryAdmins,
      subCategoryAdmins,
      adsAdmins,
      emailChangeRequests,
    ] = await Promise.all([
      this.prisma.schoolFeature.findMany({
        where: { schoolId, isEnabled: true },
        include: { feature: { select: { code: true, name: true } } },
      }),
      this.prisma.schoolAdmin.findMany({
        where: { schoolId },
        select: {
          id: true,
          platformUserId: true,
          name: true,
          email: true,
          isActive: true,
          isFirstLogin: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.categoryAdmin.findMany({
        where: { schoolId },
        include: {
          category: { select: { id: true, name: true } },
          categories: {
            include: { category: { select: { id: true, name: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.subCategoryAdmin.findMany({
        where: { schoolId },
        include: {
          category: { select: { id: true, name: true } },
          subCategory: { select: { id: true, name: true } },
          subCategories: {
            include: { subCategory: { select: { id: true, name: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.adsAdmin.findMany({
        where: { schoolId },
        select: {
          id: true,
          platformUserId: true,
          name: true,
          email: true,
          isActive: true,
          isFirstLogin: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.adminEmailChangeRequest.findMany({
        where: {
          schoolId,
          status: { in: ['pending', 'pending_otp', 'pending_new_email_otp'] },
        },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          targetRole: true,
          targetName: true,
          targetEmail: true,
          initiatedByRole: true,
          initiatedByName: true,
          reason: true,
          status: true,
          proposedNewEmail: true,
          createdAt: true,
        },
      }),
    ]);

    const mapCategoryAdmin = (admin: (typeof categoryAdmins)[number]) => {
      const names = uniqueAdmins([
        ...(admin.categories?.map((link) => ({ id: link.category.id, name: link.category.name })) ?? []),
        ...(admin.category ? [{ id: admin.category.id, name: admin.category.name }] : []),
      ]);
      return {
        id: admin.id,
        platformUserId: admin.platformUserId,
        name: admin.name,
        email: admin.email,
        isActive: admin.isActive,
        isFirstLogin: admin.isFirstLogin,
        scope: names.map((n) => n.name).join(', ') || '—',
        createdAt: admin.createdAt,
      };
    };

    const mapSubCategoryAdmin = (admin: (typeof subCategoryAdmins)[number]) => {
      const subNames =
        admin.subCategories?.map((link) => link.subCategory.name).filter(Boolean) ??
        [];
      const scope =
        subNames.length > 0
          ? subNames.join(', ')
          : [admin.category?.name, admin.subCategory?.name].filter(Boolean).join(' · ') || '—';
      return {
        id: admin.id,
        platformUserId: admin.platformUserId,
        name: admin.name,
        email: admin.email,
        isActive: admin.isActive,
        isFirstLogin: admin.isFirstLogin,
        scope,
        createdAt: admin.createdAt,
      };
    };

    return {
      enabledFeatures: schoolFeatures.map((sf) => ({
        code: sf.feature.code,
        name: sf.feature.name,
      })),
      schoolAdmins: schoolAdmins.map((a) => ({
        id: a.id,
        platformUserId: a.platformUserId,
        name: a.name,
        email: a.email,
        isActive: a.isActive,
        isFirstLogin: a.isFirstLogin,
        scope: 'School',
        createdAt: a.createdAt,
      })),
      categoryAdmins: categoryAdmins.map(mapCategoryAdmin),
      subCategoryAdmins: subCategoryAdmins.map(mapSubCategoryAdmin),
      adsAdmins: adsAdmins.map((a) => ({
        id: a.id,
        platformUserId: a.platformUserId,
        name: a.name,
        email: a.email,
        isActive: a.isActive,
        isFirstLogin: a.isFirstLogin,
        scope: 'Ads',
        createdAt: a.createdAt,
      })),
      emailChangeRequests,
    };
  }

  async listSponsoredAds(schoolId: string, actor?: MasterAdminJwtPayload) {
    await this.assertSchoolExists(schoolId, actor);
    return this.prisma.sponsoredAd.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        externalLink: true,
        startAt: true,
        endAt: true,
        createdAt: true,
        categoryAdmin: {
          select: {
            name: true,
            email: true,
            category: { select: { name: true } },
          },
        },
        adsAdmin: { select: { name: true, email: true } },
      },
    });
  }

  private async assertSchoolExists(schoolId: string, actor?: MasterAdminJwtPayload) {
    this.assertSchoolScope(actor, schoolId);
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { id: true },
    });
    if (!school) {
      throw new NotFoundException('School not found');
    }
  }
}
