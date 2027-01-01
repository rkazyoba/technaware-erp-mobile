import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  approvePerformanceProgress,
  getPerformanceLeaderboard,
  getPerformancePendingProgress,
  getPerformanceTeamKpis,
  rejectPerformanceProgress,
  type KpiLeaderboardRow,
  type KpiProgressItem,
  type KpiSummary,
} from '../../api';
import { Text } from '../../components/AppTypography';
import { colors } from '../../constants/colors';
import { outfit } from '../../constants/typography';
import { useStaffPortal } from '../../context/StaffPortalContext';
import type { ModulesStackParamList } from '../../navigation/moduleStackTypes';
import { portalModuleAccessGate } from '../../utils/portalModuleAccess';

type Tab = 'team' | 'approvals' | 'leaderboard';

export function TeamKpisScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const { token, portal, setPortalActiveTab, setPortalSelectedModule } = useStaffPortal();
  const moduleGate = useMemo(() => portalModuleAccessGate(portal, 'Team KPIs'), [portal]);

  const [tab, setTab] = useState<Tab>('team');
  const [teamItems, setTeamItems] = useState<KpiSummary[]>([]);
  const [pendingItems, setPendingItems] = useState<KpiProgressItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<KpiLeaderboardRow[]>([]);
  const [cycleName, setCycleName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setPortalActiveTab('modules');
      setPortalSelectedModule('Team KPIs');
    }, [setPortalActiveTab, setPortalSelectedModule]),
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [teamRes, pendingRes, boardRes] = await Promise.all([
          getPerformanceTeamKpis(token),
          getPerformancePendingProgress(token),
          getPerformanceLeaderboard(token),
        ]);
        setTeamItems(teamRes.data.items);
        setPendingItems(pendingRes.data.items);
        setLeaderboard(boardRes.data.items);
        setCycleName(boardRes.data.cycle?.name ?? null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load team KPIs');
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

  const actOnProgress = async (id: string, approve: boolean) => {
    setActingId(id);
    try {
      if (approve) await approvePerformanceProgress(token, id);
      else await rejectPerformanceProgress(token, id);
      await load(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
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
        <Text>No access to Team KPIs.</Text>
      </SafeAreaView>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'team', label: 'Team' },
    { key: 'approvals', label: `Approvals${pendingItems.length ? ` (${pendingItems.length})` : ''}` },
    { key: 'leaderboard', label: 'Leaderboard' },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pageBg }} edges={['top', 'left', 'right']}>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, gap: 8 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ color: colors.textPrimary, fontFamily: outfit.semiBold, fontSize: 17, flex: 1 }}>Team KPIs</Text>
      </View>
      <View style={{ flexDirection: 'row', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
        {tabs.map((t) => (
          <Pressable
            key={t.key}
            onPress={() => setTab(t.key)}
            style={{
              flex: 1,
              paddingVertical: 10,
              alignItems: 'center',
              borderBottomWidth: 2,
              borderBottomColor: tab === t.key ? colors.accentTeal : 'transparent',
            }}
          >
            <Text style={{ fontFamily: tab === t.key ? outfit.semiBold : outfit.regular, fontSize: 13 }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      {cycleName && tab === 'leaderboard' ? (
        <Text style={{ padding: 10, color: colors.textSecondary }}>{cycleName}</Text>
      ) : null}
      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
      ) : error ? (
        <View style={{ padding: 16 }}>
          <Text style={{ color: colors.trendDown }}>{error}</Text>
        </View>
      ) : tab === 'team' ? (
        <FlatList
          data={teamItems}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
          contentContainerStyle={{ padding: 12, gap: 10 }}
          ListEmptyComponent={<Text style={{ padding: 8 }}>No team KPIs.</Text>}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigation.navigate('KpiDetail', { kpiId: item.id })}
              style={{ backgroundColor: colors.surface, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: colors.borderSubtle }}
            >
              <Text style={{ fontFamily: outfit.semiBold }}>{item.title}</Text>
              <Text style={{ color: colors.textSecondary }}>
                {item.employee_name || 'Employee'} · {item.achievement_pct != null ? `${item.achievement_pct.toFixed(1)}%` : '—'}
              </Text>
            </Pressable>
          )}
        />
      ) : tab === 'approvals' ? (
        <FlatList
          data={pendingItems}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
          contentContainerStyle={{ padding: 12, gap: 10 }}
          ListEmptyComponent={<Text style={{ padding: 8 }}>No pending progress.</Text>}
          renderItem={({ item }) => (
            <View style={{ backgroundColor: colors.surface, borderRadius: 10, padding: 14, borderWidth: 1, borderColor: colors.borderSubtle, gap: 8 }}>
              <Text style={{ fontFamily: outfit.semiBold }}>{item.kpi_title || 'KPI progress'}</Text>
              <Text>
                {item.employee_name} · value {item.value}
              </Text>
              {item.note ? <Text style={{ color: colors.textSecondary }}>{item.note}</Text> : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable
                  disabled={actingId === item.id}
                  onPress={() => void actOnProgress(item.id, true)}
                  style={{ flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.accentTeal, alignItems: 'center' }}
                >
                  <Text style={{ color: '#fff', fontFamily: outfit.medium }}>Approve</Text>
                </Pressable>
                <Pressable
                  disabled={actingId === item.id}
                  onPress={() => void actOnProgress(item.id, false)}
                  style={{ flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.trendDown, alignItems: 'center' }}
                >
                  <Text style={{ color: colors.trendDown, fontFamily: outfit.medium }}>Reject</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      ) : (
        <FlatList
          data={leaderboard}
          keyExtractor={(item) => item.employee_id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />}
          contentContainerStyle={{ padding: 12, gap: 8 }}
          ListEmptyComponent={<Text style={{ padding: 8 }}>No scores yet.</Text>}
          renderItem={({ item, index }) => (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: colors.surface,
                padding: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
              }}
            >
              <Text style={{ fontFamily: outfit.semiBold, width: 28 }}>{index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: outfit.medium }}>{item.employee_name}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{item.kpi_count} KPIs</Text>
              </View>
              <Text style={{ fontFamily: outfit.semiBold }}>{item.weighted_score.toFixed(1)}%</Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
