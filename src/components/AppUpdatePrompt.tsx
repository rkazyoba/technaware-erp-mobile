import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Modal, Pressable, View } from 'react-native';
import { Text } from './AppTypography';
import { colors } from '../constants/colors';
import { outfit } from '../constants/typography';
import { APP_INFO } from '../config/appInfo';
import { checkStaffAppUpdate } from '../utils/appUpdate';
import type { StaffAppUpdateInfo } from '../api';

export function AppUpdatePrompt() {
  const [info, setInfo] = useState<StaffAppUpdateInfo | null>(null);
  const [visible, setVisible] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await checkStaffAppUpdate();
      if (next?.update_available && next.latest?.download_url) {
        setInfo(next);
        setVisible(true);
        setError(null);
      } else {
        setInfo(next);
        setVisible(false);
      }
    } catch {
      /* Keep the current session usable if the update check fails. */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const latest = info?.latest;
  if (!visible || !latest) {
    return null;
  }

  const openUpdate = async () => {
    setOpening(true);
    setError(null);
    try {
      const canOpen = await Linking.canOpenURL(latest.download_url);
      if (!canOpen) {
        throw new Error('This phone cannot open the update download.');
      }
      await Linking.openURL(latest.download_url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not start the update download.');
    } finally {
      setOpening(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setVisible(false)}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(5, 8, 28, 0.62)',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <View
          style={{
            backgroundColor: colors.surface,
            borderRadius: 18,
            padding: 20,
            borderWidth: 0.5,
            borderColor: colors.borderSubtle,
          }}
        >
          <Text style={{ ...outfit('medium', 18), color: colors.textPrimary }}>Update available</Text>
          <Text style={{ ...outfit('regular', 14), color: colors.textSecondary, marginTop: 8, lineHeight: 20 }}>
            This phone already has {APP_INFO.name} {APP_INFO.version} installed. Version {latest.version_name} is
            ready. Install it over the current app. Uninstalling first is not required.
          </Text>
          {latest.release_notes ? (
            <Text style={{ ...outfit('regular', 13), color: colors.textMuted, marginTop: 10, lineHeight: 18 }}>
              {latest.release_notes}
            </Text>
          ) : null}
          <Text style={{ ...outfit('regular', 12), color: colors.textMuted, marginTop: 10 }}>
            Download size {latest.file_size_label}. After the file downloads, open it and choose Update.
          </Text>
          {error ? (
            <Text style={{ ...outfit('regular', 13), color: colors.statusRejectedText, marginTop: 10 }}>{error}</Text>
          ) : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <Pressable
              onPress={() => setVisible(false)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surfaceSoft,
              }}
            >
              <Text style={{ ...outfit('medium', 14), color: colors.textPrimary }}>Later</Text>
            </Pressable>
            <Pressable
              onPress={() => void openUpdate()}
              disabled={opening}
              style={{
                minHeight: 44,
                paddingHorizontal: 16,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.brand,
                opacity: opening ? 0.7 : 1,
              }}
            >
              {opening ? (
                <ActivityIndicator color={colors.brandOn} />
              ) : (
                <Text style={{ ...outfit('medium', 14), color: colors.brandOn }}>Update</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
