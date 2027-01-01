import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  ApiRequestError,
  getStaffMailMessage,
  reportStaffMail,
  setStaffMailSeen,
  type MailAttachmentItem,
  type MailMessageDetail,
  type MailReportType,
} from '../../api';
import { Text } from '../../components/AppTypography';
import { TopBar, TopBarIconButton } from '../../components/TopBar';
import { colors } from '../../constants/colors';
import { outfit } from '../../constants/typography';
import { useStaffPortal } from '../../context/StaffPortalContext';
import type { ModulesStackParamList } from '../../navigation/moduleStackTypes';
import { openMailAttachment } from '../../utils/mailAttachments';
import { formatFileSize, formatMailDate } from '../../utils/mailDates';

const REPORTS: Record<MailReportType, { label: string; icon: keyof typeof Ionicons.glyphMap; title: string; text: string }> = {
  spam: {
    label: 'Report spam',
    icon: 'ban-outline',
    title: 'Report as spam?',
    text: 'This email moves to Junk, and so will new emails from this sender in this mailbox.',
  },
  phishing: {
    label: 'Report phishing',
    icon: 'warning-outline',
    title: 'Report as phishing?',
    text: 'Use this for emails that try to steal passwords or money. The email moves to Junk, and your administrators are told who sent it, but not what it says.',
  },
  not_spam: {
    label: 'Not spam',
    icon: 'file-tray-outline',
    title: 'Move to the inbox?',
    text: 'Do this only if you know the sender. The ERP will stop moving their emails to Junk.',
  },
};

/** Shows where a link really goes before leaving the app, because its text can say anything. */
function confirmLink(url: string) {
  if (!/^(https?|mailto|tel):/i.test(url)) {
    return;
  }
  Alert.alert('Open this link?', url.length > 300 ? `${url.slice(0, 300)}…` : url, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Open',
      onPress: () => void Linking.openURL(url).catch(() => Alert.alert('Could not open the link', 'No app on this phone can open it.')),
    },
  ]);
}

