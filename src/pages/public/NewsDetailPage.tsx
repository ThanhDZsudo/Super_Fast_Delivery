import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, ExternalLink, Phone, Tag } from 'lucide-react';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { backendApi } from '../../services/apiClient';
import type { NewsArticle } from '../../types/domain';

export function NewsDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { state } = useOmniLogiXStore();

  const localArticle =
    state.newsArticles.find((n) => n.slug === slug && n.active) ??
    state.newsArticles.find((n) => n.slug === slug) ??
    null;

  const [remoteArticle, setRemoteArticle] = useState<NewsArticle | null>(null);

  useEffect(() => {
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (!slug || mode === 'test') return;
    let alive = true;
    backendApi
      .getPublicNewsBySlug(slug)
      .then((res) => {
        if (alive) setRemoteArticle(res);
      })
      .catch(() => {
        // Fallback to local snapshot if offline
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const article = remoteArticle ?? localArticle;
  const related = state.newsArticles
    .filter((n) => n.active && n.slug !== slug)
    .slice(0, 3);

  const sourceUrlMatch = article?.content.match(/Xem bài gốc:\s*(https?:\/\/\S+)/i);
  const sourceLabelMatch = article?.content.match(/Nguồn:\s*(.+)/i);
  const sourceUrl = sourceUrlMatch ? sourceUrlMatch[1].trim() : null;
  const sourceLabel = sourceLabelMatch ? sourceLabelMatch[1].trim() : null;
  const cleanedBody = article
    ? article.content
        .replace(/\n*Nguồn:\s*.+/i, '')
        .replace(/\n*Xem bài gốc:\s*https?:\/\/\S+/i, '')
        .trim()
    : '';

  if (!article) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-6 py-16 text-center">
          <h1 className="text-2xl font-extrabold text-[#0F172A]">
            Không tìm thấy bài viết
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Bài viết có thể đã được Admin gỡ hoặc chuyển sang mục lưu trữ.
          </p>
          <Link
            to="/tin-tuc"
            className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F4C81] px-5 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại Tin tức
          </Link>
        </div>
      </PublicLayout>
    );
  }

  return (
    <PublicLayout>
      <main className="mx-auto max-w-[1100px] px-6 py-8">
        <Link
          to="/tin-tuc"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F4C81] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Tất cả Tin tức &amp; Ưu đãi
        </Link>

        <article className="mt-4 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
          <div className="aspect-21/9 w-full overflow-hidden bg-slate-100">
            <img
              src={article.thumbnailUrl}
              alt={article.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const img = e.currentTarget;
                if (!img.dataset.fallbackApplied) {
                  img.dataset.fallbackApplied = '1';
                  img.src = '/banners/banner-highway-express.jpg';
                }
              }}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="p-6 md:p-8">
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-3 py-1 font-bold text-[#0F4C81]">
                <Tag className="h-3 w-3" />
                {article.category}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                Ngày đăng: {article.publishedDate}
              </span>
            </div>

            <h1 className="mt-4 text-2xl leading-tight font-extrabold text-[#0F172A] md:text-3xl">
              {article.title}
            </h1>

            <p className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-relaxed font-medium text-[#334155]">
              {article.summary}
            </p>

            <div className="mt-6 space-y-4 text-sm leading-relaxed whitespace-pre-line text-[#1E293B]">
              {cleanedBody}
            </div>

            {sourceUrl && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs">
                <span className="font-semibold text-[#334155]">
                  {sourceLabel ? `Nguồn tham khảo: ${sourceLabel}` : 'Nguồn tham khảo chính thức'}
                </span>
                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-[#0F4C81] hover:text-[#F97316] hover:underline"
                >
                  Xem bài viết gốc
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#0B3A63] p-5 text-white">
              <div>
                <div className="text-sm font-bold">
                  Cần gửi hàng đường bộ toàn quốc hoặc tư vấn chiết khấu Shop/B2B?
                </div>
                <div className="mt-1 flex items-center gap-2 text-xs text-slate-200">
                  <Phone className="h-3.5 w-3.5 text-[#FDBA74]" />
                  Hotline hỗ trợ 24/7: <strong>0368318206</strong> • Email:{' '}
                  <strong>cskhsfdk6@gmail.com</strong>
                </div>
              </div>
              <Link
                to="/portal/orders/create"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F97316] px-5 text-xs font-bold text-white hover:bg-[#EA580C]"
              >
                Tạo vận đơn ngay
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </article>

        {related.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              Tin tức liên quan khác
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              {related.map((r) => (
                <Link
                  key={r.id}
                  to={`/tin-tuc/${r.slug}`}
                  className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white p-3 transition hover:border-[#FDBA74]"
                >
                  <img
                    src={r.thumbnailUrl}
                    alt={r.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallbackApplied) {
                        img.dataset.fallbackApplied = '1';
                        img.src = '/banners/banner-smart-warehouse.jpg';
                      }
                    }}
                    className="aspect-16/9 w-full rounded-lg object-cover"
                  />
                  <div className="mt-2.5 text-[11px] text-[#64748B]">
                    {r.publishedDate}
                  </div>
                  <h3 className="mt-1 line-clamp-2 text-xs leading-snug font-bold text-[#0F172A]">
                    {r.title}
                  </h3>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </PublicLayout>
  );
}
