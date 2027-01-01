import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';
import { getDemandContext, postDemandItemRequest, postDemandPlan } from '../api';
import { Text } from '../components/AppTypography';
import { SearchableSelectField, type SearchableSelectOption } from '../components/SearchableSelectField';
import { TopBar, TopBarIconButton } from '../components/TopBar';
import { colors } from '../constants/colors';
import { outfit } from '../constants/typography';
import { useStaffPortal } from '../context/StaffPortalContext';
import type { ModulesStackParamList } from '../navigation/moduleStackTypes';

export function DemandDocumentCreateScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ModulesStackParamList>>();
  const route = useRoute<RouteProp<ModulesStackParamList, 'DemandDocumentCreate'>>();
  const { token } = useStaffPortal();
  const kind = route.params.kind;
  const [sites, setSites] = useState<SearchableSelectOption[]>([]);
  const [stores, setStores] = useState<Array<SearchableSelectOption & { site_id: string }>>([]);
  const [plans, setPlans] = useState<Array<SearchableSelectOption & { store_id: string }>>([]);
  const [siteId, setSiteId] = useState('');
  const [siteLabel, setSiteLabel] = useState('');
  const [storeId, setStoreId] = useState('');
  const [storeLabel, setStoreLabel] = useState('');
  const [frequency, setFrequency] = useState('weekly');
  const [frequencyLabel, setFrequencyLabel] = useState('Weekly');
  const [planId, setPlanId] = useState('');
  const [planLabel, setPlanLabel] = useState('');
  const [neededBy, setNeededBy] = useState('');

  useEffect(() => {
    if (!token) {
      return;
    }
    void getDemandContext(token).then((res) => {
      setSites((res.data.sites ?? []).map((s) => ({ id: s.id, label: s.label })));
      setStores((res.data.stores ?? []).map((s) => ({ id: s.id, label: s.label, site_id: s.site_id })));
      setPlans((res.data.plans ?? []).map((p) => ({ id: p.id, label: p.label, store_id: p.store_id })));
    });
  }, [token]);

  const onSave = async () => {
    if (!token || !siteId || !storeId) {
      Alert.alert('Check form', 'Select site and store.');
      return;
    }
    try {
      if (kind === 'plan') {
        const res = await postDemandPlan(token, { site_id: Number(siteId), store_id: Number(storeId), frequency });
        navigation.replace('DemandDocumentWorkspace', { kind: 'plan', id: res.data.id });
      } else {
        const res = await postDemandItemRequest(token, {
          site_id: Number(siteId),
          store_id: Number(storeId),
          demand_plan_id: planId ? Number(planId) : undefined,
          needed_by: neededBy || undefined,
        });
        navigation.replace('DemandDocumentWorkspace', { kind: 'request', id: res.data.id });
      }
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : 'Save failed');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.pageBg }}>
      <TopBar
        title={kind === 'plan' ? 'New demand plan' : 'New item request'}
        left={<TopBarIconButton name="arrow-back" onPress={() => navigation.goBack()} />}
        right={
          <Pressable onPress={() => void onSave()}>
            <Text style={{ ...outfit('medium', 13), color: colors.accentTeal }}>Save</Text>
          </Pressable>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <SearchableSelectField label="Site" options={sites} valueLabel={siteLabel} onSelect={(o) => { setSiteId(o.id); setSiteLabel(o.label); }} />
        <SearchableSelectField
          label="Store"
          options={stores.filter((s) => !siteId || s.site_id === siteId)}
          valueLabel={storeLabel}
          onSelect={(o) => { setStoreId(o.id); setStoreLabel(o.label); }}
        />
        {kind === 'plan' ? (
          <SearchableSelectField
            label="Frequency"
            options={[
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
              { id: 'annual', label: 'Annual' },
            ]}
            valueLabel={frequencyLabel}
            onSelect={(o) => { setFrequency(o.id); setFrequencyLabel(o.label); }}
          />
        ) : (
          <>
            <SearchableSelectField
              label="Prefill from plan"
              placeholder="None"
              options={[{ id: '', label: 'None' }, ...plans.filter((p) => !storeId || p.store_id === storeId)]}
              valueLabel={planLabel}
              onSelect={(o) => { setPlanId(o.id); setPlanLabel(o.id ? o.label : ''); }}
            />
            <Text style={{ ...outfit('medium', 12), color: colors.textMuted, marginBottom: 6, marginTop: 8 }}>Needed by</Text>
            <TextInput
              value={neededBy}
              onChangeText={setNeededBy}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textMuted}
              style={{ backgroundColor: colors.surface, borderRadius: 12, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.borderSubtle }}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}
