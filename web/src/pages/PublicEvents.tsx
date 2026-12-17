import { useState, useMemo, useEffect, useRef, useCallback, Fragment, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  PUBLIC_EVENTS_BULK_LIMIT,
  PUBLIC_EVENTS_FEED_PAGE_SIZE,
  type PublicApprovedEventsCursor,
} from '../constants/publicFeed';
import { Navbar } from '../components/Navbar';
import { EventsBottomNav, type EventsBottomNavTab } from '../components/EventsBottomNav';
import { EventsFeedSecondarySidebar } from '../components/EventsFeedSecondarySidebar';
import { EventsGlobalSecondarySidebar } from '../components/EventsGlobalSecondarySidebar';
import { ClubMessagingBadges } from '../components/ClubMessagingBadges';
import { ClubGroupChatWidget } from '../components/ClubGroupChatWidget';
import { useUserAuth } from '../contexts/UserAuthContext';
import { useChatPopup } from '../contexts/ChatPopupContext';
import { useEventsFilter } from '../contexts/EventsFilterContext';
import {
  publicEventsService,
  type ApprovedEventPublic,
  type BannerAdPublic,
  type CategoryPublic,
  type UpcomingPostPublic,
  type SponsoredAdPublic,
} from '../services/public-events.service';
import { buildPublicFeedItems } from '../utils/publicFeed';
import {
  collectFeedDatesByMode,
  eventMatchesCalendarDateYmd,
  filterEventsByViewByDate,
  getFeedDateFilterTzOffsetMinutes,
  sortEventsChronologicalByEventDate,
  getTodayYmdLocal,
  sortEventsForHomeFeed,
} from '../utils/eventFeedDate';
import { FeedCalendarMonthGrid } from '../components/FeedCalendarMonthGrid';
import { FeedCalendarPostTypePicker } from '../components/FeedCalendarPostTypePicker';
import { PasswordInput } from '../components/PasswordInput';
import { InshortsHomeFeed } from '../components/InshortsHomeFeed';
import { PublicSectionFallback } from '../components/PublicSectionFallback';
import { userExternalFeedService } from '../services/user-external-feed.service';

const ExternalPublicFeedPanel = lazy(() =>
  import('../components/ExternalPublicFeedPanel').then((m) => ({ default: m.ExternalPublicFeedPanel })),
);
const EventsSearchScreen = lazy(() =>
  import('../components/EventsSearchScreen').then((m) => ({ default: m.EventsSearchScreen })),
);
const StudentProfileHub = lazy(() =>
  import('../components/StudentProfileHub').then((m) => ({ default: m.StudentProfileHub })),
);
const LiveEventsPanel = lazy(() =>
  import('../components/LiveEventsPanel').then((m) => ({ default: m.LiveEventsPanel })),
);
const EventsAppsScreen = lazy(() =>
  import('../components/EventsAppsScreen').then((m) => ({ default: m.EventsAppsScreen })),
);
const UserForgotPasswordPanel = lazy(() =>
  import('../components/UserForgotPasswordPanel').then((m) => ({ default: m.UserForgotPasswordPanel })),
);

