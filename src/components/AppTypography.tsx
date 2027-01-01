import React from 'react';
import {
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { colors } from '../constants/colors';
import { fontFamilies } from '../constants/typography';

/** Prepended to every `Text` / `TextInput` so Outfit applies under Fabric (defaultProps is unreliable). */
const outfitBase = { fontFamily: fontFamilies.regular };

export const Text = React.forwardRef<RNText, TextProps>(function AppText({ style, ...rest }, ref) {
  return <RNText ref={ref} {...rest} style={[{ color: colors.textPrimary }, outfitBase, style]} />;
});

export const TextInput = React.forwardRef<RNTextInput, TextInputProps>(function AppTextInput(
  { style, placeholderTextColor, ...rest },
  ref,
) {
  return (
    <RNTextInput
      ref={ref}
      {...rest}
      placeholderTextColor={placeholderTextColor ?? colors.textMuted}
      style={[{ color: colors.textPrimary }, outfitBase, style]}
    />
  );
});
