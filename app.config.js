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
      // Local Metro can use the LAN .env URL. Release builds stay on a hosted
      // Technaware domain so a leftover LAN .env cannot ship in a production APK.
      apiBaseUrl: (() => {
        const hosted = /technawaresolutions\.co\.tz/i.test(envApiBaseUrl);
        if (isDev) {
          return envApiBaseUrl || fallbackDevApiBaseUrl || undefined;
        }
        if (hosted) {
          return envApiBaseUrl;
        }
        return fallbackDevApiBaseUrl || 'https://technawaresolutions.co.tz/api/v1';
      })(),
    },
  };
};
