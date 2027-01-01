import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

const splashSource = require('../../assets/splash.png');

export function BrandSplash() {
  const hideNativeSplash = () => {
    void SplashScreen.hideAsync();
  };

  useEffect(() => {
    const timer = setTimeout(hideNativeSplash, 400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.root}>
      <Image
        source={splashSource}
        style={styles.image}
        resizeMode="cover"
        onLoadEnd={hideNativeSplash}
        accessibilityLabel="Technaware ERP"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#05081C',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
