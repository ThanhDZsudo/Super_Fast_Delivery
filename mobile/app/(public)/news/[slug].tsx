import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { useAuthStore } from '../../../src/context/AuthStoreContext';
import { useAppTheme } from '../../../src/context/ThemeContext';
import { apiRequest } from '../../../src/services/apiClient';
import { AppBadge, AppCard } from '../../../src/components/ui/FormLabel';
import type { NewsArticle } from '../../../src/domain/types';

export default function NewsDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { catalog, serverBaseUrl } = useAuthStore();
  const { colors } = useAppTheme();

  const cached = catalog.news.find((n) => n.slug === slug);
  const [article, setArticle] = useState<NewsArticle | null>(cached ?? null);

  useEffect(() => {
    if (!slug) return;
    apiRequest<NewsArticle>(serverBaseUrl, `/api/public/news/${encodeURIComponent(slug)}`, {
      skipAuth: true,
    })
      .then((res) => setArticle(res))
      .catch(() => {});
  }, [slug, serverBaseUrl]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={16} color={colors.textPrimary} />
          <Text style={[styles.backText, { color: colors.textPrimary }]}>Quay lại</Text>
        </Pressable>

        {article ? (
          <AppCard>
            <AppBadge label={article.category} tone="blue" />
            <Text style={[styles.title, { color: colors.textPrimary }]}>{article.title}</Text>
            <Text style={[styles.date, { color: colors.textMuted }]}>{article.publishedDate}</Text>
            <Text style={[styles.summary, { color: colors.textSecondary }]}>{article.summary}</Text>
            <Text style={[styles.content, { color: colors.textPrimary }]}>{article.content}</Text>
          </AppCard>
        ) : (
          <AppCard>
            <Text style={{ color: colors.textMuted }}>Không tìm thấy bài viết ({slug}).</Text>
          </AppCard>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 36 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backText: { fontSize: 13.5, fontWeight: '700' },
  title: { fontSize: 19, fontWeight: '800', marginTop: 10, lineHeight: 26 },
  date: { fontSize: 12, marginTop: 6, marginBottom: 10 },
  summary: { fontSize: 14, fontWeight: '700', lineHeight: 21, marginBottom: 12 },
  content: { fontSize: 14, lineHeight: 22 },
});
