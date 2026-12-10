import { Injectable, NotFoundException, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FeaturesService } from '../features/features.service';
import { CreateSchoolDto } from '../dto/create-school.dto';
import { UpdateSchoolDto } from '../dto/update-school.dto';
import { EmailService } from './email.service';
import { PlatformUserService } from '../../platform-user/platform-user.service';
import { DeferredWorkService } from '../../../common/deferred-work/deferred-work.service';
import { mapWithConcurrency } from '../../../common/async/bounded-concurrency';
import { invalidateSchoolOverviewCache } from '../../master-admin/schools/school-overview-cache.registry';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

const FEATURE_LOOKUP_CONCURRENCY = 8;

function isFiltersSchemaDbError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /filtersVisibility|Unknown column 'filtersVisibility'/i.test(message);
}

@Injectable()
export class SchoolsService {
  constructor(
    private prisma: PrismaService,
    private featuresService: FeaturesService,
    private emailService: EmailService,
    private platformUserService: PlatformUserService,
    private deferredWork: DeferredWorkService,
  ) {}

  /** Cast so generated delegate (adsAdmin) is accepted; run `npx prisma generate` so runtime client matches. */
  private get client() {
    return this.prisma as any;
  }

  async generateRefNum(): Promise<string> {
    // Generate unique reference number: SB-YYYYMMDD-XXXXXX
    const prefix = 'SB';
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = crypto.randomBytes(3).toString('hex').toUpperCase();
    const refNum = `${prefix}-${date}-${random}`;

    // Check if it exists (very unlikely but check anyway)
    const exists = await this.prisma.school.findUnique({
      where: { refNum },
    });

    if (exists) {
      // Recursively try again if collision
      return this.generateRefNum();
    }

    return refNum;
  }

  async generateTemporaryPassword(): Promise<string> {
    // Generate a random password
    return crypto.randomBytes(8).toString('hex');
  }

