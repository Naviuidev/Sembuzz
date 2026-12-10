import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { queryKeys } from '../config/queryKeys';
import { queryStaleTimes } from '../config/queryStaleTimes';
import { getDirectChatUnreadCount, getDirectChatAvailability } from '../services/directChat';
import { getStudentChatGroupUnreadCount } from '../services/studentChatGroups';

async function fetchMessagesUnreadCount(): Promise<number> {
  const availability = await getDirectChatAvailability().catch(() => ({ available: false }));
  const [direct, groups] = await Promise.all([
    availability.available
      ? getDirectChatUnreadCount().catch(() => ({ unreadCount: 0, pendingIncomingCount: 0 }))
      : Promise.resolve({ unreadCount: 0, pendingIncomingCount: 0 }),
    getStudentChatGroupUnreadCount().catch(() => ({ unreadCount: 0 })),
  ]);
  return (
    (direct.unreadCount ?? 0) +
    (direct.pendingIncomingCount ?? 0) +
    (groups.unreadCount ?? 0)
  );
}

type MessagesUnreadOptions = {
  /** Bottom-tab route index from React Navigation `state.index`. */
  activeTabIndex?: number;
  /** Route index of the Chat tab — polling runs only while this tab is focused. */
  chatTabIndex?: number;
};

/** DM + pending incoming + student group unread — matches web messaging badges (TanStack Query). */
export function useMessagesUnreadCount(options?: MessagesUnreadOptions) {
  const { user, token } = useAuth();
  const enabled = Boolean(user?.id && token);
  const chatFocused =
    options?.chatTabIndex != null &&
    options.activeTabIndex != null &&
    options.activeTabIndex === options.chatTabIndex;

  const { data: count = 0, refetch } = useQuery({
    queryKey: queryKeys.user.messagesUnread(user?.id),
    queryFn: fetchMessagesUnreadCount,
    enabled,
    staleTime: queryStaleTimes.sensitive.messagingUnread,
    gcTime: 5 * 60_000,
    refetchInterval: enabled && chatFocused ? 15_000 : false,
    refetchIntervalInBackground: false,
  });

  const refresh = useCallback(() => {
    void refetch();
  }, [refetch]);

  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refetch();
    });
    return () => sub.remove();
  }, [enabled, refetch]);

  return { count, refresh };
}