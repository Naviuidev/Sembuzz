import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  MASTER_ADMIN_PORTAL_SECTION_OPTIONS,
  type MasterAdminPortalSectionId,
} from '../../constants/masterAdminPortalSections';
import { masterAdminCategoriesService } from '../../services/master-admin-categories.service';
import {
  clearContentBundle,
  contentBundleIsActive,
  ensureContentBundleSections,
  type SchoolMasterAdminPortalAccessValue,
} from '../../utils/schoolMasterAdminPortalAccess';

export type MasterAdminPortalAccessPickerProps = {
  schoolId: string;
  value: SchoolMasterAdminPortalAccessValue;
  onChange: (value: SchoolMasterAdminPortalAccessValue) => void;
  inlineError?: string | null;
};

export function MasterAdminPortalAccessPicker({
  schoolId,
  value,
  onChange,
  inlineError,
}: MasterAdminPortalAccessPickerProps) {
  const bundleActive = contentBundleIsActive(value);
  const categoriesSectionOn = value.sections.includes('categories');
  const subcategoriesSectionOn = value.sections.includes('subcategories');
  const scopePickerVisible = categoriesSectionOn || subcategoriesSectionOn || bundleActive;

  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ['master-admin', 'categories', schoolId, 'portal-access'],
    queryFn: () => masterAdminCategoriesService.list(schoolId),
    enabled: !!schoolId && scopePickerVisible,
    staleTime: 60_000,
  });

  const selectedCategorySet = useMemo(() => new Set(value.categoryIds), [value.categoryIds]);

  const toggleSection = (id: MasterAdminPortalSectionId) => {
    const has = value.sections.includes(id);
    if (has) {
      if (id === 'posts' || id === 'categories' || id === 'subcategories') {
        onChange(clearContentBundle(value));
        return;
      }
      onChange({
        ...value,
        sections: value.sections.filter((s) => s !== id),
      });
      return;
    }

    let nextSections = [...value.sections, id];
    if (id === 'posts' || id === 'categories' || id === 'subcategories') {
      nextSections = ensureContentBundleSections(nextSections);
    }
    onChange({ ...value, sections: nextSections });
  };

  const toggleCategory = (categoryId: string) => {
    const isOn = value.categoryIds.includes(categoryId);
    let categoryIds: string[];
    let subCategoryIds = value.subCategoryIds;

    if (isOn) {
      categoryIds = value.categoryIds.filter((id) => id !== categoryId);
      const cat = categories.find((c) => c.id === categoryId);
      const subIds = new Set((cat?.subcategories ?? []).map((s) => s.id));
      subCategoryIds = value.subCategoryIds.filter((id) => !subIds.has(id));
    } else {
      categoryIds = [...value.categoryIds, categoryId];
    }

    onChange({
      sections: ensureContentBundleSections(value.sections),
      categoryIds,
      subCategoryIds,
    });
  };

  const toggleSubCategory = (categoryId: string, subCategoryId: string) => {
    const isOn = value.subCategoryIds.includes(subCategoryId);
    let subCategoryIds: string[];
    let categoryIds = value.categoryIds;

    if (isOn) {
      subCategoryIds = value.subCategoryIds.filter((id) => id !== subCategoryId);
    } else {
      subCategoryIds = [...value.subCategoryIds, subCategoryId];
      if (!categoryIds.includes(categoryId)) {
        categoryIds = [...categoryIds, categoryId];
      }
    }

    onChange({
      sections: ensureContentBundleSections(value.sections),
      categoryIds,
      subCategoryIds,
    });
  };

  const linkedNoteIndex = useMemo(() => {
    if (!bundleActive) return -1;
    return MASTER_ADMIN_PORTAL_SECTION_OPTIONS.findIndex(
      (o) => o.id === 'posts' || o.id === 'categories' || o.id === 'subcategories',
    );
  }, [bundleActive]);

  return (
    <div className="master-admin-portal-access">
      <p className="admin-form-hint mb-0">
        Choose which master admin sidebar areas this user can open (for this school only).
      </p>

      {inlineError ? (
        <div className="admin-login-error mb-0" role="alert">
          {inlineError}
        </div>
      ) : null}

      <div className="master-admin-portal-access__sections d-flex flex-column">
        {MASTER_ADMIN_PORTAL_SECTION_OPTIONS.map((opt, index) => {
          const showLinkedNote = bundleActive && index === linkedNoteIndex;

          return (
            <div key={opt.id} className="master-admin-portal-access__section-item">
              <label className="master-admin-portal-access__section-row">
                <input
                  type="checkbox"
                  checked={value.sections.includes(opt.id)}
                  onChange={() => toggleSection(opt.id)}
                />
                <i className={`bi ${opt.icon}`} aria-hidden />
                {opt.label}
              </label>

              {showLinkedNote ? (
                <p className="master-admin-portal-access__bundle-note" role="note">
                  <strong>Posts, categories, and subcategories are linked.</strong>{' '}
                  Enabling any one requires all three, plus specific category and subcategory choices below.
                </p>
              ) : null}

              {opt.id === 'categories' && categoriesSectionOn ? (
                <div
                  className="master-admin-portal-access__accordion"
                  role="region"
                  aria-label="Choose categories"
                >
                  <p className="admin-form-hint mb-2">Select categories this user can manage.</p>
                  {categoriesLoading ? (
                    <p className="admin-form-hint mb-0">Loading categories…</p>
                  ) : categories.length === 0 ? (
                    <p className="admin-form-hint mb-0">No categories in this school yet.</p>
                  ) : (
                    <ul className="master-admin-portal-access__check-list list-unstyled mb-0">
                      {categories.map((cat) => (
                        <li key={cat.id}>
                          <label className="master-admin-portal-access__section-row">
                            <input
                              type="checkbox"
                              checked={selectedCategorySet.has(cat.id)}
                              onChange={() => toggleCategory(cat.id)}
                            />
                            {cat.name}
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}

              {opt.id === 'subcategories' && subcategoriesSectionOn ? (
                <div
                  className="master-admin-portal-access__accordion"
                  role="region"
                  aria-label="Choose subcategories"
                >
                  <p className="admin-form-hint mb-2">
                    Select subcategories. Post access applies only within these choices.
                  </p>
                  {categoriesLoading ? (
                    <p className="admin-form-hint mb-0">Loading…</p>
                  ) : value.categoryIds.length === 0 ? (
                    <p className="admin-form-hint mb-0">Select at least one category above first.</p>
                  ) : (
                    <ul className="master-admin-portal-access__sub-list list-unstyled mb-0">
                      {categories
                        .filter((c) => selectedCategorySet.has(c.id))
                        .map((cat) => (
                          <li key={cat.id} className="master-admin-portal-access__sub-group">
                            <p className="master-admin-portal-access__sub-group-title mb-1">{cat.name}</p>
                            {(cat.subcategories ?? []).length === 0 ? (
                              <p className="admin-form-hint mb-2">No subcategories.</p>
                            ) : (
                              <ul className="master-admin-portal-access__check-list list-unstyled mb-2">
                                {(cat.subcategories ?? []).map((sub) => (
                                  <li key={sub.id}>
                                    <label className="master-admin-portal-access__section-row">
                                      <input
                                        type="checkbox"
                                        checked={value.subCategoryIds.includes(sub.id)}
                                        onChange={() => toggleSubCategory(cat.id, sub.id)}
                                      />
                                      {sub.name}
                                    </label>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}