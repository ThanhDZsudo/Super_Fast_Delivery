import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MapPin, X } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import {
  buildProvinceWardSuggestions,
  type ProvinceWardSuggestion,
} from '../../domain/locationSlashSearch';
import type { Hub, Province } from '../../domain/types';
import { FormLabel } from './FormLabel';

export interface ProvinceWardSlashInputProps {
  label?: string;
  required?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  provinces: Province[];
  hubs: Hub[];
  onSelectSuggestion: (suggestion: ProvinceWardSuggestion) => void;
  placeholder?: string;
  onClear?: () => void;
  testID?: string;
}

export function ProvinceWardSlashInput({
  label,
  required,
  value,
  onChangeText,
  provinces,
  hubs,
  onSelectSuggestion,
  placeholder = 'VD: Hà Nội / Phường Gia Thụy hoặc Bình Thuận / Phan Thiết',
  onClear,
  testID,
}: ProvinceWardSlashInputProps) {
  const { colors } = useAppTheme();

  const suggestions = useMemo(() => {
    if (!value.trim() && !value.includes('/')) return [];
    return buildProvinceWardSuggestions(provinces, hubs, value, 10);
  }, [provinces, hubs, value]);

  return (
    <View style={styles.container}>
      {label ? (
        <FormLabel
          label={label}
          required={required}
          hint="Nhập Tỉnh/TP rồi gõ dấu / để lọc nhanh Phường/Xã hoặc khu vực"
        />
      ) : null}

      <View
        style={[
          styles.inputBox,
          { backgroundColor: colors.inputBg, borderColor: colors.border },
        ]}
      >
        <MapPin size={16} color={colors.textMuted} style={styles.iconLeft} />
        <TextInput
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="words"
          style={[styles.input, { color: colors.textPrimary }]}
        />
        {value.length > 0 ? (
          <Pressable
            accessibilityLabel="Xóa bộ lọc vị trí"
            onPress={() => {
              onChangeText('');
              onClear?.();
            }}
            style={styles.clearBtn}
          >
            <X size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {suggestions.length > 0 ? (
        <View
          style={[
            styles.dropdown,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {suggestions.map((item, idx) => (
            <Pressable
              key={item.id}
              onPress={() => onSelectSuggestion(item)}
              style={({ pressed }) => [
                styles.suggestionRow,
                {
                  borderTopWidth: idx > 0 ? StyleSheet.hairlineWidth : 0,
                  borderTopColor: colors.border,
                  backgroundColor: pressed ? colors.elevated : 'transparent',
                },
              ]}
            >
              <Text style={[styles.suggestionTitle, { color: colors.textPrimary }]}>
                {item.formattedValue}
              </Text>
              <Text style={[styles.suggestionMeta, { color: colors.textMuted }]}>
                {item.hubCount} bưu cục
                {item.sampleHubName ? ` • ${item.sampleHubName}` : ''}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  inputBox: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  iconLeft: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 10,
  },
  clearBtn: {
    padding: 4,
    marginLeft: 6,
  },
  dropdown: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  suggestionRow: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  suggestionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  suggestionMeta: {
    fontSize: 12,
    marginTop: 2,
  },
});