type HomeFeedMode = 'mySchool' | 'external' | 'allSchools';
import {
  userEventsService,
  type EventCommentResponse,
  type EngagementResponse,
} from '../services/user-events.service';
import { userAuthService } from '../services/user-auth.service';
import { api } from '../config/api';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { imageSrc } from '../utils/image';
import { getApiErrorMessage } from '../utils/apiError';
import { userHelpService } from '../services/user-help.service';
import { userSchoolSocialService } from '../services/user-school-social.service';
import { getUserCategoryDone, getUserSubCategoryIds, setUserCategoryDone, setUserSubCategoryIds } from '../utils/user-category-prefs';
import { isMobileBrowser, openSembuzzAppWithToken } from '../utils/openSembuzzApp';
import { userNotificationsService, USER_NOTIFICATIONS_UNREAD_QUERY_KEY } from '../services/user-notifications.service';
import {
  userDirectChatsService,
  USER_DIRECT_CHATS_UNREAD_QUERY_KEY,
} from '../services/user-direct-chats.service';
import { USER_STUDENT_CHAT_GROUPS_UNREAD_QUERY_KEY, userStudentChatGroupsService } from '../services/user-student-chat-groups.service';
import { EventPostPublicContent } from '../components/EventPostPublicContent';
import { resolveShowSchoolFilterUi } from '../constants/messagingFeatures';
import { HomeFeedFilterRow } from '../components/HomeFeedFilterRow';

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatYmdLabel(ymd: string): string {
  return new Date(`${ymd}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function parseImageUrls(imageUrls: string | null): string[] {
  if (!imageUrls) return [];
  try {
    const parsed = JSON.parse(imageUrls);
    return Array.isArray(parsed) ? parsed.filter((u): u is string => typeof u === 'string') : [];
  } catch {
    return [];
  }
}

/** Build backend URL for "Login with Google" to add event to user's calendar (OAuth flow). */
function buildGoogleCalendarAddAuthUrl(
  post: { title: string; description?: string | null; scheduledTo: string },
  returnUrl: string,
): string {
  const dateStr = post.scheduledTo.trim().slice(0, 10);
  const startISO = `${dateStr}T09:00:00.000Z`;
  const endISO = `${dateStr}T10:00:00.000Z`;
  const base = (api.defaults.baseURL || '').replace(/\/$/, '');
  const params = new URLSearchParams({
    returnUrl,
    title: post.title,
    start: startISO,
    end: endISO,
    ...(post.description ? { description: post.description } : {}),
  });
  return `${base}/google/calendar/add-auth?${params.toString()}`;
}

type LikedEventItem = import('../services/user-events.service').LikedEventItem;

/** Full post detail for a liked item (same as Saved screen). */
function LikedEventDetailView({ event, onBack }: { event: LikedEventItem; onBack: () => void }) {
  return (
    <>
      <button type="button" className="btn btn-link p-0 text-decoration-none d-flex align-items-center gap-2 mb-3" onClick={onBack} aria-label="Back to list">
        <i className="bi bi-arrow-left" style={{ fontSize: '1.25rem', color: '#1a1f2e' }} />
        <span style={{ fontWeight: 500, color: '#1a1f2e' }}>Back to list</span>
      </button>
      <article className="card border-0 shadow-sm" style={{ borderRadius: '12px', overflow: 'hidden' }}>
        <div className="px-3 py-3">
          <EventPostPublicContent event={event} showHero knowMoreChooser />
        </div>
      </article>
    </>
  );
}

/** Detail view for an upcoming post — same layout as regular news (EventPostCard): logo, title, description, images. */
function UpcomingPostDetailCard({ post, onClose }: { post: UpcomingPostPublic; onClose: () => void }) {
  const [slideIndex, setSlideIndex] = useState(0);
  const images = useMemo(() => parseImageUrls(post.imageUrls), [post.imageUrls]);
  const hasMultipleImages = images.length > 1;
  const schoolName = post.school?.name ?? 'School';
  const schoolLogoUrl = post.school?.image ? imageSrc(post.school.image) : '';

  useEffect(() => {
    setSlideIndex((i) => (i >= images.length ? Math.max(0, images.length - 1) : i));
  }, [images.length]);

  const goPrev = () => setSlideIndex((i) => (i <= 0 ? images.length - 1 : i - 1));
  const goNext = () => setSlideIndex((i) => (i >= images.length - 1 ? 0 : i + 1));

  return (
    <article
      className="card border-0 shadow-sm mb-4"
      style={{
        maxWidth: '600px',
        margin: '0 auto',
        borderRadius: '12px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: '85vh',
        minHeight: 420,
      }}
    >
      {/* Header: school logo + name + subcategory — same as EventPostCard */}
      <div
        className="d-flex align-items-center justify-content-between px-3 py-2"
        style={{ borderBottom: '1px solid #efefef', flexShrink: 0, backgroundColor: '#fff' }}
      >
        <div className="d-flex align-items-center gap-2 min-w-0">
          {schoolLogoUrl ? (
            <img
              src={schoolLogoUrl}
              alt=""
              style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
            />
          ) : (
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'linear-gradient(63deg, rgb(39 158 247 / 35%), rgb(87 177 245 / 36%))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#1a1f2e',
                fontWeight: 700,
                fontSize: '0.9rem',
                flexShrink: 0,
              }}
            >
              {schoolName.charAt(0)?.toUpperCase() ?? '?'}
            </div>
          )}
          <div className="min-w-0">
            <div style={{ fontWeight: 600, color: '#1a1f2e', fontSize: '0.95rem' }}>{schoolName}</div>
            <div style={{ fontSize: '0.75rem', color: '#8e8e8e' }}>{post.subCategory?.name ?? 'News'}</div>
          </div>
        </div>
        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={onClose}>
          Close
        </button>
      </div>

      {/* Image — same 200px strip as blogs / news feed */}
      <div className="position-relative w-100 flex-shrink-0 overflow-hidden bg-light">
        <span
          className="position-absolute top-0 start-0 m-2 badge rounded-pill text-white z-2"
          style={{ backgroundColor: '#1a1f2e', fontSize: '0.7rem', fontWeight: 600 }}
        >
          Upcoming
        </span>
        {images[0] ? (
          <div className="w-100 overflow-hidden" style={{ height: 200 }}>
            <div
              className="d-flex h-100"
              style={{
                width: '100%',
                transform: `translateX(-${slideIndex * 100}%)`,
                transition: 'transform 0.3s ease-out',
              }}
            >
              {images.map((url, i) => (
                <div
                  key={i}
                  className="flex-shrink-0 h-100"
                  style={{ minWidth: '100%', width: '100%' }}
                >
                  <img
                    src={imageSrc(url)}
                    alt=""
                    style={{
                      width: '100%',
                      height: 200,
                      objectFit: 'cover',
                      objectPosition: 'top',
                      display: 'block',
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                    draggable={false}
                  />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="d-flex align-items-center justify-content-center text-muted w-100"
            style={{ height: 160, backgroundColor: '#f8f9fa' }}
          >
            <i className="bi bi-image" style={{ fontSize: '2.5rem' }} />
          </div>
        )}
        {images[0] && hasMultipleImages && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous image"
              className="position-absolute z-2 border-0 d-flex align-items-center justify-content-center p-0"
              style={{
                left: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.9)',
                boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
                cursor: 'pointer',
              }}
            >
              <i className="bi bi-chevron-left" style={{ fontSize: '1.25rem', color: '#262626' }} />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Next image"
              className="position-absolute z-2 border-0 d-flex align-items-center justify-content-center p-0"
              style={{
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'rgba(255,255,255,0.9)',
                boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
                cursor: 'pointer',
              }}
            >
              <i className="bi bi-chevron-right" style={{ fontSize: '1.25rem', color: '#262626' }} />
            </button>
            <div
              className="position-absolute start-0 end-0 d-flex justify-content-center gap-1 z-2"
              style={{ bottom: 8 }}
            >
              {images.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSlideIndex(i)}
                  aria-label={`Go to image ${i + 1}`}
                  className="border-0 p-0"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    cursor: 'pointer',
                    background: slideIndex === i ? '#1a1f2e' : 'rgba(0,0,0,0.2)',
                    boxShadow: '0 0 2px rgba(0,0,0,0.1)',
                  }}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* Content: title + description — same as EventPostCard */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', backgroundColor: '#fff' }}>
        <div style={{ overflowY: 'auto', flex: 1, WebkitOverflowScrolling: 'touch' }}>
          <div className="px-3 py-2">
            <h2
              style={{
                fontWeight: 700,
                color: '#1a1f2e',
                fontSize: '1.25rem',
                lineHeight: 1.3,
                marginBottom: '0.5rem',
              }}
            >
              {post.title}
            </h2>
            {post.description && (
              <div
                style={{
                  fontSize: '0.95rem',
                  color: '#495057',
                  lineHeight: 1.5,
                  whiteSpace: 'pre-wrap',
                }}
              >
                {post.description}
              </div>
            )}
            <div className="small text-muted mt-1">{formatDate(post.scheduledTo)}</div>
          </div>
        </div>
      </div>
    </article>
  );
}

function EventPostCard({
  event,
  likeCount,
  commentCount,
  isLiked,
  isSaved,
  currentUserId,
  onLike,
  onSave,
  onCommentAdded,
}: {
  event: ApprovedEventPublic;
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  isSaved: boolean;
  currentUserId: string | undefined;
  onLike: () => void;
  onSave: () => void;
  onCommentAdded: () => void;
}) {
  const [commentText, setCommentText] = useState('');
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const description = event.description ?? '';

  const { data: comments = [], isLoading: commentsLoading } = useQuery({
    queryKey: ['user', 'events', event.id, 'comments'],
    queryFn: () => userEventsService.getComments(event.id),
    enabled: commentsOpen && event.commentsEnabled,
  });

  const addCommentMutation = useMutation({
    mutationFn: (text: string) => userEventsService.addComment(event.id, text),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', 'events', event.id, 'comments'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] });
      setCommentText('');
      onCommentAdded();
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => userEventsService.deleteComment(event.id, commentId),
    onSuccess: () => {
      setCommentToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['user', 'events', event.id, 'comments'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] });
      onCommentAdded();
    },
  });

  return (
    <article
      className="card border-0 shadow-sm mb-4"
      style={{
        maxWidth: '600px',
        margin: '0 auto',
        borderRadius: '12px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: '85vh',
        minHeight: 420,
      }}
    >
      {/* Content — scrollable post body (reference event layout) */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: '#fff',
        }}
      >
        <div
          style={{
            overflowY: 'auto',
            flex: 1,
            WebkitOverflowScrolling: 'touch',
          }}
        >
          <div className="px-3 py-2">
            <EventPostPublicContent event={event} description={description} showHero knowMoreChooser />
            <div className="small text-muted mt-2">{formatDate(event.updatedAt)}</div>
          </div>

          {/* Comments list when open */}
          {event.commentsEnabled && commentsOpen && (
            <div className="px-3 py-2 border-top" style={{ backgroundColor: '#fafafa' }}>
              {commentsLoading ? (
                <div className="small text-muted">Loading comments…</div>
              ) : (
                <div className="mb-2">
                  {comments.map((c: EventCommentResponse) => (
                    <div key={c.id} className="d-flex align-items-start gap-2 mb-2 small">
                      <span style={{ fontWeight: 600, color: '#262626' }}>{c.user.name}</span>
                      <span style={{ color: '#262626', flex: 1 }}>{c.text}</span>
                      {currentUserId === c.user.id && (
                        <button
                          type="button"
                          onClick={() => setCommentToDelete(c.id)}
                          disabled={deleteCommentMutation.isPending}
                          aria-label="Delete comment"
                          style={{
                            padding: 0,
                            border: 'none',
                            background: 'none',
                            color: '#8e8e8e',
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                          }}
                        >
                          <i className="bi bi-trash" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Engagement bar — fixed at bottom of 70% (like, comment, save) */}
        <div
          className="d-flex align-items-center gap-3 px-3 py-2"
          style={{
            borderTop: '1px solid #efefef',
            backgroundColor: '#fff',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="btn btn-link p-0 border-0 text-decoration-none"
            title={!currentUserId ? 'Login / signup required to like' : undefined}
            onClick={currentUserId ? onLike : undefined}
            style={{ color: isLiked ? '#ed4956' : '#262626', cursor: currentUserId ? 'pointer' : 'default' }}
            aria-label={currentUserId ? (isLiked ? 'Unlike' : 'Like') : 'Login / signup required to like'}
          >
            <i className={isLiked ? 'bi bi-heart-fill' : 'bi bi-heart'} style={{ fontSize: '1.5rem' }} />
          </button>
          {event.commentsEnabled && (
            <>
              <button
                type="button"
                className="btn btn-link p-0 border-0 text-secondary text-decoration-none"
                title={!currentUserId ? 'Login / signup required to comment' : undefined}
                onClick={currentUserId ? () => setCommentsOpen((o) => !o) : undefined}
                style={{ cursor: currentUserId ? 'pointer' : 'default' }}
                aria-label={currentUserId ? 'Comments' : 'Login / signup required to comment'}
              >
                <i className="bi bi-chat" style={{ fontSize: '1.5rem' }} />
              </button>
              <span className="text-muted small">{commentCount} Comment{commentCount !== 1 ? 's' : ''}</span>
            </>
          )}
          <span className="text-muted small">{likeCount} Like{likeCount !== 1 ? 's' : ''}</span>
          <div className="ms-auto">
            <button
              type="button"
              className="btn btn-link p-0 border-0 text-decoration-none"
              title={!currentUserId ? 'Login / signup required to save' : undefined}
              onClick={currentUserId ? onSave : undefined}
              style={{ color: isSaved ? '#262626' : '#262626', cursor: currentUserId ? 'pointer' : 'default' }}
              aria-label={currentUserId ? (isSaved ? 'Unsave' : 'Save') : 'Login / signup required to save'}
            >
              <i className={isSaved ? 'bi bi-bookmark-fill' : 'bi bi-bookmark'} style={{ fontSize: '1.5rem' }} />
            </button>
          </div>
          <span className="text-muted small">{isSaved ? 'Saved' : 'Save'}</span>
        </div>

        {/* Comment input — inside 70% content, below engagement when comments open */}
        {event.commentsEnabled && commentsOpen && (
          <div
            className="d-flex gap-2 align-items-center px-3 py-2 border-top"
            style={{ backgroundColor: '#fafafa', flexShrink: 0 }}
          >
            <input
              type="text"
              className="form-control form-control-sm"
              placeholder="Add a comment…"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (commentText.trim()) addCommentMutation.mutate(commentText.trim());
                }
              }}
              style={{ borderRadius: '8px', border: '1px solid #efefef' }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!commentText.trim() || addCommentMutation.isPending}
              onClick={() => {
                if (commentText.trim()) addCommentMutation.mutate(commentText.trim());
              }}
              style={{ borderRadius: '8px' }}
            >
              Post
            </button>
          </div>
        )}
      </div>

      {/* Delete comment confirmation popup */}
      {commentToDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-comment-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(0,0,0,0.5)',
          }}
          onClick={() => !deleteCommentMutation.isPending && setCommentToDelete(null)}
        >
          <div
            style={{
              backgroundColor: '#fff',
              borderRadius: '12px',
              padding: '1.25rem 1.5rem',
              maxWidth: '340px',
              width: '90%',
              boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-comment-title" style={{ fontSize: '1.1rem', fontWeight: 600, color: '#1a1f2e', marginBottom: '0.5rem' }}>
              Delete comment?
            </h3>
            <p style={{ fontSize: '0.9rem', color: '#6c757d', marginBottom: '1.25rem' }}>
              This comment will be removed. This cannot be undone.
            </p>
            <div className="d-flex gap-2 justify-content-end">
              <button
                type="button"
                className="btn btn-outline-secondary"
                style={{ borderRadius: '8px' }}
                onClick={() => setCommentToDelete(null)}
                disabled={deleteCommentMutation.isPending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                style={{ borderRadius: '8px' }}
                onClick={() => commentToDelete && deleteCommentMutation.mutate(commentToDelete)}
                disabled={deleteCommentMutation.isPending}
              >
                {deleteCommentMutation.isPending ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

const SPONSORED_AD_BG = '#e8f4fc';

function BannerAdCard({ banner }: { banner: BannerAdPublic }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [banner.id, banner.imageUrl]);

  useEffect(() => {
    publicEventsService.recordBannerAdView(banner.id).catch(() => {});
  }, [banner.id]);

  const handleClick = () => {
    const url = banner.externalLink?.trim();
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    void publicEventsService.recordBannerAdClick(banner.id).then((r) => {
      if (!url && r.redirectUrl) window.open(r.redirectUrl, '_blank', 'noopener,noreferrer');
    }).catch(() => {});
  };

  const src = imageSrc(banner.imageUrl);

  return (
    <div
      className="mb-4 rounded-2 overflow-hidden border shadow-sm"
      style={{ width: '100%', maxWidth: '600px', margin: '0 auto', backgroundColor: '#fff' }}
    >
      <button
        type="button"
        className="border-0 p-0 w-100 bg-transparent d-block text-start"
        onClick={handleClick}
        aria-label={banner.externalLink ? 'Open ad link' : 'Banner ad'}
      >
        {src && !imgFailed ? (
          <div style={{ width: '100%', maxWidth: '320px', margin: '0 auto', padding: '8px 0' }}>
            <img
              src={src}
              alt="Banner ad"
              style={{ width: '100%', height: '100px', display: 'block', pointerEvents: 'none', objectFit: 'cover' }}
              onError={() => setImgFailed(true)}
            />
          </div>
        ) : (
          <div
            className="d-flex align-items-center justify-content-center bg-light text-muted small"
            style={{ width: '100%', maxWidth: '320px', height: '100px', margin: '0 auto' }}
          >
            Banner image unavailable
          </div>
        )}
      </button>
    </div>
  );
}

function SponsoredAdCard({ ad }: { ad: SponsoredAdPublic }) {
  const [slideIndex, setSlideIndex] = useState(0);
  const images = useMemo(() => parseImageUrls(ad.imageUrls), [ad.imageUrls]);
  const hasMultipleImages = images.length > 1;
  const schoolName = ad.school?.name ?? 'School';
  const schoolLogo = ad.school?.image ?? null;

  useEffect(() => {
    publicEventsService.recordSponsoredAdView(ad.id).catch(() => {});
  }, [ad.id]);

  const handleClick = () => {
    const url = ad.externalLink?.trim();
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
    void publicEventsService.recordSponsoredAdClick(ad.id).then((r) => {
      if (!url && r.redirectUrl) window.open(r.redirectUrl, '_blank', 'noopener,noreferrer');
    }).catch(() => {});
  };

  return (
    <article
      className="card border-0 shadow-sm mb-4"
      style={{
        maxWidth: '600px',
        margin: '0 auto',
        borderRadius: '12px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 320,
        backgroundColor: SPONSORED_AD_BG,
      }}
    >
      {/* Ad badge top left + header */}
      <div
        className="d-flex align-items-center justify-content-between px-3 py-2 position-relative"
        style={{ borderBottom: '1px solid rgba(0,0,0,0.08)', flexShrink: 0, backgroundColor: SPONSORED_AD_BG }}
      >
        <span
          className="badge rounded-1 px-2 py-1"
          style={{ position: 'absolute', top: 8, left: 12, backgroundColor: '#0d6efd', color: '#fff', fontSize: '0.7rem', fontWeight: 600 }}
        >
          Ad
        </span>
        <div className="d-flex align-items-center gap-2 min-w-0 ms-4">
          {schoolLogo ? (
            <img src={imageSrc(schoolLogo)} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
          ) : (
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(63deg, rgb(39 158 247 / 35%), rgb(87 177 245 / 36%))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#1a1f2e', fontSize: '0.9rem', flexShrink: 0 }}>
              {schoolName.charAt(0)?.toUpperCase() ?? '?'}
            </div>
          )}
          <div style={{ fontWeight: 600, color: '#1a1f2e', fontSize: '0.95rem' }}>{schoolName}</div>
        </div>
      </div>

      <button type="button" className="border-0 w-100 p-0 text-start d-block flex-grow-1" style={{ backgroundColor: SPONSORED_AD_BG }} onClick={handleClick}>
        {images.length > 0 ? (
          <div style={{ position: 'relative', width: '100%', height: 200, flexShrink: 0, overflow: 'hidden', backgroundColor: '#d0e8f5' }}>
            <div style={{ display: 'flex', width: '100%', height: '100%', transform: `translateX(-${slideIndex * 100}%)`, transition: 'transform 0.3s ease-out' }}>
              {images.map((url, i) => (
                <img key={i} src={imageSrc(url)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', flexShrink: 0 }} />
              ))}
            </div>
            {hasMultipleImages && (
              <>
                <button type="button" className="position-absolute top-50 start-0 translate-middle-y btn btn-sm btn-light rounded-circle shadow" style={{ left: 8 }} onClick={(e) => { e.stopPropagation(); setSlideIndex((i) => (i <= 0 ? images.length - 1 : i - 1)); }} aria-label="Previous"><i className="bi bi-chevron-left" /></button>
                <button type="button" className="position-absolute top-50 end-0 translate-middle-y btn btn-sm btn-light rounded-circle shadow" style={{ right: 8 }} onClick={(e) => { e.stopPropagation(); setSlideIndex((i) => (i >= images.length - 1 ? 0 : i + 1)); }} aria-label="Next"><i className="bi bi-chevron-right" /></button>
                <div className="position-absolute bottom-2 start-50 translate-middle-x d-flex gap-1">
                  {images.map((_, i) => (
                    <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: slideIndex === i ? '#fff' : 'rgba(255,255,255,0.5)' }} />
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <div style={{ width: '100%', height: 120, flexShrink: 0, backgroundColor: '#d0e8f5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6c757d' }}>
            <i className="bi bi-image" style={{ fontSize: '2rem' }} />
          </div>
        )}

        <div className="px-3 py-2 flex-grow-1">
          {(ad.title ?? '').trim() && <h2 style={{ fontWeight: 700, color: '#1a1f2e', fontSize: '1.25rem', marginBottom: '0.5rem' }}>{ad.title}</h2>}
          {(ad.description ?? '').trim() && <p className="mb-2 small" style={{ color: '#495057', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{ad.description}</p>}
          {ad.externalLink && <span className="small" style={{ color: '#0d6efd' }}>{ad.externalLink}</span>}
        </div>
      </button>
    </article>
  );
}

type FilterMode = 'none' | 'search' | 'school' | 'category';

export const PublicEvents = () => {
  const { user, logout, login, loading: authLoading } = useUserAuth();
  const { openChat } = useChatPopup();
  const navigate = useNavigate();
  const eventsFilter = useEventsFilter();
  const [searchParams, setSearchParams] = useSearchParams();
  // Guest can filter by school via ?schoolId=; logged-in uses their school or URL override.
  const schoolId = (user?.schoolId ?? searchParams.get('schoolId')) ?? null;

  const [filterPopupOpen, setFilterPopupOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<FilterMode>('none');
  const [showSchoolLoadingPopup, setShowSchoolLoadingPopup] = useState(false);
  const [showNoNewsPopup, setShowNoNewsPopup] = useState(false);
  const [showRefreshHint, setShowRefreshHint] = useState(false);
  const location = useLocation();
  const [bottomNavActive, setBottomNavActive] = useState<
    'search' | 'home' | 'settings' | 'apps' | 'help' | 'liked' | 'live-events'
  >('home');
  const [bottomNavVisible, setBottomNavVisible] = useState(true);
  const [showHelpModal, setShowHelpModal] = useState(false);
  useEffect(() => {
    if (bottomNavActive !== 'home') setBottomNavVisible(true);
  }, [bottomNavActive]);

  const [helpMessage, setHelpMessage] = useState('');
  const [helpSubmitLoading, setHelpSubmitLoading] = useState(false);
  const [helpSubmitError, setHelpSubmitError] = useState<string | null>(null);
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [showLogoutConfirmModal, setShowLogoutConfirmModal] = useState(false);
  const [settingsAvatarFailed, setSettingsAvatarFailed] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState('');
  const [deleteAccountStatus, setDeleteAccountStatus] = useState<'idle' | 'loading' | 'success' | 'failure'>('idle');
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const [selectedSearchEvent, setSelectedSearchEvent] = useState<ApprovedEventPublic | null>(null);
  const [searchScreenSchoolId, setSearchScreenSchoolId] = useState<string | null>(null);
  const [showSearchScreenNoNewsPopup, setShowSearchScreenNoNewsPopup] = useState(false);
  const [showSettingsLoginPopup, setShowSettingsLoginPopup] = useState(false);
  const [settingsLoginView, setSettingsLoginView] = useState<'login' | 'forgot'>('login');
  const [showSettingsRecentNewsList, setShowSettingsRecentNewsList] = useState(false);
  const [settingsLoginEmail, setSettingsLoginEmail] = useState('');
  const [settingsLoginPassword, setSettingsLoginPassword] = useState('');
  const [settingsLoginError, setSettingsLoginError] = useState<string | null>(null);
  const [settingsLoginLoading, setSettingsLoginLoading] = useState(false);
  const [showSignupPopup, setShowSignupPopup] = useState(false);
  const [showFirstLoginCategories, setShowFirstLoginCategories] = useState(false);
  const [showChangeCategoryModal, setShowChangeCategoryModal] = useState(false);
  const [categorySelectionSelectedIds, setCategorySelectionSelectedIds] = useState<string[]>([]);
  const [selectedLikedEvent, setSelectedLikedEvent] = useState<import('../services/user-events.service').LikedEventItem | null>(null);
  const [upcomingDateFilter, setUpcomingDateFilter] = useState<string | null>(null);
  const [calendarFilterSchoolId, setCalendarFilterSchoolId] = useState<string | null>(null);
  const [calendarFilterOpen, setCalendarFilterOpen] = useState(false);
  const [calendarFilterStep, setCalendarFilterStep] = useState<'date' | 'school'>('date');
  const [calendarFilterDraftDate, setCalendarFilterDraftDate] = useState(() => toYmd(new Date()));
  const [guestSchoolPickerOpen, setGuestSchoolPickerOpen] = useState(false);
  const [schoolPickerTarget, setSchoolPickerTarget] = useState<'guest' | 'allSchools'>('guest');
  const [allSchoolsFilterSchoolId, setAllSchoolsFilterSchoolId] = useState<string | null>(null);
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const [selectedUpcomingPost, setSelectedUpcomingPost] = useState<UpcomingPostPublic | null>(null);
  const [googleCalDropdownPostId, setGoogleCalDropdownPostId] = useState<string | null>(null);
  const [googleCalReturnSuccess, setGoogleCalReturnSuccess] = useState(false);
  const [googleCalReturnError, setGoogleCalReturnError] = useState<string | null>(null);
  const [googleCalDropdownPosition, setGoogleCalDropdownPosition] = useState<{ top: number; left: number } | null>(null);
  const googleCalAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [selectedSettingsEvent, setSelectedSettingsEvent] = useState<ApprovedEventPublic | null>(null);
  const [appsScreenKey, setAppsScreenKey] = useState(0);
  const [feedSort, setFeedSort] = useState<'latest' | 'popular'>('latest');
  const [feedTodayYmd, setFeedTodayYmd] = useState(() => getTodayYmdLocal());
  const [homeFeedMode, setHomeFeedMode] = useState<HomeFeedMode>('mySchool');
  const showAllSchoolsFeed = homeFeedMode === 'allSchools';
  const showExternalHomeFeed = homeFeedMode === 'external';
  /** Logged-in home feed: filter by event date or posted date (YYYY-MM-DD). */
  const [loggedInFeedDateFilter, setLoggedInFeedDateFilter] = useState<string | null>(null);
  const [loggedInFeedPostTypeFilter, setLoggedInFeedPostTypeFilter] = useState<'event' | 'posted' | null>(
    null,
  );
  const [feedCalendarVisibleMonth, setFeedCalendarVisibleMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [calendarModalVisibleMonth, setCalendarModalVisibleMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [calendarModalPostTypeDraft, setCalendarModalPostTypeDraft] = useState<'event' | 'posted' | null>(
    null,
  );

  const feedCalendarMarkerSchoolId = useMemo(() => {
    if (!user) return schoolId;
    if (!showAllSchoolsFeed) return schoolId;
    return allSchoolsFilterSchoolId;
  }, [user, showAllSchoolsFeed, schoolId, allSchoolsFilterSchoolId]);

  const { data: feedCalendarMarkerEvents = [] } = useQuery({
    queryKey: ['public', 'events', 'calendar-markers', 'sidebar', feedCalendarMarkerSchoolId ?? 'all'],
    queryFn: () =>
      publicEventsService.getApproved(feedCalendarMarkerSchoolId ?? undefined, undefined, undefined, undefined, undefined, {
        limit: PUBLIC_EVENTS_BULK_LIMIT,
      }),
    enabled: !!user && !!loggedInFeedPostTypeFilter,
  });

  const feedCalendarMarkedDates = useMemo(() => {
    if (!loggedInFeedPostTypeFilter) return new Set<string>();
    return collectFeedDatesByMode(feedCalendarMarkerEvents, loggedInFeedPostTypeFilter);
  }, [feedCalendarMarkerEvents, loggedInFeedPostTypeFilter]);

  const { data: guestCalendarMarkerEvents = [] } = useQuery({
    queryKey: ['public', 'events', 'calendar-markers', 'guest-modal'],
    queryFn: () =>
      publicEventsService.getApproved(undefined, undefined, undefined, undefined, undefined, {
        limit: PUBLIC_EVENTS_BULK_LIMIT,
      }),
    enabled: calendarFilterOpen && calendarFilterStep === 'date' && !!calendarModalPostTypeDraft,
  });

  const guestCalendarMarkedDates = useMemo(() => {
    if (!calendarModalPostTypeDraft) return new Set<string>();
    return collectFeedDatesByMode(guestCalendarMarkerEvents, calendarModalPostTypeDraft);
  }, [guestCalendarMarkerEvents, calendarModalPostTypeDraft]);

  useEffect(() => {
    if (user && showAllSchoolsFeed) setFilterDropdownOpen(false);
  }, [user, showAllSchoolsFeed]);
  const [contentExpandedCategoryId, setContentExpandedCategoryId] = useState<string | null>(null);
  const [selectedExternalCategoryId, setSelectedExternalCategoryId] = useState<string | null>(null);
  const selectedSubCategoryIds = eventsFilter?.selectedSubCategoryIds ?? [];
  const queryClient = useQueryClient();

  /** School whose FILTERS feature + visibility govern the home feed filter UI. */
  const filterSettingsSchoolId = user?.schoolId ?? searchParams.get('schoolId');
  const externalSchoolContextId = user?.schoolId ?? schoolId ?? null;
  const { data: schoolExternalEnabled = false } = useQuery({
    queryKey: ['public', 'school-external-enabled', externalSchoolContextId ?? ''],
    queryFn: () => publicEventsService.getSchoolExternalEnabled(externalSchoolContextId!),
    enabled: bottomNavActive === 'home' && !!externalSchoolContextId,
    staleTime: queryStaleTimes.schoolExternalEnabled,
  });

  useEffect(() => {
    if (!schoolExternalEnabled && homeFeedMode === 'external') {
      setHomeFeedMode('mySchool');
    }
  }, [schoolExternalEnabled, homeFeedMode]);
  const { data: schoolFilterSettings } = useQuery({
    queryKey: ['public', 'school-filter-settings', filterSettingsSchoolId ?? 'guest'],
    queryFn: () =>
      publicEventsService.getSchoolFilterSettings(filterSettingsSchoolId ?? ''),
    enabled: bottomNavActive === 'home' && (!!filterSettingsSchoolId || !user),
    staleTime: queryStaleTimes.schoolFilterSettings,
  });
  const showSchoolFilterUi = useMemo(
    () =>
      resolveShowSchoolFilterUi(
        schoolFilterSettings?.filtersEnabled ?? false,
        schoolFilterSettings?.filtersVisibility ?? null,
        !!user,
        user?.schoolId ?? schoolId,
        homeFeedMode,
      ),
    [schoolFilterSettings, user, user?.schoolId, schoolId, homeFeedMode],
  );

  const showHomeCategories = !!user && homeFeedMode === 'mySchool' && !!user.schoolId;
  const showHomeSortPillsInline = !!user && showAllSchoolsFeed;
  const showHomeFunnel = showSchoolFilterUi && (!user || homeFeedMode === 'mySchool');
  const showGuestSchoolPicker = showSchoolFilterUi && !user;
  const showAllSchoolsPicker = showSchoolFilterUi && !!user && showAllSchoolsFeed;

  // When user returns from Google OAuth: read success/error from URL and show result
  useEffect(() => {
    const success = searchParams.get('googleCalSuccess');
    const error = searchParams.get('googleCalError');
    if (success === '1') {
      setGoogleCalReturnSuccess(true);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('googleCalSuccess');
        return next;
      }, { replace: true });
    }
    if (error) {
      setGoogleCalReturnError(decodeURIComponent(error));
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('googleCalError');
        return next;
      }, { replace: true });
    }
  }, [searchParams]);

  // Position and close Google Calendar dropdown: set position after ref is attached, close on outside click
  useEffect(() => {
    if (!googleCalDropdownPostId) {
      setGoogleCalDropdownPosition(null);
      return;
    }
    const raf = requestAnimationFrame(() => {
      const rect = googleCalAnchorRef.current?.getBoundingClientRect();
      if (rect) {
        const left = Math.max(8, Math.min(rect.right - 200, window.innerWidth - 208));
        setGoogleCalDropdownPosition({ top: rect.bottom + 4, left });
      }
    });
    const onDocClick = () => {
      setGoogleCalDropdownPostId(null);
      setGoogleCalDropdownPosition(null);
    };
    const t = setTimeout(() => document.addEventListener('click', onDocClick), 0);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      document.removeEventListener('click', onDocClick);
    };
  }, [googleCalDropdownPostId]);

  // Logged-in home: same as mobile — only filter by subcategories when the user explicitly selects them in the UI.
  // (Do not auto-apply saved subcategory prefs to the API; that returned too few posts so ad interleaving never hit 5/8.)
  const isLoggedInHome = !!user && bottomNavActive === 'home';
  const homeFeedSchoolId = isLoggedInHome && user ? user.schoolId : null;

  // When "All schools" is on, show all schools' news unless the user picks one school to filter.
  const guestHome = !user && bottomNavActive === 'home';
  const effectiveSchoolId =
    isLoggedInHome && showAllSchoolsFeed
      ? allSchoolsFilterSchoolId
      : isLoggedInHome && showExternalHomeFeed
      ? null
      : isLoggedInHome && homeFeedSchoolId
        ? homeFeedSchoolId
          : guestHome && showExternalHomeFeed
            ? null
        : schoolId;
  /** Match mobile EventsScreen: subcategories only when logged-in + My school + user picked subs (not for guests / all-schools). */
  const effectiveSubCategoryIds =
    showSchoolFilterUi &&
    user &&
    isLoggedInHome &&
    !showAllSchoolsFeed &&
    !showExternalHomeFeed &&
    selectedSubCategoryIds.length > 0
      ? selectedSubCategoryIds
      : undefined;

  const loggedInPostTypeDateFilterActive =
    !!user &&
    isLoggedInHome &&
    !upcomingDateFilter &&
    !!loggedInFeedDateFilter &&
    !!loggedInFeedPostTypeFilter;

  const effectiveFeedDateFilter = loggedInPostTypeDateFilterActive ? loggedInFeedDateFilter : null;
  const effectiveFeedDateMode = loggedInPostTypeDateFilterActive ? loggedInFeedPostTypeFilter : null;

  const {
    data: eventsPages,
    isLoading: eventsLoading,
    isFetching: eventsFetching,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: [
      'public',
      'events',
      'approved',
      effectiveSchoolId ?? 'all',
      effectiveSubCategoryIds ?? [],
      effectiveFeedDateFilter ?? '',
      effectiveFeedDateMode ?? '',
    ],
    initialPageParam: undefined as PublicApprovedEventsCursor | undefined,
    queryFn: ({ pageParam }) =>
      publicEventsService.getApproved(
        effectiveSchoolId ?? undefined,
        effectiveSubCategoryIds?.length ? effectiveSubCategoryIds : undefined,
        effectiveFeedDateFilter ?? undefined,
        effectiveFeedDateFilter ? getFeedDateFilterTzOffsetMinutes() : undefined,
        effectiveFeedDateMode ?? undefined,
        { limit: PUBLIC_EVENTS_FEED_PAGE_SIZE, cursor: pageParam },
      ),
    getNextPageParam: (lastPage) => {
      if (lastPage.length < PUBLIC_EVENTS_FEED_PAGE_SIZE) return undefined;
      const last = lastPage[lastPage.length - 1];
      if (!last?.updatedAt || !last.id) return undefined;
      return { updatedAt: last.updatedAt, id: last.id };
    },
    enabled: !upcomingDateFilter,
    staleTime: queryStaleTimes.publicEventsFeed,
  });

  const events = useMemo(() => eventsPages?.pages.flat() ?? [], [eventsPages]);

  /** Same as mobile EventsScreen tab: prefer logo from feed, else user.schoolImage. */
  const mySchoolTabLogoUrl = useMemo(() => {
    if (!user?.schoolId) return '';
    const hit = events.find((e: ApprovedEventPublic) => e.schoolId === user.schoolId && e.school?.image);
    if (hit?.school?.image) return imageSrc(hit.school.image);
    if (user.schoolImage) return imageSrc(user.schoolImage);
    return '';
  }, [events, user?.schoolId, user?.schoolImage]);

  const homeFeedSecondaryReady = bottomNavActive === 'home' && !eventsLoading;

  const { data: activeBannerAds = [] } = useQuery({
    queryKey: ['public', 'banner-ads', effectiveSchoolId ?? 'all'],
    queryFn: () => publicEventsService.getActiveBannerAds(effectiveSchoolId ?? undefined),
    enabled: homeFeedSecondaryReady,
    staleTime: queryStaleTimes.bannerAds,
  });

  const { data: activeSponsoredAds = [] } = useQuery({
    queryKey: ['public', 'sponsored-ads', effectiveSchoolId ?? 'all'],
    queryFn: () => publicEventsService.getActiveSponsoredAds(effectiveSchoolId ?? undefined),
    enabled: homeFeedSecondaryReady,
    staleTime: queryStaleTimes.sponsoredAds,
  });

  // All events for search screen (optional school filter — uses searchScreenSchoolId only, not URL)
  const { data: allEventsForSearch = [], isLoading: searchEventsLoading, isFetching: searchEventsFetching } = useQuery({
    queryKey: ['public', 'events', 'approved', 'search', searchScreenSchoolId ?? 'all'],
    queryFn: () =>
      publicEventsService.getApproved(searchScreenSchoolId ?? undefined, undefined, undefined, undefined, undefined, {
        limit: PUBLIC_EVENTS_BULK_LIMIT,
      }),
    enabled: bottomNavActive === 'search',
  });

  const searchExternalSchoolId = searchScreenSchoolId ?? user?.schoolId ?? schoolId ?? null;
  const { data: searchSchoolExternalEnabled = false } = useQuery({
    queryKey: ['public', 'school-external-enabled', 'search', searchExternalSchoolId ?? ''],
    queryFn: () => publicEventsService.getSchoolExternalEnabled(searchExternalSchoolId!),
    enabled: bottomNavActive === 'search' && !!searchExternalSchoolId,
  });
  const { data: searchExternalCategories = [] } = useQuery({
    queryKey: ['user', 'external-feed', 'categories', 'search'],
    queryFn: () => userExternalFeedService.getCategories(),
    enabled: bottomNavActive === 'search' && searchSchoolExternalEnabled && !!user,
  });
  const { data: searchExternalPosts = [], isLoading: searchExternalPostsLoading } = useQuery({
    queryKey: ['user', 'external-feed', 'posts', 'search', 'all'],
    queryFn: () => userExternalFeedService.getPosts(null),
    enabled: bottomNavActive === 'search' && searchSchoolExternalEnabled && !!user,
  });

  // Recent news for settings screen
  const { data: settingsRecentEvents = [] } = useQuery({
    queryKey: ['public', 'events', 'approved', 'settings'],
    queryFn: () =>
      publicEventsService.getApproved(undefined, undefined, undefined, undefined, undefined, {
        limit: PUBLIC_EVENTS_BULK_LIMIT,
      }),
    enabled: bottomNavActive === 'settings',
  });
  const settingsRecentSorted = useMemo(
    () => [...settingsRecentEvents].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [settingsRecentEvents],
  );

  // School social accounts (for Apps tab when user is logged in)
  const { data: schoolSocialAccounts = [] } = useQuery({
    queryKey: ['user', 'school-social-accounts', user?.id ?? ''],
    queryFn: () => userSchoolSocialService.getForMySchool(),
    enabled: !!user && bottomNavActive === 'apps',
  });

  // Upcoming posts by date (when user selects a date from calendar and clicks OK)
  const calendarFilterActive = !!upcomingDateFilter && !!calendarFilterSchoolId;

  const { data: upcomingPostsByDate = [], isLoading: upcomingPostsLoading } = useQuery({
    queryKey: ['public', 'events', 'upcoming', upcomingDateFilter ?? '', calendarFilterSchoolId ?? ''],
    queryFn: () => publicEventsService.getUpcomingByDate(upcomingDateFilter!, calendarFilterSchoolId),
    enabled: calendarFilterActive,
  });

  const { data: calendarApprovedEvents = [], isLoading: calendarApprovedLoading } = useQuery({
    queryKey: ['public', 'events', 'approved', 'calendar', calendarFilterSchoolId ?? '', upcomingDateFilter ?? ''],
    queryFn: async () => {
      const list = await publicEventsService.getApproved(
        calendarFilterSchoolId!,
        undefined,
        upcomingDateFilter!,
        getFeedDateFilterTzOffsetMinutes(),
        undefined,
        { limit: PUBLIC_EVENTS_BULK_LIMIT },
      );
      return filterEventsByViewByDate(list, upcomingDateFilter!);
    },
    enabled: calendarFilterActive,
  });

  const { data: calendarScheduledEvents = [], isLoading: calendarScheduledLoading } = useQuery({
    queryKey: ['public', 'events', 'scheduled', 'calendar', calendarFilterSchoolId ?? '', upcomingDateFilter ?? ''],
    queryFn: async () => {
      const all = await publicEventsService.getScheduled(calendarFilterSchoolId!);
      return all.filter((e) => eventMatchesCalendarDateYmd(e, upcomingDateFilter!));
    },
    enabled: calendarFilterActive,
  });

  const calendarFeedItems = useMemo(
    () => buildPublicFeedItems(calendarApprovedEvents, [], [], feedSort),
    [calendarApprovedEvents, feedSort],
  );

  const calendarEventIds = useMemo(
    () => calendarApprovedEvents.map((e) => e.id),
    [calendarApprovedEvents],
  );

  const { data: calendarPublicEngagementCounts } = useQuery({
    queryKey: ['public', 'events', 'engagement-counts', 'calendar', calendarEventIds.join(',')],
    queryFn: () => publicEventsService.getEngagementCounts(calendarEventIds),
    enabled: calendarFilterActive && calendarEventIds.length > 0,
  });

  // Categories for first-login / change-category flow (by user's school)
  const showCategorySelection = (showFirstLoginCategories || showChangeCategoryModal) && !!user?.schoolId;
  const { data: categoriesForSelection = [], isLoading: categoriesForSelectionLoading } = useQuery({
    queryKey: ['public', 'events', 'categories', user?.schoolId ?? ''],
    queryFn: () => publicEventsService.getCategoriesBySchool(user!.schoolId),
    enabled: showCategorySelection,
    staleTime: queryStaleTimes.categoryTree,
  });

  // Categories for home content strip (category alphabet icons when logged in)
  const { data: homeCategories = [] } = useQuery({
    queryKey: ['public', 'events', 'categories', 'content', user?.schoolId ?? ''],
    queryFn: () => publicEventsService.getCategoriesBySchool(user!.schoolId),
    enabled: bottomNavActive === 'home' && showHomeCategories,
    staleTime: queryStaleTimes.categoryTree,
  });

  const { data: externalCategories = [] } = useQuery({
    queryKey: ['public', 'events', 'external-categories'],
    queryFn: () => publicEventsService.getExternalCategories(),
    enabled: homeFeedSecondaryReady,
    staleTime: queryStaleTimes.externalCategories,
  });
  const userSavedSubIds = user?.id ? getUserSubCategoryIds(user.id) : [];
  const homeContentCategories = useMemo(() => {
    if (!homeCategories.length) return [];
    if (userSavedSubIds.length === 0) return homeCategories;
    const filtered = homeCategories.filter((cat: CategoryPublic) =>
          cat.subcategories.some((s: { id: string }) => userSavedSubIds.includes(s.id)),
    );
    return filtered.length > 0 ? filtered : homeCategories;
  }, [homeCategories, userSavedSubIds]);

  const selectedSubCategoryMeta = useMemo(() => {
    if (!selectedSubCategoryIds.length || !homeCategories.length) return [];
    const byId = new Map<string, { id: string; name: string }>();
    homeCategories.forEach((cat: CategoryPublic) => {
      cat.subcategories.forEach((sub: { id: string; name: string }) => {
        byId.set(sub.id, { id: sub.id, name: sub.name });
      });
    });
    return selectedSubCategoryIds
      .map((id) => byId.get(id))
      .filter((v): v is { id: string; name: string } => !!v);
  }, [selectedSubCategoryIds, homeCategories]);

  const toggleSubCategoryForContent = (subId: string, subName: string) => {
    const current = new Set(eventsFilter?.selectedSubCategoryIds ?? []);
    if (current.has(subId)) current.delete(subId);
    else current.add(subId);
    const ids = Array.from(current);
    const names = ids.map((id) => {
      for (const c of homeCategories) {
        const sub = c.subcategories.find((s: { id: string }) => s.id === id);
        if (sub) return sub.name;
      }
      return subName;
    });
    eventsFilter?.setSelectedSubCategories(ids, names);
  };

  const clearContentCategoryFilter = () => {
    setContentExpandedCategoryId(null);
    eventsFilter?.setSelectedCategory(null, null);
    eventsFilter?.setSelectedSubCategories([], []);
  };

  useEffect(() => {
    if (!showSchoolFilterUi) {
      clearContentCategoryFilter();
      setFilterDropdownOpen(false);
    }
  }, [showSchoolFilterUi]);

  const toggleCategorySelectionSub = (subId: string) => {
    setCategorySelectionSelectedIds((prev) =>
      prev.includes(subId) ? prev.filter((id) => id !== subId) : [...prev, subId],
    );
  };

  const saveCategorySelection = (skip: boolean) => {
    if (!user?.id) return;
    const openedFromChangeCategories = showChangeCategoryModal;
    if (skip) {
      setUserCategoryDone(user.id, 'skip');
      setUserSubCategoryIds(user.id, []);
    } else {
      setUserCategoryDone(user.id, 'true');
      setUserSubCategoryIds(user.id, categorySelectionSelectedIds);
    }
    setShowFirstLoginCategories(false);
    setShowChangeCategoryModal(false);
    setCategorySelectionSelectedIds([]);
    queryClient.invalidateQueries({ queryKey: ['public', 'events', 'approved'] });
    if (openedFromChangeCategories) setBottomNavActive('home');
  };

  const openChangeCategoryModal = () => {
    if (user?.id) setCategorySelectionSelectedIds(getUserSubCategoryIds(user.id));
    setShowChangeCategoryModal(true);
  };

  useEffect(() => {
    setSettingsAvatarFailed(false);
  }, [user?.id]);

  const handleConfirmLogout = () => {
    setShowLogoutConfirmModal(false);
    logout();
    navigate('/');
  };

  /** Settings header avatar — user profile only (same as mobile SettingsScreen). */
  const settingsProfilePicUrl = useMemo(() => {
    const u = user as { profilePicUrl?: string | null; image?: string | null } | null;
    const c = u?.profilePicUrl || u?.image || '';
    return c ? imageSrc(c) : '';
  }, [user]);

  useEffect(() => {
    setSettingsAvatarFailed(false);
  }, [settingsProfilePicUrl, user?.id]);

  const { data: likedEventsRaw, isLoading: likedEventsLoading, error: likedEventsError, refetch: refetchLikedEvents } = useQuery({
    queryKey: ['user', 'events', 'liked'],
    queryFn: async () => {
      const data = await userEventsService.getLikedEvents();
      return Array.isArray(data) ? data : [];
    },
    enabled: !!user,
  });
  const likedEvents = likedEventsRaw ?? [];

  const { data: unreadNotifData } = useQuery({
    queryKey: USER_NOTIFICATIONS_UNREAD_QUERY_KEY,
    queryFn: () => userNotificationsService.getUnreadCount(),
    enabled: !!user,
    staleTime: queryStaleTimes.sensitive.notificationsUnread,
    refetchInterval: 15_000,
  });
  const notifUnreadCount = unreadNotifData?.unreadCount ?? 0;

  const { data: directUnreadData } = useQuery({
    queryKey: USER_DIRECT_CHATS_UNREAD_QUERY_KEY,
    queryFn: userDirectChatsService.getUnreadCount,
    enabled: !!user,
    refetchInterval: 15_000,
  });

  const { data: directAvailability } = useQuery({
    queryKey: ['user', 'direct-chats', 'availability'],
    queryFn: userDirectChatsService.getAvailability,
    enabled: !!user,
  });

  const { data: groupUnreadData } = useQuery({
    queryKey: USER_STUDENT_CHAT_GROUPS_UNREAD_QUERY_KEY,
    queryFn: userStudentChatGroupsService.getUnreadCount,
    enabled: !!user,
    refetchInterval: 15_000,
  });

  const messagesUnreadCount =
    (directAvailability?.available
      ? (directUnreadData?.unreadCount ?? 0) + (directUnreadData?.pendingIncomingCount ?? 0)
      : 0) + (groupUnreadData?.unreadCount ?? 0);

  const settingsActions = useMemo(
    (): Array<{
      key: 'categories' | 'messages' | 'live-events' | 'liked' | 'notifications' | 'saved' | 'help';
      title: string;
      subtitle: string;
      icon: string;
      badge?: number;
    }> => {
      const items: Array<{
        key: 'categories' | 'messages' | 'live-events' | 'liked' | 'notifications' | 'saved' | 'help';
        title: string;
        subtitle: string;
        icon: string;
        badge?: number;
      }> = [
      {
        key: 'categories',
        title: 'Change categories',
        subtitle: 'Update your preferred categories and subcategories.',
        icon: 'bi-folder',
      },
      {
        key: 'messages',
        title: 'Messages',
        subtitle: 'Chat with classmates and join group conversations.',
        icon: 'bi-chat-dots',
        badge: messagesUnreadCount,
      },
      {
        key: 'live-events',
        title: 'Live events',
        subtitle: 'Published university calendars and event links.',
        icon: 'bi-calendar2-event',
      },
      {
        key: 'liked',
        title: 'Liked posts',
        subtitle: 'Review news posts you have liked.',
        icon: 'bi-heart',
      },
      {
        key: 'notifications',
        title: 'Notifications',
        subtitle: 'Review updates for your selected categories.',
        icon: 'bi-bell',
        badge: notifUnreadCount,
      },
      {
        key: 'saved',
        title: 'Bookmarks',
        subtitle: 'Open your saved news collection.',
        icon: 'bi-bookmark',
      },
      {
        key: 'help',
        title: 'Feedback/Query/Ask your School Admin',
        subtitle: 'Send feedback or ask questions directly to your school admin.',
        icon: 'bi-question-circle',
      },
    ];
      return items;
    },
    [notifUnreadCount, messagesUnreadCount],
  );

  const handleSettingsActionPress = (action: (typeof settingsActions)[number]['key']) => {
    switch (action) {
      case 'categories':
        if (!user?.schoolId) {
          window.alert('Your account must be linked to a school to change categories.');
          return;
        }
        openChangeCategoryModal();
        return;
      case 'liked':
        setBottomNavActive('liked');
        return;
      case 'saved':
        navigate('/saved');
        return;
      case 'messages':
        if (user) openChat();
        else setShowSettingsLoginPopup(true);
        return;
      case 'live-events':
        setBottomNavActive('live-events');
        return;
      case 'notifications':
        navigate('/notifications');
        return;
      case 'help':
        setShowHelpModal(true);
        return;
      default:
    }
  };

  const renderSettingsRecentNewsList = () => {
    if (settingsRecentSorted.length === 0) {
      return <p className="small text-muted mb-0">No news yet.</p>;
    }
    return (
      <ul className="list-unstyled mb-0">
        {settingsRecentSorted.slice(0, 10).map((e: ApprovedEventPublic) => {
          const schoolLogo = e.school?.image ?? null;
          const schoolLogoUrl = schoolLogo ? imageSrc(schoolLogo) : '';
          return (
            <li
              key={e.id}
              role="button"
              tabIndex={0}
              className="py-2 border-bottom d-flex align-items-center gap-3"
              style={{ borderColor: '#eee', cursor: 'pointer' }}
              onClick={() => {
                setSelectedSettingsEvent(e);
                setBottomNavActive('home');
                navigate('/', { replace: true });
              }}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  setSelectedSettingsEvent(e);
                  setBottomNavActive('home');
                  navigate('/', { replace: true });
                }
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '8px',
                  backgroundColor: 'rgb(26 31 46 / 8%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  overflow: 'hidden',
                }}
              >
                {schoolLogoUrl ? (
                  <img src={schoolLogoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <i className="bi bi-building" style={{ fontSize: '1rem', color: '#1a1f2e' }} />
                )}
              </div>
              <div className="min-width-0 flex-grow-1">
                <span className="fw-medium d-block text-truncate" style={{ fontSize: '0.95rem', color: '#1a1f2e' }}>
                  {e.title}
                </span>
                <span className="text-muted small">{e.school?.name ?? 'School'}</span>
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  const eventsBottomNavActiveTab: EventsBottomNavTab = useMemo(() => {
    if (bottomNavActive === 'search') return 'search';
    if (bottomNavActive === 'home') return 'home';
    if (bottomNavActive === 'apps') return 'apps';
    if (bottomNavActive === 'live-events') return 'live-events';
    if (
      bottomNavActive === 'settings' ||
      bottomNavActive === 'liked' ||
      bottomNavActive === 'help'
    ) {
      return 'settings';
    }
    return 'home';
  }, [bottomNavActive]);

  const handleEventsBottomNavSelect = (tab: EventsBottomNavTab) => {
    if (tab === 'chat') {
      if (user) openChat();
      else setShowSettingsLoginPopup(true);
      return;
    }
    setSelectedSettingsEvent(null);
    if (tab === 'search') setBottomNavActive('search');
    else if (tab === 'home') setBottomNavActive('home');
    else if (tab === 'settings') setBottomNavActive('settings');
    else if (tab === 'apps') setBottomNavActive('apps');
    else if (tab === 'live-events') setBottomNavActive('live-events');
  };

  const { data: myHelpQueries = [] } = useQuery({
    queryKey: ['user', 'help'],
    queryFn: () => userHelpService.getMyQueries(),
    enabled: !!user && (bottomNavActive === 'help' || showHelpModal),
  });

  const handleHelpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!helpMessage.trim()) return;
    setHelpSubmitError(null);
    setHelpSubmitLoading(true);
    try {
      await userHelpService.create(helpMessage.trim());
      setHelpMessage('');
      setShowHelpModal(false);
      queryClient.invalidateQueries({ queryKey: ['user', 'help'] });
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
        : null;
      setHelpSubmitError(typeof msg === 'string' ? msg : 'Failed to submit. Try again.');
    } finally {
      setHelpSubmitLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deleteAccountPassword.trim()) return;
    setDeleteAccountStatus('loading');
    setDeleteAccountError(null);
    try {
      await userAuthService.deleteAccount(deleteAccountPassword.trim());
      setDeleteAccountStatus('success');
      logout();
      setTimeout(() => {
        setShowDeleteAccountModal(false);
        setDeleteAccountPassword('');
        setDeleteAccountStatus('idle');
        navigate('/', { replace: true, state: { openAuth: 'login' } });
      }, 800);
    } catch (err: unknown) {
      const msg = err && typeof err === 'object' && 'response' in err
        ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
        : null;
      setDeleteAccountError(typeof msg === 'string' ? msg : 'Account deletion failed. Please try again.');
      setDeleteAccountStatus('failure');
    }
  };

  // When navigating with bottomNav in state or ?tab=, switch to that tab
  useEffect(() => {
    const fromState = (location.state as { bottomNav?: string })?.bottomNav;
    const fromQuery = searchParams.get('tab');
    const tab = fromState ?? fromQuery;
    if (tab && ['search', 'home', 'settings', 'apps', 'help', 'liked', 'live-events'].includes(tab)) {
      setBottomNavActive(
        tab as 'search' | 'home' | 'settings' | 'apps' | 'help' | 'liked' | 'live-events',
      );
      if (fromQuery) {
        const next = new URLSearchParams(searchParams);
        next.delete('tab');
        setSearchParams(next, { replace: true });
    }
    }
  }, [location.state, searchParams, setSearchParams]);

  // Refetch liked list when user opens the Liked tab so it's always up to date
  useEffect(() => {
    if (!!user && bottomNavActive === 'liked') {
      refetchLikedEvents();
    }
  }, [user, bottomNavActive, refetchLikedEvents]);

  // Restart Apps screen animation every time user visits the Apps tab
  useEffect(() => {
    if (bottomNavActive === 'apps') {
      setAppsScreenKey((k) => k + 1);
    }
  }, [bottomNavActive]);

  // When navigating with openAuth (or ?openAuth=), open login or signup popup (guests only).
  useEffect(() => {
    if (authLoading) return;
    const fromState = (location.state as { openAuth?: 'login' | 'signup' })?.openAuth;
    const fromQuery = searchParams.get('openAuth');
    const openAuth = fromState ?? (fromQuery === 'login' || fromQuery === 'signup' ? fromQuery : null);
    if (!openAuth) return;

    if (user) {
      if (fromQuery) {
        const next = new URLSearchParams(searchParams);
        next.delete('openAuth');
        setSearchParams(next, { replace: true });
      }
      if (fromState) {
        navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
      }
      return;
    }

    if (openAuth === 'login') {
      setBottomNavActive('settings');
      setSettingsLoginView('login');
      setShowSettingsLoginPopup(true);
      setShowSignupPopup(false);
    } else if (openAuth === 'signup') {
      setBottomNavActive('settings');
      setShowSignupPopup(true);
      setShowSettingsLoginPopup(false);
    }

      if (fromQuery) {
        const next = new URLSearchParams(searchParams);
        next.delete('openAuth');
        setSearchParams(next, { replace: true });
      }
    if (fromState) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    }
  }, [authLoading, user, location.pathname, location.search, location.state, searchParams, navigate]);

  useEffect(() => {
    if (!user) return;
    setShowSettingsLoginPopup(false);
    setShowSignupPopup(false);
  }, [user]);

  // First-time login: show category selection if user has not completed it
  useEffect(() => {
    if (!user?.id) return;
    const done = getUserCategoryDone(user.id);
    if (done === null) setShowFirstLoginCategories(true);
  }, [user?.id]);

  // Same Event records as category-admin approved-posts; guest sees all schools
  useEffect(() => {
    if (import.meta.env.DEV && !eventsLoading) {
      console.log('[PublicEvents] approved events:', events.length, error ? String(error) : 'ok');
    }
  }, [events.length, eventsLoading, error]);

  // When user selected a school on HOME: if has news → 3s loader then close filter; if none → coming-soon popup. Skip on Search screen.
  useEffect(() => {
    if (bottomNavActive === 'search') return;
    if (!schoolId || !showSchoolLoadingPopup || eventsLoading || eventsFetching) return;
    if (events.length > 0) {
      const t = setTimeout(() => {
        setShowSchoolLoadingPopup(false);
        setFilterMode('none');
        setFilterPopupOpen(false);
      }, 3000);
      return () => clearTimeout(t);
    }
    setShowSchoolLoadingPopup(false);
    setShowNoNewsPopup(true);
    setShowRefreshHint(true);
    const t = setTimeout(() => setShowRefreshHint(false), 3000);
    return () => clearTimeout(t);
  }, [
    bottomNavActive,
    schoolId,
    showSchoolLoadingPopup,
    eventsLoading,
    eventsFetching,
    events.length,
  ]);

  // Search screen: show "no news" popup only within search UI when selected school has no news
  useEffect(() => {
    if (bottomNavActive !== 'search' || !searchScreenSchoolId || searchEventsLoading || searchEventsFetching) {
      setShowSearchScreenNoNewsPopup(false);
      return;
    }
    if (allEventsForSearch.length === 0) setShowSearchScreenNoNewsPopup(true);
  }, [bottomNavActive, searchScreenSchoolId, searchEventsLoading, searchEventsFetching, allEventsForSearch.length]);

  // Search screen: when selected school has news, switch to Results view in the same screen
  useEffect(() => {
    if (bottomNavActive !== 'search' || !searchScreenSchoolId || searchEventsLoading || searchEventsFetching) return;
    if (allEventsForSearch.length > 0) setFilterMode('none');
  }, [bottomNavActive, searchScreenSchoolId, searchEventsLoading, searchEventsFetching, allEventsForSearch.length]);

  const eventIds = useMemo(
    () =>
      selectedSettingsEvent
        ? [selectedSettingsEvent.id]
        : bottomNavActive === 'search'
          ? allEventsForSearch.map((e) => e.id)
          : bottomNavActive === 'liked'
            ? (likedEvents as { id: string }[]).map((e) => e.id)
            : events.map((e) => e.id),
    [selectedSettingsEvent, bottomNavActive, allEventsForSearch, events, likedEvents],
  );

  const { data: engagement } = useQuery({
    queryKey: ['public', 'events', 'engagement', eventIds.join(',')],
    queryFn: () => userEventsService.getEngagement(eventIds),
    enabled: !!user && eventIds.length > 0,
  });

  /** Guest home: counts for like/comment display. Logged-in + Popular: same /events/engagement-counts as mobile (likes+comments+saves for sort). */
  /** Home feed: always fetch public counts so like/comment numbers show immediately; merge with user engagement when loaded. */
  const { data: publicEngagementCounts } = useQuery({
    queryKey: ['public', 'events', 'engagement-counts', eventIds.join(',')],
    queryFn: () => publicEventsService.getEngagementCounts(eventIds),
    enabled: eventIds.length > 0 && bottomNavActive === 'home',
  });

  const engagementQueryKey = ['public', 'events', 'engagement', eventIds.join(',')] as const;
  type EngagementContext = { prev: EngagementResponse | undefined; key: readonly [string, string, string, string] };

  const likeMutation = useMutation<
    { liked: boolean; count: number },
    Error,
    string,
    EngagementContext
  >({
    mutationFn: (eventId: string) => userEventsService.toggleLike(eventId),
    onMutate: async (eventId) => {
      const key = engagementQueryKey;
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<EngagementResponse>(key);
      const base: EngagementResponse = prev ?? {
        likes: {},
        commentCounts: {},
        likedByMe: [],
        savedByMe: [],
      };
      const isLiked = base.likedByMe.includes(eventId);
      const nextCount = (base.likes?.[eventId] ?? 0) + (isLiked ? -1 : 1);
      queryClient.setQueryData<EngagementResponse>(key, {
        ...base,
        likedByMe: isLiked ? base.likedByMe.filter((id) => id !== eventId) : [...base.likedByMe, eventId],
        likes: { ...base.likes, [eventId]: Math.max(0, nextCount) },
      });
      return { prev, key };
    },
    onSuccess: (data, eventId, context) => {
      const key = context?.key ?? engagementQueryKey;
      queryClient.setQueryData<EngagementResponse>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          likedByMe: data.liked ? [...old.likedByMe.filter((id) => id !== eventId), eventId] : old.likedByMe.filter((id) => id !== eventId),
          likes: { ...old.likes, [eventId]: data.count },
        };
      });
      queryClient.invalidateQueries({ queryKey: ['user', 'events', 'liked'] });
    },
    onError: (_err, _eventId, context) => {
      if (context?.prev != null && context?.key) queryClient.setQueryData(context.key, context.prev);
      else if (context?.key) void queryClient.invalidateQueries({ queryKey: context.key });
    },
  });

  const saveMutation = useMutation<
    { saved: boolean },
    Error,
    string,
    EngagementContext
  >({
    mutationFn: (eventId: string) => userEventsService.toggleSave(eventId),
    onMutate: async (eventId) => {
      const key = engagementQueryKey;
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<EngagementResponse>(key);
      const base: EngagementResponse = prev ?? {
        likes: {},
        commentCounts: {},
        likedByMe: [],
        savedByMe: [],
      };
      const isSaved = base.savedByMe.includes(eventId);
      queryClient.setQueryData<EngagementResponse>(key, {
        ...base,
        savedByMe: isSaved ? base.savedByMe.filter((id) => id !== eventId) : [...base.savedByMe, eventId],
      });
      return { prev, key };
    },
    onSuccess: (data, eventId, context) => {
      const key = context?.key ?? engagementQueryKey;
      queryClient.setQueryData<EngagementResponse>(key, (old) => {
        if (!old) return old;
        return {
          ...old,
          savedByMe: data.saved ? [...old.savedByMe.filter((id) => id !== eventId), eventId] : old.savedByMe.filter((id) => id !== eventId),
        };
      });
      queryClient.invalidateQueries({ queryKey: ['user', 'events', 'saved'] });
    },
    onError: (_err, _eventId, context) => {
      if (context?.prev != null && context?.key) queryClient.setQueryData(context.key, context.prev);
      else if (context?.key) void queryClient.invalidateQueries({ queryKey: context.key });
    },
  });

  /**
   * Match mobile EventsScreen: the home feed is NOT filtered by Navbar search text.
   * (Mobile has no client-side search on the home list — only API filters + optional date range.)
   * Search query still applies elsewhere (e.g. filter popup flows) when not on Home.
   */
  const filteredEvents = useMemo(() => {
    if (bottomNavActive === 'home') {
      return filterEventsByViewByDate(
        events,
        effectiveFeedDateFilter,
        effectiveFeedDateMode ?? 'combined',
      );
    }
    if (!eventsFilter?.searchQuery?.trim()) return events;
    const q = eventsFilter.searchQuery.trim().toLowerCase();
    return events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.description?.toLowerCase().includes(q) ?? false) ||
        (e.subCategory?.name?.toLowerCase().includes(q) ?? false),
    );
  }, [events, eventsFilter?.searchQuery, bottomNavActive, effectiveFeedDateFilter, effectiveFeedDateMode]);

  const isDefaultHomeFeed =
    bottomNavActive === 'home' && !upcomingDateFilter && !effectiveFeedDateFilter;

  /** Default home: all posts in scope; sort orders today → upcoming → past. */
  const homeFeedEvents = filteredEvents;

  useEffect(() => {
    const refreshToday = () => setFeedTodayYmd(getTodayYmdLocal());
    refreshToday();
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshToday();
    };
    document.addEventListener('visibilitychange', onVis);
    const iv = window.setInterval(refreshToday, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(iv);
    };
  }, []);

  const popularSortCounts = useMemo(() => {
    const likes = { ...(publicEngagementCounts?.likes ?? {}) };
    const commentCounts = { ...(publicEngagementCounts?.commentCounts ?? {}) };
    const savedCounts = { ...(publicEngagementCounts?.savedCounts ?? {}) };
    if (engagement?.likes) {
      for (const [id, n] of Object.entries(engagement.likes)) {
        likes[id] = n;
      }
    }
    if (engagement?.commentCounts) {
      for (const [id, n] of Object.entries(engagement.commentCounts)) {
        commentCounts[id] = n;
      }
    }
    return { likes, commentCounts, savedCounts };
  }, [publicEngagementCounts, engagement]);

  const sortedEvents = useMemo(() => {
      const score = (id: string) =>
      (popularSortCounts.likes[id] ?? 0) +
      (popularSortCounts.commentCounts[id] ?? 0) +
      (popularSortCounts.savedCounts[id] ?? 0);

    if (isDefaultHomeFeed) {
      return sortEventsForHomeFeed(homeFeedEvents, {
        feedSort,
        todayYmd: feedTodayYmd,
        engagementScore: score,
      });
    }

    const list = [...homeFeedEvents];
    if (feedSort === 'latest') {
      return sortEventsChronologicalByEventDate(list, feedTodayYmd);
    }
      list.sort((a, b) => {
        const diff = score(b.id) - score(a.id);
        if (diff !== 0) return diff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    return list;
  }, [homeFeedEvents, feedSort, popularSortCounts, isDefaultHomeFeed, feedTodayYmd]);

  const feedItems = useMemo(
    () => buildPublicFeedItems(sortedEvents, activeSponsoredAds, activeBannerAds, feedSort),
    [sortedEvents, activeSponsoredAds, activeBannerAds, feedSort],
  );

  const { data: allSchools = [], isLoading: schoolsLoading } = useQuery({
    queryKey: ['user', 'auth', 'schools'],
    queryFn: () => userAuthService.getSchools(),
    enabled:
      filterMode === 'school'
      || bottomNavActive === 'search'
      || guestSchoolPickerOpen
      || calendarFilterOpen
      || (!!user && showAllSchoolsFeed && bottomNavActive === 'home')
      || (!user && bottomNavActive === 'home' && (showExternalHomeFeed || !schoolExternalEnabled)),
    staleTime: queryStaleTimes.publicSchools,
  });

  const selectedGuestSchoolName = useMemo(() => {
    if (user || !schoolId) return null;
    const fromApi = allSchools.find((s) => s.id === schoolId)?.name;
    if (fromApi) return fromApi;
    return events.find((e) => e.schoolId === schoolId)?.school?.name ?? null;
  }, [user, schoolId, allSchools, events]);

  const calendarFilterSchoolName = useMemo(() => {
    if (!calendarFilterSchoolId) return null;
    return allSchools.find((s) => s.id === calendarFilterSchoolId)?.name ?? null;
  }, [calendarFilterSchoolId, allSchools]);

  const selectedAllSchoolsFilterName = useMemo(() => {
    if (!allSchoolsFilterSchoolId) return null;
    const fromApi = allSchools.find((s) => s.id === allSchoolsFilterSchoolId)?.name;
    if (fromApi) return fromApi;
    return events.find((e) => e.schoolId === allSchoolsFilterSchoolId)?.school?.name ?? null;
  }, [allSchoolsFilterSchoolId, allSchools, events]);

  const schoolsForFilter = useMemo(() => {
    if ((filterMode === 'school' || bottomNavActive === 'search') && allSchools.length > 0) {
      return allSchools.map((s) => ({ id: s.id, name: s.name, image: s.image ?? null }));
    }
    const seen = new Set<string>();
    const fromEvents = events.filter((e) => {
      if (e.schoolId && !seen.has(e.schoolId)) {
        seen.add(e.schoolId);
        return true;
      }
      return false;
    }).map((e) => ({
      id: e.schoolId,
      name: e.school?.name ?? 'School',
      image: e.school?.image ?? null,
    }));
    return fromEvents;
  }, [filterMode, allSchools, events, bottomNavActive]);

  const searchScreenSchoolName = useMemo(() => {
    if (!searchScreenSchoolId) return null;
    const fromList = schoolsForFilter.find((s) => s.id === searchScreenSchoolId)?.name;
    if (fromList) return fromList;
    return allEventsForSearch.find((e) => e.schoolId === searchScreenSchoolId)?.school?.name ?? null;
  }, [searchScreenSchoolId, schoolsForFilter, allEventsForSearch]);

  const renderSearchEventCard = useCallback(
    (event: ApprovedEventPublic) => (
      <EventPostCard
        event={event}
        likeCount={engagement?.likes?.[event.id] ?? 0}
        commentCount={engagement?.commentCounts?.[event.id] ?? 0}
        isLiked={engagement?.likedByMe?.includes(event.id) ?? false}
        isSaved={engagement?.savedByMe?.includes(event.id) ?? false}
        currentUserId={user?.id}
        onLike={() => likeMutation.mutate(event.id)}
        onSave={() => saveMutation.mutate(event.id)}
        onCommentAdded={() => queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] })}
      />
    ),
    [engagement, user?.id, likeMutation, saveMutation, queryClient],
  );

  const openGuestLogin = useCallback(() => {
    setSettingsLoginView('login');
    setShowSettingsLoginPopup(true);
  }, []);

  const handleFeedSortChange = useCallback(
    (sort: 'latest' | 'popular') => {
      setFeedSort(sort);
      if (sort === 'popular') {
        void queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement-counts'] });
      }
    },
    [queryClient],
  );

  const isLoading = eventsLoading;

  const clearSchoolFilter = () => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('schoolId');
      return next;
    });
    setFilterMode('none');
    setShowNoNewsPopup(false);
  };

  /** Guest home: inline school filter (no full-screen loading popup). */
  const applyGuestSchoolFilter = (id: string | null) => {
    if (!id) {
      clearSchoolFilter();
      return;
    }
    setUpcomingDateFilter(null);
    setCalendarFilterSchoolId(null);
    setSelectedUpcomingPost(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('schoolId', id);
      return next;
    });
    setFilterMode('none');
    setShowNoNewsPopup(false);
    setGuestSchoolPickerOpen(false);
    queryClient.invalidateQueries({
      queryKey: ['public', 'events', 'approved', id, selectedSubCategoryIds],
    });
  };

  const applySchoolPickerSelection = (id: string | null) => {
    setGuestSchoolPickerOpen(false);
    if (schoolPickerTarget === 'allSchools') {
      setAllSchoolsFilterSchoolId(id);
      return;
    }
    applyGuestSchoolFilter(id);
  };

  const openSchoolPicker = (target: 'guest' | 'allSchools') => {
    setSchoolPickerTarget(target);
    setGuestSchoolPickerOpen(true);
  };

  const openCalendarFilter = () => {
    const initial = toYmd(new Date());
    setCalendarFilterDraftDate(initial);
    const initialDate = new Date(`${initial}T12:00:00`);
    setCalendarModalVisibleMonth(new Date(initialDate.getFullYear(), initialDate.getMonth(), 1));
    setCalendarFilterStep('date');
    setCalendarModalPostTypeDraft(user ? loggedInFeedPostTypeFilter : null);
    setCalendarFilterOpen(true);
    setFilterDropdownOpen(false);
  };

  const applyLoggedInCalendarModalFilter = () => {
    if (!calendarModalPostTypeDraft || !calendarFilterDraftDate) return;
    setLoggedInFeedDateFilter(calendarFilterDraftDate);
    setLoggedInFeedPostTypeFilter(calendarModalPostTypeDraft);
    setUpcomingDateFilter(null);
    setCalendarFilterSchoolId(null);
    setSelectedUpcomingPost(null);
    setCalendarFilterOpen(false);
  };

  const applyCalendarFilter = (schoolIdForCalendar: string) => {
    setUpcomingDateFilter(calendarFilterDraftDate);
    setCalendarFilterSchoolId(schoolIdForCalendar);
    setSelectedUpcomingPost(null);
    setCalendarFilterOpen(false);
    clearSchoolFilter();
  };

  const clearCalendarFilter = () => {
    setUpcomingDateFilter(null);
    setCalendarFilterSchoolId(null);
    setSelectedUpcomingPost(null);
  };

  const selectSchoolForSearch = (id: string) => {
    setSearchScreenSchoolId(id);
    queryClient.invalidateQueries({
      queryKey: ['public', 'events', 'approved', 'search', id],
    });
  };

  const clearSearchScreenSchoolFilter = () => {
    setSearchScreenSchoolId(null);
  };

  const handleSettingsLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsLoginError(null);
    if (!settingsLoginEmail.trim() || !settingsLoginPassword) {
      setSettingsLoginError('Email and password are required.');
      return;
    }
    setSettingsLoginLoading(true);
    try {
      await login(settingsLoginEmail.trim(), settingsLoginPassword);
      const t = typeof localStorage !== 'undefined' ? localStorage.getItem('user-token') : null;
      if (t && isMobileBrowser()) {
        openSembuzzAppWithToken(t);
      }
      setShowSettingsLoginPopup(false);
      setSettingsLoginEmail('');
      setSettingsLoginPassword('');
      setBottomNavActive('home');
      navigate('/', { replace: true, state: null });
    } catch (err: unknown) {
      const ax = err as { response?: { status?: number; data?: { message?: string | string[] } } };
      const msg = ax.response?.data?.message;
      const text = Array.isArray(msg) ? msg[0] : typeof msg === 'string' ? msg : null;
      if (text) {
        setSettingsLoginError(text);
      } else if (ax.response?.status === 401) {
        setSettingsLoginError('Incorrect email or password. Please check your details or sign up if you don\'t have an account.');
      } else {
        setSettingsLoginError('Login failed. Please try again.');
      }
    } finally {
      setSettingsLoginLoading(false);
    }
  };

  const selectSchool = (id: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('schoolId', id);
      return next;
    });
    setShowSchoolLoadingPopup(true);
    setShowNoNewsPopup(false);
    // Invalidate so we refetch for this school; avoids showing stale cached "no news" when switching from a school with no news to one with news
    queryClient.invalidateQueries({
      queryKey: ['public', 'events', 'approved', id, selectedSubCategoryIds],
    });
  };

  return (
    <div className="min-h-screen events-app-page events-app-page--modern">
      <Navbar />
      <div
        className="events-app-shell events-app-shell--with-sidebar events-app-shell--with-tools"
      >
      <EventsBottomNav
        activeTab={eventsBottomNavActiveTab}
        onSelectTab={handleEventsBottomNavSelect}
        notifUnreadCount={notifUnreadCount}
        chatUnreadCount={messagesUnreadCount}
        visible={bottomNavVisible}
        responsiveLayout
        zIndex={
          showSettingsLoginPopup ||
          showSignupPopup ||
          showFirstLoginCategories ||
          showChangeCategoryModal ||
          showHelpModal ||
          showDeleteAccountModal ||
          showLogoutConfirmModal
            ? 1070
            : 1030
        }
      />
      {bottomNavActive === 'home' ? (
        <EventsFeedSecondarySidebar
          user={user}
          showSchoolFilterUi={showSchoolFilterUi}
          showAllSchoolsFeed={showAllSchoolsFeed}
          schoolId={schoolId}
          selectedGuestSchoolName={selectedGuestSchoolName}
          allSchoolsFilterSchoolId={allSchoolsFilterSchoolId}
          selectedAllSchoolsFilterName={selectedAllSchoolsFilterName}
          feedSort={feedSort}
          onFeedSortChange={handleFeedSortChange}
          onSignIn={openGuestLogin}
          onOpenGuestSchoolPicker={() => openSchoolPicker('guest')}
          onClearGuestSchool={() => applyGuestSchoolFilter(null)}
          onOpenAllSchoolsPicker={() => openSchoolPicker('allSchools')}
          onClearAllSchoolsFilter={() => setAllSchoolsFilterSchoolId(null)}
          filterPanelOpen={filterDropdownOpen}
          onToggleFilterPanel={() => setFilterDropdownOpen((o) => !o)}
          filterPanelActive={
            filterDropdownOpen ||
            feedSort !== 'latest' ||
            (!user && !!schoolId) ||
            !!loggedInFeedDateFilter ||
            !!loggedInFeedPostTypeFilter ||
            !!(user && showAllSchoolsFeed && allSchoolsFilterSchoolId)
          }
          loggedInFeedPostTypeFilter={loggedInFeedPostTypeFilter}
          loggedInFeedDateFilter={loggedInFeedDateFilter}
          onLoggedInFeedPostTypeFilter={setLoggedInFeedPostTypeFilter}
          onLoggedInFeedDateFilter={setLoggedInFeedDateFilter}
          onClearLoggedInFeedFilters={() => {
            setLoggedInFeedDateFilter(null);
            setLoggedInFeedPostTypeFilter(null);
          }}
          toYmd={toYmd}
          calendarActive={calendarFilterOpen || !!upcomingDateFilter}
          onOpenCalendarFilter={openCalendarFilter}
          feedCalendarVisibleMonth={feedCalendarVisibleMonth}
          onFeedCalendarVisibleMonthChange={setFeedCalendarVisibleMonth}
          feedCalendarMarkedDates={feedCalendarMarkedDates}
          homeContentCategories={homeContentCategories}
          selectedSubCategoryIds={selectedSubCategoryIds}
          contentExpandedCategoryId={contentExpandedCategoryId}
          onClearContentCategoryFilter={clearContentCategoryFilter}
          onCategoryClick={(categoryId, categoryName, isOpen) => {
            const next = isOpen ? null : categoryId;
            setContentExpandedCategoryId(next);
            if (next) eventsFilter?.setSelectedCategory(categoryId, categoryName);
          }}
          externalCategories={schoolExternalEnabled ? [] : externalCategories}
          selectedExternalCategoryId={selectedExternalCategoryId}
          onExternalCategoryClick={(id) =>
            setSelectedExternalCategoryId((current) => (current === id ? null : id))
          }
          onClearExternalCategory={() => setSelectedExternalCategoryId(null)}
          schoolExternalEnabled={schoolExternalEnabled}
          allSchoolsFeedActive={showAllSchoolsFeed}
          onOpenBookmarks={() => navigate('/saved')}
          onActivateAllSchoolsFeed={() => {
            setHomeFeedMode('allSchools');
            setAllSchoolsFilterSchoolId(null);
            setUpcomingDateFilter(null);
            setSelectedUpcomingPost(null);
            setBottomNavActive('home');
          }}
        />
      ) : (
        <EventsGlobalSecondarySidebar
          schoolExternalEnabled={schoolExternalEnabled}
          onActivateAllSchoolsFeed={() => {
            setHomeFeedMode('allSchools');
            setAllSchoolsFilterSchoolId(null);
            setUpcomingDateFilter(null);
            setSelectedUpcomingPost(null);
            setBottomNavActive('home');
          }}
        />
      )}
      <main className="events-app-main">
      {/* Refresh hint: only when user selected a school with no news; below nav, 3s auto-close, X to close — matches screenshot */}
      {showRefreshHint && (
        <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          <div
            role="status"
            aria-live="polite"
            style={{
              width: 'fit-content',
              backgroundColor: '#fff',
              padding: '0.6rem 1rem',
              boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <span style={{ color: '#c00', fontWeight: 500, fontSize: '0.95rem' }}>
              Refresh the page to load another school news
            </span>
            <button
            type="button"
            onClick={() => setShowRefreshHint(false)}
            aria-label="Close"
            style={{
              background: 'none',
              border: 'none',
              padding: '0.2rem',
              cursor: 'pointer',
              color: '#c00',
              fontSize: '1.1rem',
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>
        </div>
      )}
      <div
        className={`container py-4 events-feed-container${bottomNavActive === 'home' || bottomNavActive === 'live-events' ? ' events-feed-container--home' : ''}`}
        style={{
          backgroundColor:
            bottomNavActive === 'search' ||
            bottomNavActive === 'settings' ||
            bottomNavActive === 'liked' ||
            bottomNavActive === 'help' ||
            bottomNavActive === 'apps'
              ? '#fff'
              : undefined,
        }}
      >
        {/* First-login / Change category selection — category titles text-dark; subcategories btn-sm outline-dark / dark; Skip outline-dark; Next/Save dark */}
        {(showFirstLoginCategories || showChangeCategoryModal) && user?.schoolId && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-selection-title"
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: '72px',
              zIndex: 1060,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              backgroundColor: 'rgba(255, 255, 255, 0.7)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
            }}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '520px',
                maxHeight: '85vh',
                overflowY: 'auto',
                background: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                border: '1px solid #eee',
              }}
            >
              <h2 id="category-selection-title" className="mb-2" style={{ fontSize: '1.25rem', fontWeight: 600, color: '#1a1f2e' }}>
                {showChangeCategoryModal ? 'Change your categories' : 'Select your categories'}
              </h2>
              <p className="text-muted small mb-4">
                {showChangeCategoryModal
                  ? 'Choose the categories and subcategories you want to see in your home feed.'
                  : 'Choose the categories and subcategories for your school. Your home feed will show news from your selections. You can skip and see all school news, or change this later in Settings.'}
              </p>
              {categoriesForSelectionLoading ? (
                <div className="text-center py-4">
                  <div className="spinner-border text-primary" role="status" />
                  <p className="mt-2 mb-0 small text-muted">Loading categories…</p>
                </div>
              ) : categoriesForSelection.length === 0 ? (
                <p className="text-muted small mb-4">No categories available for your school yet.</p>
              ) : (
                <div className="mb-4">
                  {categoriesForSelection.map((cat: CategoryPublic) => (
                    <div key={cat.id} className="mb-3">
                      <span className="mb-2 d-block text-dark fw-semibold" style={{ fontSize: '0.9rem' }}>
                        {cat.name}
                      </span>
                      <div className="d-flex flex-wrap gap-2">
                        {(cat.subcategories || []).map((sub) => {
                          const isSelected = categorySelectionSelectedIds.includes(sub.id);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              className={`btn btn-sm ${isSelected ? 'btn-dark' : 'btn-outline-dark'}`}
                              onClick={() => toggleCategorySelectionSub(sub.id)}
                            >
                              {sub.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="d-flex flex-wrap gap-2 justify-content-end">
                {showChangeCategoryModal && (
                  <button
                    type="button"
                    className="btn btn-outline-dark"
                    style={{ borderRadius: '10px' }}
                    onClick={() => { setShowChangeCategoryModal(false); setCategorySelectionSelectedIds([]); }}
                  >
                    Cancel
                  </button>
                )}
                {showFirstLoginCategories && (
                  <button
                    type="button"
                    className="btn btn-outline-dark"
                    style={{ borderRadius: '10px' }}
                    onClick={() => saveCategorySelection(true)}
                  >
                    Skip
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-dark"
                  style={{ borderRadius: '10px' }}
                  onClick={() => saveCategorySelection(false)}
                >
                  {showChangeCategoryModal ? 'Save' : 'Next'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Help modal — raise query to school admin */}
        {showHelpModal && user && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-modal-title"
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: '72px',
              zIndex: 1060,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              backgroundColor: 'rgba(0,0,0,0.4)',
            }}
            onClick={() => !helpSubmitLoading && setShowHelpModal(false)}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '400px',
                background: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 id="help-modal-title" className="mb-3" style={{ fontSize: '1.15rem', fontWeight: 600 }}>Raise a query</h3>
              <p className="small text-muted mb-3">Describe your issue. Your school admin will see it in the Users help section.</p>
              <form onSubmit={handleHelpSubmit}>
                <textarea
                  className="form-control mb-3"
                  rows={4}
                  placeholder="Your message…"
                  value={helpMessage}
                  onChange={(e) => { setHelpMessage(e.target.value); setHelpSubmitError(null); }}
                  style={{ borderRadius: '10px' }}
                />
                {helpSubmitError && <div className="small text-danger mb-2">{helpSubmitError}</div>}
                <div className="d-flex gap-2 justify-content-end">
                  <button type="button" className="btn btn-outline-secondary" style={{ borderRadius: '10px' }} onClick={() => !helpSubmitLoading && setShowHelpModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" style={{ borderRadius: '10px' }} disabled={helpSubmitLoading || !helpMessage.trim()}>
                    {helpSubmitLoading ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Log out confirmation — matches mobile SettingsScreen */}
        {showLogoutConfirmModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1060,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
            onClick={() => setShowLogoutConfirmModal(false)}
          >
            <div
              style={{
                width: '100%',
                maxWidth: 360,
                background: '#fff',
                borderRadius: 16,
                padding: '1.25rem',
                boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="logout-confirm-title" className="h5 mb-2" style={{ fontWeight: 700, color: '#1a1f2e' }}>
                Log out
              </h2>
              <p className="small text-muted pb-3 mb-0">Are you sure you want to log out from your account?</p>
              <div className="d-flex gap-2 justify-content-end">
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  style={{ borderRadius: 10 }}
                  onClick={() => setShowLogoutConfirmModal(false)}
                >
                  Cancel
                </button>
                <button type="button" className="btn btn-dark" style={{ borderRadius: 10 }} onClick={handleConfirmLogout}>
                  Log out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete account modal */}
        {showDeleteAccountModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: '72px',
              zIndex: 1060,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
              backgroundColor: 'rgba(0,0,0,0.5)',
            }}
            onClick={() => deleteAccountStatus !== 'loading' && setShowDeleteAccountModal(false)}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '400px',
                background: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h5 id="delete-account-title" className="mb-3" style={{ fontWeight: 600 }}>Delete account</h5>
              {deleteAccountStatus === 'loading' && (
                <div className="text-center py-3"><div className="spinner-border text-primary" role="status" /><p className="mt-2 mb-0 small text-muted">Deleting…</p></div>
              )}
              {deleteAccountStatus === 'success' && (
                <div className="text-center py-3">
                  <i className="bi bi-check-circle-fill text-success" style={{ fontSize: '2rem' }} />
                  <p className="mt-2 mb-0">Account deleted. Redirecting…</p>
                </div>
              )}
              {deleteAccountStatus === 'failure' && (
                <div className="py-2">
                  <div className="small text-danger mb-2">{deleteAccountError ?? 'Something went wrong.'}</div>
                  <div className="d-flex gap-2 justify-content-end">
                    <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowDeleteAccountModal(false)}>Close</button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => { setDeleteAccountStatus('idle'); setDeleteAccountError(null); }}>Try again</button>
                  </div>
                </div>
              )}
              {deleteAccountStatus === 'idle' && (
                <>
                  <p className="small text-muted mb-3">Enter your password to permanently delete your account. This cannot be undone.</p>
                  <input
                    type="password"
                    className="form-control mb-3"
                    placeholder="Your password"
                    value={deleteAccountPassword}
                    onChange={(e) => setDeleteAccountPassword(e.target.value)}
                    style={{ borderRadius: '10px' }}
                  />
                  <div className="d-flex gap-2 justify-content-end">
                    <button type="button" className="btn btn-outline-secondary" style={{ borderRadius: '10px' }} onClick={() => setShowDeleteAccountModal(false)}>Cancel</button>
                    <button type="button" className="btn btn-danger" style={{ borderRadius: '10px' }} onClick={handleDeleteAccount} disabled={!deleteAccountPassword.trim()}>Delete account</button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Filter popup: available from both Events and Search screens */}
        {filterPopupOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filter options"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1050,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.4)',
            }}
            onClick={() => setFilterPopupOpen(false)}
          >
            <div
              style={{
                backgroundColor: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                maxWidth: '380px',
                width: '90%',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#1a1f2e', marginBottom: '1rem' }}>
                Filter by school
              </h3>
              <p className="small text-muted mb-3">Choose a school to narrow school news in the sections below.</p>
              <div className="d-flex flex-column gap-2">
                <button
                  type="button"
                  className="btn btn-dark text-start border-0 d-flex align-items-center gap-3 py-1 rounded-pill px-3"
                  style={{ borderRadius: '10px' }}
                  onClick={() => {
                    setFilterPopupOpen(false);
                    setFilterMode('school');
                  }}
                >
                  <i className="bi bi-building" style={{ fontSize: '1.25rem' }} />
                  <span>Pick a school</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {bottomNavActive === 'search' ? (
          <Suspense fallback={<PublicSectionFallback label="Loading search…" />}>
          <EventsSearchScreen
            events={allEventsForSearch}
            eventsLoading={searchEventsLoading || searchEventsFetching}
            onOpenFilterMenu={() => setFilterPopupOpen(true)}
            schoolPickerOpen={filterMode === 'school'}
            onOpenSchoolPicker={() => setFilterMode('school')}
            onCloseSchoolPicker={() => setFilterMode('none')}
            onClearSchool={clearSearchScreenSchoolFilter}
            searchScreenSchoolId={searchScreenSchoolId}
            selectedSchoolName={searchScreenSchoolName}
            schools={schoolsForFilter}
            schoolsLoading={schoolsLoading}
            onSelectSchool={selectSchoolForSearch}
            showNoNewsNotice={showSearchScreenNoNewsPopup}
            onDismissNoNewsNotice={() => setShowSearchScreenNoNewsPopup(false)}
            selectedEvent={selectedSearchEvent}
            onSelectEvent={setSelectedSearchEvent}
            renderEventCard={renderSearchEventCard}
            showExternalSection={searchSchoolExternalEnabled && !!searchExternalSchoolId}
            externalSignedIn={!!user}
            onExternalSignIn={openGuestLogin}
            externalPosts={searchExternalPosts}
            externalCategories={searchExternalCategories}
            externalLoading={searchExternalPostsLoading}
          />
          </Suspense>
        ) : bottomNavActive === 'settings' ? (
          authLoading ? (
            <div className="d-flex justify-content-center py-5">
              <div className="spinner-border text-secondary" role="status" aria-label="Loading account" />
                  </div>
          ) : (
          <Suspense fallback={<PublicSectionFallback label="Loading profile…" />}>
          <StudentProfileHub
            user={user ? { name: user.name, email: user.email, schoolName: user.schoolName } : null}
            profilePicUrl={settingsProfilePicUrl}
            avatarFailed={settingsAvatarFailed}
            onAvatarError={() => setSettingsAvatarFailed(true)}
            onOpenAccountProfile={() => navigate('/profile')}
            onLogout={() => setShowLogoutConfirmModal(true)}
            onLogin={() => {
              setSettingsLoginView('login');
              setShowSettingsLoginPopup(true);
            }}
            onSignup={() => setShowSignupPopup(true)}
            settingsActions={settingsActions}
            onSettingsAction={handleSettingsActionPress}
            showRecentNews={showSettingsRecentNewsList}
            onToggleRecentNews={() => setShowSettingsRecentNewsList((v) => !v)}
            recentNewsContent={renderSettingsRecentNewsList()}
            guestRecentEvents={settingsRecentSorted}
            onGuestRecentEventClick={(e) => {
                              setBottomNavActive('home');
                              if (e.schoolId) {
                                setSearchParams((prev) => {
                                  const next = new URLSearchParams(prev);
                                  next.set('schoolId', e.schoolId);
                                  return next;
                                });
                              }
                              setSelectedSettingsEvent(e);
              navigate('/', { replace: true });
            }}
            onDeleteAccount={() => setShowDeleteAccountModal(true)}
          />
          </Suspense>
          )
        ) : bottomNavActive === 'liked' ? (
          /* Liked news — same as Saved: list + full post detail when item selected */
          <div style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '1rem' }}>
            {selectedLikedEvent ? (
              <LikedEventDetailView event={selectedLikedEvent} onBack={() => setSelectedLikedEvent(null)} />
            ) : (
              <>
                <div className="d-flex align-items-center gap-2 mb-3">
                  <button type="button" className="btn btn-link p-0 text-decoration-none d-flex align-items-center" onClick={() => setBottomNavActive('settings')} aria-label="Back to Settings">
                    <i className="bi bi-arrow-left" style={{ fontSize: '1.25rem', color: '#1a1f2e' }} />
                  </button>
                  <h2 className="mb-0" style={{ fontSize: '1.25rem', fontWeight: 600, color: '#1a1f2e' }}>Liked posts</h2>
                </div>
                {likedEventsLoading ? (
                  <div className="text-center py-4"><div className="spinner-border text-primary" role="status" /><p className="mt-2 mb-0 small text-muted">Loading…</p></div>
                ) : likedEventsError ? (
                  <div className="text-center py-4">
                    <p className="text-muted small mb-2">Couldn&apos;t load liked list.</p>
                    <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => refetchLikedEvents()}>Try again</button>
                  </div>
                ) : likedEvents.length === 0 ? (
                  <p className="text-muted small">No liked news yet. Like posts from your home feed to see them here.</p>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {(likedEvents as import('../services/user-events.service').LikedEventItem[]).map((event) => {
                      const schoolName = event.school?.name ?? 'School';
                      const schoolLogo = event.school?.image ?? null;
                      const location = event.school?.city ?? event.school?.name ?? event.subCategory?.name ?? '—';
                      return (
                        <div
                          key={event.id}
                          className="d-flex align-items-center gap-3 p-3 rounded-3 border bg-white"
                          style={{ borderColor: '#eee', cursor: 'pointer' }}
                          onClick={() => setSelectedLikedEvent(event)}
                        >
                          {schoolLogo ? (
                            <img src={imageSrc(schoolLogo)} alt="" style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                          ) : (
                            <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#e9ecef', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6c757d', fontWeight: 700, flexShrink: 0 }}>
                              {schoolName.charAt(0)?.toUpperCase() ?? '?'}
                            </div>
                          )}
                          <div className="flex-grow-1 min-w-0">
                            <div style={{ fontWeight: 600, color: '#1a1f2e', fontSize: '0.95rem' }}>{event.title}</div>
                            <div style={{ fontSize: '0.8rem', color: '#6c757d' }}>{location}</div>
                          </div>
                          <i className="bi bi-chevron-right text-muted" style={{ fontSize: '1rem' }} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : bottomNavActive === 'help' ? (
          /* My help queries feed + raise query */
          <div style={{ maxWidth: '600px', margin: '0 auto', paddingBottom: '1rem' }}>
            <div className="d-flex align-items-center gap-2 mb-3">
              <button
                type="button"
                className="btn btn-link p-0 text-decoration-none d-flex align-items-center"
                onClick={() => setBottomNavActive('settings')}
                aria-label="Back to Settings"
              >
                <i className="bi bi-arrow-left" style={{ fontSize: '1.25rem', color: '#1a1f2e' }} />
              </button>
              <h2 className="mb-0" style={{ fontSize: '1.25rem', fontWeight: 600, color: '#1a1f2e' }}>Help — my queries</h2>
            </div>
            <button
              type="button"
              className="btn btn-primary mb-4"
              style={{ borderRadius: '10px' }}
              onClick={() => setShowHelpModal(true)}
            >
              <i className="bi bi-plus-circle me-2" />
              Raise a query to school admin
            </button>
            {myHelpQueries.length === 0 ? (
              <p className="text-muted small">No queries yet. Use the button above if you face any issue.</p>
            ) : (
              <ul className="list-unstyled mb-0">
                {myHelpQueries.map((q: { id: string; message: string; status: string; createdAt: string }) => (
                  <li key={q.id} className="py-3 border-bottom" style={{ borderColor: '#eee' }}>
                    <p className="mb-1 small text-muted">{new Date(q.createdAt).toLocaleString()}</p>
                    <p className="mb-0" style={{ whiteSpace: 'pre-wrap' }}>{q.message}</p>
                    <span className="badge bg-secondary mt-1" style={{ fontSize: '0.75rem' }}>{q.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : bottomNavActive === 'live-events' ? (
          <Suspense fallback={<PublicSectionFallback label="Loading live events…" />}>
            <div className="events-feed-primary">
              <LiveEventsPanel onBack={() => setBottomNavActive('home')} />
            </div>
          </Suspense>
        ) : bottomNavActive === 'apps' ? (
          <Suspense fallback={<PublicSectionFallback label="Loading apps…" />}>
          <EventsAppsScreen
            animationKey={appsScreenKey}
            schoolName={user?.schoolName ?? null}
            signedIn={!!user}
            schoolSocialAccounts={schoolSocialAccounts}
            messagingSection={
              <ClubMessagingBadges
                isAuthenticated={!!user}
                onRequireLogin={() => setShowSettingsLoginPopup(true)}
              />
            }
          />
          </Suspense>
        ) : (
          <div>
            <Fragment>
        <div className="events-feed-primary">
          {bottomNavActive === 'home' &&
            (user || (schoolExternalEnabled && schoolId)) &&
            (user ? true : schoolExternalEnabled) && (
            <div className="home-feed-tabs-shell">
            <div className="home-feed-tabs-row">
              {user ? (
              <button
                type="button"
                className="home-feed-tabs-gear"
                onClick={() => setBottomNavActive('settings')}
                aria-label="Settings"
                title="Settings"
              >
                <i className="bi bi-gear-fill" aria-hidden />
              </button>
              ) : (
                <div className="home-feed-tabs-gear" aria-hidden style={{ pointerEvents: 'none', opacity: 0 }} />
              )}
              <div className="home-feed-tabs" role="tablist" aria-label="School feed">
                <button
                  type="button"
                  role="tab"
                  className={`home-feed-tab ${homeFeedMode === 'mySchool' ? 'active' : ''}`}
                  onClick={() => {
                    setHomeFeedMode('mySchool');
                    setAllSchoolsFilterSchoolId(null);
                    setUpcomingDateFilter(null);
                    setSelectedUpcomingPost(null);
                  }}
                  aria-pressed={homeFeedMode === 'mySchool'}
                >
                  <span className="home-feed-tab-inner">
                    {user && mySchoolTabLogoUrl ? (
                      <img src={mySchoolTabLogoUrl} alt="" className="home-feed-tab-logo" />
                    ) : user ? (
                      <span className="home-feed-tab-logo-fallback" aria-hidden>
                        {(user.name?.trim()?.charAt(0) || 'S').toUpperCase()}
                      </span>
                    ) : (
                      <i className="bi bi-mortarboard home-feed-tab-icon" aria-hidden />
                    )}
                    <span>My school</span>
                  </span>
                </button>
                {schoolExternalEnabled ? (
                <button
                  type="button"
                  role="tab"
                    className={`home-feed-tab ${homeFeedMode === 'external' ? 'active' : ''}`}
                    onClick={() => {
                      setHomeFeedMode('external');
                      setUpcomingDateFilter(null);
                      setSelectedUpcomingPost(null);
                    }}
                    aria-pressed={homeFeedMode === 'external'}
                >
                  <span className="home-feed-tab-inner">
                      <i className="bi bi-box-arrow-in-right home-feed-tab-icon" aria-hidden />
                      <span>External</span>
                  </span>
                </button>
                ) : (
                        <button
                          type="button"
                    role="tab"
                    className={`home-feed-tab ${showAllSchoolsFeed ? 'active' : ''}`}
                            onClick={() => {
                      setHomeFeedMode('allSchools');
                      setUpcomingDateFilter(null);
                      setSelectedUpcomingPost(null);
                    }}
                    aria-pressed={showAllSchoolsFeed}
                  >
                    <span className="home-feed-tab-inner">
                      <i className="bi bi-building home-feed-tab-icon" aria-hidden />
                      <span>All schools</span>
                    </span>
                          </button>
              )}
            </div>
                    </div>
            </div>
          )}
          {bottomNavActive === 'home' && !showExternalHomeFeed && showSchoolFilterUi ? (
            <HomeFeedFilterRow
              showGuestSchoolPicker={showGuestSchoolPicker}
              showAllSchoolsPicker={showAllSchoolsPicker}
              schoolPickerLabel={
                showGuestSchoolPicker
                  ? selectedGuestSchoolName ?? 'Select school'
                  : selectedAllSchoolsFilterName ?? 'Filter by school'
              }
              schoolPickerActive={
                showGuestSchoolPicker ? !!schoolId : !!allSchoolsFilterSchoolId
              }
              onOpenSchoolPicker={openSchoolPicker}
              showCategories={showHomeCategories}
              showSortPillsInline={showHomeSortPillsInline}
              homeContentCategories={homeContentCategories}
              selectedSubCategoryIds={selectedSubCategoryIds}
              contentExpandedCategoryId={contentExpandedCategoryId}
              onCategoryClick={(categoryId, categoryName, isOpen) => {
                const next = isOpen ? null : categoryId;
                setContentExpandedCategoryId(next);
                if (next) eventsFilter?.setSelectedCategory(categoryId, categoryName);
              }}
              onClearContentCategoryFilter={clearContentCategoryFilter}
              feedSort={feedSort}
              onFeedSortChange={handleFeedSortChange}
              showHomeFunnel={showHomeFunnel}
              filterDropdownOpen={filterDropdownOpen}
              onToggleFilterDropdown={() => setFilterDropdownOpen((o) => !o)}
              filterPanelActive={
                filterDropdownOpen ||
                feedSort !== 'latest' ||
                (!user && !!schoolId) ||
                !!loggedInFeedDateFilter ||
                !!loggedInFeedPostTypeFilter ||
                !!(user && showAllSchoolsFeed && allSchoolsFilterSchoolId)
              }
              calendarActive={calendarFilterOpen || !!upcomingDateFilter || loggedInPostTypeDateFilterActive}
              onOpenCalendarFilter={openCalendarFilter}
              onOpenSearch={() => setBottomNavActive('search')}
            />
          ) : null}
          {user && isLoggedInHome && loggedInPostTypeDateFilterActive ? (
            <div className="d-flex align-items-center justify-content-between gap-2 px-2 py-2 small">
              <span className="text-muted">
                Showing news by{' '}
                {loggedInFeedPostTypeFilter === 'event' ? 'event date' : 'post date'} for{' '}
                {formatYmdLabel(loggedInFeedDateFilter!)}
              </span>
                      <button
                        type="button"
                className="btn btn-sm btn-link text-decoration-none p-0"
                        onClick={() => {
                  setLoggedInFeedDateFilter(null);
                  setLoggedInFeedPostTypeFilter(null);
                        }}
                      >
                Clear
                      </button>
                    </div>
          ) : null}

          {user && homeFeedMode === 'mySchool' && showHomeCategories && selectedSubCategoryMeta.length > 0 && (
            <div
              className="d-flex flex-wrap gap-2 px-2 py-2"
              style={{
                backgroundColor: '#fff',
                borderRadius: '0 0 8px 8px',
                marginTop: -1,
              }}
            >
              {selectedSubCategoryMeta.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  className="d-inline-flex align-items-center gap-2 border-0 rounded-pill"
                  style={{
                    backgroundColor: '#212529',
                    color: '#fff',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                    padding: '7px 8px 7px 12px',
                  }}
                  onClick={() => toggleSubCategoryForContent(sub.id, sub.name)}
                  aria-label={`Remove ${sub.name}`}
                >
                  <span>{sub.name}</span>
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-circle"
                    style={{
                      width: 18,
                      height: 18,
                      backgroundColor: 'rgba(255,255,255,0.24)',
                      fontSize: 13,
                      fontWeight: 700,
                      lineHeight: 1,
                    }}
                    aria-hidden
                  >
                    ×
                  </span>
                </button>
              ))}
            </div>
          )}

        {/* Subcategory picker — glass modal (matches mobile EventsScreen) */}
        {showSchoolFilterUi && contentExpandedCategoryId &&
          (() => {
            const cat = homeCategories.find((c: CategoryPublic) => c.id === contentExpandedCategoryId);
            if (!cat) return null;
            return (
              <div
                role="presentation"
                className="subcat-glass-overlay"
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 1060,
                  backgroundColor: 'rgba(0,0,0,0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 20,
                }}
                onClick={() => setContentExpandedCategoryId(null)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="subcat-modal-title"
                  className="subcat-glass-modal"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.82)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                    borderRadius: 22,
                    border: '1px solid rgba(208,220,243,0.9)',
                    width: '100%',
                    maxWidth: 340,
                    maxHeight: '78vh',
                    boxShadow: '0 10px 30px rgba(31, 77, 168, 0.22)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <h2
                    id="subcat-modal-title"
                    className="mb-0 pb-2 border-bottom"
                    style={{
                      fontSize: '1.05rem',
                      fontWeight: 700,
                      color: '#0b1f3f',
                      padding: '12px 18px 10px',
                      borderColor: 'rgba(176,190,215,0.5)',
                    }}
                  >
                    {cat.name}
                  </h2>
                  {cat.subcategories.length === 0 ? (
                    <p className="small mb-0 px-3 py-3" style={{ color: '#0f2b52' }}>
                      No subcategories
                    </p>
                  ) : (
                    <div className="flex-grow-1 overflow-auto" style={{ maxHeight: 360 }}>
                      {cat.subcategories.map((sub: { id: string; name: string }) => {
                        const checked = selectedSubCategoryIds.includes(sub.id);
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            className="w-100 d-flex align-items-center gap-3 border-0 text-start bg-transparent"
                            style={{
                              padding: '11px 18px',
                              borderBottom: '1px solid rgba(176,190,215,0.42)',
                              cursor: 'pointer',
                            }}
                            onClick={() => toggleSubCategoryForContent(sub.id, sub.name)}
                          >
                            <span
                              className="d-inline-flex align-items-center justify-content-center flex-shrink-0"
                              style={{
                                width: 18,
                                height: 18,
                                borderRadius: 4,
                                border: '1px solid rgba(11,31,63,0.48)',
                                backgroundColor: checked ? '#212529' : 'rgba(255,255,255,0.92)',
                                color: '#fff',
                                fontSize: 11,
                                fontWeight: 700,
                              }}
                            >
                              {checked ? '✓' : ''}
                            </span>
                            <span className="fw-semibold" style={{ fontSize: 15, color: '#0b1f3f' }}>
                              {sub.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

        {guestSchoolPickerOpen && (
          <div
            role="presentation"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1060,
              backgroundColor: 'rgba(0,0,0,0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
            onClick={() => setGuestSchoolPickerOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="guest-school-picker-title"
              className="bg-white rounded-3 shadow"
              style={{ width: '100%', maxWidth: 420, maxHeight: '78vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="d-flex align-items-center justify-content-between px-3 py-3 border-bottom">
                <h2 id="guest-school-picker-title" className="h6 mb-0 fw-semibold">Select a school</h2>
                <button type="button" className="btn btn-link p-0 text-secondary" onClick={() => setGuestSchoolPickerOpen(false)} aria-label="Close">
                  <i className="bi bi-x-lg" />
                </button>
              </div>
              <div className="overflow-auto p-2">
                <button
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none mb-2"
                  onClick={() => applySchoolPickerSelection(null)}
                >
                  All schools
                </button>
                {schoolsLoading ? (
                  <div className="text-center py-4">
                    <div className="spinner-border spinner-border-sm text-secondary" role="status" />
                    <p className="small text-muted mt-2 mb-0">Loading schools…</p>
                  </div>
                ) : allSchools.length === 0 ? (
                  <p className="small text-muted text-center py-4 mb-0">No schools found.</p>
                ) : (
                  allSchools.map((s) => {
                    const logoUrl = s.image ? imageSrc(s.image) : '';
                    const isSelected = schoolPickerTarget === 'allSchools'
                      ? allSchoolsFilterSchoolId === s.id
                      : schoolId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={`w-100 btn text-start d-flex align-items-center gap-3 py-2 px-2 mb-1 ${isSelected ? 'btn-dark' : 'btn-light'}`}
                        onClick={() => applySchoolPickerSelection(s.id)}
                      >
                        {logoUrl ? (
                          <img src={logoUrl} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                        ) : (
                          <span className="d-inline-flex align-items-center justify-content-center" style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(26,31,46,0.08)' }}>
                            <i className="bi bi-building" />
                          </span>
                        )}
                        <span className="fw-medium">{s.name}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {calendarFilterOpen && (
          <div
            role="presentation"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1060,
              backgroundColor: 'rgba(0,0,0,0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
            }}
            onClick={() => setCalendarFilterOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="calendar-filter-title"
              className="bg-white rounded-3 shadow"
              style={{ width: '100%', maxWidth: 420, maxHeight: '78vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="d-flex align-items-center justify-content-between px-3 py-3 border-bottom">
                <h2 id="calendar-filter-title" className="h6 mb-0 fw-semibold">
                  {calendarFilterStep === 'date' ? 'Pick a date' : 'Select a school'}
                </h2>
                <button type="button" className="btn btn-link p-0 text-secondary" onClick={() => setCalendarFilterOpen(false)} aria-label="Close">
                  <i className="bi bi-x-lg" />
                </button>
              </div>
              {calendarFilterStep === 'date' ? (
                <div className="p-3 overflow-auto" style={{ maxHeight: 'calc(78vh - 56px)' }}>
                  <p className="small text-muted mb-2">
                    {calendarModalPostTypeDraft
                      ? 'Pick a day for your filter.'
                      : 'Choose how you want to filter news by date.'}
                  </p>
                  <FeedCalendarPostTypePicker
                    value={calendarModalPostTypeDraft}
                    onChange={setCalendarModalPostTypeDraft}
                  />
                  {calendarModalPostTypeDraft ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-link text-decoration-none mb-2 px-0"
                        onClick={() => setCalendarModalPostTypeDraft(null)}
                      >
                        ← Change filter type
                      </button>
                      <FeedCalendarMonthGrid
                        variant="guest"
                        visibleMonth={calendarModalVisibleMonth}
                        selectedDate={new Date(`${calendarFilterDraftDate}T12:00:00`)}
                        markedDates={guestCalendarMarkedDates}
                        onSelectDate={(date) => setCalendarFilterDraftDate(toYmd(date))}
                        onChangeMonth={setCalendarModalVisibleMonth}
                      />
                      <div className="d-flex gap-2 flex-wrap mt-3">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-dark rounded-pill"
                          onClick={() => {
                            const d = new Date();
                            setCalendarFilterDraftDate(toYmd(d));
                            setCalendarModalVisibleMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                          }}
                        >
                          Today
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-dark rounded-pill"
                          onClick={() => {
                            const d = new Date();
                            d.setDate(d.getDate() + 1);
                            setCalendarFilterDraftDate(toYmd(d));
                            setCalendarModalVisibleMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                          }}
                        >
                          Tomorrow
                        </button>
                      </div>
                      {user ? (
                        <button
                          type="button"
                          className="btn btn-dark w-100 rounded-pill mt-3"
                          disabled={!calendarFilterDraftDate}
                          onClick={applyLoggedInCalendarModalFilter}
                        >
                          Apply filter
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-dark w-100 rounded-pill mt-3"
                          disabled={!calendarFilterDraftDate}
                          onClick={() => setCalendarFilterStep('school')}
                        >
                          Next — choose school
                        </button>
                      )}
                    </>
                  ) : null}
                </div>
              ) : (
                <div className="overflow-auto p-2">
                  <p className="small text-muted px-2 mb-2">
                    Events on <strong>{formatYmdLabel(calendarFilterDraftDate)}</strong>
                  </p>
                  <button type="button" className="btn btn-sm btn-link text-decoration-none mb-2" onClick={() => setCalendarFilterStep('date')}>
                    ← Change date
                  </button>
                  {schoolsLoading ? (
                    <div className="text-center py-4">
                      <div className="spinner-border spinner-border-sm text-secondary" role="status" />
                    </div>
                  ) : allSchools.length === 0 ? (
                    <p className="small text-muted text-center py-4 mb-0">No schools found.</p>
                  ) : (
                    allSchools.map((s) => {
                      const logoUrl = s.image ? imageSrc(s.image) : '';
                      return (
                        <button
                          key={s.id}
                          type="button"
                          className="w-100 btn btn-light text-start d-flex align-items-center gap-3 py-2 px-2 mb-1"
                          onClick={() => applyCalendarFilter(s.id)}
                        >
                          {logoUrl ? (
                            <img src={logoUrl} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                          ) : (
                            <span className="d-inline-flex align-items-center justify-content-center" style={{ width: 36, height: 36, borderRadius: '50%', background: 'rgba(26,31,46,0.08)' }}>
                              <i className="bi bi-building" />
                            </span>
                          )}
                          <span className="fw-medium">{s.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Loading popup: 3 sec when school has approved news, then close filter and show news */}
        {showSchoolLoadingPopup && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Fetching school news"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1060,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.4)',
            }}
          >
            <div
              style={{
                backgroundColor: '#fff',
                borderRadius: '16px',
                padding: '2rem',
                minWidth: '220px',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1rem',
              }}
            >
              <div className="spinner-border text-primary" role="status" style={{ width: '3rem', height: '3rem' }} />
              <p className="mb-0" style={{ fontWeight: 500, color: '#1a1f2e' }}>Fetching news of the school…</p>
            </div>
          </div>
        )}

        {/* No-news popup: school has 0 approved posts */}
        {showNoNewsPopup && schoolId && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="School news"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1060,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.4)',
            }}
            onClick={() => setShowNoNewsPopup(false)}
          >
            <div
              style={{
                backgroundColor: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                maxWidth: '380px',
                width: '90%',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#1a1f2e', marginBottom: '1rem' }}>
                News from this school
              </h3>
              <p className="text-muted mb-0" style={{ fontSize: '0.95rem' }}>
                News of this school will be coming soon.
              </p>
              <p className="small text-muted mb-2 mt-2" style={{ maxWidth: '100%' }}>
                Approved news from this school will appear here once category admins approve posts.
              </p>
              {!user && (
                <p className="small text-muted mb-3">
                  Sign in or register with your school to like, comment, and save.
                </p>
              )}
              <div className="d-flex justify-content-end">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ borderRadius: '8px' }}
                  onClick={() => setShowNoNewsPopup(false)}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Success modal when user returns from Google OAuth after adding event */}
        {googleCalReturnSuccess && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Event added"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1070,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.4)',
            }}
            onClick={() => setGoogleCalReturnSuccess(false)}
          >
            <div
              style={{
                backgroundColor: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                maxWidth: '380px',
                width: '90%',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <p className="mb-0 fw-medium" style={{ color: '#1a1f2e', fontSize: '1rem' }}>
                The event has been added to your Google Calendar successfully.
              </p>
              <div className="d-flex justify-content-end mt-3">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ borderRadius: '8px' }}
                  onClick={() => setGoogleCalReturnSuccess(false)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Error modal when Google OAuth or add-event fails */}
        {googleCalReturnError && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Error"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1070,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0,0,0,0.4)',
            }}
            onClick={() => setGoogleCalReturnError(null)}
          >
            <div
              style={{
                backgroundColor: '#fff',
                borderRadius: '16px',
                padding: '1.5rem',
                maxWidth: '380px',
                width: '90%',
                boxShadow: '0 8px 32px rgba(0,0,0,0.12)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <p className="mb-0 fw-medium text-danger" style={{ fontSize: '1rem' }}>
                Could not add event to Google Calendar
              </p>
              <p className="small text-muted mt-2 mb-3">{googleCalReturnError}</p>
              <div className="d-flex justify-content-end">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ borderRadius: '8px' }}
                  onClick={() => setGoogleCalReturnError(null)}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Spotlight-style search bar (shown when filter mode is search) */}
        {filterMode === 'search' && (
          <div
            className="mb-4"
            style={{
              maxWidth: '560px',
              margin: '0 auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.5rem 1rem',
                borderRadius: '12px',
                backgroundColor: '#fff',
                boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
                border: '1px solid #e9ecef',
              }}
            >
              <i className="bi bi-search text-muted" style={{ fontSize: '1.25rem' }} />
              <input
                type="text"
                className="form-control border-0 p-0"
                placeholder="Search news… (e.g. title, description, category)"
                value={eventsFilter?.searchQuery ?? ''}
                onChange={(e) => eventsFilter?.setSearchQuery(e.target.value)}
                autoFocus
                style={{ fontSize: '1rem', boxShadow: 'none' }}
              />
              <button
                type="button"
                className="btn btn-link p-0 text-muted text-decoration-none"
                onClick={() => { setFilterMode('none'); eventsFilter?.setSearchQuery(''); }}
                aria-label="Close search"
              >
                <i className="bi bi-x-lg" />
              </button>
            </div>
            <p className="small text-muted mt-1 mb-0">Search across all schools. Use ⌘+K to focus search (coming soon).</p>
          </div>
        )}

        {/* School filter cards (shown when filter mode is school) */}
        {filterMode === 'school' && (
          <div className="mb-4">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span style={{ fontWeight: 600, color: '#1a1f2e' }}>Select a school</span>
              <div className="d-flex gap-2">
                {schoolId && !user && (
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-decoration-none"
                    onClick={() => { clearSchoolFilter(); setFilterMode('none'); }}
                  >
                    Clear filter
                  </button>
                )}
                {schoolId && user && (
                  <button
                    type="button"
                    className="btn btn-sm btn-link text-decoration-none"
                    onClick={() => { clearSchoolFilter(); setFilterMode('none'); }}
                  >
                    Show all events
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none"
                  onClick={() => setFilterMode('none')}
                >
                  Close
                </button>
              </div>
            </div>
            <div className="row justify-content-center g-3">
              {schoolsLoading ? (
                <div className="col-12 text-center py-4">
                  <div className="spinner-border text-secondary" role="status" />
                  <p className="mt-2 mb-0 small text-muted">Loading schools…</p>
                </div>
              ) : schoolsForFilter.length === 0 ? (
                <div className="col-12 text-center py-4 text-muted small">No schools found.</div>
              ) : (
              schoolsForFilter.map((s) => {
                const logoUrl = s.image ? imageSrc(s.image) : '';
                const isSelected = schoolId === s.id;
                return (
                  <div key={s.id} className="col-md-3 col-sm-6">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => selectSchool(s.id)}
                      onKeyDown={(e) => e.key === 'Enter' && selectSchool(s.id)}
                      style={{
                        border: '1px solid rgb(26, 31, 46)',
                        borderRadius: '4px',
                        padding: '1.5rem',
                        backgroundColor: isSelected ? 'rgb(26 31 46 / 5%)' : 'white',
                        cursor: 'pointer',
                        transition: '0.3s',
                        textAlign: 'center',
                        minHeight: '100px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#1a1f2e',
                      }}
                    >
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt=""
                          style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', marginBottom: '0.5rem' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: '50%',
                            background: 'rgb(26 31 46 / 8%)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: '0.5rem',
                          }}
                        >
                          <i className="bi bi-building" style={{ fontSize: '1.25rem', color: '#1a1f2e' }} />
                        </div>
                      )}
                      <span style={{ fontWeight: '500', fontSize: '1rem' }}>{s.name}</span>
                    </div>
                  </div>
                );
              })
              )}
            </div>
          </div>
        )}

        {filterMode !== 'school' && (
          <div
            key={user && bottomNavActive === 'home' ? `feed-${homeFeedMode}` : 'feed-single'}
            className={user && bottomNavActive === 'home' ? 'feed-tab-slide' : ''}
            style={{ minHeight: 0 }}
          >
        {selectedSettingsEvent ? (
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            <button
              type="button"
              className="btn btn-link btn-sm text-decoration-none mb-2 p-0"
              onClick={() => setSelectedSettingsEvent(null)}
            >
              ← Back to all news
            </button>
            <EventPostCard
              event={selectedSettingsEvent}
              likeCount={engagement?.likes?.[selectedSettingsEvent.id] ?? 0}
              commentCount={engagement?.commentCounts?.[selectedSettingsEvent.id] ?? 0}
              isLiked={engagement?.likedByMe?.includes(selectedSettingsEvent.id) ?? false}
              isSaved={engagement?.savedByMe?.includes(selectedSettingsEvent.id) ?? false}
              currentUserId={user?.id}
              onLike={() => likeMutation.mutate(selectedSettingsEvent.id)}
              onSave={() => saveMutation.mutate(selectedSettingsEvent.id)}
              onCommentAdded={() => queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] })}
            />
          </div>
        ) : selectedUpcomingPost ? (
          <UpcomingPostDetailCard
            post={selectedUpcomingPost}
            onClose={() => { setSelectedUpcomingPost(null); }}
          />
        ) : upcomingDateFilter ? (
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
              <span className="small text-muted">
                News for {formatYmdLabel(upcomingDateFilter)}
                {calendarFilterSchoolName ? ` · ${calendarFilterSchoolName}` : ''}
              </span>
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={clearCalendarFilter}>Show regular feed</button>
            </div>
            {calendarApprovedLoading || calendarScheduledLoading || upcomingPostsLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-secondary" role="status" />
                <p className="mt-2 mb-0 small text-muted">Loading news for this date…</p>
          </div>
            ) : calendarFeedItems.length === 0 && calendarScheduledEvents.length === 0 && upcomingPostsByDate.length === 0 ? (
              <p className="text-muted text-center py-4">
                {calendarFilterSchoolName
                  ? `No posted, scheduled, or upcoming news for ${calendarFilterSchoolName} on this date.`
                  : 'No news for this date.'}
              </p>
            ) : (
              <>
            {calendarFeedItems.length > 0 && (
              <div className="mb-4">
                <p className="small fw-semibold text-secondary mb-2">Posted news</p>
                {bottomNavActive === 'home' ? (
                  <InshortsHomeFeed
                    feedItems={calendarFeedItems}
                    onFeedSwipeDirection={(direction) => setBottomNavVisible(direction === 'down')}
                    userId={user?.id}
                    likeCount={(id) =>
                      user
                        ? (engagement?.likes?.[id] ?? calendarPublicEngagementCounts?.likes?.[id] ?? 0)
                        : (calendarPublicEngagementCounts?.likes?.[id] ?? 0)}
                    commentCount={(id) =>
                      user
                        ? (engagement?.commentCounts?.[id] ?? calendarPublicEngagementCounts?.commentCounts?.[id] ?? 0)
                        : (calendarPublicEngagementCounts?.commentCounts?.[id] ?? 0)}
                    isLiked={(id) => !!user && (engagement?.likedByMe?.includes(id) ?? false)}
                    isSaved={(id) => !!user && (engagement?.savedByMe?.includes(id) ?? false)}
                    onLike={(eventId) => likeMutation.mutate(eventId)}
                    onSave={(eventId) => saveMutation.mutate(eventId)}
                    onCommentAdded={() => queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] })}
                    onSponsoredClick={() => {}}
                    onBannerClick={() => {}}
                  />
                ) : (
                  calendarFeedItems.map((item) =>
                    item.type === 'event' ? (
                      <EventPostCard
                        key={item.event.id}
                        event={item.event}
                        likeCount={calendarPublicEngagementCounts?.likes?.[item.event.id] ?? 0}
                        commentCount={calendarPublicEngagementCounts?.commentCounts?.[item.event.id] ?? 0}
                        isLiked={!!user && (engagement?.likedByMe?.includes(item.event.id) ?? false)}
                        isSaved={!!user && (engagement?.savedByMe?.includes(item.event.id) ?? false)}
                        currentUserId={user?.id}
                        onLike={() => likeMutation.mutate(item.event.id)}
                        onSave={() => saveMutation.mutate(item.event.id)}
                        onCommentAdded={() => queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] })}
                      />
                    ) : null,
                  )
                )}
              </div>
            )}
            {calendarScheduledEvents.length > 0 && (
              <div className="mb-4">
                <p className="small fw-semibold text-secondary mb-2">Scheduled news</p>
                <div className="d-flex flex-column gap-2">
                  {calendarScheduledEvents.map((event: ApprovedEventPublic) => (
                    <div key={event.id} className="shadow-sm rounded-3 p-3 d-flex align-items-center gap-3" style={{ backgroundColor: '#fff' }}>
                      {event.school?.image ? (
                        <img src={imageSrc(event.school.image)} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'linear-gradient(63deg, rgb(39 158 247 / 35%), rgb(87 177 245 / 36%))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#1a1f2e', fontSize: '1rem', flexShrink: 0 }}>
                          {event.school?.name?.charAt(0)?.toUpperCase() ?? '?'}
                        </div>
                      )}
                      <div style={{ flex: '1 1 0', minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: '#1a1f2e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={event.title}>{event.title}</div>
                        <div className="small text-muted">
                          {event.publishAt ? formatDate(event.publishAt) : 'Scheduled'}
                          {event.subCategory?.name ? ` · ${event.subCategory.name}` : ''}
            </div>
          </div>
                      <span className="badge text-bg-warning" style={{ flexShrink: 0 }}>Scheduled</span>
            </div>
                  ))}
                </div>
              </div>
            )}
            {upcomingPostsByDate.length > 0 && (
              <div>
                <p className="small fw-semibold text-secondary mb-2">Upcoming news</p>
              <div className="d-flex flex-column gap-2">
                {upcomingPostsByDate.map((post: UpcomingPostPublic) => (
                  <div key={post.id} className="shadow-sm rounded-3 p-0 d-flex align-items-stretch" style={{ backgroundColor: '#fff', overflow: 'visible' }}>
                    <button
                      type="button"
                      className="border-0 text-start p-3 bg-transparent flex-grow-1"
                      style={{
                        display: 'flex',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: '0.75rem',
                        cursor: 'pointer',
                        minWidth: 0,
                      }}
                      onClick={() => setSelectedUpcomingPost(post)}
                    >
                      {post.school?.image ? (
                        <img src={imageSrc(post.school.image)} alt="" style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'linear-gradient(63deg, rgb(39 158 247 / 35%), rgb(87 177 245 / 36%))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: '#1a1f2e', fontSize: '1rem', flexShrink: 0 }}>
                          {post.school?.name?.charAt(0)?.toUpperCase() ?? '?'}
                        </div>
                      )}
                      <span style={{ flex: '1 1 0', minWidth: 0, fontWeight: 600, color: '#1a1f2e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'left' }} title={post.title}>{post.title}</span>
                      <span className="small text-muted" style={{ flexShrink: 0, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={post.school?.name ?? 'School'}>{post.school?.name ?? 'School'}</span>
                      <i className="bi bi-chevron-right text-muted" style={{ flexShrink: 0 }} />
                    </button>
                    <div className="d-flex align-items-center pe-2" style={{ position: 'relative' }}>
                      <button
                        ref={googleCalDropdownPostId === post.id ? googleCalAnchorRef : undefined}
                        type="button"
                        className="btn btn-link p-1 text-secondary border-0"
                        style={{ minWidth: 36, minHeight: 36 }}
                        aria-label="Add to Google Calendar"
                        aria-expanded={googleCalDropdownPostId === post.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          setGoogleCalDropdownPostId(googleCalDropdownPostId === post.id ? null : post.id);
                        }}
                      >
                        <i className="bi bi-calendar-plus" style={{ fontSize: '1.25rem' }} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              </div>
            )}
              </>
            )}
            {googleCalDropdownPostId && googleCalDropdownPosition && (() => {
              const post = upcomingPostsByDate.find((p: UpcomingPostPublic) => p.id === googleCalDropdownPostId);
              if (!post) return null;
              const { top, left } = googleCalDropdownPosition;
              return createPortal(
                <div
                  className="dropdown-menu show shadow-sm border py-1 bg-white"
                  style={{
                    position: 'fixed',
                    left,
                    top,
                    minWidth: '200px',
                    borderRadius: '8px',
                    zIndex: 1060,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="dropdown-item small"
                    onClick={(e) => {
                      e.stopPropagation();
                      const returnUrl = `${window.location.origin}/`;
                      const url = buildGoogleCalendarAddAuthUrl(post, returnUrl);
                      window.open(url, '_blank', 'noopener,noreferrer');
                      setGoogleCalDropdownPostId(null);
                      setGoogleCalDropdownPosition(null);
                    }}
                  >
                    Add to Google Calendar
                  </button>
                </div>,
                document.body,
              );
            })()}
          </div>
        ) : bottomNavActive === 'home' && showExternalHomeFeed && user ? (
          <Suspense fallback={<PublicSectionFallback label="Loading feed…" />}>
          <ExternalPublicFeedPanel
            signedIn
            onSignIn={openGuestLogin}
            onFeedSwipeDirection={(direction) => setBottomNavVisible(direction === 'down')}
          />
          </Suspense>
        ) : isLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-secondary" role="status" />
            <p className="mt-2 mb-0" style={{ color: '#6c757d' }}>Loading…</p>
          </div>
        ) : error ? (
          <div className="alert alert-danger d-flex align-items-center justify-content-between flex-wrap gap-2" style={{ borderRadius: '8px' }}>
            <span>{getApiErrorMessage(error, 'Failed to load events. Check that the API is reachable and CORS allows this site.')}</span>
            <button
              type="button"
              className="btn btn-outline-danger btn-sm"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: ['public', 'events', 'approved'] });
              }}
            >
              Retry
            </button>
          </div>
        ) : feedItems.length === 0 &&
          !(bottomNavActive === 'home' && showExternalHomeFeed && !user) ? (
          <div className="card border-0 shadow-sm" style={{ borderRadius: '12px' }}>
            <div className="card-body text-center py-5 px-4">
              <i className="bi bi-newspaper" style={{ fontSize: '3rem', color: '#6c757d', marginBottom: '1rem' }} />
              <p className="text-muted mb-0">
                {eventsFilter?.searchQuery?.trim()
                  ? 'No news matches your search.'
                  : schoolId && !showExternalHomeFeed
                    ? 'No approved news for this school yet.'
                    : 'No approved news yet.'}
              </p>
              {!eventsFilter?.searchQuery?.trim() && !schoolId && (
                <p className="small text-muted mt-2 mb-0" style={{ maxWidth: '420px', marginLeft: 'auto', marginRight: 'auto' }}>
                  <strong>Approved</strong> news from schools appears here after category admin approval. Use <strong>Blogs</strong> in the nav for blog posts.
                </p>
              )}
              {!eventsFilter?.searchQuery?.trim() && schoolId && (
                <button
                  type="button"
                  className="btn btn-link btn-sm text-decoration-none mt-2"
                  onClick={() => setShowNoNewsPopup(true)}
                >
                  View message
                </button>
              )}
              {!eventsFilter?.searchQuery?.trim() && !schoolId && !user && (
                <p className="small text-muted mt-2 mb-0">
                  Sign in or register with your school to like, comment, and save.
                </p>
              )}
            </div>
          </div>
        ) : bottomNavActive === 'home' ? (
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            {showExternalHomeFeed && !user ? (
              <Suspense fallback={<PublicSectionFallback label="Loading feed…" />}>
                <ExternalPublicFeedPanel signedIn={false} onSignIn={openGuestLogin} />
              </Suspense>
            ) : null}
            <InshortsHomeFeed
              key={feedSort}
              feedItems={feedItems}
              onFeedSwipeDirection={(direction) => {
                setBottomNavVisible(direction === 'down');
              }}
              userId={user?.id}
              likeCount={(id) =>
                user
                  ? (engagement?.likes?.[id] ?? publicEngagementCounts?.likes?.[id] ?? 0)
                  : (publicEngagementCounts?.likes?.[id] ?? 0)}
              commentCount={(id) =>
                user
                  ? (engagement?.commentCounts?.[id] ?? publicEngagementCounts?.commentCounts?.[id] ?? 0)
                  : (publicEngagementCounts?.commentCounts?.[id] ?? 0)}
              isLiked={(id) => !!user && (engagement?.likedByMe?.includes(id) ?? false)}
              isSaved={(id) => !!user && (engagement?.savedByMe?.includes(id) ?? false)}
              onLike={(eventId) => likeMutation.mutate(eventId)}
              onSave={(eventId) => saveMutation.mutate(eventId)}
              onCommentAdded={() => queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] })}
              onSponsoredClick={(ad) => {
                const url = ad.externalLink?.trim();
                if (url) window.open(url, '_blank', 'noopener,noreferrer');
                void publicEventsService.recordSponsoredAdClick(ad.id).then((r) => {
                  if (!url && r.redirectUrl) window.open(r.redirectUrl, '_blank', 'noopener,noreferrer');
                }).catch(() => {});
              }}
              onBannerClick={(b) => {
                const url = b.externalLink?.trim();
                if (url) window.open(url, '_blank', 'noopener,noreferrer');
                void publicEventsService.recordBannerAdClick(b.id).then((r) => {
                  if (!url && r.redirectUrl) window.open(r.redirectUrl, '_blank', 'noopener,noreferrer');
                }).catch(() => {});
              }}
            />
            {hasNextPage ? (
              <div className="text-center py-3">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  disabled={isFetchingNextPage}
                  onClick={() => void fetchNextPage()}
                >
                  {isFetchingNextPage ? 'Loading…' : 'Load more news'}
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div style={{ maxWidth: '600px', margin: '0 auto' }}>
            {feedItems.map((item, feedIndex) =>
              item.type === 'event' ? (
                <EventPostCard
                  key={item.event.id}
                  event={item.event}
                  likeCount={user ? (engagement?.likes?.[item.event.id] ?? 0) : (publicEngagementCounts?.likes?.[item.event.id] ?? 0)}
                  commentCount={user ? (engagement?.commentCounts?.[item.event.id] ?? 0) : (publicEngagementCounts?.commentCounts?.[item.event.id] ?? 0)}
                  isLiked={!!user && (engagement?.likedByMe?.includes(item.event.id) ?? false)}
                  isSaved={!!user && (engagement?.savedByMe?.includes(item.event.id) ?? false)}
                  currentUserId={user?.id}
                  onLike={() => likeMutation.mutate(item.event.id)}
                  onSave={() => saveMutation.mutate(item.event.id)}
                  onCommentAdded={() => queryClient.invalidateQueries({ queryKey: ['public', 'events', 'engagement'] })}
                />
              ) : item.type === 'sponsored' ? (
                <SponsoredAdCard key={`sponsored-${feedIndex}-${item.ad.id}`} ad={item.ad} />
              ) : (
                <BannerAdCard key={`banner-${feedIndex}-${item.banner.id}`} banner={item.banner} />
              ),
            )}
          </div>
        )}
          </div>
        )}

          </div>
          </Fragment>
          </div>
        )}
      </div>

      {/* Login / sign-up — global so guests can auth from Events home (e.g. club group chat) */}
      {showSettingsLoginPopup && !user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-login-title"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: '72px',
            zIndex: 1060,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            backgroundColor: 'rgba(255, 255, 255, 0.5)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          }}
          onClick={() => !settingsLoginLoading && setShowSettingsLoginPopup(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '380px',
              background: 'rgba(255, 255, 255, 0.9)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              borderRadius: '16px',
              padding: '2rem',
              boxShadow: '0 8px 32px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.8)',
              border: '1px solid rgba(255,255,255,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex justify-content-between align-items-start mb-3">
              <div className="flex-grow-1" />
              <button
                type="button"
                className="btn btn-link p-0 text-secondary"
                style={{ fontSize: '1.25rem', lineHeight: 1 }}
                onClick={() => !settingsLoginLoading && setShowSettingsLoginPopup(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="text-center mb-3" style={{ fontFamily: "'Poppins', sans-serif", fontSize: '1.5rem', fontWeight: 700, color: '#1a1f2e' }}>
              Sembuzz
            </div>
            {settingsLoginView === 'forgot' ? (
              <Suspense fallback={<PublicSectionFallback />}>
              <UserForgotPasswordPanel
                compact
                initialEmail={settingsLoginEmail}
                onBackToLogin={() => setSettingsLoginView('login')}
                onSuccess={() => {
                  setSettingsLoginPassword('');
                  setSettingsLoginError(null);
                }}
              />
              </Suspense>
            ) : (
              <>
                <h2 id="settings-login-title" className="text-center mb-4" style={{ fontSize: '1.15rem', fontWeight: 600, color: '#495057' }}>
                  Login to your Account
                </h2>
                <form onSubmit={handleSettingsLoginSubmit}>
                  <div className="mb-3">
                    <input
                      type="email"
                      className="form-control"
                      placeholder="Email"
                      value={settingsLoginEmail}
                      onChange={(e) => { setSettingsLoginEmail(e.target.value); setSettingsLoginError(null); }}
                      autoComplete="email"
                      style={{ borderRadius: '10px', border: '1px solid #dee2e6' }}
                    />
                  </div>
                  <div className="mb-1">
                    <PasswordInput
                      placeholder="Password"
                      value={settingsLoginPassword}
                      onChange={(value) => {
                        setSettingsLoginPassword(value);
                        setSettingsLoginError(null);
                      }}
                      autoComplete="current-password"
                      style={{ borderRadius: '10px' }}
                      className="form-control"
                    />
                  </div>
                  <div className="text-end mb-3">
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 text-secondary text-decoration-none"
                      onClick={() => setSettingsLoginView('forgot')}
                    >
                      Forgot password?
                    </button>
                  </div>
                  {settingsLoginError && (
                    <div className="small text-danger mb-2">{settingsLoginError}</div>
                  )}
                  <button
                    type="submit"
                    className="btn btn-dark rounded-pill w-100"
                    disabled={settingsLoginLoading}
                    style={{
                      borderRadius: '10px',
                      fontWeight: 500,
                      padding: '0.6rem 1rem',
                    }}
                  >
                    {settingsLoginLoading ? 'Signing in…' : 'Sign in'}
                  </button>
                </form>
                <p className="text-center mt-3 mb-0 small text-muted">
                  Create new account?{' '}
                  <button
                    type="button"
                    className="btn btn-link p-0 text-primary text-decoration-none"
                    onClick={() => { setShowSettingsLoginPopup(false); setShowSignupPopup(true); }}
                  >
                    Sign up
                  </button>
                </p>
                <hr className="my-3" />
                <div className="d-flex flex-wrap gap-3 small justify-content-center">
                  <a href="https://sembuzz.com/#privacy" target="_blank" rel="noopener noreferrer" className="text-secondary">
                    Privacy policy
                  </a>
                  <a href="https://sembuzz.com/#terms-of-service" target="_blank" rel="noopener noreferrer" className="text-secondary">
                    Terms and conditions
                  </a>
                </div>
                <button
                  type="button"
                  className="btn btn-link btn-sm w-100 mt-2 p-0 text-secondary text-decoration-none"
                  onClick={() => !settingsLoginLoading && setShowSettingsLoginPopup(false)}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {showSignupPopup && !user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-signup-title"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: '72px',
            zIndex: 1060,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            backgroundColor: 'rgba(255, 255, 255, 0.5)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          }}
          onClick={() => setShowSignupPopup(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: 'rgba(255, 255, 255, 0.9)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              borderRadius: '16px',
              padding: '2rem',
              boxShadow: '0 8px 32px rgba(0,0,0,0.12), inset 0 1px 0 rgba(255,255,255,0.8)',
              border: '1px solid rgba(255,255,255,0.5)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex justify-content-between align-items-start mb-2">
              <div className="flex-grow-1" />
              <button
                type="button"
                className="btn btn-link p-0 text-secondary"
                style={{ fontSize: '1.25rem', lineHeight: 1 }}
                onClick={() => setShowSignupPopup(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="text-center mb-3" style={{ fontFamily: "'Poppins', sans-serif", fontSize: '1.5rem', fontWeight: 700, color: '#1a1f2e' }}>
              Sembuzz
            </div>
            <h2 id="settings-signup-title" className="text-center mb-2" style={{ fontSize: '1.15rem', fontWeight: 600, color: '#1a1f2e' }}>
              How are you able to create an account?
            </h2>
            <p className="text-center text-muted small mb-4">
              Choose the option that applies to you. This helps us verify your identity.
            </p>
            <div className="d-flex flex-column gap-3 mb-4">
              <button
                type="button"
                className="btn w-100 py-3 d-flex flex-column align-items-center text-start"
                style={{
                  borderRadius: '12px',
                  border: '1px solidrgb(0, 0, 0)',
                  backgroundColor: 'rgb(255, 255, 255)',
                  color: '#0d6efd',
                }}
                onClick={() => {
                  setShowSignupPopup(false);
                  navigate('/register', { state: { registrationMethod: 'school_domain' } });
                }}
              >
                <i className="bi text-dark bi-building" style={{ fontSize: '2rem', marginBottom: '0.5rem' }} />
                <span className="fw-semibold text-dark">School domain</span>
                <small className="text-muted mt-1 text-center" style={{ color: '#6c757d' }}>
                  I have an email with my school&apos;s domain (e.g. @sembuzz.com)
                </small>
              </button>
              <button
                type="button"
                className="btn btn-outline-dark w-100 py-3 d-flex flex-column align-items-center text-start"
                style={{ borderRadius: '12px', borderWidth: '1px' }}
                onClick={() => {
                  setShowSignupPopup(false);
                  navigate('/register', { state: { registrationMethod: 'gmail' } });
                }}
              >
                <span className="fw-semibold" style={{ fontSize: '1.5rem', marginBottom: '0.5rem' }}>G</span>
                <span className="fw-semibold">Gmail / Yahoo / other</span>
                <small className=" mt-1 text-center">
                  I will use a personal email (Gmail, Yahoo, etc.); upload a school doc for admin approval
                </small>
              </button>
            </div>
            <hr className="my-3" />
            <div className="d-flex flex-wrap gap-3 small justify-content-center">
              <a href="https://sembuzz.com/#privacy" target="_blank" rel="noopener noreferrer" className="text-secondary">
                Privacy policy
              </a>
              <a href="https://sembuzz.com/#terms-of-service" target="_blank" rel="noopener noreferrer" className="text-secondary">
                Terms and conditions
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Club group chat — approved members only (Apps screen handles join requests) */}
      <ClubGroupChatWidget
        visible={!!user && bottomNavActive === 'apps'}
        isAuthenticated={!!user}
        currentUserId={user?.id}
        onRequireLogin={() => setShowSettingsLoginPopup(true)}
      />

      </main>
      </div>
    </div>
  );
}
