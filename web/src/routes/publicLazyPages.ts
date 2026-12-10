import { lazyDefault, lazyNamed } from './lazyPortalPage';

/** Secondary public routes — not loaded on the `/` events feed. */
export const Home = lazyNamed(() => import('../pages/Home'), 'Home');
export const Contact = lazyNamed(() => import('../pages/Contact'), 'Contact');
export const PrivacyPolicy = lazyNamed(() => import('../pages/PrivacyPolicy'), 'PrivacyPolicy');
export const TermsOfService = lazyNamed(() => import('../pages/TermsOfService'), 'TermsOfService');
export const FAQs = lazyNamed(() => import('../pages/FAQs'), 'FAQs');
export const Register = lazyNamed(() => import('../pages/Register'), 'Register');
export const UpdateVerificationDoc = lazyNamed(
  () => import('../pages/UpdateVerificationDoc'),
  'UpdateVerificationDoc',
);
export const VerifyApproval = lazyNamed(() => import('../pages/VerifyApproval'), 'VerifyApproval');
export const PublicBlogs = lazyNamed(() => import('../pages/PublicBlogs'), 'PublicBlogs');
export const PublicBlogDetail = lazyNamed(() => import('../pages/PublicBlogDetail'), 'PublicBlogDetail');
export const PublicUniversities = lazyNamed(() => import('../pages/PublicUniversities'), 'PublicUniversities');
export const PublicUniversityEvents = lazyNamed(
  () => import('../pages/PublicUniversityEvents'),
  'PublicUniversityEvents',
);
export const PublicAllUniversityEvents = lazyNamed(
  () => import('../pages/PublicAllUniversityEvents'),
  'PublicAllUniversityEvents',
);
export const SavedItems = lazyNamed(() => import('../pages/SavedItems'), 'SavedItems');
export const Notifications = lazyNamed(() => import('../pages/Notifications'), 'Notifications');
export const Messages = lazyDefault(() => import('../pages/Messages'));
export const AccountProfile = lazyNamed(() => import('../pages/AccountProfile'), 'AccountProfile');
export const EditProfile = lazyNamed(() => import('../pages/EditProfile'), 'EditProfile');
export const ViewProfile = lazyNamed(() => import('../pages/ViewProfile'), 'ViewProfile');