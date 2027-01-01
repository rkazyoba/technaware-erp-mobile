import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import {
  getDemandBuyerInbox,
  getDemandItemRequests,
  getDemandPlans,
  getDemandSupplierRequests,
} from '../api';
import { Text } from '../components/AppTypography';
import { colors } from '../constants/colors';
import { outfit } from '../constants/typography';
import { useStaffPortal } from '../context/StaffPortalContext';
import type { ModulesStackParamList } from '../navigation/moduleStackTypes';

type Item = { id: string; ref: string; status?: string; site?: string; supplier?: string };

export function DemandModulePanel({ moduleRoute }: { moduleRoute: string }) {
  const { token } = useStaffPortal();
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let res;
      if (moduleRoute === 'Demand plans') {
        res = await getDemandPlans(token);
      } else if (moduleRoute === 'Item requests') {
        res = await getDemandItemRequests(token);
      } else if (moduleRoute === 'Buyer inbox') {
        res = await getDemandBuyerInbox(token);
        setItems((res.data.requests ?? []) as Item[]);
        setLoading(false);
        return;
      } else {
        res = await getDemandSupplierRequests(token);
      }
      setItems((res.data.items ?? []) as Item[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load demand documents.');
    } finally {
      setLoading(false);
    }
  }, [moduleRoute, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const kind =
    moduleRoute === 'Demand plans'
      ? 'plan'
      : moduleRoute === 'Item requests'
        ? 'request'
        : moduleRoute === 'Buyer inbox'
          ? 'buyer'
          : 'supplier';

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <View style={{ backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
        <Pressable onPress={() => navigation.goBack()} style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.borderSubtle, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.textPrimary }}>{'<'}</Text>
        </Pressable>
        <Text style={{ flex: 1, marginLeft: 10, ...outfit('medium', 16), color: colors.textPrimary }}>{moduleRoute}</Text>
        {kind === 'plan' || kind === 'request' ? (
          <Pressable onPress={() => navigation.navigate('DemandDocumentCreate', { kind })}>
            <Text style={{ ...outfit('medium', 12), color: colors.brandLink }}>Create</Text>
          </Pressable>
        ) : null}
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.accentTeal} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          {error ? <Text style={{ color: colors.statusRejectedText, marginBottom: 12 }}>{error}</Text> : null}
          {items.length === 0 ? <Text style={{ color: colors.textSecondary }}>No records.</Text> : null}
          {items.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => navigation.navigate('DemandDocumentWorkspace', { kind, id: item.id })}
              style={{ backgroundColor: colors.surface, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.borderSubtle }}
            >
              <Text style={{ ...outfit('medium', 15), color: colors.textPrimary }}>{item.ref}</Text>
              <Text style={{ ...outfit('regular', 12), color: colors.textSecondary }}>
                {[item.site, item.supplier, item.status].filter(Boolean).join(' · ')}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
