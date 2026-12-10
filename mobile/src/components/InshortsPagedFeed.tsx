import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Linking,
  FlatList,
  RefreshControl,
  StyleSheet,
  TextInput,
  Modal,
  ScrollView,
  ActivityIndicator,
  Alert,
  Pressable,
  type ListRenderItem,
} from 'react-native';
import { assignBannersToEventSlides, type PublicFeedItem } from '../utils/publicFeed';
import type { ApprovedEventPublic, SponsoredAdPublic, BannerAdPublic } from '../services/events';
import { canPrefetchImage, imageSrc, imageSrcWithVariant } from '../utils/image';
import { SchoolLogo } from './SchoolLogo';
import { CachedImage } from './CachedImage';
import {
  recordBannerAdView,
  recordBannerAdClick,
  recordSponsoredAdView,
  recordSponsoredAdClick,
} from '../services/events';
import { userEventsService, type EventCommentResponse } from '../services/userEvents';
import {
  EventPostPublicDescriptionRow,
  EventPostPublicMeta,
} from './EventPostPublicContent';
import {
  parseEventActionButtonsPublic,
  computeInshortsFeedDescriptionMaxLines,
  computeInshortsFeedDescriptionMaxWords,
  isKnowMoreActionLabel,
  getEventKnowMoreUrl,
  getEventAdminSourceUrl,
  truncateWords,
} from '../utils/eventPostPublic';
import { feedActionPillColors } from '../utils/feedActionPills';
import { TOOLBAR_ICON_SIZE } from '../navigation/tabBarMetrics';
import { UserBookmarkedEventDetailModal } from './UserBookmarkedEventDetail';

/** Overlay on post hero — icon matches tabs; slightly smaller hit than full toolbar slot. */
const FEED_ENGAGE_BTN_SIZE = TOOLBAR_ICON_SIZE + 8;
import {
  formatPostedDateDisplay,
  formatRelativeTime,
  getPostedDateIso,
} from '../utils/formatRelativeTime';
import {
  eventDateToYmd,
  formatEventDateHeroPillLabel,
  getPostedDateYmd,
  getTodayYmdLocal,
} from '../utils/eventFeedDate';

export { formatRelativeTime };
import { Ionicons } from '@expo/vector-icons';

const SPONSORED_AD_BG = '#f1f7ff';
const INFO_PILL_BG = '#cff4fc';
const INFO_PILL_TEXT = '#055160';

function parseImageUrlsJson(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((u): u is string => typeof u === 'string') : [];
  } catch {
    return [];
  }
}

/** Vertical padding on `pageRoot` (top only; bottom flush with feed slide). */
const FEED_PAGE_ROOT_PAD_TOP = 4;
const FEED_PAGE_ROOT_PAD_BOTTOM = 0;
const FEED_PAGE_ROOT_PAD_Y = FEED_PAGE_ROOT_PAD_TOP + FEED_PAGE_ROOT_PAD_BOTTOM;
/** School row under hero (`metaRow` padding + logo). */
const FEED_META_ROW_BUDGET = 54;
/** Minimum body under hero for title, meta, know more, posted date (footer pills are separate). */
const FEED_POST_DETAILS_MIN = 176;

function feedPageInnerHeight(pageHeight: number): number {
  return Math.max(160, pageHeight - FEED_PAGE_ROOT_PAD_Y);
}

/**
 * Hero height — action pills are pinned in `feedCardFooter` (not in the scroll view).
 * Description fills remaining flex; word limit is computed from the description slot height.
 */
function computeFeedHeroHeight(pageHeight: number, actionButtonCount: number): number {
  const footerBudget =
    actionButtonCount > 0 ? 12 + Math.ceil(actionButtonCount / 2) * 50 + 12 : 0;
  const reserved = FEED_META_ROW_BUDGET + footerBudget + FEED_POST_DETAILS_MIN;
  const maxByRatio = Math.round(pageHeight * 0.4);
  const maxByPage = pageHeight - reserved;
  return Math.max(112, Math.min(maxByRatio, maxByPage));
}

