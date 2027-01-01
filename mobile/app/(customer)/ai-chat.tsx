import React, { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Bot, Send, Trash2 } from 'lucide-react-native';
import { useAuthStore } from '../../src/context/AuthStoreContext';
import { usePrivacyConsent } from '../../src/context/PrivacyConsentContext';
import { useAppTheme } from '../../src/context/ThemeContext';
import { AI_CHAT_ASYNC_PREFIX } from '../../src/services/privacyConsent';
import { apiRequest } from '../../src/services/apiClient';
import { AppCard, StyledInput } from '../../src/components/ui/FormLabel';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export default function CustomerAiChatScreen() {
  const { currentUser, serverBaseUrl } = useAuthStore();
  const { isOptimizationAllowed } = usePrivacyConsent();
  const { colors } = useAppTheme();

  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const storageKey = `${AI_CHAT_ASYNC_PREFIX}${currentUser?.id ?? 'guest'}`;

  const loadHistory = useCallback(async () => {
    try {
      const serverHist = await apiRequest<ChatItem[]>(serverBaseUrl, '/api/ai/history');
      if (Array.isArray(serverHist) && serverHist.length > 0) {
        setMessages(serverHist);
        if (isOptimizationAllowed) {
          await AsyncStorage.setItem(storageKey, JSON.stringify(serverHist));
        }
        return;
      }
    } catch {
      // fallback local cache only if optimization allowed
    }
    if (isOptimizationAllowed) {
      const raw = await AsyncStorage.getItem(storageKey);
      if (raw) {
        try {
          setMessages(JSON.parse(raw) as ChatItem[]);
        } catch {
          // ignore
        }
      }
    }
  }, [serverBaseUrl, isOptimizationAllowed, storageKey]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleSend = async () => {
    const trimmed = input.trim();
    if (trimmed.length < 2 || sending) return;
    setInput('');
    const userMsg: ChatItem = { id: `u-${Date.now()}`, role: 'user', content: trimmed };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);
    try {
      const res = await apiRequest<{ reply: string }>(serverBaseUrl, '/api/ai/chat', {
        method: 'POST',
        body: {
          message: trimmed,
          history: nextHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        },
      });
      const botMsg: ChatItem = { id: `a-${Date.now()}`, role: 'assistant', content: res.reply };
      const finalMsgs = [...nextHistory, botMsg];
      setMessages(finalMsgs);
      if (isOptimizationAllowed) {
        await AsyncStorage.setItem(storageKey, JSON.stringify(finalMsgs));
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: err instanceof Error ? err.message : 'Không kết nối được AI Copilot.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleClear = async () => {
    try {
      await apiRequest(serverBaseUrl, '/api/ai/history', { method: 'DELETE' });
    } catch {
      // ignore
    }
    await AsyncStorage.removeItem(storageKey);
    setMessages([]);
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Bot size={20} color={colors.brandOrange} />
            <Text style={[styles.title, { color: colors.textPrimary }]}>AI Copilot Logistics</Text>
          </View>
          <Pressable testID="ai-chat-clear-btn" onPress={() => void handleClear()} style={styles.clearBtn}>
            <Trash2 size={16} color={colors.dangerText} />
            <Text style={{ color: colors.dangerText, fontSize: 12, fontWeight: '700' }}>Xóa</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.chatScroll}>
          {messages.length === 0 ? (
            <AppCard>
              <Text style={{ color: colors.textSecondary, fontSize: 13.5, lineHeight: 20 }}>
                Hỏi tôi về giá cước GHN / Lưu Lê 34 tỉnh, tìm bưu cục 63→34 (VD: Phan Thiết), hoặc bóc tách tạo đơn tự động!
              </Text>
            </AppCard>
          ) : (
            messages.map((m) => (
              <View
                key={m.id}
                style={[
                  styles.bubble,
                  m.role === 'user'
                    ? { alignSelf: 'flex-end', backgroundColor: colors.brandNavyDark }
                    : { alignSelf: 'flex-start', backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 },
                ]}
              >
                <Text style={{ color: m.role === 'user' ? '#FFFFFF' : colors.textPrimary, fontSize: 13.5, lineHeight: 19 }}>
                  {m.content}
                </Text>
              </View>
            ))
          )}
        </ScrollView>

        <View style={[styles.inputBar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <View style={{ flex: 1 }}>
            <StyledInput
              testID="ai-chat-input"
              value={input}
              onChangeText={setInput}
              placeholder="Nhắn tin cho AI Copilot..."
              containerStyle={{ marginBottom: 0 }}
            />
          </View>
          <Pressable
            testID="ai-chat-send-btn"
            onPress={() => void handleSend()}
            disabled={sending}
            style={[styles.sendBtn, { backgroundColor: colors.brandOrange }]}
          >
            <Send size={18} color="#FFFFFF" />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderBottomWidth: 1 },
  title: { fontSize: 17, fontWeight: '800' },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6 },
  chatScroll: { padding: 16, gap: 10 },
  bubble: { maxWidth: '84%', borderRadius: 14, padding: 12 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderTopWidth: 1 },
  sendBtn: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
