import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import {
  getStaffMailFolders,
  getStaffMailMessages,
  setStaffMailSeen,
  type MailFolderItem,
  type MailListItem,
  type MailMailboxItem,
} from '../../api';
import { Text, TextInput } from '../../components/AppTypography';
import { FilterChips } from '../../components/FilterChips';
import { PortalHeaderActions } from '../../components/PortalHeaderActions';
import { TopBar, TopBarIconButton } from '../../components/TopBar';
import { colors } from '../../constants/colors';
import { outfit } from '../../constants/typography';
import { useStaffPortal } from '../../context/StaffPortalContext';
import type { ModulesStackParamList } from '../../navigation/moduleStackTypes';
import { formatMailDate } from '../../utils/mailDates';
import { portalModuleAccessGate } from '../../utils/portalModuleAccess';

const ALL_MAILBOXES = 'all';
const MAX_QUIET_PAGES = 5;

function folderKey(folder: Pick<MailFolderItem, 'role' | 'folder_id'>): string {
  return folder.folder_id ?? folder.role;
}

function withCount(label: string, unread: number): string {
  return unread > 0 ? `${label} (${unread})` : label;
}

export function MailListScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const { token, portal, isOffline, onPortalNotify, setPortalActiveTab, setPortalSelectedModule, loadMailUnread } = useStaffPortal();
  const moduleGate = useMemo(() => portalModuleAccessGate(portal, 'Emails'), [portal]);

  const [mailboxes, setMailboxes] = useState<MailMailboxItem[]>([]);
  const [folders, setFolders] = useState<MailFolderItem[]>([]);
  const [mailboxId, setMailboxId] = useState<string | null>(null);
  const [folder, setFolder] = useState<Pick<MailFolderItem, 'role' | 'folder_id'>>({ role: 'inbox', folder_id: null });
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');

  const [items, setItems] = useState<MailListItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Replies for a folder the user has already left must not replace the current list.
  const latestLoad = useRef(0);
  /** The list on screen, so returning from an email refreshes it quietly and keeps the scroll position. */
  const shownList = useRef<{ query: unknown; pages: number }>({ query: null, pages: 1 });

  const query = useMemo(
    () => ({ mailboxId, role: folder.role, folderId: folder.folder_id, unreadOnly, search }),
    [mailboxId, folder, unreadOnly, search],
  );

  const loadFolders = useCallback(async () => {
    const res = await getStaffMailFolders(token, mailboxId);
    setMailboxes(res.data.mailboxes);
    setFolders(res.data.folders);
  }, [token, mailboxId]);

  const load = useCallback(
    async (pulled = false) => {
      const current = ++latestLoad.current;
      const quiet = !pulled && shownList.current.query === query;
      const pages = quiet ? Math.min(shownList.current.pages, MAX_QUIET_PAGES) : 1;
      if (pulled) setRefreshing(true);
      else if (!quiet) setLoading(true);
      try {
        const [results] = await Promise.all([
          Promise.all(Array.from({ length: pages }, (_, i) => getStaffMailMessages(token, { ...query, page: i + 1 }))),
          loadFolders(),
        ]);
        if (current !== latestLoad.current) return;
        const unique = new Map(results.flatMap((r) => r.data.items).map((m) => [m.id, m]));
        setItems([...unique.values()]);
        setPage(pages);
        setHasMore(results[results.length - 1]!.data.pagination.has_more);
        setError(null);
        shownList.current = { query, pages };
        void loadMailUnread();
      } catch (e) {
        // A failed quiet refresh leaves the emails that are already shown.
        if (current !== latestLoad.current || quiet) return;
        shownList.current = { query: null, pages: 1 };
        setItems([]);
        setHasMore(false);
        setError(e instanceof Error ? e.message : 'Could not load your emails.');
      } finally {
        if (current === latestLoad.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [token, query, loadFolders, loadMailUnread],
  );

  const loadMore = async () => {
    if (!hasMore || loadingMore || loading || refreshing) return;
    const current = latestLoad.current;
    setLoadingMore(true);
    try {
      const res = await getStaffMailMessages(token, { ...query, page: page + 1 });
      if (current !== latestLoad.current) return;
      // New mail pushes older emails onto the next page, so some may already be listed.
      setItems((shown) => {
        const known = new Set(shown.map((m) => m.id));
        return [...shown, ...res.data.items.filter((m) => !known.has(m.id))];
      });
      setPage(page + 1);
      shownList.current = { query, pages: page + 1 };
      setHasMore(res.data.pagination.has_more);
    } catch (e) {
      setHasMore(false);
      onPortalNotify?.(e instanceof Error ? e.message : 'Could not load more emails.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  // Also when returning from an email, which may have been read, reported or moved.
  useFocusEffect(
    useCallback(() => {
      setPortalActiveTab(navigation.canGoBack() ? 'modules' : 'emails');
      setPortalSelectedModule('Emails');
      if (moduleGate === 'allowed') void load();
    }, [setPortalActiveTab, setPortalSelectedModule, moduleGate, load]),
  );

  const toggleSeen = async (mail: MailListItem) => {
    const show = (seen: boolean) => setItems((shown) => shown.map((m) => (m.id === mail.id ? { ...m, seen } : m)));
    show(!mail.seen);
    try {
      await setStaffMailSeen(token, mail.id, !mail.seen);
      void loadFolders().catch(() => undefined);
      void loadMailUnread();
    } catch (e) {
      show(mail.seen);
      onPortalNotify?.(e instanceof Error ? e.message : 'Could not update the email.', 'error');
    }
  };

  const chooseMailbox = (key: string) => {
    setMailboxId(key === ALL_MAILBOXES ? null : key);
    // The company's own folders belong to one mailbox only.
    setFolder({ role: 'inbox', folder_id: null });
  };

  const clearSearch = () => {
    setSearchText('');
    setSearch('');
  };

  const mailbox = mailboxes.find((m) => m.id === mailboxId) ?? (mailboxes.length === 1 ? mailboxes[0] : undefined);
  const problems = (mailbox ? [mailbox] : mailboxes).filter((m) => m.problem);
  const folderLabel = folders.find((f) => folderKey(f) === folderKey(folder))?.label ?? 'Inbox';

  const isTabRoot = !navigation.canGoBack();
  const bar = (
    <TopBar
      title="Emails"
      subtitle={mailbox ? mailbox.email : mailboxes.length > 1 ? 'All my mailboxes' : undefined}
      left={isTabRoot ? undefined : <TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />}
      right={isTabRoot ? <PortalHeaderActions /> : undefined}
    />
  );

  if (moduleGate !== 'allowed') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
        {bar}
        {moduleGate === 'pending' ? (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
        ) : (
          <Text style={{ padding: 20, color: colors.textSecondary }}>You do not have access to company email.</Text>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      {bar}
      {mailboxes.length > 1 ? (
        <View style={{ paddingTop: 10 }}>
          <FilterChips
            items={[
              { key: ALL_MAILBOXES, label: 'All my mailboxes' },
              ...mailboxes.map((m) => ({ key: m.id, label: withCount(m.name, m.unread) })),
            ]}
            activeKey={mailboxId ?? ALL_MAILBOXES}
            onChange={chooseMailbox}
          />
        </View>
      ) : null}
      {folders.length > 0 ? (
        <View style={{ paddingTop: 10 }}>
          <FilterChips
            items={folders.map((f) => ({ key: folderKey(f), label: withCount(f.label, f.unread) }))}
            activeKey={folderKey(folder)}
            onChange={(key) => {
              const next = folders.find((f) => folderKey(f) === key);
              if (next) setFolder({ role: next.role, folder_id: next.folder_id });
            }}
          />
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.surface,
            borderRadius: 10,
            borderWidth: 0.5,
            borderColor: colors.borderSubtle,
            paddingHorizontal: 10,
          }}
        >
          <Ionicons name="search-outline" size={16} color={colors.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            onSubmitEditing={() => setSearch(searchText.trim())}
            returnKeyType="search"
            maxLength={100}
            placeholder={`Search in ${folderLabel}`}
            placeholderTextColor={colors.textMuted}
            style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 8, ...outfit('regular', 13), color: colors.textPrimary }}
          />
          {searchText !== '' || search !== '' ? (
            <Pressable onPress={clearSearch} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={() => setUnreadOnly((on) => !on)}
          accessibilityRole="switch"
          accessibilityState={{ checked: unreadOnly }}
          style={{
            backgroundColor: unreadOnly ? colors.primaryNavy : colors.surface,
            borderRadius: 10,
            borderWidth: 0.5,
            borderColor: colors.borderSubtle,
            paddingVertical: 10,
            paddingHorizontal: 12,
          }}
        >
          <Text style={{ ...outfit('medium', 12), color: unreadOnly ? '#fff' : colors.textSecondary }}>Unread</Text>
        </Pressable>
      </View>

      {problems.map((m) => (
        <Text
          key={m.id}
          style={{ ...outfit('regular', 12), marginHorizontal: 16, marginBottom: 8, padding: 10, borderRadius: 10, backgroundColor: colors.statusPendingBg, color: colors.statusPendingText }}
        >
          {m.email} is not receiving new mail: {m.problem}
        </Text>
      ))}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(mail) => mail.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.accentTeal} />}
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.4}
          contentContainerStyle={{ paddingBottom: 32 }}
          ListEmptyComponent={
            <Text style={{ padding: 24, textAlign: 'center', color: error ? colors.trendDown : colors.textSecondary }}>
              {error
                ? isOffline
                  ? 'You are offline. Connect to the internet to see your emails.'
                  : error
                : mailboxes.length === 0
                  ? 'No mailbox is assigned to you yet. Ask your administrator to add you to one.'
                  : search !== '' || unreadOnly
                    ? 'No emails match.'
                    : 'No emails here.'}
            </Text>
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={colors.accentTeal} /> : null}
          renderItem={({ item: mail }) => (
            <Pressable
              onPress={() => navigation.navigate('MailMessage', { messageId: mail.id })}
              style={({ pressed }) => ({
                flexDirection: 'row',
                backgroundColor: mail.seen ? colors.surface : '#eef2ff',
                borderBottomWidth: 0.5,
                borderBottomColor: colors.borderSubtle,
                paddingLeft: 16,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View style={{ flex: 1, minWidth: 0, paddingVertical: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text numberOfLines={1} style={{ flex: 1, ...outfit(mail.seen ? 'regular' : 'semibold', 14), color: colors.textPrimary }}>
                    {mail.people}
                  </Text>
                  <Text style={{ ...outfit('regular', 11), color: colors.textMuted }}>{formatMailDate(mail.received_at)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
                  {mail.answered ? <Ionicons name="arrow-undo-outline" size={13} color={colors.textMuted} /> : null}
                  {mail.has_attachments ? <Ionicons name="attach-outline" size={14} color={colors.textMuted} /> : null}
                  <Text numberOfLines={1} style={{ flex: 1, ...outfit(mail.seen ? 'regular' : 'medium', 13), color: colors.textPrimary }}>
                    {mail.subject}
                  </Text>
                </View>
                {mail.snippet !== '' ? (
                  <Text numberOfLines={1} style={{ ...outfit('regular', 12), color: colors.textSecondary, marginTop: 2 }}>
                    {mail.snippet}
                  </Text>
                ) : null}
                {mail.suspicious || mail.sent_by || (!mailbox && mailboxes.length > 1) ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 }}>
                    {mail.suspicious ? <Tag label="Suspicious" bg={colors.statusPendingBg} fg={colors.statusPendingText} /> : null}
                    {!mailbox && mailboxes.length > 1 ? <Tag label={mail.mailbox_name} bg={colors.statusDraftBg} fg={colors.statusDraftText} /> : null}
                    {mail.sent_by ? <Tag label={`Sent by ${mail.sent_by}`} bg={colors.statusDraftBg} fg={colors.statusDraftText} /> : null}
                  </View>
                ) : null}
              </View>
              {mail.can_mark ? (
                <Pressable
                  onPress={() => void toggleSeen(mail)}
                  accessibilityRole="button"
                  accessibilityLabel={mail.seen ? 'Mark as unread' : 'Mark as read'}
                  style={{ width: 52, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons
                    name={mail.seen ? 'mail-outline' : 'mail-open-outline'}
                    size={20}
                    color={mail.seen ? colors.textMuted : colors.linkBlue}
                  />
                </Pressable>
              ) : (
                <View style={{ width: 16 }} />
              )}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function Tag({ label, bg, fg }: { label: string; bg: string; fg: string }) {
  return (
    <View style={{ backgroundColor: bg, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 }}>
      <Text style={{ ...outfit('medium', 10), color: fg }}>{label}</Text>
    </View>
  );
}
