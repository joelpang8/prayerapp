/**
 * "Pray first": friends' prayers for the latest prompt stay locked until
 * I've prayed for it myself (posted, or a post is waiting to send). Earlier
 * days' prayers and my own are never locked. A nudge in the app, not a
 * privacy rule: the server still lets friends read each other's posts.
 */
export function isLocked(
  post: { authorId: string; promptId: string },
  me: { uid: string; latestPromptId: string | null; prayed: boolean },
): boolean {
  return !!me.latestPromptId && post.promptId === me.latestPromptId && post.authorId !== me.uid && !me.prayed;
}
