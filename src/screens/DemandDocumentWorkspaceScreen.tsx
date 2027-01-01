import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import {
  getDemandItemRequest,
  getDemandPlan,
  getDemandSupplierRequest,
  postDemandItemRequestLine,
  postDemandPlanLine,
  submitDemandItemRequest,
  submitDemandPlan,
} from '../api';
import { Text } from '../components/AppTypography';
import { SearchableSelectField, type SearchableSelectOption } from '../components/SearchableSelectField';
import { TopBar, TopBarIconButton } from '../components/TopBar';
import { colors } from '../constants/colors';
import { outfit } from '../constants/typography';
import { useStaffPortal } from '../context/StaffPortalContext';
import type { ModulesStackParamList } from '../navigation/moduleStackTypes';

export function DemandDocumentWorkspaceScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const route = useRoute<RouteProp<ModulesStackParamList, 'DemandDocumentWorkspace'>>();
  const { token } = useStaffPortal();
  const { kind, id } = route.params;
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<SearchableSelectOption[]>([]);
  const [itemId, setItemId] = useState('');
  const [itemLabel, setItemLabel] = useState('');
  const [qty, setQty] = useState('');
  const [lines, setLines] = useState<Array<{ item: string; qty: number }>>([]);

  const load = useCallback(async () => {
    if (!token) {
      return;
    }
    if (kind === 'plan') {
      const res = await getDemandPlan(token, id);
      setTitle(res.data.ref);
      setStatus(res.data.status);
      setItems((res.data.items ?? []).map((i) => ({ id: String(i.id), label: i.label })));
      setLines((res.data.summary ?? []).map((r) => ({ item: r.item, qty: r.planned_qty })));
    } else if (kind === 'request' || kind === 'buyer') {
      const res = await getDemandItemRequest(token, id);
      setTitle(res.data.ref);
      setStatus(res.data.status);
      setItems((res.data.items ?? []).map((i) => ({ id: String(i.id), label: i.label })));
      setLines((res.data.lines ?? []).map((r) => ({ item: r.item ?? '', qty: r.qty })));
    } else {
      const res = await getDemandSupplierRequest(token, id);
      setTitle(res.data.ref);
      setStatus(res.data.status);
      setLines((res.data.lines ?? []).map((r) => ({ item: r.item ?? '', qty: r.qty })));
    }
  }, [id, kind, token]);

  useEffect(() => {
    void load();
  }, [load]);

  const addLine = async () => {
    if (!token || !itemId || !qty) {
      return;
    }
    try {
      if (kind === 'plan') {
        await postDemandPlanLine(token, id, { part_in_store_id: Number(itemId), planned_qty: Number(qty) });
      } else {
        await postDemandItemRequestLine(token, id, { part_in_store_id: Number(itemId), requested_qty: Number(qty) });
      }
      setQty('');
      await load();
    } catch (e) {
      Alert.alert('Could not add line', e instanceof Error ? e.message : 'Failed');
    }
  };

  const submit = async () => {
    if (!token) {
      return;
    }
    try {
      if (kind === 'plan') {
        await submitDemandPlan(token, id);
      } else {
        await submitDemandItemRequest(token, id);
      }
      await load();
    } catch (e) {
      Alert.alert('Could not submit', e instanceof Error ? e.message : 'Failed');
    }
  };

  const editable = status === 'draft' || status === 'returned';

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <TopBar title={title || 'Demand document'} subtitle={status} left={<TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />} />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {editable && (kind === 'plan' || kind === 'request') ? (
          <View style={{ marginBottom: 16 }}>
            <SearchableSelectField label="Item" options={items} valueLabel={itemLabel} onSelect={(o) => { setItemId(o.id); setItemLabel(o.label); }} />
            <TextInput
              value={qty}
              onChangeText={setQty}
              keyboardType="decimal-pad"
              placeholder="Quantity"
              placeholderTextColor={colors.textMuted}
              style={{ backgroundColor: colors.surface, borderRadius: 12, padding: 12, marginVertical: 8, borderWidth: 1, borderColor: colors.borderSubtle }}
            />
            <Pressable onPress={() => void addLine()}>
              <Text style={{ color: colors.accentTeal }}>Add line</Text>
            </Pressable>
          </View>
        ) : null}
        {lines.map((line, idx) => (
          <View key={idx} style={{ backgroundColor: colors.surface, padding: 12, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.borderSubtle }}>
            <Text>{line.item}</Text>
            <Text>{line.qty}</Text>
          </View>
        ))}
        {editable && (kind === 'plan' || kind === 'request') ? (
          <Pressable onPress={() => void submit()} style={{ marginTop: 12 }}>
            <Text style={{ color: colors.accentTeal }}>{kind === 'plan' ? 'Submit and lock plan' : 'Submit to buyer'}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}