  async create(createSchoolDto: CreateSchoolDto) {
    try {
      return await this.createInternal(createSchoolDto);
    } catch (err: any) {
      if (err instanceof BadRequestException || err instanceof NotFoundException || err instanceof HttpException) {
        throw err;
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('[SchoolsService] create error:', message, err);
      throw new HttpException(
        { statusCode: 500, message: 'Failed to create school. Check server logs for details.', error: message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  private async createInternal(createSchoolDto: CreateSchoolDto) {
    const {
      schoolName,
      country,
      state,
      city,
      domain,
      image,
      selectedFeatures,
      adminEmail,
      adsAdminEmail,
      tenure,
      filtersVisibility,
      skipSchoolAdmin,
    } = createSchoolDto;

    const hasAdsFeature = selectedFeatures.includes('ADS');
    const hasFiltersFeature = selectedFeatures.includes('FILTERS');

    if (skipSchoolAdmin) {
      if (hasAdsFeature) {
        throw new BadRequestException(
          'When managing with Master Admin only, create the school without the Ads feature first, or use the standard School Admin flow.',
        );
      }
    }

    if (hasFiltersFeature && !filtersVisibility) {
      throw new BadRequestException(
        'Filters visibility is required when the Filters feature is selected (before login, after login, or both).',
      );
    }
    if (!hasFiltersFeature && filtersVisibility) {
      throw new BadRequestException('Filters visibility can only be set when the Filters feature is selected.');
    }

    // When Ads feature is selected, Ads Admin email is required
    if (!skipSchoolAdmin && hasAdsFeature && (!adsAdminEmail || !adsAdminEmail.trim())) {
      throw new BadRequestException('Ads Admin email is required when the Ads feature is selected.');
    }

    // Validate state is provided for US
    if (country === 'US' && !state) {
      throw new BadRequestException('State is required for US schools');
    }

    const normalizedDomain = (domain || '').replace(/^@?\.?/, '').toLowerCase().trim();
    let normalizedAdminEmail: string | null = null;

    if (!skipSchoolAdmin) {
      if (!adminEmail?.trim()) {
        throw new BadRequestException('School Admin email is required unless you skip School Admin.');
      }
      const emailDomain = adminEmail.split('@')[1]?.toLowerCase().trim();
      if (!emailDomain || emailDomain !== normalizedDomain) {
        throw new BadRequestException(
          `Admin email domain (${emailDomain || 'invalid'}) must match the school domain (${domain})`,
        );
      }
      normalizedAdminEmail = this.platformUserService.normalizeEmail(adminEmail);

      const existingPlatformUser = await this.platformUserService.findByEmail(normalizedAdminEmail);
      if (existingPlatformUser) {
        const existingSchoolAdmin = await this.client.schoolAdmin.findFirst({
          where: { platformUserId: existingPlatformUser.id },
        });
        if (existingSchoolAdmin) {
          throw new BadRequestException('This User ID already has a School Admin role assigned.');
        }
      }
    }

    let adsPlatformUserId: string | null = null;
    if (!skipSchoolAdmin && hasAdsFeature && adsAdminEmail) {
      const normalizedAdsEmail = this.platformUserService.normalizeEmail(adsAdminEmail);
      const adsPlatformUser = await this.platformUserService.findByEmail(normalizedAdsEmail);
      if (adsPlatformUser) {
        const existingAdsAdmin = await this.client.adsAdmin.findFirst({
          where: { platformUserId: adsPlatformUser.id },
        });
        if (existingAdsAdmin) {
          throw new BadRequestException('This User ID already has an Ads Admin role assigned.');
        }
        adsPlatformUserId = adsPlatformUser.id;
      }
    }

    const features = await mapWithConcurrency(
      selectedFeatures,
      FEATURE_LOOKUP_CONCURRENCY,
      async (featureCode) => {
        const feature = await this.featuresService.findByCode(featureCode);
        if (!feature) {
          throw new BadRequestException(`Feature with code ${featureCode} not found`);
        }
        return feature;
      },
    );

    // Generate ref number
    const refNum = await this.generateRefNum();

    let tempPassword: string | null = null;
    let hashedPassword: string | null = null;
    if (!skipSchoolAdmin) {
      tempPassword = await this.generateTemporaryPassword();
      hashedPassword = await bcrypt.hash(tempPassword, 10);
    }

    let adsTempPassword: string | null = null;
    let hashedAdsPassword: string | null = null;
    if (!skipSchoolAdmin && hasAdsFeature && adsAdminEmail) {
      adsTempPassword = await this.generateTemporaryPassword();
      hashedAdsPassword = await bcrypt.hash(adsTempPassword, 10);
    }

    const adminName = !skipSchoolAdmin && adminEmail ? adminEmail.split('@')[0] || 'School Admin' : null;
    const adsAdminName = !skipSchoolAdmin && hasAdsFeature && adsAdminEmail ? adsAdminEmail.split('@')[0] || 'Ads Admin' : null;

    let result: {
      school: any;
      admin: any | null;
      tempPassword: string | null;
      features: any[];
      adsAdmin?: any;
      adsTempPassword?: string;
    };
    try {
      result = await this.prisma.$transaction(
        async (tx) => {
          // Build school data object - conditionally include domain/image
          const schoolData: any = {
          refNum,
          name: schoolName,
          country,
          state: country === 'US' ? state : null,
          city,
          tenure,
          isActive: true,
          filtersVisibility: hasFiltersFeature ? filtersVisibility : null,
        };

        if (domain) {
          schoolData.domain = domain;
        }
        if (image) {
          schoolData.image = image;
        }

        // Create school
        const school = await tx.school.create({
          data: schoolData,
        });

        let admin: any = null;
        if (!skipSchoolAdmin && normalizedAdminEmail && hashedPassword && adminName) {
          const schoolAdminPlatformUser = await this.platformUserService.findOrCreateByEmail(
            normalizedAdminEmail,
            tx,
          );
          admin = await (tx as any).schoolAdmin.create({
            data: {
              platformUserId: schoolAdminPlatformUser.id,
              name: adminName,
              email: schoolAdminPlatformUser.email,
              password: hashedPassword,
              schoolId: school.id,
              isActive: true,
            },
          });
        }

        // Create school-feature mappings
        await Promise.all(
          features.map((feature) =>
            tx.schoolFeature.create({
              data: {
                schoolId: school.id,
                featureId: feature.id,
                isEnabled: true,
              },
            }),
          ),
        );

        // If Ads feature: create Ads Admin for this school
        let adsAdmin: any = undefined;
        if (!skipSchoolAdmin && hasAdsFeature && adsAdminEmail && hashedAdsPassword) {
          const adsPlatformUser = await this.platformUserService.findOrCreateByEmail(
            this.platformUserService.normalizeEmail(adsAdminEmail),
            tx,
          );
          adsAdmin = await (tx as any).adsAdmin.create({
            data: {
              platformUserId: adsPlatformUser.id,
              name: adsAdminName!,
              email: adsPlatformUser.email,
              password: hashedAdsPassword,
              schoolId: school.id,
              isActive: true,
            },
          });
        }

        return {
          school,
          admin,
          tempPassword,
          features,
          ...(adsAdmin ? { adsAdmin, adsTempPassword: adsTempPassword! } : {}),
        };
        },
        { timeout: 60000, maxWait: 10000 },
      );
    } catch (error: any) {
      const errorMessage = error?.message || '';
      const errorCode = error?.code || '';

      // Missing columns on schools table (run add_school_domain_and_image.sql and add-school-fields.sql)
      if (
        errorMessage.includes("Unknown column") ||
        errorMessage.includes('column "domain"') ||
        errorMessage.includes('column "image"') ||
        errorCode === '42703'
      ) {
        console.error('[SchoolsService] Database schema mismatch:', errorMessage);
        throw new BadRequestException(
          'Database schema is missing columns. On the server run: ' +
          'ALTER TABLE schools ADD COLUMN country VARCHAR(255) NULL, ADD COLUMN state VARCHAR(50) NULL, ADD COLUMN tenure INT NULL; ' +
          'ALTER TABLE schools ADD COLUMN domain VARCHAR(255) NULL, ADD COLUMN image TEXT NULL; ' +
          'Or run prisma/migrations/add_school_domain_and_image.sql and add-school-fields.sql in phpMyAdmin.',
        );
      }

      // Table ads_admins missing (run migrations)
      if (errorMessage.includes('ads_admins') || errorMessage.includes('adsAdmin')) {
        console.error('[SchoolsService] ads_admins table missing or error:', errorMessage);
        throw new BadRequestException(
          'Ads admin table is missing. Run: npx prisma migrate deploy',
        );
      }

      // Unique constraint on ads admin email (e.g. same email in ads_admins)
      if (errorCode === 'P2002' && (errorMessage.includes('ads_admins') || errorMessage.includes('adsAdmin') || errorMessage.includes('email'))) {
        throw new BadRequestException('Ads Admin email is already in use by another Ads Admin.');
      }

      // Transaction timeout
      if (errorMessage.includes('Transaction') && errorMessage.includes('closed')) {
        console.error('[SchoolsService] Transaction timeout or closed:', errorMessage);
        throw new HttpException(
          { statusCode: 500, message: 'Create took too long. Please try again.', error: errorMessage },
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      console.error('[SchoolsService] Transaction error:', errorMessage, error?.stack);
      throw error;
    }

    let emailSent = false;
    let emailError: string | null = null;
    if (!skipSchoolAdmin && adminEmail && result.tempPassword) {
      const queued = this.deferredWork.enqueue('school_admin_onboarding_email', () =>
        this.emailService.sendOnboardingEmail(
          adminEmail,
          schoolName,
          refNum,
          result.tempPassword!,
          {
            country,
            state: country === 'US' ? state : undefined,
            city,
            tenure,
            features: features.map((f) => f.name),
          },
        ),
      );
      emailSent = queued;
      if (!queued) emailError = 'Email queue is full; notify admin manually.';
    }

    let adsEmailSent = false;
    let adsEmailError: string | null = null;
    if (result.adsAdmin && result.adsTempPassword && adsAdminEmail) {
      const queued = this.deferredWork.enqueue('ads_admin_onboarding_email', () =>
        this.emailService.sendAdsAdminOnboardingEmail(
          adsAdminEmail.trim(),
          adsAdminName!,
          schoolName,
          result.adsTempPassword!,
        ),
      );
      adsEmailSent = queued;
      if (!queued) adsEmailError = 'Email queue is full; notify ads admin manually.';
    }

    const credentials: Record<string, unknown> = {
      refNum,
      skipSchoolAdmin: !!skipSchoolAdmin,
      ...(skipSchoolAdmin
        ? {}
        : {
            tempPassword: result.tempPassword,
            adminEmail,
            schoolAdminEmailSent: emailSent,
            ...(emailError ? { schoolAdminEmailError: emailError } : {}),
          }),
    };
    if (result.adsAdmin && result.adsTempPassword && adsAdminEmail) {
      credentials.adsAdminEmail = adsAdminEmail.trim();
      credentials.adsTempPassword = result.adsTempPassword;
      credentials.adsAdminEmailSent = adsEmailSent;
      credentials.adsEmailSent = adsEmailSent; // frontend compatibility
      if (adsEmailError) credentials.adsAdminEmailError = adsEmailError;
      if (adsEmailError) credentials.adsEmailError = adsEmailError; // frontend compatibility
    }

    const hasAds = !!(result.adsAdmin && adsAdminEmail);
    let message: string;
    if (skipSchoolAdmin) {
      message =
        'School created successfully without a School Admin. Provision a school master admin to manage this school from the Master Admin portal.';
    } else if (emailSent && (!hasAds || adsEmailSent)) {
      message = hasAds
        ? 'School created successfully. Onboarding emails sent to School Admin and Ads Admin.'
        : 'School created successfully. Onboarding email sent to School Admin.';
    } else if (emailSent && !adsEmailSent) {
      message = `School created successfully. School Admin email sent. Ads Admin email could not be sent${adsEmailError ? `: ${adsEmailError}` : '.'}`;
    } else if (!emailSent && hasAds && adsEmailSent) {
      message = `School created successfully. Ads Admin email sent. School Admin email could not be sent${emailError ? `: ${emailError}` : '.'}`;
    } else {
      message = 'School created successfully, but onboarding email(s) could not be sent. Please check SMTP settings and credentials below.';
      if (emailError) message += ` School Admin: ${emailError}.`;
      if (adsEmailError) message += ` Ads Admin: ${adsEmailError}.`;
    }

    invalidateSchoolOverviewCache(result.school.id);

    return {
      school: {
        id: result.school.id,
        refNum: result.school.refNum,
        name: result.school.name,
        country: result.school.country,
        state: result.school.state,
        city: result.school.city,
        domain: (result.school as any).domain || null,
        image: (result.school as any).image || null,
        tenure: result.school.tenure,
        isActive: result.school.isActive,
        createdAt: result.school.createdAt,
      },
      admin: result.admin
        ? {
            id: result.admin.id,
            name: result.admin.name,
            email: result.admin.email,
            password: result.tempPassword,
          }
        : null,
      enabledFeatures: result.features.map((f) => ({
        code: f.code,
        name: f.name,
      })),
      emailSent,
      emailError,
      adsEmailSent: hasAds ? adsEmailSent : undefined,
      adsEmailError: hasAds && adsEmailError ? adsEmailError : undefined,
      credentials,
      message,
    };
  }

  async findAll() {
    try {
      const schools = await this.client.school.findMany({
        include: {
          admins: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              email: true,
              isActive: true,
              createdAt: true,
            },
          },
          features: {
            where: { isEnabled: true },
            include: {
              feature: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return schools.map((school) => ({
        id: school.id,
        refNum: school.refNum,
        name: school.name,
        country: school.country,
        state: school.state,
        city: school.city,
        tenure: school.tenure,
        isActive: school.isActive,
        enabledFeatures: school.features.map((sf) => ({
          code: sf.feature.code,
          name: sf.feature.name,
        })),
        admin: school.admins[0] || null,
        createdAt: school.createdAt,
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[SuperAdmin Schools] findAll error:', message, err);
      throw new HttpException(
        { statusCode: 500, message: 'Failed to load schools list' },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async findOne(id: string) {
    try {
      const school = await this.prisma.school.findUnique({
        where: { id },
        select: {
          id: true,
          refNum: true,
          name: true,
          country: true,
          state: true,
          city: true,
          tenure: true,
          isActive: true,
          filtersVisibility: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!school) {
        throw new NotFoundException(`School with ID ${id} not found`);
      }

      let admin: { id: string; name: string; email: string; isActive: boolean; createdAt: Date } | null = null;
      try {
        const admins = await this.prisma.schoolAdmin.findMany({
          where: { schoolId: id },
          take: 1,
          select: { id: true, name: true, email: true, isActive: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        });
        admin = admins[0] || null;
      } catch (e) {
        console.warn('[SuperAdmin Schools] findOne: could not load admins for school', id, e);
      }

      let enabledFeatures: Array<{ code: string; name: string }> = [];
      try {
        const schoolFeatures = await this.prisma.schoolFeature.findMany({
          where: { schoolId: id, isEnabled: true },
          select: { featureId: true },
        });
        for (const sf of schoolFeatures) {
          const feature = await this.prisma.feature.findUnique({
            where: { id: sf.featureId },
            select: { code: true, name: true },
          });
          if (feature) enabledFeatures.push({ code: feature.code, name: feature.name });
        }
      } catch (featErr) {
        console.warn('[SuperAdmin Schools] findOne: could not load features for school', id, featErr);
      }

      const hasAds = enabledFeatures.some((f) => f.code === 'ADS');
      let adsAdmin: { id: string; name: string; email: string; isActive: boolean } | null = null;
      if (hasAds) {
        try {
          const ads = await this.prisma.adsAdmin.findMany({
            where: { schoolId: id },
            take: 1,
            select: { id: true, name: true, email: true, isActive: true },
            orderBy: { createdAt: 'asc' },
          });
          adsAdmin = ads[0] || null;
        } catch (e) {
          console.warn('[SuperAdmin Schools] findOne: could not load adsAdmin for school', id, e);
        }
      }

      return {
        id: school.id,
        refNum: school.refNum,
        name: school.name,
        country: school.country,
        state: school.state,
        city: school.city,
        tenure: school.tenure,
        isActive: school.isActive,
        filtersVisibility: school.filtersVisibility,
        enabledFeatures,
        admin,
        adsAdmin,
        createdAt: school.createdAt,
        updatedAt: school.updatedAt,
      };
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      if (isFiltersSchemaDbError(err)) {
        throw new BadRequestException(
          'Database is missing the Filters column. Run: npx prisma migrate deploy (in backend), then restart the API.',
        );
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('[SuperAdmin Schools] findOne error:', message, err);
      throw new HttpException(
        { statusCode: 500, message: 'Failed to load school', error: message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async update(id: string, updateSchoolDto: UpdateSchoolDto) {
    try {
      return await this.updateSchool(id, updateSchoolDto);
    } catch (err) {
      if (
        err instanceof NotFoundException ||
        err instanceof BadRequestException ||
        err instanceof HttpException
      ) {
        throw err;
      }
      if (isFiltersSchemaDbError(err)) {
        throw new BadRequestException(
          'Database is missing the Filters column. Run: npx prisma migrate deploy (in backend), then restart the API.',
        );
      }
      const message = err instanceof Error ? err.message : String(err);
      console.error('[SuperAdmin Schools] update error:', message, err);
      throw new HttpException(
        { statusCode: 500, message: 'Failed to update school', error: message },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  private async updateSchool(id: string, updateSchoolDto: UpdateSchoolDto) {
    const school = await this.prisma.school.findUnique({
      where: { id },
    });

    if (!school) {
      throw new NotFoundException(`School with ID ${id} not found`);
    }

    const {
      schoolName,
      country,
      state,
      city,
      tenure,
      selectedFeatures,
      adminEmail,
      isActive,
      resetAdminPassword,
      filtersVisibility,
    } = updateSchoolDto;

    if (filtersVisibility !== undefined && selectedFeatures === undefined) {
      const enabled = await this.prisma.schoolFeature.findMany({
        where: { schoolId: id, isEnabled: true },
        include: { feature: { select: { code: true } } },
      });
      const hasFilters = enabled.some((sf) => sf.feature.code === 'FILTERS');
      if (filtersVisibility && !hasFilters) {
        throw new BadRequestException('Filters visibility can only be set when the Filters feature is enabled.');
      }
    }

    let resolvedFiltersVisibility = filtersVisibility;
    if (selectedFeatures !== undefined) {
      const willHaveFilters = selectedFeatures.includes('FILTERS');
      if (!willHaveFilters) {
        resolvedFiltersVisibility = null;
      } else if (resolvedFiltersVisibility === undefined) {
        const existing = await this.prisma.school.findUnique({
          where: { id },
          select: { filtersVisibility: true },
        });
        resolvedFiltersVisibility = existing?.filtersVisibility ?? 'BOTH';
      }
    }

    let featureMap: Map<string, { id: string; code: string; name: string }> | null = null;
    if (selectedFeatures !== undefined) {
      const allFeatures = await this.prisma.feature.findMany();
      featureMap = new Map(allFeatures.map((f) => [f.code, f]));
      for (const featureCode of selectedFeatures) {
        if (!featureMap.has(featureCode)) {
          throw new BadRequestException(
            `Feature "${featureCode}" is not available. Run database migrations and feature seed on the server.`,
          );
        }
      }
    }

    type FeatureChangeEmail = {
      addedFeatureNames: string[];
      removedFeatureNames: string[];
    };
    let featureChangeEmail: FeatureChangeEmail | null = null;

    await this.prisma.$transaction(
      async (tx) => {
      // Update school basic information
      const schoolUpdateData: any = {};
      if (schoolName !== undefined) schoolUpdateData.name = schoolName;
      if (country !== undefined) schoolUpdateData.country = country;
      if (state !== undefined) schoolUpdateData.state = state;
      if (city !== undefined) schoolUpdateData.city = city;
      if (tenure !== undefined) schoolUpdateData.tenure = tenure;
      if (isActive !== undefined) schoolUpdateData.isActive = isActive;
      if (resolvedFiltersVisibility !== undefined) {
        schoolUpdateData.filtersVisibility = resolvedFiltersVisibility;
      }

      if (Object.keys(schoolUpdateData).length > 0) {
        await tx.school.update({
          where: { id },
          data: schoolUpdateData,
        });
      }

      // Update features if provided
      if (selectedFeatures !== undefined && featureMap) {
        // Get current school features to track changes (tx client types may not infer include; assert result shape)
        type SchoolFeatureWithFeature = { featureId: string; isEnabled: boolean; feature: { code: string; name: string } };
        const currentSchoolFeatures = (await (tx as any).schoolFeature.findMany({
          where: { schoolId: id },
          include: { feature: true },
        })) as SchoolFeatureWithFeature[];

        // Get currently enabled feature codes for comparison
        const currentEnabledCodes = currentSchoolFeatures
          .filter((sf) => sf.isEnabled)
          .map((sf) => sf.feature.code);

        // Track changes for email
        const addedFeatureNames: string[] = [];
        const removedFeatureNames: string[] = [];

        // Process each requested feature - enable it
        for (const featureCode of selectedFeatures) {
          const feature = featureMap.get(featureCode)!;

          const existingFeature = currentSchoolFeatures.find(
            (sf) => sf.feature.code === featureCode
          );

          // Enable the feature (create if doesn't exist, update if disabled)
          await tx.schoolFeature.upsert({
            where: {
              schoolId_featureId: {
                schoolId: id,
                featureId: feature.id,
              },
            },
            update: { isEnabled: true },
            create: {
              schoolId: id,
              featureId: feature.id,
              isEnabled: true,
            },
          });

          // Track if this was newly enabled (wasn't enabled before)
          if (!currentEnabledCodes.includes(featureCode)) {
            addedFeatureNames.push(feature.name);
          }
        }

        // Disable features that are not in the requested list
        for (const schoolFeature of currentSchoolFeatures) {
          const featureCode = schoolFeature.feature.code;
          
          // If feature is currently enabled but not in requested list, disable it
          if (schoolFeature.isEnabled && !selectedFeatures.includes(featureCode)) {
            await tx.schoolFeature.updateMany({
              where: {
                schoolId: id,
                featureId: schoolFeature.featureId,
              },
              data: { isEnabled: false },
            });
            removedFeatureNames.push(schoolFeature.feature.name);
          }
        }

        const filtersStillEnabled = selectedFeatures.includes('FILTERS');
        if (!filtersStillEnabled) {
          await tx.school.update({
            where: { id },
            data: { filtersVisibility: null },
          });
        } else if (resolvedFiltersVisibility) {
          await tx.school.update({
            where: { id },
            data: { filtersVisibility: resolvedFiltersVisibility },
          });
        }

        if (addedFeatureNames.length > 0 || removedFeatureNames.length > 0) {
          featureChangeEmail = { addedFeatureNames, removedFeatureNames };
        }
      }

      // Update admin email if provided
      if (adminEmail) {
        const admin = await (tx as any).schoolAdmin.findFirst({
          where: { schoolId: id },
        });

        if (admin) {
          await this.platformUserService.updateEmail(
            admin.platformUserId,
            adminEmail,
            tx,
          );
        }
      }

      // Reset admin password if requested
      if (resetAdminPassword) {
        const admin = await (tx as any).schoolAdmin.findFirst({
          where: { schoolId: id },
        });

        if (admin) {
          const tempPassword = await this.generateTemporaryPassword();
          const hashedPassword = await bcrypt.hash(tempPassword, 10);

          await (tx as any).schoolAdmin.update({
            where: { id: admin.id },
            data: { password: hashedPassword },
          });

          // TODO: Send password reset email
          // await this.sendPasswordResetEmail(admin, tempPassword);
        }
      }
    },
      { maxWait: 10_000, timeout: 60_000 },
    );

    if (featureChangeEmail) {
      const admin = await this.prisma.schoolAdmin.findFirst({
        where: { schoolId: id },
      });
      if (admin) {
        const { addedFeatureNames, removedFeatureNames } = featureChangeEmail;
        this.emailService
          .sendFeatureUpdateEmail(
            admin.email,
            school.name,
            school.refNum,
            addedFeatureNames,
            removedFeatureNames,
          )
          .catch((error) => {
            console.error('[SchoolsService] Failed to send feature update email:', error);
          });
      }
    }

    invalidateSchoolOverviewCache(id);

    // Return updated school data after transaction completes
    return this.findOne(id);
  }

  async remove(id: string) {
    const school = await this.prisma.school.findUnique({
      where: { id },
    });

    if (!school) {
      throw new NotFoundException(`School with ID ${id} not found`);
    }

    // Delete school and all related data in dependency order (works even if DB FKs lack CASCADE)
    try {
      await this.prisma.$transaction(
        async (tx) => {
          const db = tx as any; // transactional client with full delegate access
        // 1) Event-related child tables (must delete before events)
        const eventIds = (await db.event.findMany({ where: { schoolId: id }, select: { id: true } })).map((e) => e.id);
        if (eventIds.length > 0) {
          await db.eventLike.deleteMany({ where: { eventId: { in: eventIds } } });
          await db.eventComment.deleteMany({ where: { eventId: { in: eventIds } } });
          await db.userSavedEvent.deleteMany({ where: { eventId: { in: eventIds } } });
        }
        // 2) BannerAd and SponsoredAd child tables (must delete before parent)
        const bannerAdIds = (await db.bannerAd.findMany({ where: { schoolId: id }, select: { id: true } })).map((b) => b.id);
        if (bannerAdIds.length > 0) {
          await db.bannerAdEvent.deleteMany({ where: { bannerAdId: { in: bannerAdIds } } });
        }
        const sponsoredAdIds = (await db.sponsoredAd.findMany({ where: { schoolId: id }, select: { id: true } })).map((s) => s.id);
        if (sponsoredAdIds.length > 0) {
          await db.sponsoredAdEvent.deleteMany({ where: { sponsoredAdId: { in: sponsoredAdIds } } });
        }
        // 3) Direct school-scoped data
        await db.userHelpQuery.deleteMany({ where: { schoolId: id } });
        await db.schoolSocialAccount.deleteMany({ where: { schoolId: id } });
        await db.upcomingPost.deleteMany({ where: { schoolId: id } });
        await db.bannerAd.deleteMany({ where: { schoolId: id } });
        await db.sponsoredAd.deleteMany({ where: { schoolId: id } });
        await db.user.deleteMany({ where: { schoolId: id } });
        await db.schoolFeature.deleteMany({ where: { schoolId: id } });
        await db.categoryAdminQuery.deleteMany({ where: { schoolId: id } });
        await db.schoolAdminToCategoryAdminQuery.deleteMany({ where: { schoolId: id } });
        await db.schoolAdminToSubCategoryAdminQuery.deleteMany({ where: { schoolId: id } });
        await db.subCategoryAdminToSchoolAdminQuery.deleteMany({ where: { schoolId: id } });
        await db.event.deleteMany({ where: { schoolId: id } });

      // 2) SubCategoryAdmins and their dependent rows (then CategoryAdmins)
      const subCatAdminIds = (await db.subCategoryAdmin.findMany({ where: { schoolId: id }, select: { id: true } })).map((a) => a.id);
      if (subCatAdminIds.length > 0) {
        await db.subCategoryAdminSubCategory.deleteMany({ where: { subCategoryAdminId: { in: subCatAdminIds } } });
        await db.subCategoryAdminPasswordResetOtp.deleteMany({ where: { subCategoryAdminId: { in: subCatAdminIds } } });
        await db.subCategoryAdminToSuperAdminQuery.deleteMany({ where: { subCategoryAdminId: { in: subCatAdminIds } } });
      }
      await db.subCategoryAdmin.deleteMany({ where: { schoolId: id } });

      const categoryAdminIds = (await db.categoryAdmin.findMany({ where: { schoolId: id }, select: { id: true } })).map((a) => a.id);
      if (categoryAdminIds.length > 0) {
        await db.categoryAdminCategory.deleteMany({ where: { categoryAdminId: { in: categoryAdminIds } } });
        await db.categoryAdminPasswordResetOtp.deleteMany({ where: { categoryAdminId: { in: categoryAdminIds } } });
        await db.categoryAdminToSubCategoryAdminQuery.deleteMany({ where: { categoryAdminId: { in: categoryAdminIds } } });
        await db.categoryAdminToSuperAdminQuery.deleteMany({ where: { categoryAdminId: { in: categoryAdminIds } } });
      }
      await db.categoryAdmin.deleteMany({ where: { schoolId: id } });

      // 3) Categories and subcategories (posts/news)
      const categoryIds = (await db.category.findMany({ where: { schoolId: id }, select: { id: true } })).map((c) => c.id);
      if (categoryIds.length > 0) {
        await db.subCategory.deleteMany({ where: { categoryId: { in: categoryIds } } });
      }
      await db.category.deleteMany({ where: { schoolId: id } });

      // 4) School admins and their dependent rows, then Ads admins
      const schoolAdminIds = (await db.schoolAdmin.findMany({ where: { schoolId: id }, select: { id: true } })).map((a) => a.id);
      if (schoolAdminIds.length > 0) {
        await db.query.deleteMany({ where: { schoolAdminId: { in: schoolAdminIds } } });
        await db.passwordResetOtp.deleteMany({ where: { schoolAdminId: { in: schoolAdminIds } } });
      }
      await db.schoolAdmin.deleteMany({ where: { schoolId: id } });

      const adsAdminIds = (await db.adsAdmin.findMany({ where: { schoolId: id }, select: { id: true } })).map((a) => a.id);
      if (adsAdminIds.length > 0) {
        await db.adsAdminPasswordResetOtp.deleteMany({ where: { adsAdminId: { in: adsAdminIds } } });
      }
      await db.adsAdmin.deleteMany({ where: { schoolId: id } });

      // 5) School
      await db.school.delete({ where: { id } });
        },
        { timeout: 60000, maxWait: 10000 },
      );
    } catch (err: any) {
      const message = err?.message || String(err);
      const cause = err?.cause?.message ?? err?.meta?.cause ?? '';
      console.error('[SchoolsService] remove error:', message, cause || err);
      throw new HttpException(
        message.includes('Foreign key') || message.includes('foreign key') || message.includes('a foreign key')
          ? 'Cannot delete school: related data could not be removed. You may need to remove linked records first.'
          : `Failed to delete school: ${message}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    invalidateSchoolOverviewCache(id);
    return { message: 'School deleted successfully' };
  }

  async sendEmailToSchool(schoolId: string, emailType: string) {
    const school = await this.client.school.findUnique({
      where: { id: schoolId },
      include: {
        admins: {
          where: { isActive: true },
          take: 1,
        },
        features: {
          where: { isEnabled: true },
          include: {
            feature: true,
          },
        },
      },
    });

    if (!school) {
      throw new NotFoundException(`School with ID ${schoolId} not found`);
    }

    const admin = school.admins[0];
    if (!admin) {
      throw new NotFoundException('No active admin found for this school');
    }

    const enabledFeatures = school.features.map((sf) => sf.feature.name);

    switch (emailType) {
      case 'complete_info':
        await this.emailService.sendCompleteSchoolInfo(
          admin.email,
          school.name,
          school.refNum,
          {
            country: school.country || undefined,
            state: school.state || undefined,
            city: school.city,
            tenure: school.tenure || undefined,
            features: enabledFeatures,
            adminName: admin.name,
            adminEmail: admin.email,
          },
        );
        break;

      case 'features_selected':
        await this.emailService.sendFeaturesSelected(
          admin.email,
          school.name,
          school.refNum,
          enabledFeatures,
        );
        break;

      case 'tenure_ends_soon':
        if (!school.tenure) {
          throw new BadRequestException('School does not have a tenure set');
        }
        // Calculate remaining months (simplified - you might want to track start date)
        const remainingMonths = Math.max(0, school.tenure - 1);
        await this.emailService.sendTenureEndsSoon(
          admin.email,
          school.name,
          school.refNum,
          school.tenure,
          remainingMonths,
        );
        break;

      case 'refnum':
        await this.emailService.sendRefNum(
          admin.email,
          school.name,
          school.refNum,
        );
        break;

      default:
        throw new BadRequestException(`Invalid email type: ${emailType}`);
    }

    return { message: 'Email sent successfully' };
  }
}
