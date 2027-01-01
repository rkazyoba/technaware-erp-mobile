import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { completePerformanceTask, getPerformanceMyTasks, type KpiTaskItem } from '../../api';
import { Text } from '../../components/AppTypography';
import { StatusBadge } from '../../components/StatusBadge';
import { colors } from '../../constants/colors';
import { outfit } from '../../constants/typography';
import { useStaffPortal } from '../../context/StaffPortalContext';
import type { ModulesStackParamList } from '../../navigation/moduleStackTypes';
import { friendlyModuleLoadError } from '../../utils/employeeProfile';
import { portalModuleAccessGate } from '../../utils/portalModuleAccess';

function formatDue(secondsToDue: number): string {
  if (secondsToDue >= 0) {
    const h = Math.floor(secondsToDue / 3600);
    if (h >= 48) return `${Math.floor(h / 24)}d left`;
    if (h >= 1) return `${h}h left`;
    return `${Math.max(1, Math.floor(secondsToDue / 60))}m left`;
  }
  const overdueH = Math.floor(Math.abs(secondsToDue) / 3600);
  if (overdueH >= 48) return `${Math.floor(overdueH / 24)}d overdue`;
  if (overdueH >= 1) return `${overdueH}h overdue`;
  return 'Overdue';
}

export function MyTasksScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const { token, portal, setPortalActiveTab, setPortalSelectedModule } = useStaffPortal();
  const moduleGate = useMemo(() => portalModuleAccessGate(portal, 'My KPI tasks'), [portal]);

  const [items, setItems] = useState<KpiTaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setPortalActiveTab('modules');
      setPortalSelectedModule('My KPI tasks');
    }, [setPortalActiveTab, setPortalSelectedModule]),
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await getPerformanceMyTasks(token);
        setItems(res.data.items);
      } catch (e) {
        setError(friendlyModuleLoadError(e instanceof Error ? e.message : null, 'Failed to load tasks'));
        setItems([]);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onComplete = async (task: KpiTaskItem) => {
    setActingId(task.id);
    try {
      await completePerformanceTask(token, task.id);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not complete task');
    } finally {
      setActingId(null);
    }
  };

  if (moduleGate === 'pending') {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.pageBg }}>
        <ActivityIndicator color={colors.accentTeal} />
      </SafeAreaView>
    );
  }
  if (moduleGate === 'denied') {
    return (
      <SafeAreaView style={{ flex: 1, padding: 20, backgroundColor: colors.pageBg }}>
        <Text>No access to KPI tasks.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pageBg }} edges={['top', 'left', 'right']}>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, gap: 8 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ color: colors.textPrimary, fontFamily: outfit.semiBold, fontSize: 17, flex: 1 }}>My KPI tasks</Text>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
      ) : error ? (
        <View style={{ padding: 16 }}>
          <Text style={{ color: colors.trendDown }}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
          contentContainerStyle={{ padding: 12, gap: 10 }}
          ListEmptyComponent={<Text style={{ padding: 8 }}>No open tasks.</Text>}
          renderItem={({ item }) => (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 10,
                padding: 14,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                <Text style={{ fontFamily: outfit.semiBold, flex: 1 }}>{item.title}</Text>
                <StatusBadge label={item.status} />
              </View>
              <Text style={{ color: colors.textSecondary, marginBottom: 4 }}>{item.kpi_title || 'KPI'}</Text>
              <Text style={{ fontFamily: outfit.medium, marginBottom: 10 }}>{formatDue(item.seconds_to_due)}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  onPress={() => navigation.navigate('KpiDetail', { kpiId: item.kpi_id })}
                  style={{ flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.accentTeal }}
                >
                  <Text style={{ color: colors.accentTeal, fontFamily: outfit.medium }}>Submit progress</Text>
                </Pressable>
                <Pressable
                  disabled={actingId === item.id}
                  onPress={() => void onComplete(item)}
                  style={{ flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8, backgroundColor: colors.primaryNavy }}
                >
                  <Text style={{ color: '#fff', fontFamily: outfit.medium }}>
                    {actingId === item.id ? '…' : 'Mark done'}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
