import type { NavigationProp, ParamListBase } from '@react-navigation/native';

/** Emails lives on the root tab navigator. */
export function navigateToEmailsTab(navigation: NavigationProp<ParamListBase>, messageId?: string | null): void {
  const tabNav = navigation.getParent() ?? navigation;
  tabNav.navigate('Emails' as never, { screen: 'MailList' } as never);
  if (messageId) {
    tabNav.navigate('Emails' as never, { screen: 'MailMessage', params: { messageId } } as never);
  }
}
