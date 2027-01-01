import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  acknowledgePerformanceKpi,
  getPerformanceKpiDetail,
  submitPerformanceKpiProgress,
  type KpiDetail,
} from '../../api';
import { Text } from '../../components/AppTypography';
import { StatusBadge } from '../../components/StatusBadge';
import { colors } from '../../constants/colors';
import { outfit } from '../../constants/typography';
import { useStaffPortal } from '../../context/StaffPortalContext';
import type { ModulesStackParamList } from '../../navigation/moduleStackTypes';

export function KpiDetailScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const route = useRoute<RouteProp<ModulesStackParamList, 'KpiDetail'>>();
  const { kpiId } = route.params;
  const { token } = useStaffPortal();

  const [detail, setDetail] = useState<KpiDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  const [taskId, setTaskId] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await getPerformanceKpiDetail(token, kpiId);
        setDetail(res.data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load KPI');
        setDetail(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, kpiId],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onSubmit = async () => {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      setError('Enter a valid progress value.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitPerformanceKpiProgress(token, kpiId, {
        value: num,
        note: note.trim() || undefined,
        task_id: taskId,
      });
      setValue('');
      setNote('');
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  const onAcknowledge = async () => {
    try {
      await acknowledgePerformanceKpi(token, kpiId);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Acknowledge failed');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pageBg }} edges={['top', 'left', 'right']}>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, gap: 8 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ color: colors.textPrimary, fontFamily: outfit.semiBold, fontSize: 17, flex: 1 }} numberOfLines={1}>
          {detail?.title ?? 'KPI'}
        </Text>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
      ) : (
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
          contentContainerStyle={{ padding: 12, gap: 12 }}
        >
          {error ? <Text style={{ color: colors.trendDown }}>{error}</Text> : null}
          {detail ? (
            <>
              <View style={{ backgroundColor: colors.surface, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: colors.borderSubtle }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                  <StatusBadge label={detail.status} />
                  {detail.achievement_pct != null ? (
                    <Text style={{ fontFamily: outfit.semiBold }}>{detail.achievement_pct.toFixed(1)}%</Text>
                  ) : null}
                </View>
                <Text>
                  Target {detail.target ?? '—'}
                  {detail.unit ? ` ${detail.unit}` : ''} · Actual {detail.actual ?? '—'}
                </Text>
                {!detail.acknowledged_at ? (
                  <Pressable onPress={() => void onAcknowledge()} style={{ marginTop: 12, alignSelf: 'flex-start' }}>
                    <Text style={{ color: colors.accentTeal, fontFamily: outfit.medium }}>Acknowledge KPI</Text>
                  </Pressable>
                ) : (
                  <Text style={{ marginTop: 8, color: colors.textSecondary }}>Acknowledged</Text>
                )}
              </View>

              {detail.tasks.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontFamily: outfit.semiBold }}>Tasks</Text>
                  {detail.tasks.map((t) => (
                    <Pressable
                      key={t.id}
                      onPress={() => setTaskId(taskId === t.id ? undefined : t.id)}
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: taskId === t.id ? colors.accentTeal : colors.borderSubtle,
                        backgroundColor: colors.surface,
                      }}
                    >
                      <Text style={{ fontFamily: outfit.medium }}>{t.title}</Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{t.status}</Text>
                    </Pressable>
                  ))}
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>Tap a task to link progress (optional).</Text>
                </View>
              ) : null}

              <View style={{ backgroundColor: colors.surface, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: colors.borderSubtle, gap: 10 }}>
                <Text style={{ fontFamily: outfit.semiBold }}>Submit progress</Text>
                <TextInput
                  value={value}
                  onChangeText={setValue}
                  placeholder="Value"
                  keyboardType="decimal-pad"
                  style={{ borderWidth: 1, borderColor: '#dde3ea', borderRadius: 8, padding: 10, fontFamily: outfit.regular }}
                />
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="Note (optional)"
                  multiline
                  style={{ borderWidth: 1, borderColor: '#dde3ea', borderRadius: 8, padding: 10, minHeight: 72, fontFamily: outfit.regular }}
                />
                <Pressable
                  disabled={submitting || detail.locked_at != null}
                  onPress={() => void onSubmit()}
                  style={{
                    backgroundColor: detail.locked_at ? '#ccc' : colors.accentTeal,
                    paddingVertical: 12,
                    borderRadius: 8,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#fff', fontFamily: outfit.semiBold }}>
                    {submitting ? 'Submitting…' : 'Submit for approval'}
                  </Text>
                </Pressable>
              </View>

              {detail.progress_logs.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontFamily: outfit.semiBold }}>Recent progress</Text>
                  {detail.progress_logs.map((log) => (
                    <View key={log.id} style={{ backgroundColor: colors.surface, padding: 10, borderRadius: 8, borderWidth: 1, borderColor: colors.borderSubtle }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ fontFamily: outfit.medium }}>{log.value}</Text>
                        <StatusBadge label={log.approval_status} />
                      </View>
                      {log.note ? <Text style={{ color: colors.textSecondary, marginTop: 4 }}>{log.note}</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
