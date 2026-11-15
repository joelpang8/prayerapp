import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { Avatar } from "../../components/Avatar";
import { EmptyState } from "../../components/EmptyState";
import { MoreMenu } from "../../components/MoreMenu";
import { OwnPostActions } from "../../components/OwnPostActions";
import { PostCard } from "../../components/PostCard";
import { Button, ErrorText, fonts, makeStyles, Muted, SectionTitle, Text, TextInput } from "../../components/ui";
import { db } from "../../firebase";
import { addComment, canDeleteComment, deleteComment, MAX_COMMENT, type Comment } from "../../lib/comments";
import type { Profile } from "../../lib/profile";
import { watchMyPost, type Post } from "../../lib/posts";
import { reactionInfo } from "../../lib/reactions";
import { useComments, useFeed, useHidden, useMyPosts, usePrayedLatest, useReactions } from "../../session/hooks";
import { isLocked } from "../../lib/prayLock";
import { useReadySession } from "../../session/SessionProvider";
import { useProfiles } from "../../session/useProfiles";
import { locale, t } from "../../i18n";

function when(d: Date): string {
  return d.toLocaleString(locale(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/**
 * One prayer with its comments. The post comes from what's already on the
 * device (my posts, or the friend feed), so a post from someone who's no
 * longer a friend simply isn't found.
 */
export default function PostScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile: me } = useReadySession();
  const feed = useFeed();
  const { posts: mine, loaded: recentLoaded } = useMyPosts();
  const recent = mine.find((p) => p.id === id) ?? feed.find((p) => p.id === id);
  // An older post of mine (from the Prayers tab) isn't among the recent ones.
  const older = useOlderPostOfMine(recentLoaded && !recent ? id : null, me.uid);
  const post = recent ?? older.post;
  const loaded = recentLoaded && (!!recent || older.loaded);
  // "Pray first": a friend's prayer for today stays locked until I've prayed (nothing of it is loaded).
  const lock = usePrayedLatest();
  const locked = !!post && isLocked(post, { uid: me.uid, ...lock });
  const comments = useComments(locked ? null : post?.id ?? null, post?.authorId ?? null);
  const { isHidden } = useHidden();
  // Comments I've reported stay hidden from me.
  const shownComments = post ? comments.filter((c) => !isHidden({ postId: post.id, commentId: c.id })) : [];
  const reactions = useReactions(locked ? null : post?.id ?? null, post?.authorId ?? null);
  const people = useProfiles(
    new Set([post?.authorId, ...comments.map((c) => c.authorId), ...reactions.map((r) => r.authorId)].filter((u): u is string => !!u && u !== me.uid)),
  );
  const profileOf = (uid: string): Profile | undefined => (uid === me.uid ? me : people.get(uid));

  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (post && locked) {
    return (
      <View style={styles.root}>
        <View style={styles.content}>
          <EmptyState icon="lock-closed-outline" title={t("locked.postTitle")} message={t("locked.postBody")} />
          {lock.open && <Button title={t("today.prayNow")} onPress={() => router.replace("/compose")} />}
        </View>
      </View>
    );
  }

  if (!post) {
    return (
      <View style={styles.root}>
        <View style={styles.content}>{loaded && <EmptyState icon="leaf-outline" title={t("post.unavailableTitle")} message={t("post.unavailableBody")} />}</View>
      </View>
    );
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await addComment(db, post!.id, me.uid, text);
      setText("");
    } catch (err) {
      console.warn("comment failed", err);
      setError(t("post.commentFailed"));
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(c: Comment) {
    Alert.alert(t("post.deleteCommentTitle"), t("post.cantUndo"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () => deleteComment(db, post!.id, c.id).catch(() => Alert.alert(t("post.couldntDelete"), t("common.tryAgain"))),
      },
    ]);
  }

  const isMine = post.authorId === me.uid;
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PostCard post={post} author={profileOf(post.authorId)} commentsLink={false} footer={isMine ? <OwnPostActions post={post} /> : undefined} />

        {reactions.length > 0 && (
          <>
            <SectionTitle>{t("post.reactions")}</SectionTitle>
            {reactions.map((r) => {
              const who = profileOf(r.authorId);
              const info = reactionInfo(r.kind);
              return (
                <View key={r.authorId} style={styles.reaction}>
                  <Text style={styles.reactionEmoji}>{info.emoji}</Text>
                  <Text style={styles.commentName} numberOfLines={1}>{who?.displayName ?? "…"}</Text>
                  <Text style={styles.commentTime}>{info.label}</Text>
                </View>
              );
            })}
          </>
        )}

        {post.visibility === "private" ? (
          <Muted>{t("post.privateNote")}</Muted>
        ) : (
          <>
          <SectionTitle>{t("post.comments")}</SectionTitle>
          {shownComments.length === 0 && <Muted>{t("post.noComments")}</Muted>}
          {shownComments.map((c) => {
            const who = profileOf(c.authorId);
            return (
              <View key={c.id} style={styles.comment}>
                <Pressable onPress={() => router.push(`/profile/${c.authorId}`)} accessibilityRole="link" accessibilityLabel={t("post.profileOf", { name: who?.displayName ?? "" })}>
                  <Avatar path={who?.avatarPath ?? null} name={who?.displayName ?? ""} size={32} />
                </Pressable>
                <View style={styles.commentBody}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.commentName} numberOfLines={1}>{who?.displayName ?? "…"}</Text>
                    <Text style={styles.commentTime}>{when(c.createdAt)}</Text>
                    <MoreMenu
                      target={{ kind: "comment", targetUid: c.authorId, postId: post.id, commentId: c.id, excerpt: c.text }}
                      name={who?.displayName ?? "this person"}
                    />
                  </View>
                  <Text style={styles.commentText}>{c.text}</Text>
                  {canDeleteComment(me.uid, post.authorId, c) && (
                    <Pressable onPress={() => confirmDelete(c)} accessibilityRole="button" style={styles.deleteLink}>
                      <Text style={styles.deleteText}>{t("common.delete")}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
          <Muted>{t("post.visibilityNote")}</Muted>
  
          <View style={styles.composer}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t("post.writeComment")}
              multiline
              maxLength={MAX_COMMENT}
              style={styles.input}
            />
            <Button title={t("post.send")} onPress={send} busy={busy} disabled={!text.trim()} />
          </View>
          {error && <ErrorText>{error}</ErrorText>}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function useOlderPostOfMine(id: string | null, uid: string): { post: Post | null; loaded: boolean } {
  const [state, setState] = useState<{ id: string; post: Post | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    return watchMyPost(db, uid, id, (post) => setState({ id, post }), () => setState({ id, post: null }));
  }, [id, uid]);
  return id && state?.id === id ? { post: state.post, loaded: true } : { post: null, loaded: false };
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 48, gap: 8 },
  comment: { flexDirection: "row", gap: 10, paddingVertical: 6 },
  reaction: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  reactionEmoji: { fontSize: 22, width: 32, textAlign: "center" },
  commentBody: { flex: 1, gap: 2 },
  commentHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  commentName: { fontSize: 15, fontFamily: fonts.display, color: colors.text, flexShrink: 1 },
  commentTime: { fontSize: 13, color: colors.muted },
  commentText: { fontSize: 16, lineHeight: 24, color: colors.text },
  deleteLink: { alignSelf: "flex-start", paddingVertical: 2 },
  deleteText: { fontSize: 14, color: colors.danger },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 8 },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 140,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.card,
  },
}));
