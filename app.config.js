/** @type {import('expo/config').ExpoConfig} */
module.exports = ({ config }) => {
  const isDev = process.env.NODE_ENV !== 'production';
  const envApiBaseUrl = (process.env.EXPO_PUBLIC_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
  const fallbackDevApiBaseUrl = (config.extra?.apiBaseUrl ?? '').trim().replace(/\/+$/, '');

  return {
    ...config,
    extra: {
      ...config.extra,
      // Required for EAS Build / Updates — never strip when adjusting apiBaseUrl.
      ...(config.extra?.eas ? { eas: config.extra.eas } : {}),
      // Prefer .env so the device bundle always sees the configured LAN/production API URL.
      apiBaseUrl: envApiBaseUrl || (isDev ? fallbackDevApiBaseUrl : undefined) || undefined,
    },
  };
};
