import { useMutation, useQueryClient } from '@tanstack/react-query';

import { api } from '@/lib/api';

/** PUT /users/:handle/follow to follow, DELETE to unfollow. Both idempotent; respond 204. */
export function useFollowMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ handle, following }: { handle: string; following: boolean }) =>
      following
        ? api.put<void>(`/users/${encodeURIComponent(handle)}/follow`)
        : api.delete<void>(`/users/${encodeURIComponent(handle)}/follow`),
    // The Following feed and suggestions change with who you follow.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['feed'] }),
        queryClient.invalidateQueries({ queryKey: ['discover'] }),
      ]),
  });
}
