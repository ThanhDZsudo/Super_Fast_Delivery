import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, Search, X } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { removeAccents } from '../../utils/format';
import { useSafeInsetsOrZero } from '../../utils/safeInsets';
import { FormLabel } from './FormLabel';

export interface SelectOptionItem {
  id: string;
  label: string;
  sublabel?: string;
}

export interface SearchableSelectModalProps {
  label?: string;
  required?: boolean;
  items: SelectOptionItem[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  placeholder?: string;
  modalTitle?: string;
  testID?: string;
}

export function SearchableSelectModal({
  label,
  required,
  items,
  selectedId,
  onSelect,
  placeholder = 'Chọn mục...',
  modalTitle = 'Chọn giá trị',
  testID,
}: SearchableSelectModalProps) {
  const { colors } = useAppTheme();
  const insets = useSafeInsetsOrZero();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId],
  );

  const filtered = useMemo(() => {
    const q = removeAccents(query);
    if (!q) return items;
    return items.filter(
      (i) =>
        removeAccents(i.label).includes(q) ||
        (i.sublabel ? removeAccents(i.sublabel).includes(q) : false),
    );
  }, [items, query]);

  return (
    <View style={styles.container}>
      {label ? <FormLabel label={label} required={required} /> : null}
      <Pressable
        testID={testID}
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          { backgroundColor: colors.inputBg, borderColor: colors.border },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text
            style={{
              color: selectedItem ? colors.textPrimary : colors.textMuted,
              fontSize: 14,
              fontWeight: selectedItem ? '600' : '400',
            }}
            numberOfLines={1}
          >
            {selectedItem ? selectedItem.label : placeholder}
          </Text>
          {selectedItem?.sublabel ? (
            <Text style={{ color: colors.textMuted, fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
              {selectedItem.sublabel}
            </Text>
          ) : null}
        </View>
        <ChevronDown size={18} color={colors.textMuted} />
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View
          style={[
            styles.modalRoot,
            { backgroundColor: colors.background, paddingTop: Math.max(16, insets.top + 6) },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>{modalTitle}</Text>
            <Pressable
              onPress={() => setOpen(false)}
              style={[styles.closeBtn, { backgroundColor: colors.elevated }]}
            >
              <X size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.searchWrap}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.inputBg, borderColor: colors.border },
              ]}
            >
              <Search size={16} color={colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Tìm nhanh (gõ không dấu hoặc có dấu)..."
                placeholderTextColor={colors.textMuted}
                style={[styles.searchInput, { color: colors.textPrimary }]}
              />
            </View>
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 28 }}
            renderItem={({ item }) => {
              const active = item.id === selectedId;
              return (
                <Pressable
                  onPress={() => {
                    onSelect(item.id);
                    setOpen(false);
                    setQuery('');
                  }}
                  style={[
                    styles.row,
                    {
                      backgroundColor: active ? colors.brandBlueSoft : colors.card,
                      borderColor: active ? colors.brandNavy : colors.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowLabel, { color: colors.textPrimary }]}>{item.label}</Text>
                    {item.sublabel ? (
                      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
                        {item.sublabel}
                      </Text>
                    ) : null}
                  </View>
                  {active ? <Check size={18} color={colors.brandNavy} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 12 },
  trigger: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  modalRoot: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { fontSize: 16.5, fontWeight: '800' },
  closeBtn: { padding: 8, borderRadius: 999 },
  searchWrap: { padding: 16, paddingBottom: 10 },
  searchBox: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14 },
  row: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowLabel: { fontSize: 14, fontWeight: '700' },
});
