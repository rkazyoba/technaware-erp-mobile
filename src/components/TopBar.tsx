import type { ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Text } from './AppTypography';
import { colors, radii } from '../constants/colors';
import { outfit } from '../constants/typography';
import { ThemeToggleButton } from './ThemeToggleButton';

type IconButtonProps = {
  onPress: () => void;
  children: ReactNode;
};

function IconButton({ onPress, children }: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        width: 36,
        height: 36,
        borderRadius: radii.field,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </Pressable>
  );
}

type TopBarProps = {
  title?: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  style?: ViewStyle;
};

export function TopBar({ title, subtitle, left, right, style }: TopBarProps) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottomWidth: 1,
          borderBottomColor: colors.borderSubtle,
        },
        style,
      ]}
    >
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {left}
        {title ? (
          <View style={{ flex: 1 }}>
            <Text style={{ ...outfit('semibold', 17), color: colors.textPrimary }}>{title}</Text>
            {subtitle ? (
              <Text style={{ ...outfit('regular', 12), color: colors.textSecondary, marginTop: 2 }}>{subtitle}</Text>
            ) : null}
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {right}
        {right ? null : <ThemeToggleButton />}
      </View>
    </View>
  );
}

export function TopBarIconButton({
  name,
  onPress,
  color = colors.textPrimary,
}: {
  name: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  color?: string;
}) {
  return (
    <IconButton onPress={onPress}>
      <Ionicons name={name} size={18} color={color} />
    </IconButton>
  );
}
