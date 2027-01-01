import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { colors, radii } from '../constants/colors';
import { useTheme } from '../context/ThemeContext';

type ThemeToggleButtonProps = {
  onBrandPanel?: boolean;
};

export function ThemeToggleButton({ onBrandPanel = false }: ThemeToggleButtonProps) {
  const { isDark, toggleMode } = useTheme();

  return (
    <Pressable
      onPress={toggleMode}
      accessibilityRole="button"
      accessibilityLabel={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      style={{
        width: 36,
        height: 36,
        borderRadius: radii.field,
        backgroundColor: onBrandPanel ? 'rgba(255,255,255,0.08)' : colors.surface,
        borderWidth: 1,
        borderColor: onBrandPanel ? 'rgba(255,255,255,0.18)' : colors.borderSubtle,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons
        name={isDark ? 'sunny-outline' : 'moon-outline'}
        size={18}
        color={onBrandPanel ? '#FFFFFF' : colors.textPrimary}
      />
    </Pressable>
  );
}
