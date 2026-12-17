import type { AdminPortalKey } from './adminPortalTheme';

export const ADMIN_LOGIN_HERO_CONFIG: Record<
  AdminPortalKey,
  {
    heroGreeting: string;
    heroSubtitle: string;
  }
> = {
  super: {
    heroGreeting: 'Hello, Super Admin! 👋',
    heroSubtitle:
      'Manage schools, features, and platform settings from one secure place. Stay in control without the busywork.',
  },
  school: {
    heroGreeting: 'Hello, School Admin! 👋',
    heroSubtitle:
      'Run your school portal, categories, and student experience with tools built for campus teams.',
  },
  category: {
    heroGreeting: 'Hello, Category Admin! 👋',
    heroSubtitle:
      'Review news, manage subcategories, and keep your category feed accurate and on time.',
  },
  subcategory: {
    heroGreeting: 'Hello, Subcategory Admin! 👋',
    heroSubtitle:
      'Publish and approve news for your subcategory with a clear, focused workflow.',
  },
  ads: {
    heroGreeting: 'Hello, Ads Admin! 👋',
    heroSubtitle:
      'Create banner and sponsored placements that reach students when it matters most.',
  },
  external: {
    heroGreeting: 'Hello, External Admin! 👋',
    heroSubtitle:
      'Manage platform-wide external categories and content outside the school hierarchy.',
  },
  master: {
    heroGreeting: 'Hello, Master Admin! 👋',
    heroSubtitle:
      'Operate across schools from one console — posts, ads, and school data when dedicated admins are not available.',
  },
  dataFetch: {
    heroGreeting: 'Hello, Data Fetch Admin! 👋',
    heroSubtitle:
      'Pull university event sources, run syncs, and keep the public university feed up to date.',
  },
};

export type AdminLoginHeroVariant = keyof typeof ADMIN_LOGIN_HERO_CONFIG;