import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  findNodeHandle,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInput as TextInputType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { colors } from '../constants/colors';
import { styles } from '../styles/appStyles';

type LoginScreenProps = {
  logoUri: string;
  username: string;
  password: string;
  showPassword: boolean;
  rememberMe: boolean;
  loading: boolean;
  onChangeUsername: (value: string) => void;
  onChangePassword: (value: string) => void;
  onTogglePassword: () => void;
  onToggleRememberMe: () => void;
  onForgotPassword: () => void;
  onLogin: () => void;
};

export function LoginScreen({
  logoUri,
  username,
  password,
  showPassword,
  rememberMe,
  loading,
  onChangeUsername,
  onChangePassword,
  onTogglePassword,
  onToggleRememberMe,
  onForgotPassword,
  onLogin,
}: LoginScreenProps) {
  const insets = useSafeAreaInsets();
  const [logoFailed, setLogoFailed] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const usernameRef = useRef<TextInputType>(null);
  const passwordRef = useRef<TextInputType>(null);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollFieldIntoView = (field: TextInputType | null) => {
    const scroll = scrollRef.current;
    const node = field ? findNodeHandle(field) : null;
    if (!scroll || !node) {
      return;
    }
    const delay = Platform.OS === 'ios' ? 80 : 160;
    setTimeout(() => {
      scroll.scrollResponderScrollNativeHandleToKeyboard(node, 96, true);
    }, delay);
  };

  return (
    <View style={styles.safeLogin}>
      <KeyboardAvoidingView
        style={styles.loginKeyboardPad}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top : 0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.loginScroll}
          contentContainerStyle={[
            styles.loginContainer,
            { paddingBottom: Math.max(insets.bottom, 24) + keyboardHeight + 32 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator
        >
          <View style={styles.loginShell}>
            <View style={styles.brandWrap}>
              <View style={{ position: 'absolute', top: 16, right: 16, zIndex: 2 }}>
                <ThemeToggleButton onBrandPanel />
              </View>
              {!logoFailed ? (
                <Image
                  source={{ uri: logoUri }}
                  style={styles.loginLogo}
                  resizeMode="contain"
                  accessibilityLabel="Technaware logo"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                <View style={styles.loginLogoFallback}>
                  <Text style={styles.loginLogoFallbackTitle}>TECHNAWARE</Text>
                  <Text style={styles.loginLogoFallbackTagline}>We offer Solutions</Text>
                </View>
              )}
              <Text style={styles.loginBrandHeadline}>Run your whole business from one place.</Text>
              <Text style={styles.loginBrandCopy}>
                Invoicing, procurement, stock, HR and payroll, guard operations and more, for every company you manage.
              </Text>
            </View>

            <View style={styles.loginForm}>
              <Text style={styles.loginTitle}>Welcome back</Text>
              <Text style={styles.loginSubtitle}>Sign in with your username and password.</Text>

              <View style={styles.loginCard}>
                <Text style={styles.inputLabel}>Username</Text>
                <TextInput
                  ref={usernameRef}
                  style={styles.loginInput}
                  placeholder="e.g. username"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={username}
                  onChangeText={onChangeUsername}
                  returnKeyType="next"
                  blurOnSubmit={false}
                  onFocus={() => scrollFieldIntoView(usernameRef.current)}
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
                <View style={styles.passwordLabelRow}>
                  <Text style={styles.inputLabel}>Password</Text>
                  <Pressable onPress={onForgotPassword}>
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </Pressable>
                </View>
                <View style={styles.passwordWrap}>
                  <TextInput
                    ref={passwordRef}
                    style={styles.loginInputPassword}
                    placeholder="Password"
                    placeholderTextColor={colors.textMuted}
                    secureTextEntry={!showPassword}
                    value={password}
                    onChangeText={onChangePassword}
                    returnKeyType="go"
                    onFocus={() => scrollFieldIntoView(passwordRef.current)}
                    onSubmitEditing={() => {
                      if (!loading) {
                        onLogin();
                      }
                    }}
                  />
                  <Pressable
                    style={styles.eyeButton}
                    onPress={onTogglePassword}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
                  </Pressable>
                </View>

                <Pressable style={styles.rememberWrap} onPress={onToggleRememberMe}>
                  <View style={[styles.checkbox, rememberMe ? styles.checkboxActive : null]}>
                    {rememberMe ? <Ionicons name="checkmark" size={12} color={colors.brandOn} /> : null}
                  </View>
                  <Text style={styles.rememberText}>Keep me signed in on this device</Text>
                </Pressable>

                <Pressable style={[styles.loginButton, loading ? styles.disabled : null]} onPress={onLogin} disabled={loading}>
                  <Text style={styles.loginButtonText}>{loading ? 'Signing in…' : 'Sign in'}</Text>
                </Pressable>

                <View style={styles.loginSecureRow}>
                  <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
                  <Text style={styles.loginSecureText}>Secured connection</Text>
                </View>
              </View>
            </View>

            <Text style={styles.footerText}>© {new Date().getFullYear()} Technaware Solutions</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
