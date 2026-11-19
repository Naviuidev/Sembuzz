import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MasterAdminLayout } from '../components/MasterAdminLayout';
import { ADMIN_PORTAL_ACCENTS } from '../constants/adminPortalTheme';
import { masterAdminSchoolsService } from '../services/master-admin-schools.service';
import { masterAdminCategoriesService } from '../services/master-admin-categories.service';
import type { Category, SubCategory } from '../services/categories.service';

type Phase = 'browse' | 'create' | 'edit';

type SubRow = SubCategory & { categoryName: string; categoryId: string };

function categoriesQueryKey(schoolId: string) {
  return ['master-admin', 'categories', schoolId] as const;
}

function mutationErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'response' in error) {
    const msg = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
    if (typeof msg === 'string') return msg;
  }
  return fallback;
}

export function MasterAdminSubcategoriesPage() {
  const panelStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.master } as CSSProperties;
  const queryClient = useQueryClient();

  const [selectedSchoolId, setSelectedSchoolId] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [phase, setPhase] = useState<Phase>('browse');
  const [composerSchoolId, setComposerSchoolId] = useState('');
  const [createCategoryId, setCreateCategoryId] = useState('');
  const [createName, setCreateName] = useState('');
  const [editingSub, setEditingSub] = useState<SubRow | null>(null);
  const [editName, setEditName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const { data: schools = [], isLoading: schoolsLoading } = useQuery({
    queryKey: ['master-admin', 'schools'],
    queryFn: () => masterAdminSchoolsService.list(),
  });

  const schoolOptions = useMemo(() => schools.filter((s) => s.isActive), [schools]);
  const selectedSchool = schoolOptions.find((s) => s.id === selectedSchoolId);
  const composerSchool = schoolOptions.find((s) => s.id === composerSchoolId);

  const { data: categories = [], isLoading, isError } = useQuery({
    queryKey: categoriesQueryKey(selectedSchoolId),
    queryFn: () => masterAdminCategoriesService.list(selectedSchoolId),
    enabled: Boolean(selectedSchoolId),
  });

  const { data: composerCategories = [] } = useQuery({
    queryKey: categoriesQueryKey(composerSchoolId),
    queryFn: () => masterAdminCategoriesService.list(composerSchoolId),
    enabled: Boolean(composerSchoolId) && phase === 'create',
  });

  const subRows: SubRow[] = useMemo(
    () =>
      categories.flatMap((cat: Category) =>
        (cat.subcategories ?? []).map((sub) => ({
          ...sub,
          categoryName: cat.name,
          categoryId: cat.id,
        })),
      ),
    [categories],
  );

  const visibleRows = useMemo(() => {
    if (!filterCategoryId) return subRows;
    return subRows.filter((r) => r.categoryId === filterCategoryId);
  }, [subRows, filterCategoryId]);

  const invalidate = (schoolId: string) => {
    void queryClient.invalidateQueries({ queryKey: categoriesQueryKey(schoolId) });
  };

  const createMutation = useMutation({
    mutationFn: (payload: { schoolId: string; categoryId: string; name: string }) =>
      masterAdminCategoriesService.createSubCategory(payload.schoolId, {
        categoryId: payload.categoryId,
        name: payload.name,
      }),
    onSuccess: (_data, vars) => {
      setSelectedSchoolId(vars.schoolId);
      invalidate(vars.schoolId);
      setPhase('browse');
      setCreateName('');
      setCreateCategoryId('');
      setComposerSchoolId('');
      setFormError(null);
    },
    onError: (err: unknown) => {
      setFormError(mutationErrorMessage(err, 'Could not create subcategory.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      masterAdminCategoriesService.updateSubCategory(selectedSchoolId, id, { name }),
    onSuccess: () => {
      invalidate(selectedSchoolId);
      setPhase('browse');
      setEditingSub(null);
      setEditName('');
    },
    onError: (err: unknown) => {
      setFormError(mutationErrorMessage(err, 'Could not update subcategory.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => masterAdminCategoriesService.deleteSubCategory(selectedSchoolId, id),
    onSuccess: () => {
      invalidate(selectedSchoolId);
      setPhase('browse');
      setEditingSub(null);
    },
  });

  const startCreate = () => {
    setComposerSchoolId(selectedSchoolId);
    setCreateCategoryId(filterCategoryId || '');
    setPhase('create');
    setEditingSub(null);
    setFormError(null);
  };

  const startEdit = (row: SubRow) => {
    setEditingSub(row);
    setEditName(row.name);
    setPhase('edit');
    setFormError(null);
  };

  const exitComposer = () => {
    setPhase('browse');
    setEditingSub(null);
    setCreateName('');
    setCreateCategoryId('');
    setComposerSchoolId('');
    setFormError(null);
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (!composerSchoolId) {
      setFormError('Select a school.');
      return;
    }
    if (!createCategoryId) {
      setFormError('Select a parent category.');
      return;
    }
    const trimmed = createName.trim();
    if (!trimmed) {
      setFormError('Enter a subcategory name.');
      return;
    }
    createMutation.mutate({
      schoolId: composerSchoolId,
      categoryId: createCategoryId,
      name: trimmed,
    });
  };

  const handleSaveEdit = () => {
    if (!editingSub || !editName.trim()) return;
    updateMutation.mutate({ id: editingSub.id, name: editName.trim() });
  };

  const isComposer = phase === 'create' || phase === 'edit';

  return (
    <MasterAdminLayout>
      <div className="admin-posts-page master-admin-posts-hub">
        <header className="admin-page-header master-admin-posts-page__header" style={panelStyle}>
          <div className="master-admin-posts-page__header-row">
            <div>
              <h1 className="admin-page-title mb-1">Subcategories</h1>
              <p className="admin-page-subtitle mb-0">
                Create subcategories under a parent category, or pick a school below to browse and edit.
              </p>
            </div>
            {!isComposer ? (
              <button type="button" className="admin-btn-primary" onClick={startCreate}>
                <i className="bi bi-plus-lg me-2" aria-hidden />
                Create subcategory
              </button>
            ) : null}
          </div>
          {selectedSchool && phase === 'browse' ? (
            <p className="admin-form-hint mb-0 mt-2">
              Viewing: <strong>{selectedSchool.name}</strong>
            </p>
          ) : null}
          {composerSchool && phase === 'create' ? (
            <p className="admin-form-hint mb-0 mt-2">
              Creating for: <strong>{composerSchool.name}</strong>
            </p>
          ) : null}
        </header>

        {phase === 'browse' ? (
          <section className="admin-panel master-admin-posts-school-filter" style={panelStyle}>
            <div className="admin-panel__body">
              <label className="admin-form-label" htmlFor="ma-sub-filter-school">
                Select school
              </label>
              <select
                id="ma-sub-filter-school"
                className="form-select admin-form-control master-admin-posts-school-filter__select"
                value={selectedSchoolId}
                onChange={(e) => {
                  setSelectedSchoolId(e.target.value);
                  setFilterCategoryId('');
                }}
                disabled={schoolsLoading}
              >
                <option value="">Choose school…</option>
                {schoolOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {selectedSchoolId ? (
                <>
                  <label className="admin-form-label mt-3" htmlFor="ma-sub-filter-category">
                    Parent category
                  </label>
                  <select
                    id="ma-sub-filter-category"
                    className="form-select admin-form-control master-admin-posts-school-filter__select"
                    value={filterCategoryId}
                    onChange={(e) => setFilterCategoryId(e.target.value)}
                    disabled={isLoading || categories.length === 0}
                  >
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}
            </div>
          </section>
        ) : null}

        {phase === 'create' ? (
          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__header d-flex justify-content-between align-items-center">
              <h2 className="admin-panel__title mb-0">New subcategory</h2>
              <button type="button" className="admin-btn-secondary admin-btn-sm" onClick={exitComposer}>
                Cancel
              </button>
            </div>
            <div className="admin-panel__body">
              {formError ? (
                <div className="admin-login-error mb-3" role="alert">
                  {formError}
                </div>
              ) : null}
              <form className="admin-form" onSubmit={handleCreate}>
                <div className="mb-3">
                  <label className="admin-form-label" htmlFor="ma-create-sub-school">
                    Select school *
                  </label>
                  <select
                    id="ma-create-sub-school"
                    className="form-select admin-form-control master-admin-posts-school-filter__select"
                    value={composerSchoolId}
                    onChange={(e) => {
                      setComposerSchoolId(e.target.value);
                      setCreateCategoryId('');
                    }}
                    disabled={schoolsLoading}
                    required
                  >
                    <option value="">Choose school…</option>
                    {schoolOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mb-3">
                  <label className="admin-form-label" htmlFor="ma-create-sub-category">
                    Parent category *
                  </label>
                  <select
                    id="ma-create-sub-category"
                    className="form-select admin-form-control master-admin-posts-school-filter__select"
                    value={createCategoryId}
                    onChange={(e) => setCreateCategoryId(e.target.value)}
                    disabled={!composerSchoolId || composerCategories.length === 0}
                    required
                  >
                    <option value="">Choose category…</option>
                    {composerCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <p className="admin-form-hint mb-0 mt-1">
                    Each subcategory must belong to one category.
                    {composerSchoolId && composerCategories.length === 0 ? (
                      <>
                        {' '}
                        <Link to="/master-admin/categories">Create a category</Link> first.
                      </>
                    ) : null}
                  </p>
                </div>
                <label className="admin-form-label" htmlFor="ma-new-sub-name">
                  Subcategory name *
                </label>
                <input
                  id="ma-new-sub-name"
                  className="form-control admin-form-control master-admin-posts-school-filter__field mb-3"
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  required
                  disabled={!createCategoryId}
                />
                <button
                  type="submit"
                  className="admin-btn-primary"
                  disabled={createMutation.isPending || !composerSchoolId || !createCategoryId}
                >
                  {createMutation.isPending ? 'Creating…' : 'Create subcategory'}
                </button>
              </form>
            </div>
          </section>
        ) : null}

        {phase === 'edit' && editingSub ? (
          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__header d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <h2 className="admin-panel__title mb-0">Edit subcategory</h2>
                <p className="admin-form-hint mb-0 mt-1">
                  Parent: <strong>{editingSub.categoryName}</strong>
                </p>
              </div>
              <button type="button" className="admin-btn-secondary admin-btn-sm" onClick={exitComposer}>
                Cancel
              </button>
            </div>
            <div className="admin-panel__body">
              {formError ? (
                <div className="admin-login-error mb-3" role="alert">
                  {formError}
                </div>
              ) : null}
              <label className="admin-form-label" htmlFor="ma-edit-sub-name">
                Subcategory name
              </label>
              <input
                id="ma-edit-sub-name"
                className="form-control admin-form-control master-admin-posts-school-filter__field mb-3"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <div className="d-flex flex-wrap gap-2 justify-content-between">
                <button
                  type="button"
                  className="admin-btn-danger"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete subcategory "${editingSub.name}"?`)) {
                      deleteMutation.mutate(editingSub.id);
                    }
                  }}
                >
                  Delete
                </button>
                <button
                  type="button"
                  className="admin-btn-primary"
                  disabled={updateMutation.isPending || !editName.trim()}
                  onClick={handleSaveEdit}
                >
                  {updateMutation.isPending ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </div>
          </section>
        ) : null}

        {selectedSchoolId && phase === 'browse' ? (
          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__body">
              {isLoading ? (
                <p className="master-admin-detail-muted mb-0">Loading subcategories…</p>
              ) : isError ? (
                <p className="master-admin-detail-muted mb-0">Could not load subcategories.</p>
              ) : visibleRows.length === 0 ? (
                <p className="master-admin-detail-muted mb-0">
                  {categories.length === 0
                    ? 'No categories yet — add categories before creating subcategories.'
                    : subRows.length === 0
                      ? 'No subcategories yet. Use Create subcategory to add one under a category.'
                      : 'No subcategories match this filter.'}
                </p>
              ) : (
                <div className="admin-table-wrap master-admin-school-table-wrap master-admin-school-table-wrap--posts">
                  <table className="admin-table master-admin-school-table master-admin-posts-table">
                    <thead>
                      <tr>
                        <th>Subcategory</th>
                        <th>Parent category</th>
                        <th className="text-end master-admin-posts-table__col-actions">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleRows.map((row) => (
                        <tr key={row.id}>
                          <td>
                            <span className="admin-table__strong">{row.name}</span>
                          </td>
                          <td>
                            <span className="master-admin-table-parent-chip">{row.categoryName}</span>
                          </td>
                          <td className="text-end master-admin-posts-table__col-actions">
                            <div className="admin-table-actions justify-content-end">
                              <button
                                type="button"
                                className="admin-icon-btn admin-icon-btn--edit"
                                title={`Edit ${row.name}`}
                                aria-label={`Edit ${row.name}`}
                                onClick={() => startEdit(row)}
                              >
                                <i className="bi bi-pencil" aria-hidden />
                              </button>
                              <button
                                type="button"
                                className="admin-icon-btn admin-icon-btn--danger"
                                title={`Delete ${row.name}`}
                                aria-label={`Delete ${row.name}`}
                                onClick={() => {
                                  if (window.confirm(`Delete subcategory "${row.name}"?`)) {
                                    deleteMutation.mutate(row.id);
                                  }
                                }}
                              >
                                <i className="bi bi-trash" aria-hidden />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        ) : null}

        {phase === 'browse' && !selectedSchoolId ? (
          <section className="admin-panel" style={panelStyle}>
            <div className="admin-panel__body">
              <p className="master-admin-detail-muted mb-0">
                Select a school to see subcategories, or click <strong>Create subcategory</strong> to assign a
                new one to a category.
              </p>
            </div>
          </section>
        ) : null}
      </div>
    </MasterAdminLayout>
  );
}