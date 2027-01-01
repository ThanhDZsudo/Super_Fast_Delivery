import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useAppTheme } from '../../context/ThemeContext';

export interface FormLabelProps {
  label: string;
  required?: boolean;
  hint?: string;
  style?: StyleProp<TextStyle>;
}

export function FormLabel({ label, required, hint, style }: FormLabelProps) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.labelBlock}>
      <Text style={[styles.labelText, { color: colors.textSecondary }, style]}>
        <Text>{label}</Text>
        {required ? (
          <Text testID="required-asterisk" style={{ color: colors.danger, fontWeight: '700' }}>
            {' '}
            *
          </Text>
        ) : null}
      </Text>
      {hint ? (
        <Text style={[styles.hintText, { color: colors.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  const { colors } = useAppTheme();
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.dangerText }]}>
      {message}
    </Text>
  );
}

export function AppCard({
  children,
  style,
  highlighted,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  highlighted?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: highlighted ? colors.brandOrange : colors.border,
          borderWidth: highlighted ? 1.5 : 1,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function AppBadge({
  label,
  tone = 'blue',
  style,
}: {
  label: string;
  tone?: 'blue' | 'orange' | 'green' | 'red' | 'neutral';
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useAppTheme();
  const palette = {
    blue: { bg: colors.brandBlueSoft, fg: colors.brandBlueText },
    orange: { bg: colors.brandOrangeSoft, fg: colors.brandOrangeText },
    green: { bg: colors.successSoft, fg: colors.successText },
    red: { bg: colors.dangerSoft, fg: colors.dangerText },
    neutral: { bg: colors.elevated, fg: colors.textSecondary },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }, style]}>
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'navy' | 'orange' | 'outline' | 'danger' | 'ghost';
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  icon?: React.ReactNode;
  testID?: string;
}

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = 'navy',
  style,
  textStyle,
  icon,
  testID,
}: PrimaryButtonProps) {
  const { colors, isDark } = useAppTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'orange'
      ? colors.brandOrange
      : variant === 'navy'
        ? isDark
          ? '#1D4ED8'
          : colors.brandNavy
        : variant === 'danger'
          ? colors.danger
          : variant === 'outline'
            ? colors.card
            : 'transparent';

  const borderColor =
    variant === 'outline'
      ? colors.border
      : variant === 'ghost'
        ? 'transparent'
        : bg;

  const fg =
    variant === 'outline' || variant === 'ghost' ? colors.textPrimary : '#FFFFFF';

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: variant === 'outline' ? 1 : 0,
          opacity: isDisabled ? 0.55 : pressed ? 0.86 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <View style={styles.buttonIcon}>{icon}</View> : null}
          <Text style={[styles.buttonText, { color: fg }, textStyle]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export interface StyledInputProps extends TextInputProps {
  label?: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

export function StyledInput({
  label,
  required,
  hint,
  error,
  rightElement,
  containerStyle,
  style,
  ...inputProps
}: StyledInputProps) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.fieldWrapper, containerStyle]}>
      {label ? <FormLabel label={label} required={required} hint={hint} /> : null}
      <View
        style={[
          styles.inputShell,
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.danger : colors.border,
          },
        ]}
      >
        <TextInput
          placeholderTextColor={colors.textMuted}
          style={[styles.textInput, { color: colors.textPrimary }, style]}
          {...inputProps}
        />
        {rightElement ? <View style={styles.rightSlot}>{rightElement}</View> : null}
      </View>
      <FieldError message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  labelBlock: {
    marginBottom: 6,
  },
  labelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 11.5,
    marginTop: 2,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 4,
  },
  card: {
    borderRadius: 16,
    padding: 16,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  button: {
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonIcon: {
    marginRight: 8,
  },
  buttonText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  fieldWrapper: {
    marginBottom: 12,
  },
  inputShell: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 10,
  },
  rightSlot: {
    marginLeft: 8,
  },
});