function InshortsEventPage({
  event,
  pageHeight,
  alignTop,
  userId,
  likeCount,
  commentCount,
  isLiked,
  isSaved,
  onLike,
  onSave,
  onCommentAdded,
  banner,
  onBannerClick,
}: {
  event: ApprovedEventPublic;
  pageHeight: number;
  alignTop: boolean;
  userId: string | null;
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  isSaved: boolean;
  onLike: () => void;
  onSave: () => void;
  onCommentAdded: () => void;
  banner?: BannerAdPublic | null;
  onBannerClick: (b: BannerAdPublic) => void;
}) {
  const images = event.imageUrls ? parseImageUrlsJson(event.imageUrls) : [];
  const firstImage = images[0];
  const actionButtons = parseEventActionButtonsPublic(event.actionButtons).filter(
    (b) => !isKnowMoreActionLabel(b.label),
  );
  const postedDisplay = formatPostedDateDisplay(getPostedDateIso(event));
  const innerPageHeight = feedPageInnerHeight(pageHeight);
  const imgH = computeFeedHeroHeight(innerPageHeight, actionButtons.length);
  const sourceUrl = getEventKnowMoreUrl(event) ?? '';
  const [knowMoreChooserVisible, setKnowMoreChooserVisible] = React.useState(false);
  const [inAppPostVisible, setInAppPostVisible] = React.useState(false);
  const [commentsOpen, setCommentsOpen] = React.useState(false);
  const [comments, setComments] = React.useState<EventCommentResponse[]>([]);
  const [commentsLoading, setCommentsLoading] = React.useState(false);
  const [commentText, setCommentText] = React.useState('');
  const [posting, setPosting] = React.useState(false);
  const [deleteId, setDeleteId] = React.useState<string | null>(null);
  const [authHintVisible, setAuthHintVisible] = React.useState(false);
  const authHintTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [descSlotHeight, setDescSlotHeight] = React.useState(0);
  const [descSlotWidth, setDescSlotWidth] = React.useState(0);
  const trimmedDesc = (event.description ?? '').trim();
  const descriptionMaxWords = React.useMemo(
    () => computeInshortsFeedDescriptionMaxWords(descSlotHeight, descSlotWidth || undefined),
    [descSlotHeight, descSlotWidth],
  );
  const descriptionMaxLines = React.useMemo(
    () => computeInshortsFeedDescriptionMaxLines(descSlotHeight),
    [descSlotHeight],
  );
  React.useEffect(() => {
    if (banner?.id) recordBannerAdView(banner.id).catch(() => {});
  }, [banner?.id]);

  React.useEffect(
    () => () => {
      if (authHintTimerRef.current) {
        clearTimeout(authHintTimerRef.current);
      }
    },
    [],
  );

  const showAuthHint = React.useCallback(() => {
    setAuthHintVisible(true);
    if (authHintTimerRef.current) {
      clearTimeout(authHintTimerRef.current);
    }
    authHintTimerRef.current = setTimeout(() => {
      setAuthHintVisible(false);
    }, 1500);
  }, []);

  React.useEffect(() => {
    if (!commentsOpen || !event.commentsEnabled) return;
    setCommentsLoading(true);
    userEventsService
      .getComments(event.id)
      .then(setComments)
      .catch(() => setComments([]))
      .finally(() => setCommentsLoading(false));
  }, [commentsOpen, event.id, event.commentsEnabled]);

  const submitComment = async () => {
    const t = commentText.trim();
    if (!t || !userId) return;
    setPosting(true);
    try {
      await userEventsService.addComment(event.id, t);
      setCommentText('');
      onCommentAdded();
      const next = await userEventsService.getComments(event.id);
      setComments(next);
    } catch {
      /* ignore */
    } finally {
      setPosting(false);
    }
  };

  const removeComment = async (commentId: string) => {
    try {
      await userEventsService.deleteComment(event.id, commentId);
      setDeleteId(null);
      onCommentAdded();
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    } catch {
      /* ignore */
    }
  };

  const schoolHeroImg = event.school?.image?.trim();
  const heroFallbackLogoSize = Math.min(128, Math.round(imgH * 0.4));
  const heroDatePillYmd = eventDateToYmd(event.eventDate) ?? getPostedDateYmd(event);
  const heroDatePillLabel = formatEventDateHeroPillLabel(heroDatePillYmd, getTodayYmdLocal());

  const openKnowMoreChooser = React.useCallback(() => {
    setKnowMoreChooserVisible(true);
  }, []);

  const adminSourceUrl = getEventAdminSourceUrl(event) ?? '';

  const openSourceUrl = React.useCallback(() => {
    setKnowMoreChooserVisible(false);
    if (!adminSourceUrl) {
      Alert.alert('No source link', 'This post does not have an external source URL.');
      return;
    }
    Linking.openURL(adminSourceUrl).catch(() => {
      Alert.alert('Could not open link', 'Please try again later.');
    });
  }, [adminSourceUrl]);

  const openPostWithinApp = React.useCallback(() => {
    setKnowMoreChooserVisible(false);
    setInAppPostVisible(true);
  }, []);

  return (
    <View style={[styles.pageRoot, alignTop && styles.pageRootTopAligned]}>
      <View style={styles.card}>
        <View style={styles.heroWrap}>
          {firstImage ? (
            <CachedImage
              uri={imageSrcWithVariant(firstImage, 'feed')}
              fallbackUri={imageSrc(firstImage)}
              style={[styles.heroImage, { height: imgH }]}
              resizeMode="cover"
            />
          ) : schoolHeroImg ? (
            <Image
              source={{ uri: imageSrc(schoolHeroImg) }}
              style={[styles.heroImage, { height: imgH }]}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.heroPlaceholder, { height: imgH }]}>
              <SchoolLogo school={event.school} size={heroFallbackLogoSize} borderRadius={16} />
            </View>
          )}
          {heroDatePillLabel ? (
            <View style={styles.heroDatePill} pointerEvents="none">
              <Text style={styles.heroDatePillText} numberOfLines={1}>
                {heroDatePillLabel}
              </Text>
            </View>
          ) : null}
          <View style={styles.engagePill} pointerEvents="box-none">
            <View style={styles.engageActionGroup}>
              <TouchableOpacity
                onPress={userId ? onLike : showAuthHint}
                style={styles.engagePillBtn}
                hitSlop={8}
                accessibilityLabel={isLiked ? 'Unlike' : 'Like'}
              >
                <Ionicons
                  name={isLiked ? 'heart' : 'heart-outline'}
                  size={TOOLBAR_ICON_SIZE}
                  color={isLiked ? '#ff4d6a' : '#475569'}
                />
              </TouchableOpacity>
              <Text style={styles.engagePillCount}>{likeCount}</Text>
            </View>
            <View style={styles.engageActionGroup}>
              <TouchableOpacity
                onPress={userId ? onSave : showAuthHint}
                style={styles.engagePillBtn}
                hitSlop={8}
                accessibilityLabel={isSaved ? 'Unsave' : 'Save'}
              >
                <Ionicons
                  name={isSaved ? 'bookmark' : 'bookmark-outline'}
                  size={TOOLBAR_ICON_SIZE}
                  color={isSaved ? '#111827' : '#475569'}
                />
              </TouchableOpacity>
            </View>
            {event.commentsEnabled ? (
              <View style={styles.engageActionGroup}>
                <TouchableOpacity
                  onPress={userId ? () => setCommentsOpen(true) : showAuthHint}
                  style={styles.engagePillBtn}
                  hitSlop={8}
                  accessibilityLabel="Comments"
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={TOOLBAR_ICON_SIZE} color="#475569" />
                </TouchableOpacity>
                <Text style={styles.engagePillCount}>{commentCount}</Text>
              </View>
            ) : null}
            {authHintVisible ? <Text style={styles.authHintBubble}>Login required</Text> : null}
          </View>
        </View>
        <View style={styles.metaRow}>
          <SchoolLogo school={event.school} size={28} borderRadius={6} />
          <Text style={styles.sourceName} numberOfLines={1}>
            {event.school?.name ?? 'School'}
          </Text>
        </View>
        <View style={styles.cardBodyColumn}>
          <View style={styles.cardBodyFill}>
            <View style={styles.textBlock}>
              <Text style={styles.headline} numberOfLines={3}>
                {event.title}
              </Text>
              <View style={styles.postFieldsSection}>
                <EventPostPublicMeta event={event} compact metaChips />
                <View
                  style={styles.descSlotFlex}
                  onLayout={(e) => {
                    const { height, width } = e.nativeEvent.layout;
                    setDescSlotHeight(height);
                    setDescSlotWidth(width);
                  }}
                >
                  {trimmedDesc ? (
                    <EventPostPublicDescriptionRow
                      event={event}
                      compact
                      hideKnowMore
                      stackedFeedDescription
                      descriptionMaxWords={descriptionMaxWords}
                      descriptionMaxLines={descriptionMaxLines}
                    />
                  ) : null}
                </View>
                <View style={styles.postFieldsTail}>
                  {sourceUrl ? (
                    <TouchableOpacity
                      style={styles.feedKnowMorePill}
                      onPress={openKnowMoreChooser}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                      accessibilityLabel="Know more"
                    >
                      <Text style={styles.feedKnowMorePillText}>Know more</Text>
                    </TouchableOpacity>
                  ) : null}
                  {postedDisplay ? (
                    <Text style={styles.postedDateText}>{postedDisplay}</Text>
                  ) : null}
                </View>
              </View>
              {banner ? (
                <TouchableOpacity
                  style={styles.inlineBannerBlock}
                  onPress={() => onBannerClick(banner)}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel="Open banner ad"
                >
                  <Text style={styles.inlineBannerTag}>Ad Banner</Text>
                  <Image
                    source={{ uri: imageSrc(banner.imageUrl) }}
                    style={styles.inlineBannerImg}
                    resizeMode="cover"
                  />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
          {actionButtons.length > 0 ? (
            <View style={styles.feedCardFooter}>
              <View style={styles.feedActionButtonsRow}>
                {actionButtons.map((b, index) => {
                  const colors = feedActionPillColors(b.label, index);
                  return (
                    <TouchableOpacity
                      key={`${b.label}-${b.url}`}
                      style={[styles.footerActionPill, { backgroundColor: colors.bg }]}
                      onPress={() => Linking.openURL(b.url).catch(() => {})}
                      activeOpacity={0.85}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.footerActionPillText, { color: colors.text }]} numberOfLines={1}>
                        {b.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      </View>

      <Modal
        visible={knowMoreChooserVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setKnowMoreChooserVisible(false)}
      >
        <View style={styles.knowMoreModalRoot}>
          <Pressable style={styles.knowMoreModalBackdrop} onPress={() => setKnowMoreChooserVisible(false)} />
          <View style={styles.knowMoreModalCard}>
            <Text style={styles.knowMoreModalTitle}>Read this post</Text>
            <Text style={styles.knowMoreModalSubtitle}>Choose how you would like to continue.</Text>
            <View style={styles.knowMoreModalPillStack}>
              <TouchableOpacity
                style={[styles.knowMoreModalPill, styles.knowMoreModalPillSuccess]}
                onPress={openSourceUrl}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Text style={styles.knowMoreModalPillSuccessText} numberOfLines={2}>
                  Open source link
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.knowMoreModalPill, styles.knowMoreModalPillInfo]}
                onPress={openPostWithinApp}
                activeOpacity={0.85}
                accessibilityRole="button"
              >
                <Text style={styles.knowMoreModalPillInfoText} numberOfLines={2}>
                  Show within app
                </Text>
              </TouchableOpacity>
            </View>
            <Pressable
              onPress={() => setKnowMoreChooserVisible(false)}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => [styles.knowMoreModalCancel, pressed && styles.knowMoreModalCancelPressed]}
            >
              <Text style={styles.knowMoreModalCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <UserBookmarkedEventDetailModal
        visible={inAppPostVisible}
        event={event}
        onClose={() => setInAppPostVisible(false)}
      />

      <Modal visible={commentsOpen} animationType="slide" transparent onRequestClose={() => setCommentsOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Comments</Text>
              <TouchableOpacity onPress={() => setCommentsOpen(false)} hitSlop={12}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            {commentsLoading ? (
              <ActivityIndicator color="#1a1f2e" style={{ marginVertical: 16 }} />
            ) : (
              <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
                {comments.map((c) => (
                  <View key={c.id} style={styles.commentRow}>
                    <Text style={styles.commentAuthor}>{c.user.name}</Text>
                    <Text style={styles.commentBody}>{c.text}</Text>
                    {userId === c.user.id ? (
                      <TouchableOpacity onPress={() => setDeleteId(c.id)}>
                        <Text style={styles.commentDel}>🗑</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            )}
            {userId ? (
              <View style={styles.modalInputRow}>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Add a comment…"
                  placeholderTextColor="#888"
                  value={commentText}
                  onChangeText={setCommentText}
                  onSubmitEditing={submitComment}
                />
                <TouchableOpacity
                  style={[styles.modalPost, (!commentText.trim() || posting) && styles.modalPostDisabled]}
                  disabled={!commentText.trim() || posting}
                  onPress={submitComment}
                >
                  <Text style={styles.modalPostText}>Post</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal visible={deleteId != null} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>Delete this comment?</Text>
            <View style={styles.confirmRow}>
              <TouchableOpacity style={styles.confirmBtn} onPress={() => setDeleteId(null)}>
                <Text>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, styles.confirmBtnDanger]}
                onPress={() => deleteId && removeComment(deleteId)}
              >
                <Text style={{ color: '#fff' }}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function InshortsSponsoredPage({ ad, pageHeight, alignTop }: { ad: SponsoredAdPublic; pageHeight: number; alignTop: boolean }) {
  const images = parseImageUrlsJson(ad.imageUrls);
  const firstImage = images[0];
  const innerPageHeight = feedPageInnerHeight(pageHeight);
  const imgH = Math.max(160, Math.round(innerPageHeight * 0.42));
  const schoolName = ad.school?.name ?? 'School';

  React.useEffect(() => {
    recordSponsoredAdView(ad.id).catch(() => {});
  }, [ad.id]);

  const onPress = () => {
    const url = ad.externalLink?.trim();
    if (url) {
      Linking.openURL(url).catch(() => {});
    }
    void recordSponsoredAdClick(ad.id)
      .then((r) => {
        if (!url && r.redirectUrl) Linking.openURL(r.redirectUrl).catch(() => {});
      })
      .catch(() => {});
  };

  return (
    <View style={[styles.pageRoot, alignTop && styles.pageRootTopAligned]}>
      <View style={[styles.card, { backgroundColor: SPONSORED_AD_BG }]}>
        <View style={styles.adRow}>
          <View style={styles.adBadge}>
            <Text style={styles.adBadgeText}>Ad</Text>
          </View>
          <Text style={styles.adLabel}>Sponsored</Text>
        </View>
        {firstImage ? (
          <TouchableOpacity activeOpacity={0.9} onPress={onPress}>
            <CachedImage
              uri={imageSrcWithVariant(firstImage, 'feed')}
              fallbackUri={imageSrc(firstImage)}
              style={[styles.heroImage, { height: imgH }]}
              resizeMode="cover"
            />
          </TouchableOpacity>
        ) : (
          <View style={[styles.heroPlaceholder, { height: imgH }]}>
            <Text style={styles.heroPlaceholderText}>Ad</Text>
          </View>
        )}
        <View style={styles.metaRow}>
          <SchoolLogo school={ad.school} size={28} borderRadius={6} />
          <Text style={styles.sourceName} numberOfLines={1}>
            {schoolName}
          </Text>
        </View>
        <TouchableOpacity style={styles.textBlock} onPress={onPress} activeOpacity={0.9}>
          {ad.title?.trim() ? <Text style={styles.headline}>{ad.title}</Text> : null}
          {ad.description?.trim() ? (
            <Text style={styles.summary} numberOfLines={6}>
              {truncateWords(ad.description, 40).text}
            </Text>
          ) : null}
          <Text style={styles.timeAgo}>{formatRelativeTime(ad.createdAt || ad.startAt)}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

type Props = {
  feedItems: PublicFeedItem[];
  pageHeight: number;
  alignTop?: boolean;
  onRefresh: () => void;
  refreshing: boolean;
  userId: string | null;
  getEventEngagement: (eventId: string) => {
    likeCount: number;
    commentCount: number;
    isLiked: boolean;
    isSaved: boolean;
  };
  onLike: (eventId: string) => void;
  onSave: (eventId: string) => void;
  onCommentAdded: () => void;
  /** Same as web InshortsHomeFeed: banner items map onto event slides as inline ads. */
  onBannerClick: (banner: BannerAdPublic) => void;
  /** Scroll to this event on mount (push notification deep link). */
  initialEventId?: string | null;
};

export function InshortsPagedFeed({
  feedItems,
  pageHeight,
  alignTop = true,
  onRefresh,
  refreshing,
  userId,
  getEventEngagement,
  onLike,
  onSave,
  onCommentAdded,
  onBannerClick,
  initialEventId,
}: Props) {
  const listRef = React.useRef<FlatList<Exclude<PublicFeedItem, { type: 'banner' }>> | null>(null);
  /** Match web: do not render standalone banner slides — map banners onto news cards. */
  const slides = useMemo(
    () => feedItems.filter((item) => item.type !== 'banner') as Exclude<PublicFeedItem, { type: 'banner' }>[],
    [feedItems],
  );

  /** One banner per event slide; extras flow to the next event card — see `assignBannersToEventSlides`. */
  const bannerBySlideIndex = useMemo(() => assignBannersToEventSlides(feedItems, slides), [feedItems, slides]);

  // Prefetch first few slide images/logos to reduce visible loading delays.
  const prefetchUrls = useMemo(() => {
    const urls: string[] = [];
    slides.slice(0, 8).forEach((item, index) => {
      if (item.type === 'event') {
        const first = parseImageUrlsJson(item.event.imageUrls ?? '')[0];
        if (first) urls.push(imageSrc(first));
        const schoolLogo = item.event.school?.image ? imageSrc(item.event.school.image) : '';
        if (schoolLogo && canPrefetchImage(schoolLogo)) urls.push(schoolLogo);
        const banner = bannerBySlideIndex.get(index);
        if (banner?.imageUrl) urls.push(imageSrc(banner.imageUrl));
      } else {
        const first = parseImageUrlsJson(item.ad.imageUrls ?? '')[0];
        if (first) urls.push(imageSrc(first));
        const adSchoolLogo = item.ad.school?.image ? imageSrc(item.ad.school.image) : '';
        if (adSchoolLogo && canPrefetchImage(adSchoolLogo)) urls.push(adSchoolLogo);
      }
    });
    return Array.from(new Set(urls));
  }, [slides, bannerBySlideIndex]);

  React.useEffect(() => {
    prefetchUrls.forEach((url) => {
      if (!canPrefetchImage(url)) return;
      void Image.prefetch(url).catch(() => {
        // Some remote URLs can be missing/deleted; ignore prefetch failures.
      });
    });
  }, [prefetchUrls]);

  React.useEffect(() => {
    // When category/subcategory filters or school scope changes, reset pager to top.
    const id = requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
      } catch {
        /* FlatList may not be mounted yet */
      }
    });
    return () => cancelAnimationFrame(id);
  }, [slides, alignTop]);

  React.useEffect(() => {
    if (!initialEventId || slides.length === 0) return;
    const index = slides.findIndex(
      (item) => item.type === 'event' && item.event.id === initialEventId,
    );
    if (index < 0) return;
    const t = setTimeout(() => {
      try {
        listRef.current?.scrollToIndex({ index, animated: true });
      } catch {
        listRef.current?.scrollToOffset({ offset: index * pageHeight, animated: true });
      }
    }, 350);
    return () => clearTimeout(t);
  }, [initialEventId, slides, pageHeight]);

  const renderItem: ListRenderItem<Exclude<PublicFeedItem, { type: 'banner' }>> = useCallback(
    ({ item, index }) => (
      <View style={[styles.feedSlide, { height: pageHeight }]}>
        {item.type === 'event' ? (
          <InshortsEventPage
            event={item.event}
            pageHeight={pageHeight}
            alignTop={alignTop}
            userId={userId}
            {...getEventEngagement(item.event.id)}
            onLike={() => onLike(item.event.id)}
            onSave={() => onSave(item.event.id)}
            onCommentAdded={onCommentAdded}
            banner={bannerBySlideIndex.get(index)}
            onBannerClick={onBannerClick}
          />
        ) : (
          <InshortsSponsoredPage ad={item.ad} pageHeight={pageHeight} alignTop={alignTop} />
        )}
      </View>
    ),
    [pageHeight, alignTop, userId, getEventEngagement, onLike, onSave, onCommentAdded, bannerBySlideIndex, onBannerClick],
  );

  const keyExtractor = useCallback((item: Exclude<PublicFeedItem, { type: 'banner' }>, index: number) => {
    if (item.type === 'event') return `e-${item.event.id}`;
    return `s-${index}-${item.ad.id}`;
  }, []);

  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: pageHeight,
      offset: pageHeight * index,
      index,
    }),
    [pageHeight],
  );

  if (pageHeight <= 0) return null;

  return (
    <FlatList
      ref={listRef}
      style={styles.feedList}
      data={slides}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      getItemLayout={getItemLayout}
      onScrollToIndexFailed={({ index }) => {
        listRef.current?.scrollToOffset({ offset: index * pageHeight, animated: true });
      }}
      snapToInterval={pageHeight}
      snapToAlignment="start"
      decelerationRate="fast"
      disableIntervalMomentum
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      automaticallyAdjustKeyboardInsets={false}
      bounces
      overScrollMode="never"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#1a1f2e" />}
      initialNumToRender={2}
      maxToRenderPerBatch={2}
      windowSize={3}
      removeClippedSubviews={false}
    />
  );
}

const styles = StyleSheet.create({
  feedList: {
    flex: 1,
  },
  feedSlide: {
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'flex-start',
  },
  pageRoot: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    justifyContent: 'flex-start',
    paddingHorizontal: 10,
    paddingTop: FEED_PAGE_ROOT_PAD_TOP,
    paddingBottom: FEED_PAGE_ROOT_PAD_BOTTOM,
  },
  pageRootTopAligned: {
    justifyContent: 'flex-start',
  },
  card: {
    flex: 1,
    flexDirection: 'column',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: 'transparent',
    alignSelf: 'stretch',
  },
  cardBodyFill: {
    flex: 1,
    minHeight: 0,
    alignSelf: 'stretch',
  },
  cardBodyColumn: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'column',
  },
  descSlotFlex: {
    flex: 1,
    minHeight: 0,
    alignSelf: 'stretch',
  },
  postFieldsTail: {
    flexShrink: 0,
    gap: 8,
    alignItems: 'flex-start',
  },
  feedKnowMorePill: {
    backgroundColor: '#212529',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 12,
    alignSelf: 'flex-end',
  },
  feedKnowMorePillText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  feedCardFooter: {
    flexShrink: 0,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0, 0, 0, 0.08)',
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    zIndex: 2,
  },
  feedActionButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: 8,
    marginTop: 0,
  },
  infoActionPill: {
    backgroundColor: INFO_PILL_BG,
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  infoActionPillText: {
    color: INFO_PILL_TEXT,
    fontSize: 13,
    fontWeight: '700',
  },
  footerActionPill: {
    borderRadius: 999,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    maxWidth: '100%',
  },
  footerActionPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  heroImage: {
    width: '100%',
    backgroundColor: '#eef2f7',
  },
  heroPlaceholder: {
    width: '100%',
    backgroundColor: '#eef2f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPlaceholderText: {
    color: '#64748b',
    fontSize: 18,
    fontWeight: '700',
  },
  heroWrap: {
    position: 'relative',
    width: '100%',
  },
  heroDatePill: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 3,
    maxWidth: '72%',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#d1fae5',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  heroDatePillText: {
    color: '#065f46',
    fontSize: 12,
    fontWeight: '700',
  },
  engagePill: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    zIndex: 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15,23,42,0.12)',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 4,
  },
  engagePillBtn: {
    width: FEED_ENGAGE_BTN_SIZE,
    height: FEED_ENGAGE_BTN_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  engageActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
  },
  engagePillCount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1f2e',
    lineHeight: TOOLBAR_ICON_SIZE,
    marginRight: 2,
    minWidth: 16,
    textAlign: 'center',
    includeFontPadding: false,
  },
  authHintBubble: {
    marginLeft: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 12,
  },
  smallLogo: {
    width: 28,
    height: 28,
    borderRadius: 6,
  },
  smallLogoPh: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallLogoLetter: {
    color: '#475569',
    fontWeight: '700',
    fontSize: 14,
  },
  sourceName: {
    flex: 1,
    color: '#1f2937',
    fontSize: 14,
    fontWeight: '600',
  },
  textBlock: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 8,
  },
  postFieldsSection: {
    flex: 1,
    minHeight: 0,
    marginTop: 6,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 8,
  },
  titleInRow: {
    flex: 1,
    minWidth: 0,
    marginBottom: 0,
  },
  knowMorePill: {
    backgroundColor: INFO_PILL_BG,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    flexShrink: 0,
    alignSelf: 'flex-end',
  },
  knowMorePillText: {
    color: INFO_PILL_TEXT,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  headline: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
    marginBottom: 8,
  },
  inlineBannerBlock: {
    position: 'relative',
    width: '100%',
    height: 100,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e9f0',
    overflow: 'hidden',
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 3,
  },
  inlineBannerTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    zIndex: 2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  inlineBannerImg: {
    width: '100%',
    height: '100%',
  },
  summary: {
    color: '#475569',
    fontSize: 15,
    lineHeight: 22,
  },
  timeAgo: {
    marginTop: 10,
    color: '#64748b',
    fontSize: 12,
  },
  postedDateText: {
    marginTop: 0,
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 20,
  },
  tapMore: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e9f0',
    backgroundColor: '#f8fbff',
  },
  tapMoreMuted: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e9f0',
    backgroundColor: '#fff',
  },
  tapMoreText: {
    color: '#0d6efd',
    fontSize: 15,
    fontWeight: '600',
  },
  tapMoreSub: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 4,
  },
  swipeHint: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
  },
  adRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 8,
  },
  adBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: '#dbeafe',
  },
  adBadgeText: {
    color: '#1457a6',
    fontSize: 11,
    fontWeight: '800',
  },
  adLabel: {
    color: '#4e6a8a',
    fontSize: 12,
  },
  knowMoreModalRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  knowMoreModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  knowMoreModalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 8,
  },
  knowMoreModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1f2e',
    marginBottom: 6,
  },
  knowMoreModalSubtitle: {
    fontSize: 14,
    color: '#64748b',
    marginBottom: 16,
    lineHeight: 20,
  },
  knowMoreModalPillStack: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    gap: 8,
    marginBottom: 6,
  },
  knowMoreModalPill: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  knowMoreModalPillSuccess: {
    backgroundColor: '#d1e7dd',
  },
  knowMoreModalPillSuccessText: {
    color: '#0f5132',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  knowMoreModalPillInfo: {
    backgroundColor: '#cff4fc',
  },
  knowMoreModalPillInfoText: {
    color: '#055160',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  knowMoreModalCancel: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  knowMoreModalCancelPressed: {
    opacity: 0.75,
  },
  knowMoreModalCancelText: {
    fontSize: 15,
    color: '#64748b',
    textAlign: 'center',
    letterSpacing: 0.15,
    textDecorationLine: 'underline',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '70%',
    paddingBottom: 16,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1a1f2e',
  },
  modalClose: {
    fontSize: 22,
    color: '#666',
  },
  modalScroll: {
    maxHeight: 280,
    paddingHorizontal: 14,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#f0f0f0',
  },
  commentAuthor: {
    fontWeight: '700',
    color: '#333',
    fontSize: 13,
  },
  commentBody: {
    flex: 1,
    fontSize: 14,
    color: '#333',
  },
  commentDel: {
    fontSize: 14,
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  modalInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1a1f2e',
  },
  modalPost: {
    backgroundColor: '#0d6efd',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  modalPostDisabled: {
    opacity: 0.45,
  },
  modalPostText: {
    color: '#fff',
    fontWeight: '600',
  },
  confirmBox: {
    backgroundColor: '#fff',
    margin: 24,
    borderRadius: 12,
    padding: 20,
  },
  confirmText: {
    fontSize: 16,
    marginBottom: 16,
    color: '#1a1f2e',
  },
  confirmRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  confirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  confirmBtnDanger: {
    backgroundColor: '#dc3545',
    borderRadius: 8,
  },
});
