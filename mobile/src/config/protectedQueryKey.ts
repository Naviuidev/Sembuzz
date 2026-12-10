/** Mirror web/src/config/protectedQueryKey.ts when adding protected mobile queries. */
export const protectedQueryKey = {
  user: {
    messagesUnread: (userId: string, refreshKey?: unknown) =>
      ['user', 'messages', 'unread', userId, refreshKey] as const,
  },
} as const;