export function MailMessageScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const { messageId } = useRoute<RouteProp<ModulesStackParamList, 'MailMessage'>>().params;
  const { token, onPortalNotify, loadMailUnread } = useStaffPortal();

  const [mail, setMail] = useState<MailMessageDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showImages, setShowImages] = useState(false);
  const [linksOn, setLinksOn] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await getStaffMailMessage(token, messageId, { images: showImages, links: linksOn });
      setMail(res.data);
      void loadMailUnread();
    } catch (e) {
      setError(
        e instanceof ApiRequestError && e.httpStatus === 404
          ? 'This email is no longer available. It may have been moved or deleted.'
          : e instanceof Error
            ? e.message
            : 'Could not open the email.',
      );
    }
  }, [token, messageId, showImages, linksOn, loadMailUnread]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs an action and returns to the list, where its result is visible. */
  const act = async (action: () => Promise<{ message: string }>) => {
    setBusy(true);
    try {
      const res = await action();
      onPortalNotify?.(res.message, 'success');
      navigation.goBack();
    } catch (e) {
      setBusy(false);
      Alert.alert('That did not work', e instanceof Error ? e.message : 'Please try again.');
    }
  };

  const report = (type: MailReportType) => {
    Alert.alert(REPORTS[type].title, REPORTS[type].text, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: REPORTS[type].label,
        style: type === 'not_spam' ? 'default' : 'destructive',
        onPress: () => void act(() => reportStaffMail(token, messageId, type)),
      },
    ]);
  };

  const openFile = async (file: MailAttachmentItem) => {
    setDownloading(file.id);
    try {
      await openMailAttachment(token, messageId, file);
    } catch (e) {
      Alert.alert('Attachment', e instanceof Error ? e.message : 'Could not open the attachment.');
    } finally {
      setDownloading(null);
    }
  };

  const bar = (
    <TopBar title="Email" subtitle={mail?.mailbox} left={<TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />} />
  );

  if (!mail) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
        {bar}
        {error ? (
          <View style={{ padding: 20, gap: 14, alignItems: 'flex-start' }}>
            <Text style={{ color: colors.trendDown }}>{error}</Text>
            <ActionButton icon="refresh-outline" label="Try again" onPress={() => void load()} />
          </View>
        ) : (
          <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      {bar}
      {/* Limited in height, so a long warning or recipient list always leaves room for the email. */}
      <ScrollView style={{ flexGrow: 0, maxHeight: '55%' }} contentContainerStyle={{ paddingVertical: 12, gap: 10 }}>
        <Pressable
          onPress={() => setExpanded((on) => !on)}
          accessibilityRole="button"
          accessibilityLabel={expanded ? 'Hide details' : 'Show details'}
          style={{ paddingHorizontal: 16 }}
        >
          <Text style={{ ...outfit('semibold', 17), color: colors.textPrimary }}>{mail.subject}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <Text numberOfLines={expanded ? undefined : 1} style={{ flex: 1, ...outfit('medium', 13), color: colors.textPrimary }}>
              {mail.from_name}
              {mail.from_email && mail.from_email !== mail.from_name ? (
                <Text style={{ ...outfit('regular', 12), color: colors.textSecondary }}>{`  ${mail.from_email}`}</Text>
              ) : null}
            </Text>
            <Text style={{ ...outfit('regular', 11), color: colors.textMuted }}>{formatMailDate(mail.received_at)}</Text>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
          </View>
          {expanded ? (
            <View style={{ marginTop: 6, gap: 3 }}>
              <Detail label="To" value={mail.to || '—'} />
              {mail.cc ? <Detail label="Cc" value={mail.cc} /> : null}
              <Detail label="Date" value={formatMailDate(mail.received_at, 'full')} />
              {mail.sent_by ? <Detail label="Sent by" value={mail.sent_by} /> : null}
            </View>
          ) : null}
        </Pressable>

        {mail.can_mark || mail.report_types.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {mail.can_mark ? (
              <ActionButton
                icon="mail-outline"
                label="Mark as unread"
                disabled={busy}
                onPress={() => void act(() => setStaffMailSeen(token, messageId, false))}
              />
            ) : null}
            {mail.report_types.map((type) => (
              <ActionButton
                key={type}
                icon={REPORTS[type].icon}
                label={REPORTS[type].label}
                danger={type === 'phishing'}
                disabled={busy}
                onPress={() => report(type)}
              />
            ))}
          </ScrollView>
        ) : null}

        {mail.warnings.length > 0 ? (
          <View style={{ marginHorizontal: 16, padding: 12, borderRadius: 10, gap: 4, backgroundColor: mail.suspicious ? colors.statusRejectedBg : colors.statusPendingBg }}>
            <Text style={{ ...outfit('semibold', 13), color: mail.suspicious ? colors.statusRejectedText : colors.statusPendingText }}>
              {mail.suspicious ? 'This email looks suspicious.' : 'Be careful with this email.'}
            </Text>
            {[
              ...mail.warnings.map((w) => `•  ${w}`),
              'Do not enter passwords or change payment details because of this email. If you know the sender, call them on a number you already have.',
            ].map((line) => (
              <Text key={line} style={{ ...outfit('regular', 12), color: mail.suspicious ? colors.statusRejectedText : colors.statusPendingText }}>
                {line}
              </Text>
            ))}
          </View>
        ) : null}

        {mail.role === 'drafts' ? <Note text="This is a draft and has not been sent. Open it in webmail to edit or send it." /> : null}
        {mail.is_partial ? <Note text="This email is too large or could not be read fully here. Open it in webmail to see everything." /> : null}
        {mail.html !== null && mail.links_off ? (
          mail.role === 'junk' ? (
            <Note text={'Links and images from the internet are turned off. To use them, move the email to the inbox with "Not spam".'} />
          ) : (
            <Note text="Links and images from the internet are turned off." action="I trust this email, turn them on" onPress={() => setLinksOn(true)} />
          )
        ) : null}
        {mail.images_hidden ? (
          <Note
            text="Images from the internet are hidden, because they can tell the sender that you opened this email."
            action="Show images"
            onPress={() => setShowImages(true)}
          />
        ) : null}
        {error ? <Text style={{ paddingHorizontal: 16, color: colors.trendDown }}>{error}</Text> : null}

        {mail.attachments.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {mail.attachments.map((file) => (
              <ActionButton
                key={file.id}
                icon="attach-outline"
                label={`${file.filename} (${formatFileSize(file.size_bytes)})`}
                loading={downloading === file.id}
                disabled={downloading !== null}
                onPress={() => void openFile(file)}
              />
            ))}
          </ScrollView>
        ) : null}
      </ScrollView>

      <View style={{ flex: 1, borderTopWidth: 0.5, borderTopColor: colors.borderSubtle }}>
        {mail.html !== null ? (
          <WebView
            source={{ html: mail.html }}
            style={{ flex: 1, backgroundColor: colors.surface }}
            // Emails are untrusted: no scripts, storage or files, and every link leaves through confirmLink.
            javaScriptEnabled={false}
            domStorageEnabled={false}
            allowFileAccess={false}
            incognito
            setSupportMultipleWindows={false}
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={(request) => {
              if (request.url === 'about:blank' || request.url.startsWith('data:text/html')) {
                return true;
              }
              confirmLink(request.url);
              return false;
            }}
          />
        ) : (
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <Text selectable style={{ ...outfit('regular', 14), lineHeight: 21, color: colors.textPrimary }}>
              {mail.text || '(This email has no text.)'}
            </Text>
          </ScrollView>
        )}
      </View>
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <Text selectable style={{ ...outfit('regular', 12), color: colors.textSecondary }}>
      <Text style={{ ...outfit('medium', 12), color: colors.textPrimary }}>{label}: </Text>
      {value}
    </Text>
  );
}

function Note({ text, action, onPress }: { text: string; action?: string; onPress?: () => void }) {
  return (
    <View style={{ paddingHorizontal: 16 }}>
      <Text style={{ ...outfit('regular', 12), color: colors.textSecondary }}>{text}</Text>
      {action ? (
        <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6} style={{ paddingTop: 4, alignSelf: 'flex-start' }}>
          <Text style={{ ...outfit('medium', 12), color: colors.linkBlue }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type ActionButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
};

function ActionButton({ icon, label, onPress, danger, disabled, loading }: ActionButtonProps) {
  const color = danger ? colors.trendDown : colors.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        maxWidth: 260,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
        backgroundColor: colors.pageBg,
        paddingVertical: 8,
        paddingHorizontal: 12,
        opacity: disabled && !loading ? 0.5 : 1,
      }}
    >
      {loading ? <ActivityIndicator size="small" color={colors.accentTeal} /> : <Ionicons name={icon} size={15} color={color} />}
      <Text numberOfLines={1} style={{ flexShrink: 1, ...outfit('medium', 12), color }}>
        {label}
      </Text>
    </Pressable>
  );
}
