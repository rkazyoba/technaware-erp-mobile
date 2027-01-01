import type { NavigationProp, ParamListBase } from '@react-navigation/native';

/** Payslip now opens from the Modules stack after Emails replaced the dock tab. */
export function navigateToPayslipTab(navigation: NavigationProp<ParamListBase>): void {
  const tabNav = navigation.getParent() ?? navigation;
  tabNav.navigate('Modules' as never, { screen: 'Payslip' } as never);
}
