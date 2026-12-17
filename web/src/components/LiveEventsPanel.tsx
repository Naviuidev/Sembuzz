import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  publicUniversitiesService,
  type PublicUniversity,
  type PublicUniversityEvent,
} from '../services/public-universities.service';
import { EventPostDetailLayout } from './EventPostDetailLayout';
import { ProfileSubpageHeader } from './StudentProfileHub';
import {
  eventDateToYmd,
  formatEventDateHeroPillLabel,
  getTodayYmdLocal,
} from '../utils/eventFeedDate';
import '../styles/events-profile.css';

function eventLink(ev: PublicUniversityEvent): string | null {
  const raw = (ev.detailUrl || ev.registrationLink || '').trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {
    return null;
  }
  return null;
}

function formatTimeOnly(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const h = d.getHours();
  const m = d.getMinutes();
  if (h === 0 && m === 0) return null;
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatPostedDate(iso: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function eventHeroPillLabel(iso: string | null): string | null {
  const ymd = eventDateToYmd(iso);
  if (!ymd) return null;
  return formatEventDateHeroPillLabel(ymd, getTodayYmdLocal());
}

function UniversityEventsFeed({
  university,
  onBack,
}: {
  university: PublicUniversity;
  onBack: () => void;
}) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['public', 'universities', university.id, 'events', 'live-panel'],
    queryFn: () =>
      publicUniversitiesService.listEvents(university.id, {
        upcoming: true,
        pageSize: 40,
        sort: 'startDate',
        order: 'asc',
      }),
  });

  const items = data?.items ?? [];

  return (
    <div className="student-profile live-events-panel live-events-panel--posts">
      <div className="live-events-panel__cluster">
        <ProfileSubpageHeader
          title={university.universityName}
          onBack={onBack}
          backLabel="Universities"
        />

      {isLoading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-secondary" role="status" aria-label="Loading" />
        </div>
      ) : isError ? (
        <p className="small text-danger px-1">Could not load events for this university.</p>
      ) : items.length === 0 ? (
        <div className="student-profile-card p-4 text-center">
          <p className="mb-0 small text-muted">No live events right now.</p>
        </div>
      ) : (
        <div className="live-events-post-feed">
          {items.map((ev) => {
            const link = eventLink(ev);
            const startTime = ev.rawTimeText?.trim() || formatTimeOnly(ev.startDate);
            const endTime = ev.rawTimeText?.trim() ? null : formatTimeOnly(ev.endDate);
            const datePill = eventHeroPillLabel(ev.startDate);
            return (
              <article key={ev.id} className="live-events-post-card">
                <div className="live-events-post-card__brand">
                  <span className="live-events-uni-card__logo-wrap live-events-post-card__logo-wrap">
                    {university.logoUrl ? (
                      <img src={university.logoUrl} alt="" className="live-events-panel__logo" />
                    ) : (
                      <i className="bi bi-mortarboard" aria-hidden />
                    )}
                  </span>
                  {datePill ? (
                    <span className="live-events-post-card__date-pill">{datePill}</span>
                  ) : null}
                </div>
                <EventPostDetailLayout
                  title={ev.title}
                  description={ev.description || ev.summary || ''}
                  categoryName={ev.category || undefined}
                  eventDate={ev.startDate}
                  eventStartTime={startTime}
                  eventEndTime={endTime}
                  eventLocation={ev.venue || undefined}
                  externalLink={link}
                  adminSourceLink={link}
                  postedDateLabel={formatPostedDate(ev.firstSeenAt)}
                  publishedAt={ev.firstSeenAt}
                  showHero={false}
                  metaChips
                  knowMoreChooser
                />
              </article>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}

type Props = {
  onBack: () => void;
};

export function LiveEventsPanel({ onBack }: Props) {
  const [selectedUni, setSelectedUni] = useState<PublicUniversity | null>(null);

  const { data: universities = [], isLoading, isError } = useQuery({
    queryKey: ['public', 'universities', 'live-events'],
    queryFn: publicUniversitiesService.listAll,
  });

  const published = useMemo(
    () => universities.filter((u) => u.totalEvents > 0),
    [universities],
  );

  if (selectedUni) {
    return (
      <UniversityEventsFeed
        university={selectedUni}
        onBack={() => setSelectedUni(null)}
      />
    );
  }

  return (
    <div className="student-profile live-events-panel live-events-panel--grid">
      <div className="live-events-panel__cluster">
        <ProfileSubpageHeader title="Live events" onBack={onBack} backLabel="Back" />

      {isLoading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-secondary" role="status" aria-label="Loading" />
        </div>
      ) : isError ? (
        <p className="small text-danger px-1">Could not load published universities.</p>
      ) : published.length === 0 ? (
        <div className="student-profile-card p-4 text-center">
          <p className="mb-0 small text-muted">No published university calendars yet.</p>
        </div>
      ) : (
        <div className="live-events-uni-grid">
          {published.map((uni) => (
            <button
              key={uni.id}
              type="button"
              className="live-events-uni-card"
              onClick={() => setSelectedUni(uni)}
            >
              <span className="live-events-uni-card__row">
                <span className="live-events-uni-card__logo-wrap">
                  {uni.logoUrl ? (
                    <img src={uni.logoUrl} alt="" className="live-events-panel__logo" />
                  ) : (
                    <i className="bi bi-mortarboard" aria-hidden />
                  )}
                </span>
                <span className="live-events-uni-card__text">
                  <span className="live-events-uni-card__name">{uni.universityName}</span>
                  <span className="live-events-uni-card__count">
                    {uni.totalEvents} {uni.totalEvents === 1 ? 'event' : 'events'}
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}
