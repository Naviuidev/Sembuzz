import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ADMIN_PORTAL_ACCENTS } from '../../constants/adminPortalTheme';
import { MasterAdminPortalAccessPicker } from '../masterAdmin/MasterAdminPortalAccessPicker';
import {
  buildProvisionPortalAccessPayload,
  type SchoolMasterAdminPortalAccessValue,
  validateSchoolMasterAdminPortalAccess,
} from '../../utils/schoolMasterAdminPortalAccess';
import { masterAdminSectionsForSchoolFeatureCodes } from '../../utils/masterAdminSectionsForSchool';
import { superAdminSchoolMasterAdminService } from '../../services/super-admin-school-master-admin.service';
import { getApiErrorMessage } from '../../utils/apiError';

type WizardStep = 'profile' | 'email' | 'school' | 'config';

const STEP_ORDER: WizardStep[] = ['profile', 'email', 'school', 'config'];

const STEP_LABELS: Record<WizardStep, string> = {
  profile: 'Profile',
  email: 'Email',
  school: 'School',
  config: 'Access',
};

export type SuperAdminSchoolMasterAdminWizardProps = {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  school: {
    id: string;
    name: string;
    refNum: string;
    image?: string | null;
  };
  enabledFeatureCodes: string[];
};

export function SuperAdminSchoolMasterAdminWizard({
  open,
  onClose,
  onSuccess,
  school,
  enabledFeatureCodes,
}: SuperAdminSchoolMasterAdminWizardProps) {
  const panelStyle = { '--admin-accent': ADMIN_PORTAL_ACCENTS.super } as CSSProperties;
  const [step, setStep] = useState<WizardStep>('profile');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [portalAccess, setPortalAccess] = useState<SchoolMasterAdminPortalAccessValue>({
    sections: [],
    categoryIds: [],
    subCategoryIds: [],
  });
  const [error, setError] = useState<string | null>(null);

  const defaultSections = useMemo(
    () => masterAdminSectionsForSchoolFeatureCodes(enabledFeatureCodes),
    [enabledFeatureCodes],
  );

  useEffect(() => {
    if (open) {
      setStep('profile');
      setFirstName('');
      setLastName('');
      setEmail('');
      setPortalAccess({ sections: defaultSections, categoryIds: [], subCategoryIds: [] });
      setError(null);
    }
  }, [open, defaultSections, school.id]);

  const provisionMutation = useMutation({
    mutationFn: () => {
      const accessPayload = buildProvisionPortalAccessPayload(portalAccess);
      return superAdminSchoolMasterAdminService.provision(school.id, {
        accessMethod: 'email',
        email: email.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        ...accessPayload,
      });
    },
    onSuccess: () => {
      onSuccess?.();
      onClose();
    },
    onError: (err: unknown) => {
      setError(getApiErrorMessage(err, 'Could not provision master admin access.'));
    },
  });

  const handleProcessConfig = () => {
    const validation = validateSchoolMasterAdminPortalAccess(portalAccess);
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    provisionMutation.mutate();
  };

  const stepIndex = STEP_ORDER.indexOf(step);

  if (!open) return null;

  return (
    <div className="admin-modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="admin-modal admin-modal--wide sa-school-master-admin-wizard master-admin-access-wizard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sa-ma-wizard-title"
        onClick={(e) => e.stopPropagation()}
        style={panelStyle}
      >
        <div className="admin-modal__header">
          <h2 id="sa-ma-wizard-title" className="admin-modal__title">
            Manage school with Master admin
          </h2>
          <button type="button" className="admin-modal__close" aria-label="Close" onClick={onClose}>
            <i className="bi bi-x-lg" aria-hidden />
          </button>
        </div>

        <nav
          className="sa-school-master-admin-wizard__steps d-flex flex-wrap"
          aria-label="Wizard steps"
        >
          {STEP_ORDER.map((key, i) => (
            <span
              key={key}
              className={`admin-pill admin-pill--neutral mb-0${i === stepIndex ? ' admin-pill--accent' : ''}`}
            >
              {i + 1}. {STEP_LABELS[key]}
            </span>
          ))}
        </nav>

        <div className="admin-modal__body sa-school-master-admin-wizard__body">
          {error ? (
            <div className="alert alert-danger py-2 mb-0" role="alert">
              {error}
            </div>
          ) : null}

          {step === 'profile' ? (
            <div className="sa-school-master-admin-wizard__step">
              <p className="admin-form-hint mb-0">
                Enter the name for the school master admin who will use the Master Admin portal.
              </p>
              <div className="row g-3">
                <div className="col-md-6">
                  <label className="admin-form-label" htmlFor="sa-ma-first">
                    First name
                  </label>
                  <input
                    id="sa-ma-first"
                    className="form-control"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    autoComplete="given-name"
                  />
                </div>
                <div className="col-md-6">
                  <label className="admin-form-label" htmlFor="sa-ma-last">
                    Last name
                  </label>
                  <input
                    id="sa-ma-last"
                    className="form-control"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    autoComplete="family-name"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {step === 'email' ? (
            <div className="sa-school-master-admin-wizard__step">
              <p className="admin-form-hint mb-0">
                We will email a temporary password to this address. They sign in at{' '}
                <strong>/master-admin/login</strong>.
              </p>
              <div>
                <label className="admin-form-label" htmlFor="sa-ma-email">
                  Email
                </label>
                <input
                id="sa-ma-email"
                type="email"
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@organization.edu"
                autoComplete="email"
                />
              </div>
            </div>
          ) : null}

          {step === 'school' ? (
            <div className="sa-school-master-admin-wizard__step">
              <p className="admin-form-hint mb-0">Master admin access is scoped to this school only.</p>
              <div className="admin-detail-card p-3 rounded-3 border">
                <p className="admin-detail-value mb-1">
                  <strong>{school.name}</strong>
                </p>
                <p className="admin-form-hint mb-0">
                  Reference <code>{school.refNum}</code>
                </p>
              </div>
            </div>
          ) : null}

          {step === 'config' ? (
            <MasterAdminPortalAccessPicker
              schoolId={school.id}
              value={portalAccess}
              onChange={(next) => {
                setPortalAccess(next);
                setError(null);
              }}
              inlineError={error}
            />
          ) : null}
        </div>

        <div className="admin-modal__footer sa-school-master-admin-wizard__footer d-flex justify-content-between">
          <button type="button" className="admin-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <div className="d-flex gap-2">
            {stepIndex > 0 ? (
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setStep(STEP_ORDER[stepIndex - 1]!)}
              >
                Back
              </button>
            ) : null}
            {step !== 'config' ? (
              <button
                type="button"
                className="admin-btn-primary"
                disabled={
                  (step === 'profile' && (!firstName.trim() || !lastName.trim())) ||
                  (step === 'email' && !email.trim())
                }
                onClick={() => setStep(STEP_ORDER[stepIndex + 1]!)}
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                className="admin-btn-primary"
                disabled={portalAccess.sections.length === 0 || provisionMutation.isPending}
                onClick={handleProcessConfig}
              >
                {provisionMutation.isPending ? 'Processing…' : 'Process config'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}