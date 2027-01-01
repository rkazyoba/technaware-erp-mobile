import { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getPerformanceMyKpis, getPerformanceScorecard, type KpiSummary } from '../../api';
import { Text } from '../../components/AppTypography';
import { StatusBadge } from '../../components/StatusBadge';
import { colors } from '../../constants/colors';
import { outfit } from '../../constants/typography';
import { useStaffPortal } from '../../context/StaffPortalContext';
import type { ModulesStackParamList } from '../../navigation/moduleStackTypes';
import { friendlyModuleLoadError } from '../../utils/employeeProfile';
import { portalModuleAccessGate } from '../../utils/portalModuleAccess';

export function MyKpisScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const { token, portal, setPortalActiveTab, setPortalSelectedModule } = useStaffPortal();
  const moduleGate = useMemo(() => portalModuleAccessGate(portal, 'My KPIs'), [portal]);

  const [items, setItems] = useState<KpiSummary[]>([]);
  const [scoreLabel, setScoreLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setPortalActiveTab('modules');
      setPortalSelectedModule('My KPIs');
    }, [setPortalActiveTab, setPortalSelectedModule]),
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const [kpiRes, scoreRes] = await Promise.all([
          getPerformanceMyKpis(token),
          getPerformanceScorecard(token),
        ]);
        setItems(kpiRes.data.items);
        const ws = scoreRes.data.weighted_score;
        const cycle = scoreRes.data.cycle?.name;
        setScoreLabel(
          ws != null ? `${ws.toFixed(1)}%${cycle ? ` · ${cycle}` : ''}` : cycle ? cycle : null
        );
      } catch (e) {
        setError(friendlyModuleLoadError(e instanceof Error ? e.message : null, 'Failed to load KPIs'));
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
        <Text>No access to My KPIs.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.pageBg }} edges={['top', 'left', 'right']}>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle, gap: 8 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={{ color: colors.textPrimary, fontFamily: outfit.semiBold, fontSize: 17, flex: 1 }}>My KPIs</Text>
        <Pressable onPress={() => navigation.navigate('MyKpiTasks')} hitSlop={8}>
          <Ionicons name="checkbox-outline" size={22} color={colors.textPrimary} />
        </Pressable>
      </View>
      {scoreLabel ? (
        <View style={{ padding: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
          <Text style={{ fontFamily: outfit.medium, color: colors.textSecondary }}>Cycle score</Text>
          <Text style={{ fontFamily: outfit.semiBold, fontSize: 18 }}>{scoreLabel}</Text>
        </View>
      ) : null}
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
          ListEmptyComponent={<Text style={{ padding: 8 }}>No KPIs assigned for this cycle.</Text>}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigation.navigate('KpiDetail', { kpiId: item.id })}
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
                <StatusBadge label={item.status || 'active'} />
              </View>
              <Text style={{ color: colors.textSecondary, marginBottom: 4 }}>
                Target {item.target ?? '—'}
                {item.unit ? ` ${item.unit}` : ''} · Actual {item.actual ?? '—'}
              </Text>
              {item.achievement_pct != null ? (
                <Text style={{ fontFamily: outfit.medium }}>{item.achievement_pct.toFixed(1)}% achievement</Text>
              ) : null}
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}
